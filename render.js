/* Heli Tycoon \u2014 rendu du monde (canvas 2D, sans d\u00e9pendance). Expose window.HTR.
   draw(ctx, o) dessine la tranche visible du monde (o.scrollY .. o.scrollY + o.H) aux positions de G.layout(),
   puis les effets en coordonn\u00e9es \u00e9cran (pi\u00e8ces vers le HUD, client VIP dor\u00e9). */
(function () {
'use strict';
const FONT = '-apple-system, "SF Pro Display", "SF Pro Text", "Segoe UI", Roboto, system-ui, sans-serif';
const TAU = Math.PI * 2, PI = Math.PI;
const GY = 74, LY = 62, RH = 128;          // rep\u00e8res locaux d'une ligne : sol, atterrissage destination, hauteur
let DPR = 1, depth = 0; const errSeen = {}; function errOnce(k, e) { const key = k + ':' + (e && e.message || e); if (errSeen[key]) return; errSeen[key] = 1; console.error(k, e); }
// tranche D : mode batterie/qualité + marque de la compagnie (lus depuis S à chaque frame)
let QLT = { anim: 1, pers: 1, part: 1, canv: 2 }, BRAND = null;
function brandOf() { const br = lastS && lastS.co && lastS.co.brand; return br && br.set ? br : null; }
function brandKey() { const br = brandOf(); return br ? br.name + '|' + br.logo + '|' + br.c1 + '|' + br.c2 : ''; }
function setQuality(q) { if (q && typeof q === 'object') QLT = { anim: q.anim ? 1 : 0, pers: q.pers ? 1 : 0, part: q.part ? 1 : 0, canv: +q.canv || 2 }; return QLT; }
// blason de la compagnie, dessiné (rotor, aile, montagne, vague, étoile, bouclier)
function brandLogo(c, id, x, y, r, c1, c2) {
  c.save(); c.translate(x, y);
  c.fillStyle = c2; circ(c, 0, 0, r); c.fill();
  c.strokeStyle = c1; c.lineWidth = Math.max(1, r * 0.14); c.beginPath(); c.arc(0, 0, r - c.lineWidth / 2, 0, TAU); c.stroke();
  c.fillStyle = '#f8f6f0'; c.strokeStyle = '#f8f6f0'; c.lineCap = 'round';
  const u = r / 10;
  if (id === 'aile') { poly(c, [-7 * u, 3 * u, 7 * u, -5 * u, 5 * u, 1 * u, 7 * u, 1 * u, 3 * u, 5 * u, -4 * u, 5 * u]); c.fill(); }
  else if (id === 'montagne') { poly(c, [-7 * u, 5 * u, -2 * u, -5 * u, 1 * u, 0, 3.5 * u, -3.5 * u, 7 * u, 5 * u]); c.fill(); }
  else if (id === 'vague') { c.lineWidth = 2 * u; for (const dy of [-2.6, 1.4]) { c.beginPath(); for (let k = 0; k <= 8; k++) { const xx = (-6.5 + k * 1.625) * u, yy = (dy + Math.sin(k / 8 * TAU) * 1.7) * u; k ? c.lineTo(xx, yy) : c.moveTo(xx, yy); } c.stroke(); } }
  else if (id === 'etoile') { c.beginPath(); for (let k = 0; k < 10; k++) { const a = -PI / 2 + k * PI / 5, rr2 = (k % 2 ? 3 : 7) * u; k ? c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2) : c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } c.closePath(); c.fill(); }
  else if (id === 'bouclier') { c.beginPath(); c.moveTo(0, -7 * u); c.lineTo(5.5 * u, -4.5 * u); c.lineTo(5.5 * u, 1 * u); c.quadraticCurveTo(5.5 * u, 5.5 * u, 0, 7.5 * u); c.quadraticCurveTo(-5.5 * u, 5.5 * u, -5.5 * u, 1 * u); c.lineTo(-5.5 * u, -4.5 * u); c.closePath(); c.fill(); c.fillStyle = c1; circ(c, 0, 0, 2.2 * u); c.fill(); }
  else { c.lineWidth = 2 * u; for (let k = 0; k < 3; k++) { const a = k * TAU / 3 - PI / 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 6.5 * u, Math.sin(a) * 6.5 * u); c.stroke(); } circ(c, 0, 0, 2 * u); c.fill(); }
  c.restore();
}
/* v7.2 : sans minibus (HTG.CFG.noBus === true, relu à chaque image). Plus de minibus, de voie de service, d'abribus, de parking
   ni de marquage « BUS » : une allée piétonne à tapis roulant mène les passagers débarqués jusqu'à l'Accueil, et la place libérée
   sert au décor (jardins, équipage au repos, chariots à bagages). Avec un ancien moteur (noBus absent), le rendu v7.1 est intact. */
let NOBUS = false;
/* v7.4 : sans Accueil passagers ni allée (HTG.CFG.noTerm === true ou layout().noTerm, relu à chaque image). Le haut du monde devient le ciel
   de la base (dégradé, nuages en couches, soleil ou lune, étoiles, horizon lointain propre à chaque base), les lignes occupent toute la largeur
   avec un décor naturel continu à gauche, les passagers débarqués s'éloignent à pied par un sentier, la recette d'une rotation s'envole vers
   l'argent écrit dans le ciel. Avec un moteur v7.2/v7.3 (noTerm absent), le rendu précédent est intact. */
let NOTERM = false;
/* bandes calmes réservées à l'interface dans le décor (px CSS, bord de l'écran) : en haut l'argent écrit dans le ciel,
   en bas les entrées-objets en HTML. Aucun texte canvas (gains flottants, étiquettes, bulles) n'y est posé. */
const SAFE = { top: 70, bottom: 70 };

/* ===================== format des nombres (notation unique, format français) =====================
   virgule décimale, espace fine insécable avant l'unité et le symbole € ; échelle longue française sans fin :
   k, M, Md, Bn, Bd, Tn, Td, Qn, Qd, Sx, Sp, Oc, No, Dc, puis aa, ab… az, ba… zz, aaa… (jamais de notation « e »).
   Si le moteur expose HTG.fmt, il fait foi (une seule fonction de formatage dans le jeu). */
const NB = '\u202f';
const UNITS = ['', 'k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td', 'Qn', 'Qd', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function trimZ(s) { return s.indexOf('.') >= 0 ? s.replace(/\.?0+$/, '') : s; }
function frDec(s) { return s.replace('.', ','); }
function grp(n) { // entier avec séparateur de milliers (espace fine) : 4 970, 12 500
  const s = String(Math.floor(n)); let o = '';
  for (let k = 0; k < s.length; k++) { if (k && (s.length - k) % 3 === 0) o += NB; o += s[k]; }
  return o;
}
function unitName(u) { // u : rang de 1000 (1 = k)
  if (u < UNITS.length) return UNITS[u];
  let q = u - UNITS.length, L = 2, span = 676; // aa..zz (676), puis aaa..zzz…
  while (q >= span) { q -= span; L++; span *= 26; }
  let s = ''; for (let k = 0; k < L; k++) { s = String.fromCharCode(97 + q % 26) + s; q = Math.floor(q / 26); }
  return s;
}
let fmtIn = 0;
function fmtLocal(n) {
  n = +n;
  if (n !== n) return '0';
  if (n < 0) return '-' + fmtLocal(-n);
  if (n === Infinity) return '\u221e';
  if (n < 1000) {
    if (n < 10 && n % 1 !== 0) { const r = Math.round(n * 10) / 10; return r >= 10 ? '10' : frDec(trimZ(r.toFixed(1))); }
    return String(Math.floor(n));
  }
  let u = Math.floor(Math.log10(n) / 3), m = n / Math.pow(10, u * 3);
  if (!(m === m) || m === Infinity) m = Math.pow(10, Math.log10(n) - u * 3);
  if (m < 1) { u--; m *= 1000; } else if (m >= 1000) { u++; m /= 1000; }
  let r = Number(m.toPrecision(3));
  if (r >= 1000) { u++; r = Number((r / 1000).toPrecision(3)); }
  return frDec(trimZ(r >= 100 ? r.toFixed(0) : r >= 10 ? r.toFixed(1) : r.toFixed(2))) + NB + unitName(u);
}
function fmt(n) {
  const H = window.HTG;
  if (!fmtIn && H && typeof H.fmt === 'function') {
    fmtIn = 1;
    try { const s = H.fmt(n); if (typeof s === 'string' && s && !/\de[+-]?\d/.test(s)) return s; } catch (_) { /* repli local */ }
    finally { fmtIn = 0; }
  }
  return fmtLocal(n);
}
function eur(n) { return fmt(n) + NB + '\u20ac'; }
// multiplicateur : ×1,5 · ×12 · ×4 970 · ×1,2 M
function mulFmt(m) { m = +m || 0; return '\u00d7' + (m < 10 ? frDec(trimZ((Math.round(m * 100) / 100).toFixed(2))) : m < 1e6 ? grp(Math.round(m)) : fmt(m)); }
// bonus en pourcentage : « +45 % », « +2 500 % » ; au-delà de 10 000 % on affiche le multiplicateur équivalent (×(1 + p/100))
function pctFmt(p, sign) {
  p = +p || 0; const s = sign === false ? '' : p < 0 ? '-' : '+', a = Math.abs(p);
  if (a > 10000) return mulFmt(1 + p / 100);
  return s + (a < 10 && a % 1 !== 0 ? frDec(trimZ((Math.round(a * 10) / 10).toFixed(1))) : grp(Math.round(a))) + NB + '%';
}

/* ===================== outils ===================== */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const colCache = new Map();
function rgbOf(h) {
  if (h.charCodeAt(0) !== 35) { const m = h.match(/[\d.]+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2]]; }
  const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function shade(h, k) { // k>0 \u00e9claircit vers le blanc, k<0 assombrit
  k = Math.round(k * 64) / 64; const key = h + '|' + k; let v = colCache.get(key); if (v) return v;
  let [r, g, b] = rgbOf(h);
  if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  v = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; if (colCache.size > 3000) colCache.clear(); colCache.set(key, v); return v;
}
function mix(a, b, t) {
  t = Math.round(t * 64) / 64; const key = a + b + t; let v = colCache.get(key); if (v) return v;
  const A = rgbOf(a), B = rgbOf(b);
  v = 'rgb(' + ((A[0] + (B[0] - A[0]) * t) | 0) + ',' + ((A[1] + (B[1] - A[1]) * t) | 0) + ',' + ((A[2] + (B[2] - A[2]) * t) | 0) + ')';
  if (colCache.size > 3000) colCache.clear(); colCache.set(key, v); return v;
}
function lum(h) { const [r, g, b] = rgbOf(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); }
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) c.lineTo(pts[k], pts[k + 1]); c.closePath(); }
function sv(c) { c.save(); depth++; }
function rs(c) { c.restore(); depth--; }
function mk(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w * DPR)); cv.height = Math.max(1, Math.ceil(h * DPR));
  const c = cv.getContext('2d'); c.scale(DPR, DPR); return { cv, c, w, h };
}
function vgrad(c, y0, y1, stops) { const g = c.createLinearGradient(0, y0, 0, y1); for (let k = 0; k < stops.length; k++) g.addColorStop(k / (stops.length - 1), stops[k]); return g; }

/* ===================== thèmes ===================== */
// lumière : soleil en haut à gauche pour tout le monde (reflets en haut à gauche, ombres vers la droite et le bas)
const TH = { // -52 beauté du jour : azur lumineux -> horizon crème doré, eau profonde mais pas néon, sable chaud, lointains atmosphériques doux
  sea:   { sky: ['#2a72c4', '#63a8e2', '#bfe0f2', '#ffe9c4'], far: '#5d7f9e', far2: '#9db8cf', ground: '#f2d49c', ground2: '#d9ac68', grass: '#579c4e', water: ['#1593a8', '#0a5488'], sand: '#f5d894', rock: '#b87850', accent: '#e0643f', sun: '#ffd88f', kind: 'coast', wx: 'gull' },
  mount: { sky: ['#2a68ba', '#62a2e0', '#c8e2f4', '#ffebc9'], far: '#5f789e', far2: '#a2b8d4', ground: '#7fb457', ground2: '#558c3d', grass: '#9ccb67', water: ['#3db2d4', '#14689c'], sand: '#efe6d2', rock: '#8d8074', accent: '#3a7cc4', sun: '#ffdaa3', kind: 'land', wx: 'snow' },
  city:  { sky: ['#3a84c8', '#8fc0e4', '#f4e2c0', '#ffd894'], far: '#b88a64', far2: '#dcbf96', ground: '#f2d296', ground2: '#d6a45c', grass: '#8cb04c', water: ['#1cb4ac', '#0a7094'], sand: '#f6d894', rock: '#c0844a', accent: '#d99a2a', sun: '#ffce7d', kind: 'desert', wx: 'sand' },
  north: { sky: ['#3a6896', '#86aacc', '#d8e4ec', '#f7dab9'], far: '#56728c', far2: '#92aabd', ground: '#aeb6bc', ground2: '#848e96', grass: '#7da180', water: ['#2f7e9e', '#103a5c'], sand: '#dde1e3', rock: '#62707c', accent: '#ea7f34', sun: '#ffd7ae', kind: 'ocean', wx: 'snow2' },
  south: { sky: ['#4060ac', '#8aa2da', '#eed2c2', '#ffc294'], far: '#6d679a', far2: '#aaa4cc', ground: '#cdb066', ground2: '#a48444', grass: '#a6b055', water: ['#36b2c2', '#145e8c'], sand: '#ecdcae', rock: '#806e66', accent: '#7656b8', sun: '#ffc694', kind: 'land', wx: 'wind' },
  peak:  { sky: ['#245cb8', '#5c96e4', '#cfe2f6', '#ffe7c9'], far: '#6d7aa2', far2: '#b0bcda', ground: '#ba9c7a', ground2: '#907658', grass: '#9cb05e', water: ['#3a9ed6', '#14548f'], sand: '#e9dfcd', rock: '#7c7064', accent: '#d23c4c', sun: '#ffddae', kind: 'land', wx: 'snow' },
  // v7.7 tranche C : mêmes géométries (coast/land/desert), palettes propres
  ice:   { sky: ['#34689e', '#76aad0', '#cbe2ee', '#ffe5c6'], far: '#546c80', far2: '#9ab6c6', ground: '#626e5e', ground2: '#465046', grass: '#84a264', water: ['#3492ae', '#144664'], sand: '#42484c', rock: '#3a4046', accent: '#e4580b', sun: '#ffdeb4', kind: 'coast', wx: 'snow2' },
  japan: { sky: ['#3474bc', '#76b0e0', '#d4e8f4', '#ffe9cd'], far: '#627a98', far2: '#a5bacf', ground: '#84b45a', ground2: '#5f8a42', grass: '#94c664', water: ['#34a2c6', '#14648f'], sand: '#f2e4c6', rock: '#82786c', accent: '#d23c4c', sun: '#ffe1b4', kind: 'land', wx: 'gull' },
  canyon:{ sky: ['#347cc6', '#82b6e4', '#f4e0bc', '#ffce96'], far: '#b06e50', far2: '#d29e7e', ground: '#dda06c', ground2: '#ba7a4a', grass: '#acaa5a', water: ['#34acb8', '#14707f'], sand: '#f0cc9a', rock: '#ae6240', accent: '#c8502e', sun: '#ffc684', kind: 'desert', wx: 'sand' },
  safari:{ sky: ['#3a84c6', '#8abce2', '#f2dfbc', '#ffce96'], far: '#928260', far2: '#bdaa84', ground: '#cfac64', ground2: '#ac8e44', grass: '#b4ac56', water: ['#40aca4', '#186664'], sand: '#eeddac', rock: '#927254', accent: '#d97c2e', sun: '#ffce84', kind: 'land', wx: 'wind' },
  carib: { sky: ['#2a7cc8', '#5eaee6', '#bfe8f4', '#ffecbf'], far: '#528ea8', far2: '#98c4d6', ground: '#f2d69e', ground2: '#dcb672', grass: '#5da856', water: ['#17a8a8', '#0a7296'], sand: '#f7e0a2', rock: '#b8926e', accent: '#e45c7c', sun: '#ffdf94', kind: 'coast', wx: 'gull' },
  aus:   { sky: ['#2e70be', '#67a6de', '#c6e0f2', '#ffe6ba'], far: '#9e7054', far2: '#c6a07e', ground: '#dc9160', ground2: '#b67244', grass: '#9ea858', water: ['#1eb2b6', '#0e7094'], sand: '#f2d6a2', rock: '#ac6240', accent: '#e0643f', sun: '#ffd58f', kind: 'coast', wx: 'sand' }
};
const THK = ['sea', 'mount', 'city', 'north', 'south', 'peak', 'ice', 'japan', 'canyon', 'safari', 'carib', 'aus'];
const LMK = {
  sea:   ['beach', 'island', 'casino', 'yacht', 'gorge', 'island', 'cliff', 'lighthouse', 'beach', 'cruise'],
  mount: ['peak', 'chalet', 'glacier', 'village', 'lake', 'chalet', 'horn', 'spires', 'observatory', 'refuge'],
  city:  ['tower', 'palm', 'marina', 'dunes', 'mosque', 'island', 'oasis', 'ring', 'yacht', 'tower'],
  north: ['rig', 'rig', 'turbine', 'ship', 'harbor', 'harbor', 'lighthouse', 'rig', 'tanker', 'polar'],
  south: ['spires', 'glacier', 'harbor', 'spires', 'lighthouse', 'lake', 'island', 'glacier', 'whale', 'polar'],
  peak:  ['stupa', 'village', 'camp', 'peak', 'lake', 'horn', 'village', 'peak', 'stupa', 'flagpeak'],
  ice:   ['harbor', 'lake', 'gorge', 'peak', 'gorge', 'beach', 'glacier', 'horn', 'island', 'cliff'],
  japan: ['marina', 'peak', 'stupa', 'tower', 'chalet', 'beach', 'harbor', 'spires', 'island', 'refuge'],
  canyon:['cliff', 'gorge', 'gorge', 'gorge', 'spires', 'lake', 'spires', 'cliff', 'dunes', 'cliff'],
  safari:['village', 'village', 'peak', 'camp', 'island', 'lake', 'gorge', 'dunes', 'village', 'village'],
  carib: ['harbor', 'beach', 'tower', 'palm', 'island', 'island', 'island', 'beach', 'island', 'yacht'],
  aus:   ['harbor', 'island', 'dunes', 'tower', 'dunes', 'island', 'tower', 'harbor', 'island', 'dunes']
};
const WATERY = { beach: 1, island: 1, yacht: 1, cruise: 1, gorge: 1, cliff: 1, lighthouse: 1, palm: 1, marina: 1, rig: 1, turbine: 1, ship: 1, tanker: 1, whale: 1 };
const HELI_COL = ['#c8553d', '#d99a4e', '#3f8f88', '#35608f', '#6d5a8f', '#b5656e', '#4f7d5c', '#d4a24a', '#2f7f9e', '#d9774e'];
const PEOPLE = ['#ef4f4f', '#3d7fd6', '#2bb39a', '#f2b705', '#8b5cf6', '#ff9f1c', '#ec5f9e', '#36b25b'];
const DISC = ['#4dabf7', '#ff8787', '#69db7c', '#ffd43b', '#b197fc', '#ffa94d', '#38d9a9', '#f783ac', '#74c0fc', '#ffc078', '#a9e34b', '#e599f7'];

/* ===================== textures (bruit de valeur mis en cache, appliqué à la construction des décors) ===================== */
let noiseCv = null;
function noiseTex() {
  if (noiseCv) return noiseCv;
  const N = 128, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const x = cv.getContext('2d'), id = x.createImageData(N, N), d = id.data, R = rng(4242);
  const lat = g => { const a = new Float32Array(g * g); for (let k = 0; k < a.length; k++) a[k] = R(); return a; };
  const L1 = lat(16), L2 = lat(64);
  const smp = (L, g, u, v) => {
    const fx = u * g, fy = v * g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i0 = x0 % g, i1 = (x0 + 1) % g, j0 = y0 % g, j1 = (y0 + 1) % g;
    const a = L[j0 * g + i0] + (L[j0 * g + i1] - L[j0 * g + i0]) * sx, b = L[j1 * g + i0] + (L[j1 * g + i1] - L[j1 * g + i0]) * sx;
    return a + (b - a) * sy;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = 0.42 * smp(L1, 16, i / N, j / N) + 0.3 * smp(L2, 64, i / N, j / N) + 0.28 * R(), q = (j * N + i) * 4, t = (v - 0.5) * 2;
    const w = t > 0 ? 255 : 0; d[q] = d[q + 1] = d[q + 2] = w; d[q + 3] = Math.min(255, Math.abs(t) * 330);
  }
  x.putImageData(id, 0, 0); noiseCv = cv; return cv;
}
function noisePat(c) { return c.createPattern(noiseTex(), 'repeat'); }
// grain (béton, roche, sable, asphalte) posé uniquement sur ce qui est déjà peint, éventuellement limité à une forme
function texture(c, a, clipFn, x, y, w, h) {
  sv(c); if (clipFn) { clipFn(); c.clip(); }
  c.globalCompositeOperation = 'source-atop'; c.globalAlpha = a; c.fillStyle = noisePat(c); c.fillRect(x, y, w, h);
  rs(c);
}
// eau : vaguelettes en perspective (fines à l'horizon, plus marquées devant) + scintillement spéculaire du soleil
function waterDetail(c, x0, x1, y0, y1, R, sunX) {
  c.lineCap = 'round';
  for (let k = 0; k < 48; k++) {
    const yy = y0 + 2 + Math.pow(R(), 1.4) * (y1 - y0 - 2), d = (yy - y0) / (y1 - y0), len = 3 + d * 15, xx = x0 + R() * (x1 - x0);
    c.strokeStyle = R() < 0.6 ? 'rgba(255,240,214,' + (0.2 + 0.26 * d).toFixed(3) + ')' : 'rgba(12,52,86,' + (0.1 + 0.12 * d).toFixed(3) + ')';
    c.lineWidth = 0.6 + d * 0.8; c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx + len / 2, yy - 0.8 - d * 1.4, xx + len, yy); c.stroke();
  }
  for (let k = 0; k < 30; k++) { // v7 : crêtes de vagues (creux sombre, crête claire), en perspective
    const d = Math.pow(R(), 0.8), yy = y0 + 3 + d * (y1 - y0 - 4), L = 4 + d * 16, xx = x0 + R() * (x1 - x0), a = 0.1 + 0.2 * d;
    c.lineWidth = 0.5 + d * 0.9; c.strokeStyle = 'rgba(6,30,58,' + a.toFixed(3) + ')'; c.beginPath(); c.moveTo(xx, yy + 0.8); c.quadraticCurveTo(xx + L * 0.5, yy + 1.8 + d, xx + L, yy + 0.8); c.stroke();
    c.strokeStyle = 'rgba(236,252,255,' + (a * 1.6).toFixed(3) + ')'; c.beginPath(); c.moveTo(xx + L * 0.1, yy); c.quadraticCurveTo(xx + L * 0.45, yy - 1 - d, xx + L * 0.8, yy); c.stroke();
  }
  c.fillStyle = vgrad(c, y0, y0 + 10, ['rgba(255,255,255,.18)', 'rgba(255,255,255,0)']); c.fillRect(x0, y0, x1 - x0, 10); // ciel réfléchi près de l'horizon
  if (sunX != null) for (let k = 0; k < 30; k++) {
    const yy = y0 + 1 + R() * (y1 - y0) * 0.85, sp = 5 + (yy - y0) * 0.55, xx = sunX + (R() - 0.5) * 2 * sp;
    c.fillStyle = R() < 0.5 ? 'rgba(255,226,160,' + (0.5 + R() * 0.45).toFixed(2) + ')' : 'rgba(255,250,232,' + (0.45 + R() * 0.45).toFixed(2) + ')'; c.fillRect(xx, yy, 1.2 + R() * 5, 0.9);
  }
}
// enrobé vivant, cuit dans les calques : rapiéçages, fissures colmatées, taches d'huile irisées, traces de pneus, gravillons.
// ex : rectangle à épargner (nom peint, marquages)
function tarmacDetail(c, x0, y0, x1, y1, seed, k, ex) {
  const R = rng(seed | 0), w = x1 - x0, h = y1 - y0, n = Math.max(1, (w * h) / 5200) * (k || 1);
  const free = (x, y, m) => !ex || x < ex.x - m || x > ex.x + ex.w + m || y < ex.y - m || y > ex.y + ex.h + m;
  for (let q = 0; q < n * 0.5; q++) { const px = x0 + R() * w, py = y0 + R() * h, pw = 9 + R() * 20, ph = 5 + R() * 9; if (!free(px + pw / 2, py + ph / 2, 14)) continue;
    c.fillStyle = 'rgba(14,14,20,.16)'; c.fillRect(px, py, pw, ph); c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(px, py, pw, 0.5); c.fillRect(px, py, 0.5, ph); }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (let q = 0; q < n * 1.1; q++) { let px = x0 + R() * w, py = y0 + R() * h; if (!free(px, py, 8)) continue; const pts = [px, py], sg = 3 + ((R() * 4) | 0);
    for (let s = 0; s < sg; s++) { px += (R() - 0.25) * 8; py += (R() - 0.5) * 5; pts.push(px, py); }
    for (const [dx, dy, col, lw] of [[0.35, 0.45, 'rgba(255,255,255,.1)', 0.5], [0, 0, 'rgba(6,6,10,.5)', 0.85]]) { c.beginPath(); c.moveTo(pts[0] + dx, pts[1] + dy); for (let s = 2; s < pts.length; s += 2) c.lineTo(pts[s] + dx, pts[s + 1] + dy); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); } }
  for (let q = 0; q < n * 0.8; q++) { const px = x0 + R() * w, py = y0 + R() * h, r = 1.6 + R() * 5; if (!free(px, py, r * 2)) continue;
    ell(c, px, py, r * 1.7, r * 0.62); c.fillStyle = 'rgba(8,8,12,.2)'; c.fill(); ell(c, px + r * 0.2, py + r * 0.05, r * 0.95, r * 0.36); c.fillStyle = 'rgba(4,4,8,.38)'; c.fill();
    ell(c, px - r * 0.45, py - r * 0.14, r * 0.62, r * 0.13); c.fillStyle = R() < 0.5 ? 'rgba(110,190,215,.22)' : 'rgba(205,150,225,.2)'; c.fill(); }
  c.strokeStyle = 'rgba(6,6,10,.13)'; c.lineWidth = 1.3;
  for (let q = 0; q < n * 0.45; q++) { const px = x0 + R() * w, py = y0 + R() * h, L = 14 + R() * 28, b = (R() - 0.5) * 10; if (!free(px + L / 2, py, 10)) continue; c.beginPath(); for (const o of [0, 2.8]) { c.moveTo(px, py + o); c.quadraticCurveTo(px + L / 2, py + o + b, px + L, py + o + b * 0.3); } c.stroke(); }
  c.fillStyle = 'rgba(255,250,240,.2)'; for (let q = 0; q < n * 34; q++) c.fillRect(x0 + R() * w, y0 + R() * h, 0.55, 0.55);
  c.fillStyle = 'rgba(0,0,0,.22)'; for (let q = 0; q < n * 24; q++) c.fillRect(x0 + R() * w, y0 + R() * h, 0.55, 0.55);
}
// pin parasol (Riviera) : tronc fin incliné, houppier plat en nappes éclairées par-dessus à gauche
function stonePine(c, x, by, h, R) {
  longShadow(c, x - 1, by + 0.5, 2, h * 0.7, 0.16, 0.9);
  c.strokeStyle = '#6b4a34'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x + 2, by - h * 0.5, x + 1, by - h * 0.82); c.stroke();
  c.strokeStyle = '#c99a6e'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x - 0.5, by); c.quadraticCurveTo(x + 1.5, by - h * 0.5, x + 0.5, by - h * 0.8); c.stroke();
  const cy = by - h * 0.86, w = h * 0.62;
  for (const [dx, dy, sx, sy, col] of [[0, 1.4, 1, 0.8, '#244b35'], [-w * 0.15, 0, 0.75, 0.62, '#2f5f40'], [w * 0.22, -0.4, 0.7, 0.58, '#2c5a3d'], [-w * 0.05, -1.6, 0.55, 0.45, '#4a8a54']]) { ell(c, x + dx, cy + dy, w * sx, h * 0.16 * sy + 1.4); c.fillStyle = col; c.fill(); }
  ell(c, x - w * 0.3, cy - 1.8, w * 0.35, 1.3); c.fillStyle = 'rgba(205,238,150,.6)'; c.fill();
  ell(c, x + w * 0.3, cy + 1.6, w * 0.45, 1.2); c.fillStyle = 'rgba(8,24,18,.4)'; c.fill();
}
// cyprès : fuseau sombre, face au soleil plus claire
function cypress(c, x, by, h) {
  longShadow(c, x - 2, by + 0.5, 4, h, 0.18, 0.7);
  c.beginPath(); c.moveTo(x, by - h); c.bezierCurveTo(x + h * 0.16, by - h * 0.7, x + h * 0.14, by - h * 0.15, x + 1, by); c.lineTo(x - 1, by); c.bezierCurveTo(x - h * 0.14, by - h * 0.15, x - h * 0.16, by - h * 0.7, x, by - h); c.fillStyle = '#21402e'; c.fill();
  c.beginPath(); c.moveTo(x, by - h); c.bezierCurveTo(x - h * 0.16, by - h * 0.7, x - h * 0.14, by - h * 0.15, x - 1, by); c.lineTo(x - 0.2, by); c.bezierCurveTo(x - h * 0.05, by - h * 0.3, x - h * 0.06, by - h * 0.7, x, by - h); c.fillStyle = '#4a7a4e'; c.fill();
}
// massif arbustif (boules de feuillage modelées, fleurs en option)
function shrub(c, x, by, r, col, fl, R) {
  ell(c, x + r * 0.9, by + 0.3, r * 1.6, r * 0.28); c.fillStyle = SHC + '.24)'; c.fill();
  const dk = shade(col, -0.32), lt = shade(col, 0.3), n = 5;
  c.beginPath(); c.moveTo(x - r * 1.3, by); for (let k = 0; k <= n; k++) { const u = k / n, px = x - r * 1.3 + u * r * 2.6, py = by - r * (0.55 + 0.5 * Math.sin(u * PI)) - (k % 2) * r * 0.18; c.quadraticCurveTo(px - r * 0.3, py - r * 0.35, px, py); } c.lineTo(x + r * 1.3, by); c.closePath();
  c.fillStyle = vgrad(c, by - r * 1.3, by, [col, dk]); c.fill();
  for (let k = 0; k < 9; k++) { const px = x - r * 1.0 + R() * r * 1.6, py = by - r * 0.4 - R() * r * 0.75; ell(c, px, py, r * 0.32, r * 0.2); c.fillStyle = px < x ? lt : col; c.fill(); }
  ell(c, x - r * 0.5, by - r * 0.95, r * 0.45, r * 0.16); c.fillStyle = hexA(lt, 0.8); c.fill();
  for (let k = 0; k < 14; k++) { const px = x - r * 1.1 + R() * r * 2.2, py = by - r * 0.15 - R() * r * 0.95; c.fillStyle = px < x - r * 0.2 && py < by - r * 0.5 ? 'rgba(255,240,200,.35)' : 'rgba(10,26,16,.28)'; c.fillRect(px, py, 0.7, 0.7); } // feuilles
  if (fl) for (let k = 0; k < 8; k++) { c.fillStyle = k % 3 ? fl : shade(fl, 0.35); circ(c, x + (R() - 0.5) * r * 2, by - r * 0.3 - R() * r * 0.8, 0.7); c.fill(); }
}
function backVeg(c, th, P, R, x0, x1) {
  const gy = GY - 0.5, w = x1 - x0, n = Math.max(1, Math.round(w / 16)), xs = []; for (let k = 0; k < n; k++) xs.push(x0 + (k + 0.5) * w / n + (R() - 0.5) * 5);
  for (let k = 0; k < xs.length; k++) { const x = xs[k], v = (k + (R() * 2 | 0)) % 3;
    if (th === 'sea') { if (v === 0) stonePine(c, x, gy, 22 + R() * 6, R); else if (v === 1) { cypress(c, x - 2, gy, 18 + R() * 5); cypress(c, x + 3, gy, 13 + R() * 4); } else shrub(c, x, gy, 4.4, '#4f8a45', '#e2458f', R); }
    else if (th === 'mount') { if (v === 2) shrub(c, x, gy, 3.6, '#5e8f3e', null, R); else { pine(c, x - 3, gy, 16 + R() * 9, mix(P.grass, '#1f4f33', 0.55), false); pine(c, x + 4, gy, 11 + R() * 6, mix(P.grass, '#1f4f33', 0.5), false); } }
    else if (th === 'city') { if (v === 0) palm(c, x, gy, 24 + R() * 6, (R() - 0.5) * 8); else shrub(c, x, gy, 3.8, '#6f8f3c', v === 1 ? '#f08ab0' : '#f6f0e6', R); }
    else if (th === 'south') { if (v === 0) pine(c, x, gy, 15 + R() * 5, '#3f5f3a', false); else shrub(c, x, gy, 3.8 + R() * 2, ['#7a6a34', '#8a4a2c', '#5f7036'][k % 3], null, R); }
    else if (th === 'peak') shrub(c, x, gy, 3 + R() * 1.5, '#6a7440', null, R);
    else if (th === 'ice') { if (v === 0) shrub(c, x, gy, 3.4, '#5e7a4a', '#c86aa0', R); else rock(c, [x - 5, gy, x - 2, gy - 7 - R() * 4, x + 3, gy - 6, x + 6, gy], P.rock); }
    else if (th === 'japan') { if (v === 0) shrub(c, x, gy, 4.6, '#e8a8bc', '#f6d4e0', R); else if (v === 1) pine(c, x, gy, 15 + R() * 6, '#2f5f42', false); else shrub(c, x, gy, 3.8, '#4f8a4a', null, R); }
    else if (th === 'canyon' || th === 'aus') { if (v === 0) shrub(c, x, gy, 3.2, '#8a9645', null, R); else rock(c, [x - 6, gy, x - 3, gy - 9 - R() * 5, x + 4, gy - 7, x + 7, gy], P.rock); }
    else if (th === 'safari') { if (v === 0) { c.strokeStyle = '#6b4a2c'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, gy); c.lineTo(x + 1, gy - 12); c.moveTo(x + 1, gy - 12); c.lineTo(x - 5, gy - 17); c.moveTo(x + 1, gy - 12); c.lineTo(x + 7, gy - 16); c.stroke(); ell(c, x + 1, gy - 18, 11, 2.6); c.fillStyle = '#6f8a3c'; c.fill(); } else shrub(c, x, gy, 3.6, '#8a9645', null, R); }
    else if (th === 'carib') { if (v === 0) palm(c, x, gy, 23 + R() * 6, (R() - 0.5) * 8); else shrub(c, x, gy, 3.8, '#4f9a4a', '#e45c7c', R); }
  }
  if (th === 'peak' && w > 40) { // guirlande de drapeaux de prières
    const fx0 = x0 + 4, fx1 = x1 - 4; c.strokeStyle = 'rgba(60,50,40,.7)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(fx0, gy - 16); c.quadraticCurveTo((fx0 + fx1) / 2, gy - 8, fx1, gy - 14); c.stroke();
    const fc = ['#2f6fd0', '#ffffff', '#d1293d', '#2fa05a', '#f2c230'], nf = Math.floor((fx1 - fx0) / 6); for (let k = 0; k < nf; k++) { const u = (k + 0.5) / nf, px = fx0 + u * (fx1 - fx0), py = gy - 16 + u * 2 + Math.sin(u * PI) * 4; c.fillStyle = fc[k % 5]; c.fillRect(px - 1.3, py, 2.6, 3.2); }
    c.fillStyle = '#5a4a3a'; c.fillRect(fx0 - 0.5, gy - 16, 1, 16); c.fillRect(fx1 - 0.5, gy - 14, 1, 14); }
}
// côte lointaine : chaîne voilée, colline plus proche avec village, pied fondu dans la brume ; side : 1 = à gauche, -1 = à droite
function coastFar(c, W, hz, P, R, side, sc, north, xa) {
  sc = sc || 1; xa = xa || -10; const span = (W - xa) * (0.45 + R() * 0.2), x0 = side > 0 ? xa : W - span, x1 = x0 + span + 10, hzC = P.sky[2];
  const prof = (amp, f, ph, taper) => { const pts = []; for (let x = x0; x <= x1; x += 3) { const u = (x - x0) / (x1 - x0), e = side > 0 ? Math.pow(1 - u, taper) : Math.pow(u, taper); pts.push(x, hz - amp * sc * e * (0.72 + 0.18 * Math.sin(x * f + ph) + 0.1 * Math.sin(x * f * 3.1 + ph * 2))); } return pts; };
  const fillP = (pts, col) => { c.beginPath(); c.moveTo(x0, hz + 1); for (let k = 0; k < pts.length; k += 2) c.lineTo(pts[k], pts[k + 1]); c.lineTo(x1, hz + 1); c.closePath(); c.fillStyle = col; c.fill(); };
  const far = prof(22 + R() * 8, 0.035, R() * 6, 0.7); fillP(far, mix(P.far2, hzC, 0.12));
  c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); for (let k = 0; k < far.length; k += 2) { if (k) c.lineTo(far[k] - 0.6, far[k + 1] + 0.6); else c.moveTo(far[k], far[k + 1]); } c.lineTo(far[far.length - 2], hz); c.lineTo(far[0], hz); c.closePath();
  const near = prof(11 + R() * 5, 0.06, R() * 6, 1.2); fillP(near, mix(north ? P.far : mix(P.far, '#3f6a58', 0.35), hzC, 0.12));
  // flanc éclairé (soleil à gauche) : arêtes claires sur la colline proche
  c.strokeStyle = 'rgba(255,236,200,.35)'; c.lineWidth = 0.7 * sc; c.beginPath(); for (let k = 0; k < near.length; k += 2) { if (k) c.lineTo(near[k], near[k + 1] + 0.4); else c.moveTo(near[k], near[k + 1] + 0.4); } c.stroke();
  if (!north) { // village : maisons blanches, toits de tuile, cyprès
    for (let k = 0; k < 16 * sc; k++) { const j = (R() * (near.length / 2 - 2) | 0) * 2, x = near[j], top = near[j + 1], y = top + 1.5 + R() * Math.max(1, hz - top - 3); if (y > hz - 1) continue;
      const w = (1.6 + R() * 1.6) * sc, h = (1.2 + R() * 1) * sc; c.fillStyle = R() < 0.8 ? '#f4efe4' : '#f0d9a8'; c.fillRect(x, y - h, w, h);
      if (VL) { const m = c.getTransform(); VL.push((m.a * (x + w / 2) + m.e) / DPR, (m.d * (y - h / 2) + m.f) / DPR); } c.fillStyle = '#c86a45'; c.fillRect(x - 0.2, y - h - 0.6 * sc, w + 0.4, 0.7 * sc); c.fillStyle = 'rgba(40,40,70,.25)'; c.fillRect(x + w * 0.6, y - h, w * 0.4, h); }
    for (let k = 0; k < 7 * sc; k++) { const j = (R() * (near.length / 2 - 2) | 0) * 2, x = near[j], y = near[j + 1] + 2 + R() * 3; if (y > hz - 1) continue; c.fillStyle = '#2c4a3a'; ell(c, x, y - 1.6 * sc, 0.8 * sc, 2 * sc); c.fill(); }
  } else { c.fillStyle = '#eef2f5'; const j = (near.length / 4 | 0) * 2; c.fillRect(near[j] - 1, near[j + 1] - 9 * sc, 2 * sc, 9 * sc); c.fillStyle = '#d0453a'; c.fillRect(near[j] - 1, near[j + 1] - 6 * sc, 2 * sc, 1.4 * sc); c.fillStyle = '#ffe9a8'; c.fillRect(near[j] - 1, near[j + 1] - 10.4 * sc, 2 * sc, 1.4 * sc); }
  c.fillStyle = vgrad(c, hz - 6 * sc, hz + 1, [hexA(hzC, 0), hexA(mix(hzC, '#ffffff', 0.3), 0.55)]); c.fillRect(x0, hz - 6 * sc, x1 - x0, 7 * sc);
}
let VL = null; // collecteur des fenêtres des villages lointains (coordonnées CSS du calque), allumées la nuit
// voiliers et vedette au large (cuits avec la mer de la ligne)
function seaBoats(c, x0, x1, hz, R) {
  for (let k = 0; k < 2; k++) {
    const x = x0 + R() * (x1 - x0), y = hz + 3 + R() * 6, s = 0.55 + (y - hz) * 0.05;
    if (R() < 0.65) { ell(c, x + 1, y + 1.2 * s, 7 * s, 1 * s); c.fillStyle = 'rgba(255,255,255,.45)'; c.fill();
      poly(c, [x - 6 * s, y - 0.5 * s, x + 6 * s, y - 0.5 * s, x + 4.4 * s, y + 1.4 * s, x - 4.6 * s, y + 1.4 * s]); c.fillStyle = '#fbfbf8'; c.fill(); c.fillStyle = '#1d2433'; c.fillRect(x - 5 * s, y + 0.5 * s, 9.6 * s, 0.6 * s);
      poly(c, [x + 0.4 * s, y - 1 * s, x + 0.4 * s, y - 13 * s, x + 6 * s, y - 1 * s]); c.fillStyle = '#ffffff'; c.fill(); poly(c, [x - 0.4 * s, y - 1 * s, x - 0.4 * s, y - 10 * s, x - 4.6 * s, y - 1 * s]); c.fillStyle = '#e6edf2'; c.fill();
      poly(c, [x + 0.4 * s, y - 1 * s, x + 0.4 * s, y - 13 * s, x + 2.2 * s, y - 5 * s]); c.fillStyle = 'rgba(255,214,160,.6)'; c.fill(); }
    else { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x - 4 * s, y + 0.6); c.lineTo(x - 22 * s, y + 2.6 * s); c.moveTo(x - 4 * s, y + 0.2); c.lineTo(x - 20 * s, y - 0.8 * s); c.stroke();
      poly(c, [x - 5 * s, y - 1 * s, x + 6 * s, y - 1 * s, x + 4 * s, y + 1.2 * s, x - 5 * s, y + 1.2 * s]); c.fillStyle = '#ffffff'; c.fill(); c.fillStyle = '#1f5fb8'; c.fillRect(x - 2 * s, y - 2.6 * s, 4 * s, 1.8 * s); }
  }
}
// bordure de trottoir en granit : arête éclairée, face d'ombre, joints
function curb(c, x0, y, x1, lit) { c.fillStyle = '#8f8a82'; c.fillRect(x0, y, x1 - x0, 2.2); c.fillStyle = lit || '#e9e4da'; c.fillRect(x0, y, x1 - x0, 0.9); c.fillStyle = 'rgba(10,10,16,.3)'; c.fillRect(x0, y + 2.2, x1 - x0, 1); c.fillStyle = 'rgba(40,36,30,.35)'; for (let x = x0 + 9; x < x1; x += 11) c.fillRect(x, y, 0.5, 2.2); }
/* ===================== décor : briques ===================== */
function lgrad(c, x0, y0, x1, y1, a, b) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
/* ===================== v6 DA : lumière « golden hour » (soleil bas à gauche, ombres longues vers la droite) ===================== */
const INK = '#1d2433', IVORY = '#f6efe3', CREAM = '#efe4d0', CORAL = '#ee7b5b', HONEY = '#e9b949', SAGE = '#8fae8b', PINEG = '#3f6b55', CONC = '#cfc6b8', ASPH = '#4a4f57';
const SHC = 'rgba(46,30,58,'; // teinte des ombres (violine chaud, jamais noir)
// ombre portée longue au sol : la base (x..x+w) projetée vers la droite d'une longueur h·k, fondue au bout
function longShadow(c, x, gy, w, h, a, k) {
  const L = h * (k || 0.9), sk = Math.min(5, h * 0.08); a = a == null ? 0.26 : a;
  c.fillStyle = lgrad(c, x + w * 0.5, gy, x + w + L, gy + sk, SHC + a + ')', SHC + '0)');
  c.beginPath(); c.moveTo(x, gy); c.lineTo(x + w, gy - 0.5); c.lineTo(x + w + L, gy + sk - 1.5); c.lineTo(x + L * 0.55, gy + sk + 1.5); c.closePath(); c.fill();
}
// occlusion ambiante au pied d'un volume
function aoFoot(c, x, gy, w, a) { sv(c); c.translate(x + w / 2, gy); c.scale(1, 0.22); c.fillStyle = rg(c, 0, 0, w * 0.62, [SHC + (a || 0.34) + ')', SHC + '0)']); c.fillRect(-w * 0.7, -w * 0.7, w * 1.4, w * 1.4); rs(c); }
// lumière rasante chaude posée sur un volume déjà peint (source-atop) : côté soleil doré, côté opposé bleuté
function sunWash(c, x, y, w, h, a) {
  sv(c); c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, 'rgba(255,196,120,' + (a || 0.22) + ')'); g.addColorStop(0.5, 'rgba(255,214,160,0)'); g.addColorStop(1, 'rgba(70,56,110,' + ((a || 0.22) * 0.8) + ')');
  c.fillStyle = g; c.fillRect(x, y, w, h); rs(c);
}
// nuage : cumulus net (silhouette pleine, bourgeons éclairés par le soleil bas à gauche, base plate ombrée bleutée, liseré doré)
function goldCloud(c, x, y, s, R, a, haze, warm) {
  const n = 7 + ((R() * 3) | 0), P = [];
  for (let k = 0; k < n; k++) { const u = k / (n - 1) - 0.5, r = (6.5 + R() * 6.5) * s * (1.05 - Math.abs(u) * 0.9); P.push([x + u * 52 * s + (R() - 0.5) * 5 * s, y - (1 - Math.abs(u) * 1.5) * 8 * s * (0.5 + R() * 0.7), Math.max(3 * s, r)]); }
  for (let k = 0; k < 3; k++) { const q = P[1 + ((R() * (n - 2)) | 0)]; P.push([q[0] + (R() - 0.3) * 8 * s, q[1] - q[2] * 0.55, q[2] * 0.62]); } // bourgeons supérieurs
  const hz = haze || '#a9c6e2', sh = mix('#aebfd6', hz, 0.32), mid = mix('#f2f6fa', hz, 0.1), lit = warm || '#fff8ec', by = y + 3.2 * s;
  const sil = () => { c.beginPath(); for (const p of P) { c.moveTo(p[0] + p[2], Math.min(p[1], by)); c.arc(p[0], Math.min(p[1], by), p[2], 0, TAU); } c.moveTo(x + 32 * s, by); c.ellipse(x + 1 * s, by - 1 * s, 31 * s, 4.4 * s, 0, 0, TAU); };
  sv(c); c.globalAlpha = a == null ? 1 : a;
  sil(); c.fillStyle = mid; c.fill();
  sv(c); sil(); c.clip();
  c.fillStyle = vgrad(c, y - 14 * s, by + 3 * s, [hexA(sh, 0), hexA(sh, 0.15), hexA(sh, 0.95)]); c.fillRect(x - 60 * s, y - 30 * s, 120 * s, 40 * s); // ventre ombré
  for (const p of P) { const g = c.createRadialGradient(p[0] - p[2] * 0.4, p[1] - p[2] * 0.48, p[2] * 0.05, p[0] - p[2] * 0.15, p[1] - p[2] * 0.15, p[2] * 0.95);
    g.addColorStop(0, lit); g.addColorStop(0.55, hexA(lit, 0.75)); g.addColorStop(1, hexA(lit, 0)); c.fillStyle = g; circ(c, p[0], p[1], p[2]); c.fill(); }
  c.fillStyle = hexA(sh, 0.55); for (const p of P) if (p[0] > x + 6 * s) { ell(c, p[0] + p[2] * 0.55, p[1] + p[2] * 0.25, p[2] * 0.5, p[2] * 0.7); c.fill(); } // flanc à l'ombre
  rs(c);
  c.strokeStyle = 'rgba(255,232,190,.6)'; c.lineWidth = Math.max(0.6, 0.9 * s); // liseré doré côté soleil
  for (const p of P) if (p[0] < x + 4 * s) { c.beginPath(); c.arc(p[0], p[1], p[2] - 0.4, PI * 1.05, PI * 1.55); c.stroke(); }
  rs(c);
}
// ciel peint : bleu poudré en haut, pêche puis lueur dorée à l'horizon
function skyFill(c, P, y0, y1, x0, w) {
  const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, P.sky[0]); g.addColorStop(0.45, P.sky[1]); g.addColorStop(0.8, P.sky[2]); g.addColorStop(1, P.sky[3] || P.sky[2]);
  c.fillStyle = g; c.fillRect(x0 || 0, y0, w, y1 - y0);
}
// bain de lumière d'un calque opaque déjà composé (cuit une fois) : soft-light doré à gauche, ombre fraîche à droite, AO en bas
function gradeOpaque(c, W, H) {
  sv(c); c.globalCompositeOperation = 'soft-light';
  const g = c.createLinearGradient(0, 0, W, H * 0.6); g.addColorStop(0, 'rgba(255,178,100,.3)'); g.addColorStop(0.5, 'rgba(255,230,196,.07)'); g.addColorStop(1, 'rgba(120,144,220,.13)');
  c.fillStyle = g; c.fillRect(0, 0, W, H); rs(c);
}
// hélisurface au standard : dalle béton, périmètre TLOF blanc, FATO pointillé, cercle de toucher jaune, H blanc, feux verts
function helipad(c, x, y, r, dark) {
  if (padRec) { padRec.x = x; padRec.y = y; padRec.r = r; }
  const ry = r * 0.32, lw = Math.max(0.9, r * 0.05);
  ell(c, x + r * 0.32, y + r * 0.2, r * 1.18, r * 0.4); c.fillStyle = SHC + '.26)'; c.fill();
  ell(c, x, y + r * 0.08, r, ry); c.fillStyle = '#6e665e'; c.fill();
  ell(c, x, y, r, ry); c.fillStyle = dark ? lgrad(c, x - r, y - ry, x + r, y + ry, '#6a6870', '#45474f') : lgrad(c, x - r, y - ry, x + r, y + ry, '#d9cfbf', '#a39889'); c.fill();
  sv(c); ell(c, x, y, r, ry); c.clip(); c.globalAlpha = 0.32; c.fillStyle = noisePat(c); c.fillRect(x - r, y - ry, 2 * r, 2 * ry);
  c.globalAlpha = 1; c.fillStyle = 'rgba(25,22,20,.13)'; ell(c, x + r * 0.06, y + ry * 0.1, r * 0.42, ry * 0.36); c.fill(); rs(c);
  if (r >= 14) { c.setLineDash([r * 0.16, r * 0.11]); ell(c, x, y, r * 0.97, ry * 0.95); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = lw * 0.7; c.stroke(); c.setLineDash([]); }
  ell(c, x, y, r * 0.87, ry * 0.86); c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = lw; c.stroke();
  ell(c, x, y, r * 0.6, ry * 0.6); c.strokeStyle = HONEY; c.lineWidth = Math.max(1.1, r * 0.075); c.stroke();
  const hw = r * 0.2, hh = ry * 0.42; c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.1, r * 0.07); c.lineCap = 'butt'; c.beginPath();
  c.moveTo(x - hw, y - hh); c.lineTo(x - hw, y + hh); c.moveTo(x + hw, y - hh); c.lineTo(x + hw, y + hh); c.moveTo(x - hw, y); c.lineTo(x + hw, y); c.stroke();
  if (r >= 14) for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.3; c.fillStyle = '#a6ffb0'; circ(c, x + Math.cos(a) * r * 0.99, y + Math.sin(a) * ry * 0.99, Math.max(0.75, r * 0.034)); c.fill(); }
  ell(c, x - r * 0.3, y - ry * 0.5, r * 0.45, ry * 0.18); c.fillStyle = 'rgba(255,236,200,.22)'; c.fill();
}
function deck(c, x, y, w, col, post) {
  c.fillStyle = post || '#6b5640';
  c.fillRect(x - w * 0.36 - 1.5, y + 2, 3, GY + 6 - y); c.fillRect(x + w * 0.36 - 1.5, y + 2, 3, GY + 6 - y);
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + w * 0.36 + 1.5, y + 3, 1.2, GY + 5 - y);
  rr(c, x - w / 2, y, w, 6, 2); c.fillStyle = col || '#c79f74'; c.fill();
  c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x - w / 2 + 1, y + 4, w - 2, 2);
  c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x - w / 2 + 2, y + 0.5, w - 4, 1.4);
  helipad(c, x, y, w * 0.4);
}
function palm(c, x, by, h, lean) {
  longShadow(c, x - 1.5, by + 0.5, 3, h, 0.2, 1.1); ell(c, x + h * 0.95, by + 3, 9, 2.4); c.fillStyle = SHC + '.12)'; c.fill();
  const tx = x + lean, ty = by - h;
  c.strokeStyle = '#7a5236'; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x + lean * 0.2, by - h * 0.6, tx, ty); c.stroke();
  c.strokeStyle = '#d3a26a'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x - 0.9, by); c.quadraticCurveTo(x + lean * 0.2 - 0.9, by - h * 0.6, tx - 0.9, ty); c.stroke();
  c.strokeStyle = 'rgba(60,36,20,.45)'; c.lineWidth = 0.5; c.beginPath(); for (let k = 1; k < 8; k++) { const u = k / 8, m = 1 - u, px = m * m * x + 2 * m * u * (x + lean * 0.2) + u * u * tx, py = m * m * by + 2 * m * u * (by - h * 0.6) + u * u * ty; c.moveTo(px - 1.5, py); c.lineTo(px + 1.5, py + 0.4); } c.stroke();
  for (let k = 0; k < 8; k++) {
    const a = -PI / 2 + (k - 3.5) * 0.5, sun = k < 4; sv(c); c.translate(tx, ty); c.rotate(a + PI / 2);
    c.fillStyle = sun ? '#68a860' : '#477a5c'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(4.6, -6.5, 1, -14); c.quadraticCurveTo(-3.4, -6.5, 0, 0); c.fill();
    c.strokeStyle = sun ? 'rgba(255,214,140,.55)' : 'rgba(20,40,30,.35)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(0, -0.5); c.quadraticCurveTo(1.4, -7, 1, -13.5); c.stroke(); rs(c);
  }
  c.fillStyle = '#6b3e1f'; circ(c, tx - 1, ty + 1.5, 1.7); c.fill(); circ(c, tx + 1.6, ty + 1.2, 1.5); c.fill();
}
function pine(c, x, by, h, col, snow) { // v7 : étages dentelés (bouts de branches retombants), flanc d'ombre, liseré doré, aiguilles
  longShadow(c, x - h * 0.2, by + 0.5, h * 0.4, h, 0.2, 0.9); aoFoot(c, x - h * 0.3, by + 0.3, h * 0.6, 0.3);
  c.fillStyle = '#5a3c26'; c.fillRect(x - 1, by - 3.4, 2, 3.4); c.fillStyle = 'rgba(255,210,160,.35)'; c.fillRect(x - 1, by - 3.4, 0.6, 3.4);
  col = col ? mix(col, PINEG, 0.35) : PINEG; const dk = mix(shade(col, -0.34), '#3a3460', 0.25), lt = mix(shade(col, 0.22), '#ffd9a0', 0.18);
  for (let k = 0; k < 4; k++) {
    const yy = by - 2.6 - k * h * 0.22, w = h * (0.44 - k * 0.085), th = h * 0.36, n = 4 + (w > 5 ? 2 : 0);
    const tier = () => { c.beginPath(); c.moveTo(x, yy - th); for (let q = 0; q <= n; q++) { const u = q / n, px = x - w + u * 2 * w, sag = (q % 2 ? 0.9 : -0.2) * (1 + w * 0.06); c.lineTo(px, yy + sag); } c.closePath(); };
    tier(); c.fillStyle = col; c.fill();
    sv(c); tier(); c.clip();
    poly(c, [x + 0.3, yy - th, x + w + 1, yy + 2, x + 0.3, yy + 2]); c.fillStyle = dk; c.fill();
    poly(c, [x - w - 1, yy + 2, x - w * 0.5, yy + 2, x - 0.4, yy - th]); c.fillStyle = hexA(lt, 0.55); c.fill();
    c.fillStyle = 'rgba(14,26,22,.32)'; c.fillRect(x - w, yy - 1.2, 2 * w, 3); // ombre sous l'étage supérieur
    c.strokeStyle = 'rgba(10,24,18,.25)'; c.lineWidth = 0.35; c.beginPath(); for (let q = 0; q < 5; q++) { const px = x - w * 0.8 + q * w * 0.4; c.moveTo(px, yy - 0.5); c.lineTo(x + (px - x) * 0.4, yy - th * 0.6); } c.stroke();
    rs(c);
    if (snow) { c.beginPath(); c.moveTo(x, yy - th); c.lineTo(x - w * 0.5, yy - th * 0.45); c.quadraticCurveTo(x - w * 0.1, yy - th * 0.3, x + w * 0.25, yy - th * 0.42); c.closePath(); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill();
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x - w * 0.85, yy - 0.6, w * 0.5, 0.9); }
  }
}
function house(c, x, by, w, h, wall, roof) {
  longShadow(c, x - w / 2, by, w, h, 0.22, 0.8); aoFoot(c, x - w / 2, by, w, 0.25);
  c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x + w / 2, by - h + 3, 2.5, h - 3);
  c.fillStyle = wall; c.fillRect(x - w / 2, by - h, w, h);
  c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(x + w * 0.15, by - h, w * 0.35, h);
  c.fillStyle = roof; poly(c, [x - w / 2 - 2, by - h, x + w / 2 + 2, by - h, x, by - h - w * 0.45]); c.fill();
  c.fillStyle = 'rgba(255,255,255,.22)'; poly(c, [x - w / 2 - 2, by - h, x, by - h, x, by - h - w * 0.45]); c.fill();
  c.fillStyle = '#ffe9a8'; c.fillRect(x - w * 0.25, by - h * 0.65, w * 0.18, h * 0.25); c.fillStyle = 'rgba(40,60,80,.55)'; c.fillRect(x + w * 0.08, by - h * 0.65, w * 0.18, h * 0.25);
  sunWash(c, x - w / 2 - 2, by - h - w * 0.45, w + 4, h + w * 0.45, 0.24);
}
// massif : silhouette déchiquetée (déterministe), versant à l'ombre, neige qui suit les arêtes
function mountain(c, x0, x1, sx, sy, base, col, snow) {
  const R = rng(((sx * 7.3 + sy * 13.1 + x0) | 0) + 99), h = base - sy, pts = [x0, base];
  const nL = 5; for (let k = 1; k < nL; k++) { const t = k / nL; pts.push(x0 + (sx - x0) * t + (R() - 0.5) * 6, base - h * (t + (R() - 0.5) * 0.14 * (1 - t))); }
  pts.push(sx, sy);
  const nR = 5; for (let k = 1; k < nR; k++) { const t = k / nR; pts.push(sx + (x1 - sx) * t + (R() - 0.5) * 6, sy + h * (t + (R() - 0.5) * 0.14 * (1 - t))); }
  pts.push(x1, base);
  const outline = () => poly(c, pts);
  outline(); c.fillStyle = lgrad(c, 0, sy, 0, base, shade(col, 0.1), shade(col, -0.05)); c.fill();
  sv(c); outline(); c.clip();
  if (snow) { // neige : limite basse en dents de scie, plus basse dans les couloirs
    const lim = sy + h * (0.34 + R() * 0.1); c.beginPath(); c.moveTo(x0 - 4, sy - 4); c.lineTo(x1 + 4, sy - 4);
    for (let x = x1 + 4; x >= x0 - 4; x -= 5) c.lineTo(x, lim + (R() - 0.3) * h * 0.14 + Math.abs(x - sx) * 0.08);
    c.closePath(); c.fillStyle = lgrad(c, 0, sy, 0, lim + h * 0.1, '#fdfeff', '#e4edf7'); c.fill();
  }
  // versant à l'ombre (soleil en haut à gauche) : à droite d'une arête qui descend du sommet
  c.beginPath(); c.moveTo(sx, sy); let ax = sx, ay = sy;
  for (let k = 1; k <= 4; k++) { ax = sx + (x1 - sx) * 0.07 * k + (R() - 0.5) * 4; ay = sy + h * k / 4; c.lineTo(ax, ay); }
  c.lineTo(x1 + 4, base + 2); c.lineTo(x1 + 4, sy - 2); c.closePath(); c.fillStyle = 'rgba(34,48,92,.18)'; c.fill();
  // arêtes secondaires éclairées
  c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 0.8; c.beginPath();
  for (let k = 0; k < 2; k++) { const t = 0.35 + k * 0.3, px0 = sx + (x0 - sx) * t, py0 = sy + h * t; c.moveTo(px0, py0); c.lineTo(px0 + (sx - px0) * 0.15 + 6, base); }
  c.stroke();
  rs(c);
  sv(c); outline(); c.clip(); c.fillStyle = lgrad(c, x0, sy, x1, base, 'rgba(255,220,170,.14)', 'rgba(60,80,140,.1)'); c.fillRect(Math.min(x0,x1), sy, Math.abs(x1-x0), base-sy); rs(c);
  texture(c, 0.12, outline, Math.min(x0, x1), sy, Math.abs(x1 - x0), base - sy);
}
function waterPatch(c, x0, W, P) {
  c.beginPath(); c.moveTo(W, GY - 1); c.lineTo(x0 + 18, GY - 1); c.bezierCurveTo(x0 - 6, GY + 8, x0 - 18, RH - 20, x0 - 30, RH); c.lineTo(W, RH); c.closePath();
  c.fillStyle = vgrad(c, GY, RH, [P.water[0], P.water[1]]); c.fill();
  sv(c); c.clip(); waterDetail(c, x0 - 40, W, GY, RH, rng(x0 | 0), null); rs(c);
  c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0 + 18, GY - 1); c.bezierCurveTo(x0 - 6, GY + 8, x0 - 18, RH - 20, x0 - 30, RH); c.stroke();
}
function rock(c, pts, col) { poly(c, pts); c.fillStyle = col; c.fill(); if (col[0] === '#') texture(c, 0.22, () => poly(c, pts), -60, -60, 700, 300); }

/* ===================== destinations (dessin\u00e9es dans le cache de la ligne) =====================
   x = destX ; l'h\u00e9lisurface de destination est en (x, LY). Retourne d'\u00e9ventuelles animations vivantes. */
const LM = {
  beach(c, x, P, R, W, A) {
    ell(c, x + 6, GY + 5, 52, 13); c.fillStyle = P.sand; c.fill();
    ell(c, x + 6, GY + 1, 46, 9); c.fillStyle = shade(P.sand, 0.25); c.fill();
    c.strokeStyle = '#7b5b3a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 32, GY + 2); c.lineTo(x + 30, GY - 22); c.stroke();
    c.fillStyle = '#ef4f4f'; c.beginPath(); c.moveTo(x + 14, GY - 18); c.quadraticCurveTo(x + 30, GY - 34, x + 46, GY - 22); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x + 24, GY - 23); c.quadraticCurveTo(x + 30, GY - 30, x + 35, GY - 22); c.closePath(); c.fill();
    palm(c, x - 30, GY + 2, 30, -6);
    deck(c, x - 2, LY, 32, '#d8b07e');
  },
  island(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 52, GY + 8); c.bezierCurveTo(x - 30, LY - 4, x + 28, LY - 6, x + 50, GY + 8); c.closePath(); c.fillStyle = P.sand; c.fill();
    c.beginPath(); c.moveTo(x - 42, GY + 2); c.bezierCurveTo(x - 24, LY - 2, x + 24, LY - 4, x + 42, GY + 2); c.closePath(); c.fillStyle = P.grass; c.fill();
    palm(c, x + 26, LY + 8, 24, 6); palm(c, x - 28, GY, 20, -5); deck(c, x - 3, LY, 28, '#d8b07e', '#8a6b48');
  },
  casino(c, x, P, R, W, A) {
    c.fillStyle = '#f6e9cc'; c.fillRect(x + 4, 24, 42, GY - 24);
    c.fillStyle = '#e0cfa7'; c.fillRect(x + 4, 24, 42, 4);
    c.fillStyle = '#5aa58c'; c.beginPath(); c.arc(x + 25, 24, 13, PI, 0); c.fill(); c.fillStyle = '#f2c14e'; c.fillRect(x + 24, 6, 2, 6);
    c.fillStyle = '#c9a86a'; for (let k = 0; k < 5; k++) c.fillRect(x + 8 + k * 8, 34, 3, 34);
    c.fillStyle = '#82c8e6'; for (let k = 0; k < 4; k++) c.fillRect(x + 12 + k * 8, 36, 3, 10);
    rock(c, [x - 40, GY + 8, x - 30, GY - 4, x + 50, GY - 4, x + 52, GY + 8], '#d8c9a3');
    palm(c, x - 30, GY - 2, 22, -4); deck(c, x - 8, LY, 30, '#efe2c4', '#a8977a');
  },
  yacht(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 30, LY + 4); c.lineTo(x + 46, LY + 4); c.lineTo(x + 36, GY + 4); c.lineTo(x - 24, GY + 4); c.closePath(); c.fillStyle = '#fbfcfd'; c.fill();
    c.fillStyle = '#1f3b5c'; c.fillRect(x - 27, GY - 1, 60, 3);
    c.fillStyle = '#ffffff'; rr(c, x + 12, LY - 12, 28, 16, 4); c.fill();
    c.fillStyle = '#2c4a6b'; c.fillRect(x + 15, LY - 8, 22, 4);
    c.fillStyle = '#e7eef4'; rr(c, x + 18, LY - 20, 16, 9, 3); c.fill();
    c.strokeStyle = '#90a0ae'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 26, LY - 20); c.lineTo(x + 26, LY - 32); c.stroke();
    helipad(c, x - 4, LY + 3, 13);
    A.push(1, x + 6, GY + 6, 46);
  },
  cruise(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 42, LY + 4); c.lineTo(W + 4, LY + 4); c.lineTo(W + 4, GY + 6); c.lineTo(x - 34, GY + 6); c.closePath(); c.fillStyle = '#1f3b5c'; c.fill();
    c.fillStyle = '#fff'; c.fillRect(x - 38, LY + 4, W - x + 42, 5);
    c.fillStyle = '#fbfcfd'; c.fillRect(x + 6, LY - 22, 46, 26); c.fillRect(x + 12, LY - 32, 36, 10);
    c.fillStyle = '#4f87b8'; for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) c.fillRect(x + 9 + k * 6, LY - 19 + r * 7, 3, 3);
    c.fillStyle = '#ef4f4f'; c.fillRect(x + 30, LY - 46, 10, 14); c.fillStyle = '#1f2a33'; c.fillRect(x + 30, LY - 46, 10, 3);
    helipad(c, x - 16, LY + 3, 14);
    A.push(1, x + 6, GY + 8, 50);
  },
  gorge(c, x, P, R, W, A) {
    rock(c, [x + 18, GY + 10, x + 22, 34, x + 34, 18, x + 50, 14, W + 2, 20, W + 2, GY + 10], '#b8754a');
    rock(c, [x + 22, GY + 10, x + 26, 40, x + 36, 30, x + 36, GY + 10], 'rgba(0,0,0,.14)');
    rock(c, [x - 40, GY + 10, x - 32, LY + 6, x - 18, LY + 1, x + 16, LY + 1, x + 20, GY + 10], P.rock);
    rock(c, [x - 40, GY + 10, x - 32, LY + 6, x - 22, LY + 8, x - 26, GY + 10], 'rgba(0,0,0,.12)');
    pine(c, x + 44, 16, 12, '#3c8a52'); pine(c, x - 28, LY + 4, 10, '#3c8a52');
    helipad(c, x - 1, LY, 13);
  },
  cliff(c, x, P, R, W, A) {
    rock(c, [x - 44, GY + 8, x - 34, LY + 2, x + 8, LY, x + 18, 30, x + 40, 22, W + 2, 26, W + 2, GY + 8], '#ece6d8');
    c.strokeStyle = 'rgba(120,110,95,.35)'; c.lineWidth = 1; c.beginPath();
    for (let k = 0; k < 5; k++) { c.moveTo(x + 14 + k * 9, 34 + k * 2); c.lineTo(x + 10 + k * 9, GY + 4); } c.stroke();
    pine(c, x + 30, 26, 12, '#4a8f4f'); pine(c, x + 44, 24, 10, '#4a8f4f');
    helipad(c, x - 10, LY + 1, 13);
  },
  lighthouse(c, x, P, R, W, A) {
    rock(c, [x - 36, GY + 8, x - 28, LY + 4, x - 4, LY, x + 36, LY - 4, x + 48, GY + 8], P.rock);
    rock(c, [x + 10, GY + 8, x + 36, LY - 4, x + 48, GY + 8], 'rgba(0,0,0,.12)');
    poly(c, [x + 19, LY - 2, x + 33, LY - 2, x + 30, 12, x + 22, 12]); c.fillStyle = '#fff'; c.fill();
    c.fillStyle = '#ef4f4f'; poly(c, [x + 20, LY - 14, x + 32, LY - 14, x + 31.4, LY - 24, x + 20.6, LY - 24]); c.fill();
    poly(c, [x + 21, 32, x + 31, 32, x + 30.4, 22, x + 21.6, 22]); c.fill();
    c.fillStyle = '#2b3a46'; c.fillRect(x + 20, 4, 12, 8); c.fillStyle = '#ffe066'; c.fillRect(x + 22, 6, 8, 5);
    c.fillStyle = '#2b3a46'; poly(c, [x + 19, 4, x + 33, 4, x + 26, -2]); c.fill();
    helipad(c, x - 8, LY, 13);
    A.push(3, x + 26, 8, 0);
  },
  peak(c, x, P, R, W, A) {
    mountain(c, x - 70, W + 30, x + 18, 6, GY + 4, mix(P.rock, '#ffffff', 0.15), true);
    rock(c, [x - 20, GY + 4, x - 16, LY + 2, x + 18, LY + 2, x + 24, GY + 4], shade(P.rock, -0.1));
    deck(c, x + 1, LY - 2, 30, '#b9b2a6', '#6f6559');
  },
  horn(c, x, P, R, W, A) {
    mountain(c, x - 40, W + 20, x + 26, 0, GY + 4, mix(P.rock, '#5d5a66', 0.2), true);
    mountain(c, x - 80, x + 10, x - 40, 30, GY + 4, mix(P.far, '#ffffff', 0.1), true);
    deck(c, x, LY - 2, 30, '#b9b2a6', '#6f6559');
  },
  spires(c, x, P, R, W, A) {
    const col = mix(P.rock, '#a07a5a', 0.35);
    const tips = [[-22, 26], [0, 8], [14, 2], [30, 14], [44, 22]];
    for (let k = 0; k < tips.length; k++) {
      const tx = x + tips[k][0], ty = tips[k][1];
      poly(c, [tx - 11, GY + 4, tx - 3, ty + 6, tx, ty, tx + 3, ty + 6, tx + 11, GY + 4]); c.fillStyle = k % 2 ? shade(col, -0.12) : col; c.fill();
      c.fillStyle = '#fbfdff'; poly(c, [tx - 2, ty + 5, tx, ty, tx + 2, ty + 5, tx, ty + 9]); c.fill();
    }
    deck(c, x - 2, LY, 30, '#b9b2a6', '#6f6559');
  },
  chalet(c, x, P, R, W, A) {
    ell(c, x + 10, GY + 4, 58, 10); c.fillStyle = '#f4f8fb'; c.fill();
    pine(c, x + 50, GY + 2, 26, '#2f6e45', true); pine(c, x - 36, GY + 2, 22, '#2f6e45', true);
    c.fillStyle = '#9a6136'; c.fillRect(x + 12, 42, 30, GY - 42);
    c.fillStyle = '#7a4a28'; for (let k = 0; k < 5; k++) c.fillRect(x + 12, 45 + k * 6, 30, 1);
    c.fillStyle = '#5a3420'; poly(c, [x + 6, 44, x + 48, 44, x + 27, 26]); c.fill();
    c.fillStyle = '#fbfdff'; poly(c, [x + 10, 41, x + 44, 41, x + 27, 27]); c.fill();
    c.fillStyle = '#ffd166'; c.fillRect(x + 18, 52, 6, 6); c.fillRect(x + 30, 52, 6, 6);
    deck(c, x - 6, LY, 28, '#c79f74');
  },
  refuge(c, x, P, R, W, A) {
    mountain(c, x - 60, W + 30, x + 30, 4, GY + 4, mix(P.rock, '#ffffff', 0.25), true);
    c.fillStyle = '#b5523b'; c.fillRect(x + 14, 40, 18, 14); c.fillStyle = '#5a3420'; poly(c, [x + 11, 41, x + 35, 41, x + 23, 31]); c.fill();
    c.fillStyle = '#ffd166'; c.fillRect(x + 20, 45, 5, 5);
    deck(c, x - 4, LY, 30, '#b9b2a6', '#6f6559');
  },
  glacier(c, x, P, R, W, A) {
    poly(c, [x - 48, GY + 6, x - 38, LY + 4, x - 20, LY + 1, x + 14, LY, x + 22, 46, x + 36, 38, x + 48, 30, W + 4, 26, W + 4, GY + 6]);
    c.fillStyle = vgrad(c, 24, GY, ['#ffffff', '#c6ecfa', '#8fd0ec']); c.fill();
    c.strokeStyle = 'rgba(70,150,200,.6)'; c.lineWidth = 1.2; c.beginPath();
    for (let k = 0; k < 4; k++) { c.moveTo(x + 18 + k * 8, 44 - k * 3); c.lineTo(x + 14 + k * 9, GY + 2); } c.moveTo(x - 30, LY + 6); c.lineTo(x - 26, GY + 2); c.stroke();
    helipad(c, x - 2, LY + 1, 13);
  },
  lake(c, x, P, R, W, A) {
    mountain(c, x - 30, W + 40, x + 30, 18, GY, mix(P.far, '#3f6b4f', 0.3), true);
    ell(c, x - 2, GY + 14, 56, 11); c.fillStyle = vgrad(c, GY + 3, GY + 25, [P.water[0], P.water[1]]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x - 2, GY + 14, 56, 11, 0, PI * 1.1, PI * 1.9); c.stroke();
    pine(c, x - 48, GY + 2, 18); pine(c, x + 46, GY + 4, 20);
    deck(c, x, LY, 28, '#c79f74');
    A.push(1, x - 2, GY + 14, 40);
  },
  observatory(c, x, P, R, W, A) {
    mountain(c, x - 50, W + 30, x + 26, 22, GY + 4, mix(P.rock, '#ffffff', 0.2), true);
    c.fillStyle = '#e8edf1'; c.fillRect(x + 16, 14, 20, 12); c.fillStyle = '#cfd8df'; c.beginPath(); c.arc(x + 26, 14, 10, PI, 0); c.fill();
    c.fillStyle = '#2b3a46'; c.fillRect(x + 25, 4, 2, 6);
    deck(c, x - 4, LY, 30, '#b9b2a6', '#6f6559');
  },
  village(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 50, GY + 6); c.bezierCurveTo(x - 30, LY - 4, x + 30, 40, W + 4, 38); c.lineTo(W + 4, GY + 6); c.closePath(); c.fillStyle = shade(P.ground, -0.08); c.fill();
    const cols = ['#f4e1c1', '#e8c8a0', '#fff3e0', '#d9b48f'], roofs = ['#b5523b', '#8a3b2b', '#5a6b7c', '#a0522d'];
    house(c, x + 20, 52, 13, 10, cols[0], roofs[(R() * 4) | 0]); house(c, x + 36, 46, 12, 10, cols[1], roofs[(R() * 4) | 0]);
    house(c, x + 30, 62, 12, 9, cols[2], roofs[(R() * 4) | 0]); pine(c, x + 6, 50, 14);
    deck(c, x - 6, LY, 28, '#c79f74');
  },
  tower(c, x, P, R, W, A) {
    const tx = x + 28, steps = [[18, GY, 40], [13, 40, 18], [8, 18, 6], [3, 6, -6]];
    for (const s of steps) { c.fillStyle = '#a9c9dc'; c.fillRect(tx - s[0] / 2, s[2], s[0], s[1] - s[2]); c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(tx - s[0] / 2, s[2], s[0] * 0.3, s[1] - s[2]); }
    c.fillStyle = '#7fa6bf'; c.fillRect(tx + 2, 40, 1, GY - 40);
    c.fillStyle = '#e9dccb'; c.fillRect(x - 22, LY + 4, 38, GY - LY);
    c.fillStyle = '#8fb6cc'; for (let k = 0; k < 4; k++) c.fillRect(x - 18 + k * 9, LY + 8, 5, 4);
    helipad(c, x - 3, LY + 3, 13);
    A.push(3, tx, -6, 1);
  },
  palm(c, x, P, R, W, A) {
    waterPatch(c, x - 70, W, P);
    c.strokeStyle = P.sand; c.lineCap = 'round'; c.lineWidth = 5;
    for (let k = 0; k < 5; k++) { const a = -0.25 + k * 0.32; c.beginPath(); c.moveTo(x + 6, GY + 4); c.quadraticCurveTo(x + 10 + Math.cos(a) * 30, GY + 4 + Math.sin(a) * 4, x + 6 + Math.cos(a) * 42, GY + 8 + Math.sin(a) * 18); c.stroke(); }
    c.strokeStyle = '#7cc95c'; c.lineWidth = 2;
    for (let k = 0; k < 5; k++) { const a = -0.25 + k * 0.32; c.beginPath(); c.moveTo(x + 10, GY + 3); c.quadraticCurveTo(x + 10 + Math.cos(a) * 28, GY + 3 + Math.sin(a) * 4, x + 6 + Math.cos(a) * 38, GY + 7 + Math.sin(a) * 17); c.stroke(); }
    palm(c, x + 22, GY - 2, 22, 4);
    deck(c, x - 2, LY, 30, '#e7c98f', '#a8875a');
  },
  marina(c, x, P, R, W, A) {
    waterPatch(c, x - 60, W, P);
    const hs = [36, 18, 28]; for (let k = 0; k < 3; k++) { const bx = x + 8 + k * 14; c.fillStyle = k === 1 ? '#c6dbe8' : '#a9c9dc'; c.fillRect(bx, hs[k], 12, GY - hs[k] - 6); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(bx, hs[k], 4, GY - hs[k] - 6); }
    c.fillStyle = '#d9d2c4'; c.fillRect(x - 24, GY - 6, W - x + 28, 6);
    c.fillStyle = '#fff'; poly(c, [x + 14, GY + 12, x + 34, GY + 12, x + 30, GY + 17, x + 17, GY + 17]); c.fill();
    c.strokeStyle = '#90a0ae'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 24, GY + 12); c.lineTo(x + 24, GY - 2); c.stroke();
    deck(c, x - 6, LY, 28, '#d9d2c4', '#8c8578');
    A.push(1, x + 10, GY + 22, 40);
  },
  dunes(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 70, GY + 8); c.quadraticCurveTo(x - 10, LY - 10, x + 30, GY - 4); c.quadraticCurveTo(x + 50, GY - 14, W + 4, GY - 6); c.lineTo(W + 4, GY + 8); c.closePath(); c.fillStyle = shade(P.sand, -0.05); c.fill();
    c.beginPath(); c.moveTo(x - 70, GY + 8); c.quadraticCurveTo(x - 10, LY - 10, x + 30, GY - 4); c.lineTo(x + 30, GY + 8); c.closePath(); c.fillStyle = shade(P.sand, 0.15); c.fill();
    // chameau
    c.fillStyle = '#9b6a3c'; ell(c, x + 36, GY - 12, 8, 4); c.fill(); circ(c, x + 34, GY - 16, 3); c.fill();
    c.fillRect(x + 30, GY - 10, 1.6, 7); c.fillRect(x + 41, GY - 10, 1.6, 7); c.fillRect(x + 43, GY - 18, 2, 7); ell(c, x + 46, GY - 18, 3, 2); c.fill();
    deck(c, x - 6, LY, 28, '#e7c98f', '#a8875a');
  },
  mosque(c, x, P, R, W, A) {
    c.fillStyle = '#fbfaf6'; c.fillRect(x + 4, 40, 44, GY - 40);
    c.beginPath(); c.arc(x + 26, 40, 12, PI, 0); c.fill(); c.beginPath(); c.arc(x + 11, 44, 6, PI, 0); c.fill(); c.beginPath(); c.arc(x + 41, 44, 6, PI, 0); c.fill();
    c.fillRect(x + 1, 12, 4, GY - 12); c.fillRect(x + 47, 12, 4, GY - 12);
    c.fillStyle = '#f2c14e'; c.fillRect(x + 25, 22, 2, 6); c.fillRect(x + 2, 8, 2, 4); c.fillRect(x + 48, 8, 2, 4);
    c.fillStyle = '#c8b68e'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + 10 + k * 8, 58, 2.6, PI, 0); c.fill(); c.fillRect(x + 7.4 + k * 8, 58, 5.2, 8); }
    deck(c, x - 14, LY, 28, '#efe2c4', '#a8977a');
  },
  oasis(c, x, P, R, W, A) {
    ell(c, x + 4, GY + 12, 50, 10); c.fillStyle = vgrad(c, GY + 2, GY + 22, [P.water[0], P.water[1]]); c.fill();
    ell(c, x + 4, GY + 12, 54, 13); c.strokeStyle = '#8bc34a'; c.lineWidth = 3; c.stroke();
    palm(c, x + 30, GY + 4, 34, 6); palm(c, x + 44, GY + 6, 26, 5); palm(c, x - 36, GY + 4, 28, -6);
    deck(c, x - 2, LY, 28, '#e7c98f', '#a8875a');
    A.push(1, x + 4, GY + 12, 34);
  },
  ring(c, x, P, R, W, A) {
    c.fillStyle = '#d0d9e0'; c.fillRect(x + 6, GY - 8, 40, 8);
    c.lineWidth = 9; c.strokeStyle = '#c3ced8'; ell(c, x + 26, 38, 15, 27); c.stroke();
    c.lineWidth = 3; c.strokeStyle = '#eef3f7'; c.beginPath(); c.ellipse(x + 24, 38, 15, 27, 0, PI * 0.6, PI * 1.4); c.stroke();
    c.fillStyle = '#8ec5e6'; ell(c, x + 26, 38, 10, 22); c.fill();
    deck(c, x - 12, LY, 28, '#efe2c4', '#a8977a');
  },
  rig(c, x, P, R, W, A) {
    c.fillStyle = '#e8a317';
    for (const dx of [-24, -8, 22, 38]) c.fillRect(x + dx, LY + 4, 4, GY + 16 - LY);
    c.strokeStyle = '#c58a10'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 22, LY + 8); c.lineTo(x - 6, GY + 10); c.moveTo(x - 6, LY + 8); c.lineTo(x - 22, GY + 10); c.moveTo(x + 24, LY + 8); c.lineTo(x + 40, GY + 10); c.moveTo(x + 40, LY + 8); c.lineTo(x + 24, GY + 10); c.stroke();
    c.fillStyle = '#7d8a94'; c.fillRect(x - 30, LY + 1, 76, 6); c.fillStyle = '#b8c3cb'; c.fillRect(x + 14, LY - 12, 24, 13);
    c.strokeStyle = '#d33f2f'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + 20, LY - 12); c.lineTo(x + 26, 10); c.lineTo(x + 32, LY - 12); c.moveTo(x + 22, LY - 28); c.lineTo(x + 30, LY - 28); c.moveTo(x + 21, LY - 20); c.lineTo(x + 31, LY - 20); c.stroke();
    c.strokeStyle = '#4a5560'; c.beginPath(); c.moveTo(x + 40, LY - 4); c.lineTo(x + 46, 16); c.stroke();
    helipad(c, x - 6, LY, 14);
    A.push(2, x + 46, 14, 0);
  },
  turbine(c, x, P, R, W, A) {
    const ts = [[x + 32, 14, 1], [x - 34, 28, 0.75]];
    for (const t of ts) { c.fillStyle = '#eef2f5'; poly(c, [t[0] - 2 * t[2], GY + 10, t[0] + 2 * t[2], GY + 10, t[0] + 1, t[1], t[0] - 1, t[1]]); c.fill(); A.push(4, t[0], t[1], 20 * t[2]); }
    c.fillStyle = '#7d8a94'; c.fillRect(x - 18, LY + 4, 32, 4); c.fillStyle = '#9aa7b2'; c.fillRect(x - 10, LY + 8, 3, GY + 12 - LY); c.fillRect(x + 4, LY + 8, 3, GY + 12 - LY);
    helipad(c, x - 2, LY + 3, 13);
  },
  ship(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 40, LY + 4); c.lineTo(W + 4, LY + 4); c.lineTo(W + 4, GY + 8); c.lineTo(x - 32, GY + 8); c.closePath(); c.fillStyle = '#b33a2e'; c.fill();
    c.fillStyle = '#2b3a46'; c.fillRect(x - 36, GY + 2, W - x + 40, 6);
    c.fillStyle = '#eef2f5'; c.fillRect(x + 22, LY - 18, 22, 22); c.fillStyle = '#4f87b8'; c.fillRect(x + 25, LY - 14, 16, 3);
    c.strokeStyle = '#f2b705'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 12, LY + 4); c.lineTo(x + 12, LY - 20); c.lineTo(x - 8, LY - 26); c.stroke();
    helipad(c, x - 16, LY + 3, 13);
    A.push(1, x, GY + 12, 50);
  },
  tanker(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 46, LY + 6); c.lineTo(W + 4, LY + 6); c.lineTo(W + 4, GY + 8); c.lineTo(x - 38, GY + 8); c.closePath(); c.fillStyle = '#2f4858'; c.fill();
    c.fillStyle = '#c0392b'; c.fillRect(x - 40, GY + 3, W - x + 44, 5);
    c.fillStyle = '#6b8a3a'; c.fillRect(x - 40, LY + 2, W - x + 44, 4);
    c.fillStyle = '#eef2f5'; c.fillRect(x + 30, LY - 22, 16, 24); c.fillStyle = '#2b3a46'; c.fillRect(x + 32, LY - 18, 12, 3);
    helipad(c, x - 10, LY + 2, 14);
    A.push(1, x, GY + 12, 50);
  },
  harbor(c, x, P, R, W, A) {
    c.fillStyle = '#b9b2a6'; c.fillRect(x - 30, GY - 6, W - x + 34, 14);
    const cols = ['#ef6f5e', '#f2c14e', '#5fa8d3', '#7cc47c', '#f4a261'];
    for (let k = 0; k < 4; k++) house(c, x + 10 + k * 11, GY - 6, 10, 16 + ((R() * 10) | 0), cols[(k + ((R() * 5) | 0)) % 5], '#7a3b2b');
    c.fillStyle = '#fff'; poly(c, [x - 28, GY + 14, x - 8, GY + 14, x - 12, GY + 20, x - 24, GY + 20]); c.fill();
    deck(c, x - 6, LY, 28, '#b9b2a6', '#6f6559');
  },
  polar(c, x, P, R, W, A) {
    c.beginPath(); c.moveTo(x - 60, GY + 10); c.bezierCurveTo(x - 30, LY - 2, x + 30, LY - 6, W + 4, LY - 2); c.lineTo(W + 4, GY + 10); c.closePath(); c.fillStyle = '#f4f9fc'; c.fill();
    c.fillStyle = '#f08c2e'; c.beginPath(); c.arc(x + 30, LY - 2, 12, PI, 0); c.fill(); c.fillStyle = '#d9731e'; c.fillRect(x + 18, LY - 3, 24, 3);
    c.fillStyle = '#4f87b8'; c.fillRect(x + 26, LY - 8, 6, 4);
    c.strokeStyle = '#4a5560'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + 46, LY - 4); c.lineTo(x + 46, 26); c.stroke();
    c.fillStyle = '#ef4f4f'; poly(c, [x + 46, 26, x + 56, 29, x + 46, 32]); c.fill();
    helipad(c, x - 6, LY, 13);
  },
  whale(c, x, P, R, W, A) {
    waterPatch(c, x - 70, W, P);
    c.fillStyle = '#3b4d63'; ell(c, x + 28, GY + 12, 18, 5); c.fill();
    c.beginPath(); c.moveTo(x + 44, GY + 10); c.quadraticCurveTo(x + 50, GY - 2, x + 46, GY - 8); c.lineTo(x + 56, GY - 4); c.lineTo(x + 50, GY + 8); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 30, LY + 4); c.lineTo(x + 18, LY + 4); c.lineTo(x + 12, LY + 14); c.lineTo(x - 26, LY + 14); c.closePath(); c.fill();
    c.fillStyle = '#3d7fd6'; c.fillRect(x - 27, LY + 10, 42, 3);
    helipad(c, x - 6, LY + 3, 13);
    A.push(1, x, GY + 20, 50);
  },
  stupa(c, x, P, R, W, A) {
    c.fillStyle = '#efe7da'; c.fillRect(x + 6, 54, 40, GY - 54); c.fillRect(x + 10, 48, 32, 6);
    c.fillStyle = '#fbfaf6'; c.beginPath(); c.arc(x + 26, 48, 15, PI, 0); c.fill();
    c.fillStyle = '#e1b12c'; c.fillRect(x + 21, 22, 10, 11); poly(c, [x + 22, 22, x + 30, 22, x + 26, 4]); c.fill();
    c.fillStyle = '#2b3a46'; c.fillRect(x + 22, 27, 3, 1.5); c.fillRect(x + 27, 27, 3, 1.5);
    const fl = ['#3d7fd6', '#fff', '#ef4f4f', '#36b25b', '#f2b705'];
    c.strokeStyle = 'rgba(80,60,40,.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x + 26, 6); c.quadraticCurveTo(x - 10, 30, x - 44, 40); c.stroke();
    for (let k = 0; k < 9; k++) { const t = k / 9, px = x + 26 - t * 70, py = 6 + t * 34 - Math.sin(t * PI) * 6; c.fillStyle = fl[k % 5]; poly(c, [px - 2, py, px + 2, py, px, py + 5]); c.fill(); }
    deck(c, x - 14, LY, 28, '#b9b2a6', '#6f6559');
  },
  camp(c, x, P, R, W, A) {
    mountain(c, x - 50, W + 40, x + 30, 4, GY, mix(P.far, '#ffffff', 0.35), true);
    const tc = ['#f08c2e', '#f2b705', '#ef4f4f', '#3d7fd6'];
    for (let k = 0; k < 4; k++) { const tx = x + 14 + k * 11, ty = GY - 2 - (k % 2) * 4; c.fillStyle = tc[k]; poly(c, [tx - 6, ty, tx + 6, ty, tx, ty - 9]); c.fill(); c.fillStyle = 'rgba(0,0,0,.25)'; poly(c, [tx, ty, tx + 6, ty, tx, ty - 9]); c.fill(); }
    deck(c, x - 10, LY, 28, '#b9b2a6', '#6f6559');
  },
  flagpeak(c, x, P, R, W, A) {
    mountain(c, x - 80, W + 40, x + 22, -2, GY + 4, mix(P.rock, '#ffffff', 0.2), true);
    c.strokeStyle = '#2b3a46'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + 22, -1); c.lineTo(x + 22, -14); c.stroke();
    A.push(5, x + 22, -14, 0);
    deck(c, x - 4, LY, 30, '#b9b2a6', '#6f6559');
  }
};

/* ===================== caches ===================== */
const PM = 8; // marge verticale du calque lointain (parallaxe)
let padRec = null; const rowPad = [];
let cacheKey = '', rowCache = [], rowAnim = [], headCache = null, cloudSpr = null, spr = new Map(), lockCache = null;
function resetCaches(key) { skyCache = null; if (typeof lvSpr !== "undefined") lvSpr.clear(); vigO = null; cacheKey = key; rowCache = []; rowAnim = []; headCache = null; spr.clear(); cloudSpr = null; lockCache = null; btnCache.clear(); pillCache.clear(); }

function softCloud(c, x, y, s, a) {
  c.fillStyle = 'rgba(255,255,255,' + a + ')';
  ell(c, x, y, 18 * s, 5.5 * s); c.fill(); circ(c, x - 6 * s, y - 3 * s, 6 * s); c.fill(); circ(c, x + 4 * s, y - 5 * s, 7.5 * s); c.fill(); circ(c, x + 12 * s, y - 1.5 * s, 4.5 * s); c.fill();
  c.fillStyle = 'rgba(190,215,235,' + a * 0.45 + ')'; ell(c, x + 1 * s, y + 3 * s, 16 * s, 2.2 * s); c.fill();
}
// crête continue (bruit à trois octaves, sommets pointus) : un plan du lointain
function ridge(c, W, by, amp, col, haze, R, snow, bot) {
  const p1 = R() * 10, p2 = R() * 10, p3 = R() * 10, f1 = 1 / (55 + R() * 45), f2 = 1 / (20 + R() * 10), f3 = 1 / (6 + R() * 3), st = 3;
  const path = () => {
    c.beginPath(); c.moveTo(-st, bot);
    for (let x = -st; x <= W + st; x += st) {
      const a = Math.pow(0.5 + 0.5 * Math.sin(x * f1 + p1), 1.7), b = 1 - Math.abs(Math.sin(x * f2 + p2)), d = Math.sin(x * f3 + p3);
      c.lineTo(x, by - amp * (0.66 * a + 0.28 * b * (0.4 + a)) - amp * 0.04 * d);
    }
    c.lineTo(W + st, bot); c.closePath();
  };
  path(); c.fillStyle = vgrad(c, by - amp, bot, [shade(col, 0.07), col, mix(col, haze, 0.42)]); c.fill();
  sv(c); path(); c.clip(); c.fillStyle = lgrad(c, 0, by - amp, W, bot, 'rgba(255,214,160,.16)', 'rgba(70,90,150,.14)'); c.fillRect(0, by - amp, W, bot - by + amp); rs(c);
  if (snow) { sv(c); path(); c.clip(); c.fillStyle = vgrad(c, by - amp, by - amp * 0.45, [mix('#ffffff', haze, 0.15), hexA(mix('#ffffff', haze, 0.3), 0)]); c.fillRect(0, by - amp - 2, W, amp * 0.6); rs(c); }
  texture(c, 0.07, path, 0, by - amp, W, bot - by + amp);
}
function buildFar(W, th, P, i, R) {
  const o = mk(W, RH + 2 * PM), c = o.c; c.translate(0, PM);
  const tint = (i % 2) * 0.05, hzC = P.sky[2];
  if (!NSKY) { // NSKY : variante de nuit, ciel transparent (le ciel étoilé est peint dessous)
  { const g = c.createLinearGradient(0, -PM, 0, GY + 4); g.addColorStop(0, mix(P.sky[1], P.sky[2], 0.34 + tint)); g.addColorStop(0.5, mix(P.sky[1], P.sky[2], 0.78)); g.addColorStop(1, mix(P.sky[2], P.sky[3], 0.66)); c.fillStyle = g; c.fillRect(0, -PM, W, RH + 2 * PM); }
  // lueur du soleil couchant (hors champ à gauche) qui baigne le ciel de la ligne
  c.fillStyle = rg(c, -30, GY - 10, W * 0.65, [hexA(P.sun, 0.17), hexA(P.sun, 0.05), hexA(P.sun, 0)]); c.fillRect(0, -PM, W, RH + 2 * PM);
  c.fillStyle = vgrad(c, GY - 22, GY + 2, [hexA(P.sky[3], 0), hexA(mix(P.sky[3], '#ffffff', 0.35), 0.28)]); c.fillRect(0, GY - 22, W, 24);
  if (NOTERM && i === 0) { const hc = ntHaze(P); c.fillStyle = vgrad(c, -PM, 30, [hc, hexA(hc, 0.45), hexA(hc, 0)]); c.fillRect(0, -PM, W, 30 + PM); } } // raccord avec la brume du bas du ciel
  { const nc = R() < 0.85 ? 1 : 0; for (let k = 0; k < nc; k++) goldCloud(c, 120 + R() * (W - 190), 15 + R() * 15, 0.5 + R() * 0.3, R, NSKY ? 0.5 : 0.95, hzC); if (R() < 0.4) goldCloud(c, 90 + R() * (W - 160), 30 + R() * 12, 0.3 + R() * 0.16, R, NSKY ? 0.35 : 0.6, hzC);
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineCap = 'round'; for (let k = 0; k < 1; k++) { const cx = R() * W, cy = 8 + R() * 16, L = 30 + R() * 50; c.lineWidth = 0.8 + R(); c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + L * 0.5, cy - 3, cx + L, cy + 1); c.stroke(); } }
  const hz = P.kind === 'coast' || P.kind === 'ocean' ? 64 : GY;
  if (P.kind === 'land') { // trois plans de crêtes, de plus en plus fondus dans le ciel avec la distance
    const snowy = th !== 'south' || i % 2 === 0;
    ridge(c, W, GY - 14, 40 + R() * 16, mix(P.far, '#2c4266', 0.22), hzC, R, snowy, GY + 12);
    ridge(c, W, GY - 4, 26 + R() * 12, mix(P.far, '#24344e', 0.3), hzC, R, snowy && th === 'peak', GY + 12);
    ridge(c, W, GY + 2, 13 + R() * 7, mix(mix(P.far, P.grass, 0.45), '#22344a', 0.32), hzC, R, false, GY + 12);
    c.fillStyle = vgrad(c, GY - 12, GY + 2, [hexA(hzC, 0), hexA(hzC, 0.14)]); c.fillRect(0, GY - 12, W, 22);
  } else if (P.kind === 'desert') {
    ridge(c, W, GY - 4, 16 + R() * 8, mix(P.far2, P.far, 0.35), hzC, R, false, GY + 12);
    const cx0 = 112 + R() * Math.max(30, W - 300), tc = mix('#7f9cb8', P.sky[2], 0.35);
    for (let k = 0; k < 7; k++) { const bx = cx0 + k * 19 + R() * 8, bh = 8 + R() * 24, ty0 = GY - 8 - bh, bw = 7;
      c.fillStyle = vgrad(c, ty0, GY, [mix(tc, '#ffe2b0', 0.25), tc]); c.fillRect(bx, ty0, bw, bh + 20);
      c.fillStyle = 'rgba(30,50,90,.22)'; c.fillRect(bx + bw * 0.55, ty0, bw * 0.45, bh + 20);
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(bx, ty0, 0.7, bh + 20);
      c.fillStyle = 'rgba(255,255,255,.16)'; for (let yy = ty0 + 3; yy < GY - 6; yy += 3) c.fillRect(bx, yy, bw, 0.5);
      if (k === 3) { c.fillStyle = tc; poly(c, [bx + 2.5, ty0, bx + 4.5, ty0, bx + 3.5, ty0 - 14]); c.fill(); } }
    c.fillStyle = vgrad(c, GY - 20, GY + 2, [hexA(hzC, 0), hexA(hzC, 0.22)]); c.fillRect(0, GY - 20, W, 22);
    ridge(c, W, GY, 9 + R() * 5, mix(P.far, P.sand, 0.35), hzC, R, false, GY + 12);
  } else { // côte au large en couches atmosphériques (une ligne sur deux), îlots voilés
    { VL = o.vl = []; coastFar(c, W, hz, P, R, (i >> 1) % 2 ? -1 : 1, 1.15, P.kind === 'ocean', RD1 - 30); VL = null; }
    for (let k = 0; k < 2; k++) {
      const cx = 110 + k * (W * 0.42) + R() * 60, rw = 46 + R() * 54, rh = 8 + R() * 8, col = mix(P.far, hzC, 0.12 + k * 0.14);
      c.beginPath(); c.moveTo(cx - rw, hz + 1);
      for (let x = -rw; x <= rw; x += 3) { const e = Math.pow(1 - (x / rw) * (x / rw), 0.7); c.lineTo(cx + x, hz + 1 - rh * e * (0.75 + 0.25 * Math.sin(x * 0.21 + k * 3))); }
      c.lineTo(cx + rw, hz + 1); c.closePath(); c.fillStyle = col; c.fill();
    }
  }
  // -51 : le repère lointain n'est plus rejoué à l'identique sur chaque ligne :
  // échelle et présence varient d'une ligne à l'autre, puis une brume pâle le calme.
  { const sc = [0.94, 0.76, 0.86, 0.7][i % 4], al = [0.96, 0.7, 0.84, 0.62][i % 4];
    const byy = (P.kind === 'coast' || P.kind === 'ocean' ? hz + 2 : GY + 3);
    sv(c); c.globalAlpha = al; c.translate(150, byy); c.scale(sc, sc); c.translate(-150, -byy);
    farLandmark(c, W, th, P, i, hz); rs(c);
    if (!NSKY) { c.fillStyle = vgrad(c, 0, GY + 8, [hexA(P.sky[3], 0.05), hexA(mix(P.sky[3], '#ffffff', 0.5), 0.15)]); c.fillRect(0, -PM, W, GY + 8 + PM); } }
  return o;
}
// repère lointain propre à chaque base, posé dans la fenêtre que le terminal (à gauche) et la destination
// (à droite) laissent libre : c'est lui qui rend le décor de la base lisible derrière chaque ligne.
function farLandmark(c, W, th, P, i, hz) {
  const R = rng(i * 131 + THK.indexOf(th) * 17 + 3);
  const cx = Math.min(W - 120, 142 + (i % 4) * 36), by = (P.kind === 'coast' || P.kind === 'ocean' ? hz + 2 : GY + 3);
  const dk = mix(P.far, '#1f3049', 0.35), md = mix(P.far, '#2c4266', 0.15);
  if (th === 'sea') { // village perché et phare, en grand dans la fenêtre libre : terminal x<84, destination x>0,6W, aire y>74
    const x0 = 60, x1 = Math.round(W * 0.6) - 4, vx = x0 + (x1 - x0) * 0.42 + (i % 3 - 1) * 7;
    mountain(c, x0, x1, vx, by - 54 + (i % 3) * 8, by + 2, mix('#3a7d5c', '#26505c', 0.26), false);
    if (i % 2 === 0) mountain(c, x0 + 34, x1, vx + 52, by - 38 + (i % 3) * 5, by + 2, mix('#4c8a62', '#2e5460', 0.22), false);
    const cols = ['#f0836a', '#f4c95e', '#f7e8c8', '#efa4b4', '#fffaf0', '#f49a5e'];
    const nh = [6, 4, 5, 3][i % 4];
    for (let k = 0; k < nh; k++) house(c, x0 + 18 + ((i * 11) % 14) + k * 19, by - 2 - ((k + i) % 3) * 6, 15, 13 + ((k + i) % 3) * 3.4, cols[(k + i * 2) % 6], '#9c3f28');
    c.fillStyle = '#f4e3c2'; c.fillRect(vx - 3, by - 40, 7, 22); // clocher du village
    c.fillStyle = '#9c3f28'; poly(c, [vx - 5, by - 40, vx + 6, by - 40, vx + 0.5, by - 50]); c.fill();
    c.fillStyle = '#2b3a46'; c.fillRect(vx - 1.4, by - 36, 3.4, 5);
    if (i % 2 === 0) stonePine(c, x1 - 34, by, 40, R); cypress(c, x0 + 9, by, 34); if (i % 3 !== 1) cypress(c, x1 - 20, by, 28);
    const lx = x1 - 9; // -51 : le grand phare n'apparaît que sur une ligne sur quatre, les autres ont une balise basse
    if (i % 4 !== 0) { c.fillStyle = '#f8f3e8'; c.fillRect(lx - 2.4, by - 15, 4.8, 15); c.fillStyle = '#d02f26'; c.fillRect(lx - 2.4, by - 11, 4.8, 3.4); c.fillRect(lx - 3.2, by - 17.4, 6.4, 2.6); c.fillStyle = '#ffe98a'; c.fillRect(lx - 1.4, by - 16.6, 2.8, 1.8); }
    else {
    c.fillStyle = '#f8f3e8'; c.fillRect(lx - 4, by - 44, 8, 44); c.fillStyle = '#d02f26';
    c.fillRect(lx - 4, by - 36, 8, 7); c.fillRect(lx - 4, by - 22, 8, 7); c.fillRect(lx - 4, by - 8, 8, 6);
    c.fillStyle = '#2b3a46'; c.fillRect(lx - 5.4, by - 48, 10.8, 4.4);
    c.fillStyle = '#ffe98a'; c.fillRect(lx - 2.6, by - 47, 5.2, 3);
    c.fillStyle = 'rgba(255,240,180,.35)'; poly(c, [lx + 3, by - 47, lx + 34, by - 54, lx + 34, by - 38]); c.fill(); }
  } else if (th === 'mount') { // chalet, épicéas et télécabine
    mountain(c, cx - 70, cx + 66, cx + 6, by - 46, by + 2, md, true);
    pine(c, cx - 44, by, 30, '#2c5a3c', true); pine(c, cx - 30, by, 22, '#35684a', false); pine(c, cx + 44, by, 26, '#2c5a3c', true);
    house(c, cx + 8, by, 26, 15, '#a8754a', '#5a3c22');
    c.strokeStyle = 'rgba(40,52,66,.75)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(cx - 58, by - 34); c.lineTo(cx + 60, by - 22); c.stroke();
    const gx = cx - 16 + (i % 3) * 14, gy = by - 31 + (gx - (cx - 58)) * 0.1;
    c.fillStyle = '#d1495b'; rr(c, gx - 5, gy + 3, 10, 8, 1.6); c.fill(); c.fillStyle = '#bfe0ee'; c.fillRect(gx - 3.6, gy + 4.6, 7.2, 3.2);
    c.strokeStyle = '#3c454c'; c.lineWidth = 1; c.beginPath(); c.moveTo(gx, gy + 3); c.lineTo(gx, gy); c.stroke();
  } else if (th === 'city') { // grande aiguille et palmiers
    const tc = mix('#7f9cb8', P.sky[2], 0.2);
    c.fillStyle = tc; poly(c, [cx - 10, by, cx + 10, by, cx + 5, by - 34, cx + 2, by - 56, cx + 0.6, by - 74, cx - 0.6, by - 74, cx - 2, by - 56, cx - 5, by - 34]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.4)'; poly(c, [cx - 10, by, cx - 3, by, cx - 1, by - 56, cx - 0.6, by - 74, cx - 2, by - 56, cx - 5, by - 34]); c.fill();
    for (let k = 0; k < 4; k++) { const bx = cx - 46 + k * 26 + (k > 1 ? 22 : 0), bh = 16 + ((k * 7 + i * 3) % 14);
      c.fillStyle = mix(tc, '#ffe2b0', 0.18); c.fillRect(bx, by - bh, 13, bh); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(bx, by - bh, 4, bh);
      c.fillStyle = 'rgba(255,240,200,.6)'; for (let yy = by - bh + 3; yy < by - 3; yy += 4) c.fillRect(bx + 6, yy, 5, 1.2); }
    palm(c, cx - 56, by + 1, 26, -4); palm(c, cx + 54, by + 1, 22, 4);
  } else if (th === 'north') { // plateforme et navire de ravitaillement au large
    const rig = (x, s) => { c.fillStyle = dk;
      for (const lx of [-11, -4, 4, 11]) c.fillRect(x + lx * s - 0.8, by - 10 * s, 1.6, 10 * s + 2);
      c.fillRect(x - 15 * s, by - 14 * s, 30 * s, 4 * s); c.fillRect(x - 12 * s, by - 19 * s, 15 * s, 5 * s);
      poly(c, [x + 5 * s, by - 14 * s, x + 8 * s, by - 32 * s, x + 9.4 * s, by - 32 * s, x + 11 * s, by - 14 * s]); c.fill();
      c.fillStyle = '#e0a800'; c.fillRect(x - 15 * s, by - 14 * s, 30 * s, 1.6 * s);
      c.fillStyle = '#ffe9b0'; for (let k = 0; k < 4; k++) c.fillRect(x - 11 * s + k * 6 * s, by - 17.4 * s, 2 * s, 1.4 * s); };
    rig(cx - 18, 1.15); rig(cx + 44, 0.8);
    c.fillStyle = '#2f4858'; poly(c, [cx - 62, by - 4, cx - 34, by - 4, cx - 38, by + 1, cx - 58, by + 1]); c.fill();
    c.fillStyle = '#eef2f5'; c.fillRect(cx - 44, by - 10, 9, 6); c.fillStyle = '#e0a800'; c.fillRect(cx - 60, by - 7, 13, 2.4);
  } else if (th === 'south') { // aiguilles de granit et lengas
    mountain(c, cx - 66, cx + 62, cx - 14, by - 52, by + 2, md, true);
    mountain(c, cx - 6, cx + 58, cx + 26, by - 38, by + 2, dk, true);
    pine(c, cx - 48, by, 22, '#3f5f3a', false); pine(c, cx + 50, by, 18, '#46603a', false);
    shrub(c, cx - 30, by - 1, 5, '#5a6b3a', '#f2c230', R); shrub(c, cx + 38, by - 1, 4.4, '#6b7440', null, R);
  } else if (th === 'peak') { // géants enneigés, chorten et drapeaux de prières
    mountain(c, cx - 72, cx + 40, cx - 18, by - 56, by + 2, md, true);
    mountain(c, cx - 4, cx + 68, cx + 32, by - 42, by + 2, dk, true);
    const x = cx + 2; c.fillStyle = '#efe9dc'; c.fillRect(x - 7, by - 8, 14, 8); c.fillRect(x - 5, by - 15, 10, 7);
    poly(c, [x - 4, by - 15, x + 4, by - 15, x, by - 24]); c.fill(); c.fillStyle = '#c9a24a'; c.fillRect(x - 0.7, by - 29, 1.4, 5);
    const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'];
    c.strokeStyle = '#4a4036'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, by - 24); c.quadraticCurveTo(cx - 30, by - 12, cx - 52, by - 16); c.stroke();
    c.beginPath(); c.moveTo(x, by - 24); c.quadraticCurveTo(cx + 32, by - 12, cx + 54, by - 15); c.stroke();
    for (let k = 0; k < 8; k++) { const u = (k + 0.5) / 8;
      c.fillStyle = FL[k % 5]; c.fillRect(x - u * 52 - 1.4, by - 24 + u * 8 + Math.sin(u * PI) * 5, 2.8, 3.6);
      c.fillStyle = FL[(k + 2) % 5]; c.fillRect(x + u * 54 - 1.4, by - 24 + u * 9 + Math.sin(u * PI) * 5, 2.8, 3.6); }
  } else if (th === 'ice') { // volcan, glacier et maisons colorées
    mountain(c, cx - 64, cx + 30, cx - 20, by - 40, by + 2, md, true);
    c.fillStyle = mix(P.rock, '#5a6c7a', 0.3); poly(c, [cx + 2, by + 1, cx + 22, by - 34, cx + 36, by - 34, cx + 56, by + 1]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; poly(c, [cx + 18, by - 27, cx + 22, by - 34, cx + 36, by - 34, cx + 40, by - 27]); c.fill();
    c.fillStyle = 'rgba(255,140,60,.9)'; ell(c, cx + 29, by - 34, 5, 1.5); c.fill();
    const cols = ['#c84a3c', '#e8b83c', '#3c7ab8', '#f2eee4', '#4a9a5c'];
    for (let k = 0; k < 5; k++) house(c, cx - 48 + k * 12, by, 10, 9, cols[k], '#3a3f46');
  } else if (th === 'japan') { // Fuji, pagode et torii
    c.fillStyle = mix('#5a7292', '#33465e', 0.2); poly(c, [cx - 58, by + 1, cx - 12, by - 44, cx + 12, by - 44, cx + 58, by + 1]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.95)'; poly(c, [cx - 18, by - 34, cx - 12, by - 44, cx + 12, by - 44, cx + 18, by - 34, cx + 8, by - 30, cx, by - 34, cx - 8, by - 30]); c.fill();
    const px = cx - 52; c.fillStyle = '#8a3c34';
    for (let k = 0; k < 4; k++) { const w = 17 - k * 3, y = by - k * 8; c.fillRect(px - w / 2 + 2, y - 5, w - 4, 5); poly(c, [px - w / 2, y - 5, px, y - 9.6, px + w / 2, y - 5]); c.fill(); }
    const tx = cx + 52; c.fillStyle = '#c83c34'; c.fillRect(tx - 11, by - 24, 22, 2.6); c.fillRect(tx - 8, by - 17, 16, 1.8);
    c.fillRect(tx - 8.6, by - 22, 2.4, 22); c.fillRect(tx + 6.2, by - 22, 2.4, 22);
    shrub(c, cx - 34, by - 1, 6, '#e8a8bc', '#f6d4e0', R); shrub(c, cx + 36, by - 1, 5.4, '#e8a8bc', '#ffffff', R);
  } else if (th === 'canyon') { // mesas en strates rouges
    const mesa = (x, w, h) => { const cols = ['#b4744e', '#c98a5c', '#a85c3c', '#d99a68'];
      for (let k = 0; k < 4; k++) { const yy = by - h + k * h / 4, ww = w * (1 - k * 0.07);
        c.fillStyle = cols[k]; poly(c, [x - ww / 2, yy + h / 4, x - ww / 2 + 4, yy, x + ww / 2 - 4, yy, x + ww / 2, yy + h / 4]); c.fill(); } };
    mesa(cx - 26, 74, 40); mesa(cx + 38, 52, 28); mesa(cx - 62, 40, 20);
    shrub(c, cx - 44, by - 1, 4.4, '#8a9645', null, R); shrub(c, cx + 56, by - 1, 4, '#7d8a3c', null, R);
  } else if (th === 'safari') { // Kilimandjaro et acacias
    c.fillStyle = mix('#7a6c58', '#4c4234', 0.25); poly(c, [cx - 64, by + 1, cx - 18, by - 38, cx + 18, by - 38, cx + 64, by + 1]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.95)'; poly(c, [cx - 22, by - 32, cx - 18, by - 38, cx + 18, by - 38, cx + 22, by - 32]); c.fill();
    for (const ax of [cx - 50, cx + 48]) { c.strokeStyle = '#6b4a2c'; c.lineWidth = 2; c.beginPath();
      c.moveTo(ax, by); c.lineTo(ax + 2, by - 16); c.moveTo(ax + 2, by - 16); c.lineTo(ax - 12, by - 23); c.moveTo(ax + 2, by - 16); c.lineTo(ax + 16, by - 22); c.stroke();
      ell(c, ax + 2, by - 25, 22, 4.4); c.fillStyle = '#6f8a3c'; c.fill(); ell(c, ax - 6, by - 27.4, 12, 2.6); c.fillStyle = '#84a34c'; c.fill(); }
  } else if (th === 'carib') { // île verte, phare et voiliers
    mountain(c, cx - 62, cx + 58, cx - 6, by - 30, by + 2, mix('#3f7a5c', '#274a3a', 0.25), false);
    palm(c, cx - 36, by, 28, -4); palm(c, cx + 30, by, 24, 4); palm(c, cx + 46, by, 19, 3);
    c.fillStyle = '#f6f1e6'; c.fillRect(cx - 56, by - 26, 5, 26); c.fillStyle = '#d0453a';
    c.fillRect(cx - 56, by - 21, 5, 4.4); c.fillRect(cx - 56, by - 12, 5, 4.4); c.fillRect(cx - 57, by - 29, 7, 3);
    for (const bx of [cx + 62, cx - 72]) { c.fillStyle = 'rgba(255,255,255,.95)'; poly(c, [bx, by - 2, bx, by - 16, bx + 8, by - 2]); c.fill();
      c.fillStyle = '#8a5a3c'; c.fillRect(bx - 5, by - 2, 15, 2.2); }
  } else { // Australie : Uluru et voiles blanches
    c.fillStyle = mix('#b85c38', '#7a3c22', 0.2); c.beginPath(); c.moveTo(cx - 8, by + 1);
    c.quadraticCurveTo(cx - 4, by - 26, cx + 16, by - 30); c.lineTo(cx + 44, by - 30);
    c.quadraticCurveTo(cx + 62, by - 24, cx + 64, by + 1); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,220,180,.4)'; c.beginPath(); c.moveTo(cx - 2, by + 1);
    c.quadraticCurveTo(cx, by - 22, cx + 16, by - 30); c.lineTo(cx + 26, by - 30);
    c.quadraticCurveTo(cx + 14, by - 12, cx + 12, by + 1); c.closePath(); c.fill();
    const sx = cx - 58; c.fillStyle = 'rgba(250,248,242,.97)';
    for (let k = 0; k < 3; k++) { const h = 24 - k * 6, x = sx + k * 11;
      c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x + 1.6, by - h, x + 9, by); c.closePath(); c.fill(); }
    shrub(c, cx - 26, by - 1, 4.4, '#8a9645', null, R);
  }
}

function hexA(h, a) { const [r, g, b] = rgbOf(h); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
function tuft(c, x, y, col) { c.fillStyle = col; c.globalAlpha = 0.55; for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(x - 1.2 + k * 2, y); c.quadraticCurveTo(x + k * 2.6, y - 2.5, x + k * 3.4, y - 4.5 + Math.abs(k)); c.quadraticCurveTo(x + k * 1.6, y - 2, x + 1.2 + k * 2, y); c.fill(); } c.globalAlpha = 1; }
// liseré de nature au premier plan de la ligne : plage et écume, eau du large, dune ou herbe selon la base.
// Dessiné dans le cache, donc derrière les boutons et les personnages animés ; aucun toucher ajouté.
function rowVerge(c, W, th, P, i) {
  const R = rng(i * 97 + THK.indexOf(th) * 13 + 41), yT = P.kind === 'coast' ? RH - 26 : P.kind === 'desert' ? RH - 20 : P.kind === 'ocean' ? RH - 9 : RH - 18; // plage franche, pas un liseré : assez haute pour le nom tracé dans le sable
  const top = x => yT + Math.sin(x * 0.045 + i * 1.7) * 1.8;
  const band = (dy) => { c.beginPath(); c.moveTo(-2, RH + 2); for (let x = -2; x <= W + 2; x += 6) c.lineTo(x, top(x) + dy); c.lineTo(W + 2, RH + 2); c.closePath(); };
  if (P.kind === 'coast') {
    band(0); c.fillStyle = vgrad(c, yT, RH, [shade(P.sand, 0.14), P.sand, shade(P.sand, -0.06)]); c.fill();
    texture(c, 0.1, () => band(0), 0, yT - 2, W, RH - yT + 2);
    band(18.6); c.fillStyle = vgrad(c, RH - 8, RH, [mix(P.water[0], '#d2f6ec', 0.38), mix(P.water[0], '#9fe8dc', 0.18), mix(P.water[0], P.water[1], 0.3)]); c.fill(); // mer turquoise lumineuse
    c.strokeStyle = 'rgba(255,252,244,.98)'; c.lineWidth = 2.2; c.beginPath();
    for (let x = -2; x <= W + 2; x += 6) { const y = top(x) + 18.4; if (x === -2) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; c.beginPath();
    for (let x = -2; x <= W + 2; x += 6) { const y = top(x) + 22.4; if (x === -2) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
    // parasols de plage plantés dans le sable, hors des boutons (amélioration + détails à droite, y80-122)
    for (const [px, pc] of (i % 2 === 0 ? [[64, '#e0453a']] : [[W - 16, '#f2a81d']])) { // -51 : un parasol par ligne, alterné
      c.strokeStyle = '#7a5a3c'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(px, RH - 3); c.lineTo(px + 1.6, yT + 1.6); c.stroke();
      c.fillStyle = pc; c.beginPath(); c.moveTo(px - 11, yT + 4.6); c.quadraticCurveTo(px + 1.6, yT - 4.4, px + 14, yT + 4.6);
      c.quadraticCurveTo(px + 8, yT + 2.4, px + 1.6, yT + 4.4); c.quadraticCurveTo(px - 5, yT + 2.4, px - 11, yT + 4.6); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.85)'; poly(c, [px + 1.6, yT - 3.4, px + 7.6, yT + 3.8, px + 3.4, yT + 4.2]); c.fill();
      c.fillStyle = pc; c.fillRect(px - 8, yT + 12.5, 13, 2.2); } // serviette assortie, sur le sable sec
    for (let k = 0; k < 5; k++) tuft(c, 90 + R() * (W - 100), yT + 4.6 + R() * 2.6, shade(P.grass, -0.3));
    if (th === 'carib' || th === 'sea') for (let k = 0; k < 4; k++) { c.fillStyle = ['#e45c7c', '#f2c230', '#ffffff'][k % 3]; circ(c, 96 + R() * (W - 110), yT + 3.4 + R() * 3, 1.1); c.fill(); }
  } else if (P.kind === 'ocean') {
    band(0); c.fillStyle = vgrad(c, yT, RH, [mix(P.water[0], P.sky[3], 0.25), P.water[0], P.water[1]]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.4; c.beginPath();
    for (let x = -2; x <= W + 2; x += 6) { const y = top(x) + 0.6; if (x === -2) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
    c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 12; k++) c.fillRect(88 + R() * (W - 96), yT + 3 + R() * 5, 5 + R() * 9, 0.8);
  } else if (P.kind === 'desert') {
    band(0); c.fillStyle = vgrad(c, yT, RH, [shade(P.sand, 0.12), P.sand, shade(P.sand, -0.14)]); c.fill();
    c.strokeStyle = 'rgba(255,245,220,.55)'; c.lineWidth = 1; c.beginPath();
    for (let x = -2; x <= W + 2; x += 6) { const y = top(x) + 0.4; if (x === -2) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
    c.lineWidth = 0.8; for (let k = 0; k < 8; k++) { const xx = 92 + R() * (W - 110), yy = yT + 4 + R() * 4;
      c.strokeStyle = 'rgba(140,90,40,.3)'; c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx + 9, yy - 1.6, xx + 18, yy); c.stroke(); }
    for (let k = 0; k < 7; k++) tuft(c, 94 + R() * (W - 104), yT + 3.6 + R() * 2.4, '#8a9645');
  } else {
    const snowy = th === 'peak' || th === 'mount';
    band(0); c.fillStyle = vgrad(c, yT, RH, [shade(P.grass, 0.16), P.grass, shade(P.grass, -0.22)]); c.fill();
    if (snowy) for (let k = 0; k < 4; k++) { ell(c, 100 + R() * (W - 120), yT + 4 + R() * 3.4, 9 + R() * 13, 1.9); c.fillStyle = 'rgba(252,253,255,.88)'; c.fill(); }
    for (let k = 0; k < 7; k++) tuft(c, 90 + R() * (W - 100), yT + 3.2 + R() * 3, shade(P.grass, -0.34));
    const fl = th === 'japan' ? ['#f6d4e0', '#ffffff'] : ['#ffffff', '#ffe066', '#c79be8', '#ff8aa0'];
    for (let k = 0; k < 6; k++) { c.fillStyle = fl[k % fl.length]; circ(c, 94 + R() * (W - 108), yT + 2.4 + R() * 3.4, 0.85); c.fill(); }
    for (let k = 0; k < 3; k++) { const rx = 104 + R() * (W - 130); rock(c, [rx, RH - 1, rx + 3, RH - 5.4, rx + 8, RH - 5, rx + 10, RH - 1], P.rock); }
  }
}

function buildRow(W, th, P, i, nm) {
  const R = rng(THK.indexOf(th) * 97 + i * 13 + 7), A = [];
  const far = buildFar(W, th, P, i, R);
  const o = mk(W, RH), c = o.c;
  o.far = far;
  const lk = LMK[th][i] || 'island';
  const hz = P.kind === 'coast' || P.kind === 'ocean' ? 64 : GY;
  if (P.kind === 'coast' || P.kind === 'ocean') {
    { const g = c.createLinearGradient(0, hz, 0, RH); g.addColorStop(0, mix(P.water[1], P.sky[2], 0.38)); g.addColorStop(0.2, mix(P.water[1], P.water[0], 0.42)); g.addColorStop(0.62, P.water[0]); g.addColorStop(1, mix(P.water[0], '#8fd8cc', 0.16)); c.fillStyle = g; c.fillRect(0, hz, W, RH - hz); }
    c.fillStyle = lgrad(c, 0, 0, W, 0, hexA(P.sun, 0.16), hexA(P.water[1], 0.12)); c.fillRect(0, hz, W, RH - hz);
    c.fillStyle = hexA(mix(P.sky[3], '#fff2dc', 0.5), 0.75); c.fillRect(0, hz, W, 1.2);
    c.fillStyle = vgrad(c, hz, hz + 12, [hexA(P.sky[3], 0.45), hexA(P.sky[3], 0)]); c.fillRect(0, hz, W, 12);
    sv(c); c.globalAlpha = 0.09; c.strokeStyle = '#e9fffb'; c.lineWidth = 0.6; c.beginPath(); // caustiques allégées (-51)
    for (let k = 0; k < 12; k++) { const cx = R() * W, cy = hz + 14 + R() * (RH - hz - 14), r0 = 3 + R() * 4; c.moveTo(cx - r0, cy); c.quadraticCurveTo(cx, cy - r0 * 0.5, cx + r0, cy); c.quadraticCurveTo(cx + r0 * 0.4, cy + r0 * 0.45, cx - r0 * 0.2, cy + r0 * 0.3); }
    c.stroke(); rs(c);
    waterDetail(c, 0, W, hz, RH, R, W * 0.3);
  }
  if (P.kind === 'coast') {
    // trait de côte propre à chaque ligne : anse, pointe ou plage droite
    const s0 = 192 + R() * 24, c1x = s0 + 14 + R() * 30, c1y = GY + 2 + R() * 14, c2x = s0 - 10 + R() * 40, c2y = RH - 20 - R() * 22, e = s0 + 30 + R() * 60;
    const shore = (dx) => { c.moveTo(0, GY - 2); c.lineTo(s0 + dx, GY - 2); c.bezierCurveTo(c1x + dx, c1y, c2x + dx, c2y, e + dx, RH); };
    const land = () => { c.beginPath(); shore(0); c.lineTo(0, RH); c.closePath(); };
    sv(c); c.beginPath(); shore(6); c.lineTo(e + 90, RH); c.lineTo(e + 90, GY - 2); c.closePath(); c.fillStyle = lgrad(c, s0, 0, e + 90, 0, hexA(mix(P.water[0], '#d8fff4', 0.5), 0.7), hexA(mix(P.water[0], '#d8fff4', 0.5), 0)); c.fill(); rs(c); // haut-fond turquoise clair
    land(); c.fillStyle = vgrad(c, GY, RH, [shade(P.ground, 0.1), P.ground, P.ground2]); c.fill();
    sv(c); land(); c.clip(); c.fillStyle = lgrad(c, 0, GY, W, RH, 'rgba(255,216,160,.13)', 'rgba(90,70,110,.07)'); c.fillRect(0, GY - 2, W, RH - GY + 2); rs(c);
    texture(c, 0.13, land, 0, GY - 2, e + 10, RH);
    // rides de sable
    sv(c); land(); c.clip(); c.lineWidth = 0.8;
    for (let k = 0; k < 7; k++) { const yy = GY + 8 + R() * (RH - GY - 12), xx = R() * (s0 - 10), L = 10 + R() * 22; c.strokeStyle = 'rgba(150,105,55,.2)'; c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx + L / 2, yy - 2, xx + L, yy); c.stroke(); c.strokeStyle = 'rgba(255,250,235,.35)'; c.beginPath(); c.moveTo(xx, yy - 1); c.quadraticCurveTo(xx + L / 2, yy - 3, xx + L, yy - 1); c.stroke(); }
    rs(c);
    c.fillStyle = 'rgba(120,90,50,.16)'; c.beginPath(); shore(-8); c.lineTo(e + 2, RH); c.bezierCurveTo(c2x, c2y, c1x, c1y, s0, GY - 2); c.closePath(); c.fill(); // sable mouillé
    c.strokeStyle = 'rgba(255,250,240,.9)'; c.lineWidth = 2.4; c.beginPath(); shore(0); c.stroke();
    c.strokeStyle = 'rgba(255,250,240,.4)'; c.lineWidth = 1.4; c.beginPath(); shore(9); c.stroke();
    sv(c); c.setLineDash([2, 3, 6, 4]); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1; c.beginPath(); shore(17); c.stroke(); c.setLineDash([]); rs(c);
    if (R() < 0.5) for (let k = 0; k < 3; k++) { const rx = s0 - 30 + R() * 40, ry = GY + 30 + R() * 40; rock(c, [rx, ry, rx + 3, ry - 5, rx + 9, ry - 6, rx + 12, ry], shade(P.rock, -0.1)); }
    const gl = 80 + R() * 70, gd = 8 + R() * 10;
    c.fillStyle = vgrad(c, GY - 2, GY + gd + 4, [P.grass, shade(P.grass, -0.18)]); c.beginPath(); c.moveTo(0, GY - 2); c.lineTo(gl, GY - 2); c.quadraticCurveTo(gl * 0.8, GY + gd, 0, GY + gd + 2); c.closePath(); c.fill();
    for (let k = 0; k < 4; k++) tuft(c, 6 + R() * gl * 0.8, GY + 2 + R() * gd, shade(P.grass, -0.32));
    seaBoats(c, e + 20, W - 90, hz, rng(i * 53 + 9));
    A.push(1, 290, 104, 60, 1, 250, 88, 40);
  } else if (P.kind === 'ocean') {
    // pont de plateforme : tôles larmées, soudures, rivets, bord peint
    const de = Math.max(206, rowGeo(i).bt.x + rowGeo(i).bt.w + 8) + Math.round(R() * 10), top = GY - 4, dh = RH - top;
    c.fillStyle = vgrad(c, top, RH, ['#aeb7be', '#8a959e']); c.fillRect(0, top, de, dh);
    const pw = 30 + Math.round(R() * 10), ph = 22 + Math.round(R() * 6);
    for (let yy = top; yy < RH; yy += ph) for (let xx = ((yy / ph) & 1) * -pw / 2; xx < de; xx += pw) { c.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; c.fillRect(xx, yy, pw, ph); }
    c.fillStyle = 'rgba(40,50,60,.22)'; // motif larmé
    for (let yy = top + 3; yy < RH; yy += 5) for (let xx = ((yy / 5) & 1) * 3; xx < de; xx += 6) c.fillRect(xx, yy, 2.2, 0.8);
    c.strokeStyle = 'rgba(40,52,64,.35)'; c.lineWidth = 0.8; c.beginPath();
    for (let yy = top; yy < RH; yy += ph) { c.moveTo(0, yy + 0.5); c.lineTo(de, yy + 0.5); for (let xx = ((yy / ph) & 1) * -pw / 2; xx < de; xx += pw) { c.moveTo(xx + 0.5, yy); c.lineTo(xx + 0.5, yy + ph); } }
    c.stroke();
    texture(c, 0.18, () => c.rect(0, top, de, dh), 0, top, de, dh);
    c.fillStyle = 'rgba(110,70,40,.16)'; for (let k = 0; k < 6; k++) { ell(c, R() * de, top + 8 + R() * 44, 3 + R() * 8, 1.2 + R()); c.fill(); } // rouille, traces
    c.fillStyle = 'rgba(242,183,5,.75)'; c.fillRect(0, top + dh - 14, de - 8, 1.5); // allée peinte
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(0, top, de, 1.2);
    c.fillStyle = '#56616b'; c.fillRect(de - 2, top, 6, dh);
    c.fillStyle = '#e0a800'; for (let yy = top + 2; yy < RH; yy += 12) c.fillRect(de - 2, yy, 6, 6);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(de + 4, top, 3, dh);
    A.push(1, 280, 100, 70, 1, 230, 118, 40);
  } else {
    // sol au bord légèrement ondulé, propre à chaque ligne
    const ph1 = R() * 6, am = 1.5 + R() * 2;
    const land = () => { c.beginPath(); c.moveTo(0, RH); for (let x = 0; x <= W; x += 6) c.lineTo(x, GY - 1 + Math.sin(x * 0.03 + ph1) * am * (x > 150 ? 1 : 0.3)); c.lineTo(W, RH); c.closePath(); };
    land(); c.fillStyle = vgrad(c, GY, RH, [shade(P.ground, 0.1), P.ground, P.ground2]); c.fill();
    sv(c); land(); c.clip(); c.fillStyle = lgrad(c, 0, GY, W, RH, 'rgba(255,216,160,.12)', 'rgba(90,70,110,.07)'); c.fillRect(0, GY - 6, W, RH - GY + 6); rs(c);
    texture(c, P.kind === 'desert' ? 0.11 : th === 'mount' ? 0.1 : 0.13, land, 0, GY - 6, W, RH - GY + 6);
    sv(c); land(); c.clip();
    c.fillStyle = vgrad(c, GY - 4, GY + 6, [shade(P.grass, 0.1), hexA(P.ground, 0)]); c.fillRect(0, GY - 4, W, 10);
    if (P.kind === 'desert') { // dunes : crêtes ombrées et rides du vent
      for (let k = 0; k < 3; k++) {
        const cx = R() * W, cy = GY + 14 + R() * 36, rw = 40 + R() * 60;
        c.fillStyle = 'rgba(150,95,40,.13)'; c.beginPath(); c.moveTo(cx - rw, cy + 8); c.quadraticCurveTo(cx - rw * 0.2, cy - 10, cx + rw * 0.3, cy - 4); c.quadraticCurveTo(cx + rw * 0.1, cy + 2, cx + rw, cy + 8); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(255,245,220,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - rw, cy + 8); c.quadraticCurveTo(cx - rw * 0.2, cy - 10, cx + rw * 0.3, cy - 4); c.stroke();
      }
      c.lineWidth = 0.8; for (let k = 0; k < 11; k++) { const yy = GY + 6 + R() * (RH - GY - 8), xx = R() * W, L = 14 + R() * 26; c.strokeStyle = 'rgba(140,90,40,.18)'; c.beginPath(); c.moveTo(xx, yy); c.bezierCurveTo(xx + L * 0.3, yy - 2, xx + L * 0.6, yy + 2, xx + L, yy); c.stroke(); }
    } else if (th === 'peak') { // éboulis : pierres éclairées par-dessus, ombrées par-dessous ; névés
      for (let k = 0; k < 4; k++) { const sx = R() * W, sy = GY + 10 + R() * 40; ell(c, sx, sy, 10 + R() * 18, 2.5 + R() * 2.5); c.fillStyle = 'rgba(250,252,255,.8)'; c.fill(); ell(c, sx + 2, sy + 1.2, 8 + R() * 10, 1.2); c.fillStyle = 'rgba(150,170,205,.35)'; c.fill(); }
      for (let k = 0; k < 45; k++) { const sx = R() * W, sy = GY + 4 + Math.pow(R(), 0.8) * (RH - GY - 4), r = 0.8 + R() * 2.4 * (0.4 + (sy - GY) / (RH - GY)); ell(c, sx + 0.4, sy + 0.5, r, r * 0.6); c.fillStyle = 'rgba(50,38,28,.3)'; c.fill(); ell(c, sx, sy, r, r * 0.6); c.fillStyle = R() < 0.5 ? shade(P.ground, 0.18) : shade(P.ground, -0.08); c.fill(); }
    } else if (th === 'mount') { // alpage : gravier des sentiers, névés, rochers
      c.strokeStyle = 'rgba(235,225,200,.55)'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); const py0 = GY + 20 + R() * 20; c.moveTo(150, py0); c.bezierCurveTo(200, py0 - 10, 240, py0 + 18, W, py0 + 6 - R() * 20); c.stroke();
      c.fillStyle = 'rgba(120,110,95,.35)'; for (let k = 0; k < 30; k++) { const t = R(), xx = 150 + t * (W - 150), yy = py0 + (R() - 0.5) * 5 + Math.sin(t * 3) * 6; c.fillRect(xx, yy, 1 + R(), 1); }
      for (let k = 0; k < 3; k++) { const sx = 150 + R() * (W - 150), sy = GY + 12 + R() * 30; ell(c, sx, sy, 8 + R() * 14, 2 + R() * 2); c.fillStyle = 'rgba(252,253,255,.85)'; c.fill(); }
      for (let k = 0; k < 7; k++) tuft(c, R() * W, GY + 6 + R() * 46, shade(P.ground, -0.25));
      c.fillStyle = 'rgba(255,255,255,.07)'; for (let k = 0; k < 5; k++) { const yy = GY + 8 + k * 11; c.fillRect(0, yy, W, 4); } // fauche de la prairie
      const fl = ['#ffffff', '#ffe066', '#c79be8', '#ff8aa0']; for (let k = 0; k < 18; k++) { c.fillStyle = fl[k % 4]; circ(c, 140 + R() * (W - 150), GY + 6 + R() * 48, 0.75); c.fill(); }
      for (let k = 0; k < 5; k++) { const rx = 140 + R() * (W - 150), ry = GY + 14 + R() * 40, s = 3 + R() * 4; rock(c, [rx - s, ry, rx - s * 0.5, ry - s * 0.9, rx + s * 0.6, ry - s, rx + s, ry], P.rock); }
    } else { // steppe : touffes denses, cailloux
      for (let k = 0; k < 13; k++) tuft(c, R() * W, GY + 6 + R() * 48, shade(P.ground, -0.28));
      c.fillStyle = shade(P.ground, -0.2); for (let k = 0; k < 20; k++) { ell(c, R() * W, GY + 8 + R() * 48, 0.8 + R() * 1.6, 0.7); c.fill(); }
      const fl = ['#ffe066', '#ffffff']; for (let k = 0; k < 8; k++) { c.fillStyle = fl[k % 2]; circ(c, 130 + R() * (W - 260), GY + 10 + R() * 40, 1.2); c.fill(); }
    }
    rs(c);
    if (WATERY[lk]) waterPatch(c, 250, W, P);
  }
  // couloir de la navette + quai d'arrêt
  // voie de service du minibus + arrêt devant l'hélisurface
  const g = rowGeo(i);
  if (P.kind !== 'ocean') { const g0 = rowGeo(i), vx0 = g0.px + 40, vx1 = Math.min(g0.bt.x - 6, W - 130, P.kind === 'coast' ? 214 : W); if (vx1 - vx0 > 14) backVeg(c, th, P, rng(i * 71 + THK.indexOf(th) * 5 + 3), vx0, vx1); }
  if (NOTERM) ntRowStatic(c, P, rng(i * 89 + THK.indexOf(th) * 7 + 5), i, g, th);
  else if (NOBUS) nbRowStatic(c, P, R, i, g, th);
  else { shelterStatic(c, P, R, i); serviceRoad(c, 0, RH, 292 + i * RH, false); busStop(c); }
  // aire de l'hélisurface, potelet de l'étiquette, cabine d'exploitation (le nom n'est plus sous la piste)
  // destination d'abord : son eau et son décor ne recouvrent jamais l'aire ni la cabine
  if (ACCM) { const r0 = lastLo && lastLo.rows && lastLo.rows[i]; destStatic(c, W, P, th, lk, rng(i * 61 + 9), r0 ? destGeo(r0, W) : { x: Math.round(W * 0.6) }); }
  padRec = { x: W - 46, y: LY, r: 13 }; (LM[lk] || LM.island)(c, W - 46, P, R, W, A); rowPad[i] = padRec; padRec = null;
  texture(c, 0.07, () => c.rect(W - 130, 0, 130, GY + 4), W - 130, 0, 130, GY + 4);
  apronStatic(c, g, P, th, R, i);
  if (g.mx) mxPost(c, g.mx.x + g.mx.w / 2 - 4, g.mx.y + 4, g.mx.y + g.mx.h - 2);
  kioskBody(c, g.bt.x, g.bt.y, g.bt.w, g.bt.h, P.accent, th);
  rowStage(c, g, W, th, P, i);
  // ombres longues des volumes de la ligne (abri, cabine) + lumière rasante sur le sol
  if (!NOBUS) longShadow(c, SHEL.x + 2, SHEL.gy + 0.5, SHEL.w - 2, SHEL.gy - SHEL.top, 0.16, 0.5);
  if (!(NOTERM && i === 0)) { c.fillStyle = vgrad(c, 0, 3, ['rgba(30,20,40,.13)', 'rgba(30,20,40,0)']); c.fillRect(0, 0, W, 3); } // -51 : séparateur fin entre lignes
  if (NOTERM) rowVerge(c, W, th, P, i); // décor de premier plan, par-dessus le bas de l'aire
  // nom de la ligne tracé au doigt DANS LE SABLE DE LA PLAGE (bande de premier plan), à droite de la piste,
  // avant le chef et la cabine : jamais sous la station, jamais sous les boutons
  { const nx = Math.max(84, Math.min(132, W * 0.34));
    const nw = Math.max(52, Math.min(84, g.mg.cx - 18 - nx));
    paintName(c, { x: nx, y: RH - 24, w: nw, h: 20 }, nm, rng(i * 31 + 7), P, th); }
  rowAnim[i] = A;
  gradeLayer(far, W, RH + 2 * PM, true); gradeLayer(o, W, RH, false);
  return o;
}
// étalonnage cuit une fois dans un calque (alpha préservé pour les calques ajourés)
// v6.4 : plus de filtre doré global (il voilait tout) ; à la place, un « piqué » cuit une fois par calque :
// courbe en S (noirs plus profonds, hautes lumières franches) + saturation, alpha préservé. Aucun coût par image.
const PUNCH = (() => { const L = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { const x = v / 255, s = x < 0.5 ? 0.5 * Math.pow(2 * x, 1.16) : 1 - 0.5 * Math.pow(2 - 2 * x, 1.16); L[v] = Math.round(255 * (x * 0.42 + s * 0.58)); } return L; })();
function punch(cv, sat, sz) {
  try {
    const x = cv.getContext('2d'), id = x.getImageData(0, 0, cv.width, cv.height), d = id.data, k = sat || 1.14, L = PUNCH;
    const Z = sz && SZN.on ? SZN : null, cw = cv.width;
    for (let p = 0; p < d.length; p += 4) {
      if (!d[p + 3]) continue;
      let r = L[d[p]], g = L[d[p + 1]], b = L[d[p + 2]];
      const l = (r * 77 + g * 150 + b * 29) >> 8;
      r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k;
      if (Z && g > r + 4 && g > b - 6 && g - (r < b ? r : b) > 16 && g < 235) { // v7 saisons : seul le végétal (verts) change
        const q = p >> 2, px = q % cw, py = (q / cw) | 0, n = vnoise(px, py, Z.cell), m = hash2(px >> 1, py >> 1), lf = (r * 77 + g * 150 + b * 29) >> 8;
        if (Z.snow > 0) { const cov = Z.snow * (lf < 95 ? 0.22 + 0.42 * n : Math.min(1, 0.72 + 0.4 * n)), s = 206 + lf * 0.2; r += (s - r) * cov; g += (s + 4 - g) * cov; b += (s + 16 - b) * cov; }
        else if (Z.fall > 0 && lf > 38) { const tree = lf < 110, t = Z.fall * (tree ? (lf < 70 ? 0.4 : 0.9) * (n < 0.8 ? 1 : 0.3) : 0.55 + 0.25 * n), red = tree && n < 0.35 ? Z.red : 0;
          const nr = tree ? g * (1.18 + red * 0.22) + 18 : g * 0.98 + 22, ng = tree ? g * (n < 0.55 ? 0.78 : 0.62) - red * 26 : g * 0.86, nb = b * (tree ? 0.42 : 0.6); r += (nr - r) * t; g += (ng - g) * t; b += (nb - b) * t; }
        else if (Z.dry > 0) { r += (g * 0.96 - r) * Z.dry * (0.6 + 0.4 * n); b *= 1 - 0.2 * Z.dry; }
        if (Z.bloom > 0 && m < Z.bloom * 0.07 && lf > 50 && lf < 190) { const fc = Z.fl[(m * 997 | 0) % Z.fl.length]; r = fc[0]; g = fc[1]; b = fc[2]; }
        else if (Z.lush > 0) { r -= r * 0.05 * Z.lush; g += (255 - g) * 0.06 * Z.lush; }
      }
      d[p] = r; d[p + 1] = g; d[p + 2] = b;
    }
    x.putImageData(id, 0, 0);
  } catch (_) { /* canvas indisponible : on garde le rendu brut */ }
}
function vnoise(x, y, cs) { // bruit de valeur lissé (taches de neige, bouquets de feuillage) : pas de damier
  const fx = x / cs, fy = y / cs, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, su = u * u * (3 - 2 * u), sv2 = v * v * (3 - 2 * v);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return 0.75 * ((a + (b - a) * su) * (1 - sv2) + (c + (d - c) * su) * sv2) + 0.25 * hash2(x >> 1, y >> 1);
}
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function gradeLayer(o, W, H, opaque) { punch(o.cv, opaque ? 0.97 : 1.06, 1); } // -52 : lointain atmosphérique mais vivant, ligne lumineuse

// bas de la barre flottante du haut (rang, argent, contrat, ×2, réglages) : le terminal se range dessous
let hudClear = 0, hudClearAt = -1e9; const GOAL_BAND = 34; let termClear = 0;
function measureHud() {
  const t = performance.now(); if (t - hudClearAt < 1000) return; hudClearAt = t;
  let m = 0, gb = 0;
  try {
    const wd = document.getElementById('world'), wt = wd ? Math.max(0, wd.getBoundingClientRect().top) : 0;
    const e = document.getElementById('hud');
    if (e) { const r = e.getBoundingClientRect(); if (r.height > 0 && r.top < 160 && r.bottom < 200) m = r.bottom - wt; }
    // la pilule « Prochain objectif » occupe une bande fixe sous le HUD (réservée même masquée : le terminal ne saute pas) ;
    // si elle passe exceptionnellement sur deux lignes, le terminal se tasse un peu plus
    const gl = document.getElementById('goal');
    if (m > 0 && gl) { gb = m + GOAL_BAND; const r = gl.getBoundingClientRect(); if (r.height > 0 && r.top < m + 40) gb = Math.max(gb, r.bottom - wt); }
  } catch (_) { /* rien */ }
  hudClear = Math.round(m / 4) * 4; termClear = Math.max(hudClear, Math.round(gb / 4) * 4);
}
// bâtiment du terminal : posé 10 px au-dessus de ses commandes (bouton « Niv. » + chef), qui reposent ainsi sur le parvis
// devant la façade, jamais sur le bâtiment ni sur son panneau ; il se tasse (82 à 100 px) pour rester sous le HUD
function termBox(Lo) {
  const t = Lo.terminal, bot = Lo.term.btn.y - 10, top = Math.max(t.y - 10, termClear + 4);
  const h = clamp(bot - top, 70, 100);
  return { x: t.x, y: bot - h, w: t.w, h };
}
// repères internes du terminal (version compacte quand il manque de hauteur)
function termParts(T) {
  const h = T.h, k = h < 96;
  return {
    k, roofH: k ? 16 : 18, glassY: k ? 18 : 20,
    pn: k ? { x: T.x + 36, y: T.y + 19, w: T.w - 44, h: 13 } : { x: T.x + 36, y: T.y + 22, w: T.w - 44, h: 14 },
    doorY: k ? 48 : 58, ctY: k ? h - 17 : h - 20, ctH: k ? 10 : 12, agY: k ? h - 22 : h - 26, pgY: k ? h - 5 : h - 6, pgH: k ? 3 : 4,
    cashY: k ? 9 : 11, cashRise: k ? 6 : 8, cashBig: false, tipY: k ? h - 20 : h - 22,
    lw: T.w >= 200 ? 40 : 32 // salon d'attente (sièges) entre la porte et les banques d'accueil
  };
}
// géométrie fixe de l'en-tête dérivée de la mise en page (partagée par le décor en cache et l'animation)
function headGeo(Lo) {
  const T = termBox(Lo), base = T.y + T.h, dy = base - 196;
  const tb = Lo.term.btn, tm = Lo.term.mgr;
  const tx = Math.min(0, Math.round(T.x - 12 - 138)); // tour de contrôle : décalée à gauche si le terminal la masquerait (écrans étroits)
  return { T, tp: termParts(T), base, dy, tx, H: Lo.head, plY1: Math.max(tb.y + tb.h, tm.cy + tm.r) + 5, beacon: { x: 118.5 + tx, y: 96 + dy } };
}

function buildHead(W, th, P, Lo) {
  const g = headGeo(Lo), H = g.H, dy = g.dy, T = g.T, tp = g.tp, base = g.base, o = mk(W, H + 30), R = rng(THK.indexOf(th) * 31 + 3);
  let c = o.c;
  if (!NSKY) { const g = c.createLinearGradient(0, 0, 0, base); g.addColorStop(0, P.sky[0]); g.addColorStop(0.42, P.sky[1]); g.addColorStop(0.75, P.sky[2]); g.addColorStop(1, P.sky[3]); c.fillStyle = g; c.fillRect(0, 0, W, H + 30); }
  // décor lointain dessiné pour un sol à y = 196 : on le décale pour qu'il rejoigne le pied du terminal
  sv(c); c.translate(0, dy);
  // soleil bas (fin d'après-midi) : disque, couronne, grand halo doré qui réchauffe tout le ciel gauche
  const sxp = W * 0.17, syp = 118;
  if (!NSKY) {
  c.fillStyle = rg(c, sxp, syp, W * 0.8, [hexA(P.sun, 0.42), hexA(P.sun, 0.12), hexA(P.sun, 0.02), hexA(P.sun, 0)]); c.fillRect(0, -dy - 10, W, base + 40);
  c.fillStyle = rg(c, sxp, syp, 70, ['rgba(255,246,220,.95)', 'rgba(255,220,160,.5)', 'rgba(255,200,130,0)']); c.fillRect(sxp - 80, syp - 80, 160, 160);
  sv(c); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,214,150,.05)';
  for (let k = 0; k < 9; k++) { const a = -0.9 + k * 0.22; c.beginPath(); c.moveTo(sxp, syp); c.arc(sxp, syp, W * 0.95, a, a + 0.07); c.closePath(); c.fill(); }
  rs(c);
  circ(c, sxp, syp, 13); c.fillStyle = '#fff1cf'; c.fill(); circ(c, sxp, syp, 10); c.fillStyle = '#fffaf0'; c.fill(); }
  // nuages en trois plans : lointains voilés près de l'horizon, puis moyens, puis grands cumulus dorés
  // cirrus d'altitude (traînées fines), puis cumulus en trois plans : lointains petits et voilés, moyens, grand cumulus
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineCap = 'round'; for (let k = 0; k < 5; k++) { const cx = R() * W, cy = 18 + R() * 40, L = 40 + R() * 70; c.lineWidth = 0.8 + R() * 1.4; c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + L * 0.5, cy - 3 - R() * 4, cx + L, cy + 1); c.stroke(); }
  for (let k = 0; k < 4; k++) goldCloud(c, W * (0.3 + k * 0.22) + R() * 20, 134 + R() * 12, 0.42 + R() * 0.16, R, NSKY ? 0.4 : 0.75, P.sky[2], mix('#ffffff', P.sun, 0.25));
  for (let k = 0; k < 2; k++) goldCloud(c, W * (0.42 + k * 0.36) + R() * 24, 84 + R() * 20, 0.8 + R() * 0.25, R, NSKY ? 0.5 : 0.95, P.sky[1]);
  goldCloud(c, W * 0.62 + R() * 30, 40 + R() * 10, 1.3, R, NSKY ? 0.5 : 1, P.sky[1]);
  c.fillStyle = vgrad(c, 140, 186, [hexA(P.sky[3], 0), hexA(mix(P.sky[3], '#ffffff', 0.3), 0.28)]); c.fillRect(0, 140, W, 46); // lueur fine de l'horizon
  // panorama
  if (P.kind === 'land') {
    ridge(c, W, 150, 62 + R() * 20, mix(P.far2, P.sky[2], 0.3), P.sky[2], R, true, 200);
    c.fillStyle = vgrad(c, 120, 186, [hexA(P.sky[2], 0), hexA(P.sky[2], 0.5)]); c.fillRect(0, 120, W, 66);
    ridge(c, W, 170, 40 + R() * 16, mix(P.far2, P.far, 0.6), P.sky[2], R, th !== 'south', 200);
    c.fillStyle = vgrad(c, 150, 190, [hexA(P.sky[2], 0), hexA(P.sky[2], 0.35)]); c.fillRect(0, 150, W, 40);
    mountain(c, -70, W * 0.48, W * 0.05, 122, 196, mix(P.far, '#2c3e5c', 0.12), true);
    for (let k = 0; k < 3; k++) { const sx = k * (W / 2.4) + 20 + R() * 40, h = 34 + R() * 22; mountain(c, sx - 75, sx + 75, sx, 186 - h, 194, mix(P.far, '#34465e', 0.15), th === 'peak' || th === 'mount'); }
    c.fillStyle = vgrad(c, 172, 202, [P.grass, P.ground]); c.beginPath(); c.moveTo(0, 186); c.quadraticCurveTo(W * 0.3, 172, W * 0.6, 182); c.quadraticCurveTo(W * 0.85, 190, W, 178); c.lineTo(W, 210); c.lineTo(0, 210); c.fill();
    for (let k = 0; k < 6; k++) pine(c, 8 + k * 14 + R() * 6, 192, 12 + R() * 6, mix(P.grass, '#1f4f33', 0.6), th !== 'south');
  } else if (P.kind === 'desert') {
    c.fillStyle = mix(P.far2, P.sky[2], 0.3); c.beginPath(); c.moveTo(0, 182); for (let xx = 0; xx <= W; xx += 60) c.quadraticCurveTo(xx + 30, 160 + R() * 10, xx + 60, 180); c.lineTo(W, 210); c.lineTo(0, 210); c.fill();
    // skyline : tours de verre avec reflets
    for (let k = 0; k < 14; k++) {
      const bx = k * 28 + R() * 10, bh = 20 + R() * 55, bw = 12 + R() * 8;
      c.fillStyle = mix(P.far, P.sky[1], 0.35); c.fillRect(bx, 182 - bh, bw, bh); (o.towers || (o.towers = [])).push([bx, 182 - bh + dy, bw, bh]);
      c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(bx, 182 - bh, bw * 0.35, bh);
      c.fillStyle = 'rgba(255,240,200,.35)'; for (let yy = 182 - bh + 5; yy < 178; yy += 6) c.fillRect(bx + bw * 0.5, yy, bw * 0.35, 1.5);
    }
    // grande tour en aiguille
    const tx = W * 0.12; c.fillStyle = mix(P.far, P.sky[1], 0.15); o.needle = [tx, 50 + dy];
    poly(c, [tx - 9, 182, tx + 9, 182, tx + 5, 120, tx + 2, 80, tx + 0.6, 50, tx - 0.6, 50, tx - 2, 80, tx - 5, 120]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; poly(c, [tx - 9, 182, tx - 3, 182, tx - 1, 80, tx - 0.6, 50, tx - 2, 80, tx - 5, 120]); c.fill();
    c.fillStyle = vgrad(c, 180, 202, [P.ground, P.ground2]); c.fillRect(0, 182, W, 28);
    c.fillStyle = '#6d6a66'; c.fillRect(0, 188, W, 7); c.fillStyle = '#fff2c2'; for (let xx = 4; xx < W; xx += 16) c.fillRect(xx, 191, 7, 1.2);
    palm(c, 20, 200, 26, -4); palm(c, 74, 200, 22, 4);
  } else {
    VL = o.vl = []; coastFar(c, W, 159, P, R, 1, 1.6, P.kind === 'ocean'); coastFar(c, W, 159, P, R, -1, 1.1, P.kind === 'ocean'); VL = null;
    { const g = c.createLinearGradient(0, 158, 0, 202); g.addColorStop(0, mix(P.water[1], P.sky[3], 0.5)); g.addColorStop(0.35, mix(P.water[1], P.water[0], 0.35)); g.addColorStop(1, P.water[0]); c.fillStyle = g; c.fillRect(0, 158, W, 52); }
    if (!NSKY) { c.fillStyle = rg(c, sxp, 160, W * 0.5, [hexA(P.sun, 0.5), hexA(P.sun, 0.15), hexA(P.sun, 0)]); c.fillRect(0, 158, W, 52); }
    c.fillStyle = hexA(mix(P.sky[3], '#fff2dc', 0.5), 0.85); c.fillRect(0, 158, W, 1.2);
    c.fillStyle = 'rgba(255,240,215,.35)'; for (let k = 0; k < 16; k++) c.fillRect(R() * W, 164 + R() * 28, 6 + R() * 12, 1);
    // chemin de lumière du soleil sur l'eau (paillettes dorées qui s'élargissent vers nous)
    for (let k = 0; k < 40; k++) { const t = R(), yy = 159 + t * 30, sp = 4 + t * 26; if (NSKY) { R(); R(); R(); continue; } c.fillStyle = R() < 0.5 ? 'rgba(255,236,190,.85)' : 'rgba(255,210,140,.7)'; c.fillRect(sxp + (R() - 0.5) * 2 * sp, yy, 2 + R() * 7 * (0.4 + t), 0.9 + t * 0.6); }
    if (P.kind === 'ocean') { c.strokeStyle = P.far; c.lineWidth = 1.5; for (let k = 0; k < 2; k++) { const rx = 30 + k * 56; c.beginPath(); c.moveTo(rx, 160); c.lineTo(rx, 148); c.lineTo(rx + 14, 148); c.lineTo(rx + 14, 160); c.moveTo(rx + 10, 148); c.lineTo(rx + 12, 136); c.stroke(); } }
    c.fillStyle = vgrad(c, 182, 202, [P.ground, P.ground2]); c.fillRect(0, 186, W, 24);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(0, 186, W, 1.5);
  }
  if (stg('signature')) signature(c, P2.bk, 2, 92 + g.tx, P);
  rs(c);
  // premier plan sur un calque à part : les nuages animés passent entre le décor lointain et les bâtiments
  o.fg = mk(W, H); c = o.fg.c;
  // tarmac : du pied des bâtiments jusqu'au bas de l'en-tête
  const ty = base - 2;
  c.fillStyle = vgrad(c, ty, H, th === 'north' ? ['#a8a4a0', '#8a8784', '#76736f'] : ['#65666c', '#53555c', '#44464d']); c.fillRect(0, ty, W, H - ty);
  texture(c, 0.13, null, 0, ty, W, H - ty);
  tarmacDetail(c, 0, ty + 4, W, H - 6, W + 3, 0.9);
  c.fillStyle = lgrad(c, 0, 0, W, 0, hexA(P.sun, 0.1), 'rgba(20,24,50,.08)'); c.fillRect(0, ty, W, H - ty);
  c.strokeStyle = 'rgba(20,26,32,.22)'; c.lineWidth = 0.6; c.beginPath(); for (let xx = 34; xx < W; xx += 46) { c.moveTo(xx, ty + 2); c.lineTo(xx - 8, H); } c.moveTo(0, ty + (H - ty) * 0.45); c.lineTo(W, ty + (H - ty) * 0.45); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.04)'; for (let k = 0; k < 40; k++) { c.fillRect(R() * W, ty + 4 + R() * (H - ty - 8), 2 + R() * 3, 1); }
  c.fillStyle = 'rgba(0,0,0,.06)'; for (let k = 0; k < 6; k++) { ell(c, R() * W, ty + 10 + R() * (H - ty - 20), 12 + R() * 14, 3); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(0, ty, W, 2);
  if (th === 'north') {
    c.fillStyle = 'rgba(40,50,60,.2)'; for (let yy = ty + 3; yy < H; yy += 5) for (let xx = ((yy / 5) & 1) * 3; xx < W; xx += 6) c.fillRect(xx, yy, 2.2, 0.8);
    c.strokeStyle = 'rgba(30,40,50,.3)'; c.lineWidth = 0.8; c.beginPath(); for (let yy = ty + 24; yy < H; yy += 24) { c.moveTo(0, yy); c.lineTo(W, yy); } for (let xx = 30; xx < W; xx += 40) { c.moveTo(xx, ty); c.lineTo(xx, H); } c.stroke();
  }
  c.fillStyle = HONEY; for (let xx = 90; xx < W; xx += 22) c.fillRect(xx, H - 5, 12, 2);
  { const ly = H - 15; c.fillStyle = 'rgba(8,8,12,.6)'; c.fillRect(RD1 + 8, ly - 1.2, W - RD1 - 8, 3.4); c.fillStyle = '#f0bd38'; c.fillRect(RD1 + 8, ly - 0.2, W - RD1 - 8, 1.4); // ligne de guidage
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let xx = RD1 + 12; xx < W; xx += 9) c.fillRect(xx, ly - 0.2, 3, 1.4); } // usure
  // parvis du terminal : bande claire et dégagée qui accueille le bouton « Niv. » et le chef du terminal
  const px0 = Math.min(T.x - 10, Lo.term.mgr.cx - Lo.term.mgr.r - 14), py1 = g.plY1;
  c.fillStyle = SHC + '.24)'; rr(c, px0 + 5, ty + 4, W - px0, py1 - ty, 8); c.fill();
  c.fillStyle = lgrad(c, px0, ty, W, py1, '#ebe2d2', '#cbbfae'); rr(c, px0, ty, W - px0 + 8, py1 - ty, 8); c.fill();
  texture(c, 0.1, () => rr(c, px0, ty, W - px0 + 8, py1 - ty, 8), px0, ty, W - px0 + 8, py1 - ty);
  sv(c); rr(c, px0, ty, W - px0 + 8, py1 - ty, 8); c.clip();
  { const sw = 24, sh = 12; for (let yy = ty + 2, r = 0; yy < py1; yy += sh, r++) for (let xx = px0 - (r % 2) * sw / 2; xx < W; xx += sw) { const v = R(); c.fillStyle = v < 0.3 ? 'rgba(120,96,70,.06)' : v < 0.55 ? 'rgba(255,250,240,.1)' : 'rgba(0,0,0,0)'; c.fillRect(xx, yy, sw, sh); }
    c.strokeStyle = 'rgba(120,100,80,.2)'; c.lineWidth = 0.45; c.beginPath(); for (let yy = ty + 2, r = 0; yy < py1; yy += sh, r++) { c.moveTo(px0, yy + 0.2); c.lineTo(W, yy + 0.2); for (let xx = px0 - (r % 2) * sw / 2; xx < W; xx += sw) { c.moveTo(xx + 0.2, yy); c.lineTo(xx + 0.2, Math.min(py1, yy + sh)); } } c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.beginPath(); for (let yy = ty + 2; yy < py1; yy += sh) { c.moveTo(px0, yy + 0.9); c.lineTo(W, yy + 0.9); } c.stroke(); }
  c.fillStyle = vgrad(c, ty, ty + 14, [SHC + '.26)', SHC + '0)']); c.fillRect(px0, ty, W - px0 + 8, 14); // ombre du terminal sur le parvis
  rs(c);
  c.fillStyle = '#b3a795'; rr(c, px0, py1 - 4, W - px0 + 8, 4, 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(px0 + 6, ty + 1, W - px0, 1.5);
  // dépose minibus : tête de la voie de service, poste de stationnement marqué, cheminement piéton vers l'accueil
  const sy = Lo.shPad.y, gy0 = sy + BUS_G;
  if (NOBUS) nbHeadStatic(c, g, Lo, W, H, th, P, R, px0, ty);
  else { const wx0 = RD1, wx1 = px0 + 6, wy0 = gy0 - 20, wy1 = ty + 18, ww = 10;
    poly(c, [wx0 - 2, wy0 + 1, wx1, wy1 + 1, wx1, wy1 + ww + 1, wx0 - 2, wy0 + ww + 1]); c.fillStyle = 'rgba(10,20,30,.18)'; c.fill();
    poly(c, [wx0 - 2, wy0, wx1, wy1, wx1, wy1 + ww, wx0 - 2, wy0 + ww]); c.fillStyle = lgrad(c, wx0, 0, wx1, 0, 'rgba(205,210,212,.9)', 'rgba(222,225,226,.9)'); c.fill();
    c.strokeStyle = 'rgba(150,160,168,.6)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(wx0 - 2, wy0); c.lineTo(wx1, wy1); c.moveTo(wx0 - 2, wy0 + ww); c.lineTo(wx1, wy1 + ww); c.stroke();
    const n = Math.floor((wx1 - wx0) / 6); c.strokeStyle = 'rgba(120,130,140,.35)'; c.lineWidth = 0.5; c.beginPath();
    for (let k = 1; k < n; k++) { const u = k / n, xx = lerp(wx0 - 2, wx1, u), yy = lerp(wy0, wy1, u); c.moveTo(xx, yy); c.lineTo(xx, yy + ww); } c.stroke();
    for (const u of [0.32, 0.68]) { const xx = lerp(wx0, wx1, u), yy = lerp(wy0, wy1, u); for (const dy0 of [-1.5, ww + 1.5]) { c.fillStyle = '#2f3b46'; c.fillRect(xx - 0.8, yy + dy0 - 4, 1.6, 4.5); c.fillStyle = '#f2c230'; c.fillRect(xx - 0.8, yy + dy0 - 3.2, 1.6, 1); } } // potelets
  }
  if (!NOBUS) { serviceRoad(c, gy0 - 40, H, gy0 - 40, true);
  c.strokeStyle = '#f2c230'; c.lineWidth = 1.2; c.setLineDash([3, 2.4]); poly(c, [Lo.colX - 12.5, gy0 + 3.5, Lo.colX + 13.5, gy0 + 3.5, Lo.colX + 25, gy0 - 27, Lo.colX - 1, gy0 - 27]); c.stroke(); c.setLineDash([]);
  sv(c); c.translate(Lo.colX + 0.5, gy0 + 10); c.scale(1, 1.3); c.fillStyle = '#f2c230'; c.font = '800 6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BUS', 0, 0); rs(c); }
  // avitailleur garé sur le tarmac, agent de piste en gilet haute visibilité
  const tvH = th === 'mount' || th === 'peak' ? 'chalet' : th === 'city' ? 'glass' : th === 'north' ? 'rig' : 'std';
  headStageBack(c, g, W, th, P, Lo, tvH);
  fuelTruck(c, 4, base + 26);
  if (!NOBUS) for (const [cx, cy] of [[66, base + 30], [72, base + 31.5]]) { c.fillStyle = 'rgba(10,10,16,.3)'; ell(c, cx + 1.4, cy + 0.4, 2.6, 0.8); c.fill(); poly(c, [cx - 1.8, cy, cx + 1.8, cy, cx + 0.5, cy - 5, cx - 0.5, cy - 5]); c.fillStyle = '#ff6a1a'; c.fill(); c.fillStyle = '#ffffff'; c.fillRect(cx - 1.1, cy - 2.8, 2.2, 0.9); c.fillStyle = '#3a3f46'; c.fillRect(cx - 2.4, cy - 0.4, 4.8, 0.9); } // cônes
  // cabines d'exploitation du minibus (sur le tarmac, dalle béton) et de l'accueil (sur le parvis) ; potelet de visite du minibus
  if (NOBUS) kioskBody(c, Lo.term.btn.x, Lo.term.btn.y, Lo.term.btn.w, Lo.term.btn.h, P.accent, th);
  else { const sb = Lo.shuttle.btn, tb = Lo.term.btn, sm = Lo.shuttle.mgr;
    c.fillStyle = 'rgba(10,20,30,.16)'; rr(c, sm.cx - sm.r - 4, sb.y + sb.h - 12, sb.x + sb.w + 10 - (sm.cx - sm.r - 4), 16, 3); c.fill();
    c.fillStyle = vgrad(c, sb.y + sb.h - 13, sb.y + sb.h + 3, ['#c9ced1', '#b1b8bc']); rr(c, sm.cx - sm.r - 6, sb.y + sb.h - 14, sb.x + sb.w + 10 - (sm.cx - sm.r - 6), 16, 3); c.fill();
    kioskBody(c, sb.x, sb.y, sb.w, sb.h, P.accent, th); kioskBody(c, tb.x, tb.y, tb.w, tb.h, P.accent, th);
    const smx = Lo.shuttle.mx; if (smx) { // potence sur le trottoir : bras au-dessus du poste du minibus, crochet de l'étiquette
      const px = RD0 - 4, hy = smx.y + 4, hx = smx.x + smx.w / 2;
      c.fillStyle = 'rgba(10,16,22,.25)'; ell(c, px + 1.5, Lo.shPad.y + 8, 4, 1.2); c.fill();
      c.fillStyle = lgrad(c, px - 1.4, 0, px + 1.4, 0, '#e6b400', '#a37f00'); c.fillRect(px - 1.4, hy - 1, 2.8, Lo.shPad.y + 8 - hy + 1);
      c.fillStyle = '#1d2024'; for (let yy = hy + 4; yy < Lo.shPad.y + 6; yy += 6) c.fillRect(px - 1.4, yy, 2.8, 2.6);
      c.fillStyle = '#5d666d'; c.fillRect(px - 1.4, hy - 1.8, hx - px + 3, 1.8); c.fillRect(hx - 0.4, hy - 0.2, 0.8, 3); } }
  // tour de contrôle (même dessin, posée au sol)
  sv(c); c.translate(g.tx, dy);
  longShadow(c, 112, 198, 13, 96, 0.26, 0.7); aoFoot(c, 108, 198, 21, 0.4);
  c.fillStyle = lgrad(c, 112, 0, 125, 0, '#fbf3e4', '#c2b29c'); c.fillRect(112, 126, 13, 72); texture(c, 0.3, () => c.rect(112, 126, 13, 72), 112, 126, 13, 72);
  c.fillStyle = 'rgba(0,0,0,.08)'; for (let yy = 136; yy < 196; yy += 10) c.fillRect(112, yy, 13, 1);
  c.fillStyle = lgrad(c, 102, 110, 135, 126, '#f6d4a4', '#2a3f52'); poly(c, [102, 110, 135, 110, 130, 126, 107, 126]); c.fill();
  c.fillStyle = '#9aa3aa'; for (let k = 0; k < 4; k++) c.fillRect(108 + k * 7, 110, 0.8, 16);
  c.fillStyle = 'rgba(255,255,255,.55)'; poly(c, [106, 112, 112, 112, 110, 124, 108, 124]); c.fill();
  c.fillStyle = INK; rr(c, 99, 104, 39, 6, 2); c.fill(); c.fillRect(106, 126, 25, 3);
  c.fillStyle = P.accent; c.fillRect(99, 108, 39, 2);
  c.strokeStyle = '#34424e'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(118.5, 104); c.lineTo(118.5, 96); c.moveTo(114, 100); c.lineTo(123, 100); c.stroke();
  // manche à air, collée à la tour (laisse la place à la bulle de la navette)
  c.strokeStyle = '#8a96a0'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(96, 198); c.lineTo(96, 170); c.stroke();
  for (let k = 0; k < 5; k++) { const x0 = 97 + k * 2.6, h0 = 4 - k * 0.45, h1 = 4 - (k + 1) * 0.45, m = 174 + k * 0.25; c.fillStyle = k % 2 ? '#ffffff' : '#ff6a1a'; poly(c, [x0, m - h0, x0 + 2.7, m + 0.25 - h1, x0 + 2.7, m + 0.25 + h1, x0, m + h0]); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,.15)'; poly(c, [97, 174, 110, 175.3, 110, 176.2, 97, 178]); c.fill();
  rs(c);
  // terminal : ossature béton, mur-rideau en verre réfléchissant, menuiseries alu
  const gy = tp.glassY, gx = T.x + 7, gw = T.w - 14, gh = T.h - gy - 2, gt = T.y + gy;
  const tv = th === 'mount' || th === 'peak' ? 'chalet' : th === 'city' ? 'glass' : th === 'north' ? 'rig' : 'std';
  longShadow(c, T.x, T.y + T.h + 1, T.w, T.h * 0.55, 0.22, 0.5); aoFoot(c, T.x - 6, T.y + T.h + 1, T.w + 12, 0.38);
  rr(c, T.x, T.y + 10, T.w, T.h - 10, 3);
  c.fillStyle = tv === 'chalet' ? lgrad(c, T.x, 0, T.x + T.w, 0, '#9a6a42', '#6a4428') : tv === 'glass' ? lgrad(c, T.x, 0, T.x + T.w, 0, '#7d8a95', '#4c5761') : tv === 'rig' ? lgrad(c, T.x, 0, T.x + T.w, 0, '#eeeae4', '#b9b6b4') : lgrad(c, T.x, 0, T.x + T.w, 0, '#fbf3e4', '#d3c2a8'); c.fill();
  if (tv === 'chalet') { c.fillStyle = 'rgba(40,22,10,.35)'; for (let yy = T.y + 14; yy < T.y + T.h; yy += 5) c.fillRect(T.x, yy, T.w, 0.8); }
  else if (tv === 'rig') { c.fillStyle = 'rgba(60,75,90,.16)'; for (let xx = T.x + 2; xx < T.x + T.w; xx += 3) c.fillRect(xx, T.y + 10, 0.8, T.h - 10); }
  texture(c, 0.2, () => rr(c, T.x, T.y + 10, T.w, T.h - 10, 3), T.x, T.y + 10, T.w, T.h - 10);
  if (tv === 'std') { // pilastres : assises de pierre, arête éclairée côté soleil
    for (const [px, pw] of [[T.x, 7], [T.x + T.w - 7, 7]]) { c.fillStyle = 'rgba(120,96,70,.28)'; for (let yy = T.y + 22; yy < T.y + T.h - 4; yy += 6) c.fillRect(px + 0.5, yy, pw - 1, 0.5);
      c.fillStyle = 'rgba(255,250,236,.7)'; c.fillRect(px + 0.4, T.y + 18, 0.8, T.h - 22); c.fillStyle = 'rgba(60,40,30,.18)'; c.fillRect(px + pw - 1.2, T.y + 18, 1.2, T.h - 22); } }
  c.fillStyle = vgrad(c, gt, gt + gh, tv === 'glass' ? ['#f3d3a6', '#b6c2c4', '#4e6b78', '#1d2f3c'] : ['#f2cf9e', '#a9b6bb', '#3e5867', '#1b2a38']); rr(c, gx, gt, gw, gh, 2); c.fill();
  sv(c); rr(c, gx, gt, gw, gh, 2); c.clip();
  c.fillStyle = lgrad(c, gx, 0, gx + gw, 0, 'rgba(255,200,130,.45)', 'rgba(80,90,140,.15)'); c.fillRect(gx, gt, gw, gh); // reflet du couchant
  c.fillStyle = 'rgba(255,240,215,.2)'; for (let k = 0; k < 3; k++) { const bx = gx + gw * (0.14 + k * 0.33); poly(c, [bx, gt, bx + 16 + k * 5, gt, bx - 16, gt + gh, bx - 32 - k * 5, gt + gh]); c.fill(); }
  c.fillStyle = 'rgba(255,245,225,.22)'; ell(c, gx + gw * 0.7, gt + 5, 24, 4.5); c.fill(); ell(c, gx + gw * 0.28, gt + 3, 15, 3); c.fill();
  c.fillStyle = vgrad(c, gt + gh * 0.45, gt + gh, ['rgba(255,196,120,0)', 'rgba(255,196,120,.3)']); c.fillRect(gx, gt, gw, gh); // salle éclairée chaudement
  rs(c);
  const mst = tv === 'glass' ? 11 : 22, mcol = tv === 'chalet' ? '#5a3a22' : tv === 'rig' ? '#8d989f' : '#c6ccd0';
  c.fillStyle = mcol; for (let xx = gx + 26; xx < gx + gw - 4; xx += mst) c.fillRect(xx, gt, tv === 'chalet' ? 2.2 : 1.3, gh);
  c.fillStyle = 'rgba(0,0,0,.28)'; for (let xx = gx + 27.3; xx < gx + gw - 4; xx += mst) c.fillRect(xx, gt, 0.6, gh);
  if (tv === 'glass') { c.fillStyle = 'rgba(210,225,235,.55)'; for (let yy = gt + 8; yy < gt + gh; yy += 9) c.fillRect(gx, yy, gw, 0.7); }
  c.fillStyle = '#aeb6bc'; c.fillRect(gx, gt, gw, 1.3);
  c.fillStyle = '#c6ccd0'; c.fillRect(gx, T.y + tp.doorY - 2, gw, 1.6);
  // porte coulissante vitrée
  const dh = T.h - tp.doorY - 2, dy0 = T.y + tp.doorY;
  c.fillStyle = '#8d979e'; c.fillRect(T.x + 8, dy0 - 1, 24, dh + 1);
  c.fillStyle = vgrad(c, dy0, dy0 + dh, ['#6d97ae', '#2a4a5d']); c.fillRect(T.x + 9.5, dy0, 21, dh);
  c.fillStyle = '#b9c1c6'; c.fillRect(T.x + 19.5, dy0, 1, dh);
  c.fillStyle = 'rgba(255,255,255,.25)'; poly(c, [T.x + 10, dy0 + dh, T.x + 14, dy0, T.x + 17, dy0, T.x + 13, dy0 + dh]); c.fill();
  c.fillStyle = '#e3e7ea'; c.fillRect(T.x + 17.4, dy0 + dh * 0.35, 0.8, dh * 0.3); c.fillRect(T.x + 21.8, dy0 + dh * 0.35, 0.8, dh * 0.3);
  // ombre portée sous l'acrotère
  c.fillStyle = vgrad(c, T.y + tp.roofH - 2, T.y + tp.roofH + 7, ['rgba(10,20,30,.38)', 'rgba(10,20,30,0)']); c.fillRect(gx, T.y + tp.roofH - 2, gw, 9);
  // toiture plate : bandeau en métal laqué, couvertine, liseré aux couleurs de la base
  const roofSt = tv === 'chalet' ? ['#4a3324', '#36251a', '#281b13'] : tv === 'glass' ? ['#3d4658', '#262e40', '#1b2130'] : tv === 'rig' ? ['#4f5866', '#383f4c', '#2a2f3a'] : ['#3a4458', INK, '#151b27'];
  rr(c, T.x - 5, T.y, T.w + 10, tp.roofH, 2.5); c.fillStyle = vgrad(c, T.y, T.y + tp.roofH, roofSt); c.fill();
  c.fillStyle = 'rgba(0,0,0,.18)'; for (let xx = T.x + 18; xx < T.x + T.w; xx += 26) c.fillRect(xx, T.y + 2, 0.6, tp.roofH - 5);
  c.fillStyle = 'rgba(255,222,170,.45)'; c.fillRect(T.x - 4, T.y + 0.6, T.w + 8, 1);
  c.fillStyle = tv === 'rig' ? '#e0a800' : tv === 'glass' ? '#d8b56a' : HONEY; c.fillRect(T.x - 5, T.y + tp.roofH - 2.6, T.w + 10, 1.4);
  c.fillStyle = tv === 'chalet' ? '#5a3a22' : '#efe6d4'; c.fillRect(T.x - 3, T.y + tp.roofH - 1.2, T.w + 6, 2); // corniche
  c.fillStyle = 'rgba(40,30,24,.35)'; for (let xx = T.x - 2; xx < T.x + T.w + 2; xx += 3) c.fillRect(xx, T.y + tp.roofH, 1.4, 0.8); // denticules
  if (tv === 'chalet') { // neige sur le toit : bourrelet arrondi, ombre bleutée, quelques coulures
    const sy0 = T.y - 5; c.beginPath(); c.moveTo(T.x - 7, T.y + 5);
    for (let xx = T.x - 7; xx <= T.x + T.w + 7; xx += 8) c.quadraticCurveTo(xx + 4, sy0 - 2 - ((xx * 13) % 5) * 0.4, xx + 8, sy0 + 0.5);
    c.quadraticCurveTo(T.x + T.w + 8, T.y + 5.5, T.x + T.w + 5, T.y + 5.5); c.lineTo(T.x - 5, T.y + 5.5); c.quadraticCurveTo(T.x - 8, T.y + 5.5, T.x - 7, T.y + 5); c.closePath(); c.fillStyle = vgrad(c, sy0 - 2, T.y + 5, ['#ffffff', '#e3ecf6']); c.fill();
    c.fillStyle = 'rgba(150,175,210,.55)'; c.fillRect(T.x - 5, T.y + 4.6, T.w + 10, 1);
    
  } else if (tv === 'glass') { c.fillStyle = '#9fb0bd'; c.fillRect(T.x - 5, T.y - 2, T.w + 10, 2); }
  // panneau d'affichage « À encaisser »
  const pn = tp.pn;
  // écran d'information derrière le vitrage, sous la toiture (bandeau sombre, sans cadre)
  c.fillStyle = 'rgba(8,12,16,.9)'; c.fillRect(pn.x, pn.y, pn.w, pn.h);
  c.fillStyle = 'rgba(255,255,255,.04)'; for (let yy = pn.y + 1.5; yy < pn.y + pn.h - 1; yy += 2) c.fillRect(pn.x + 1, yy, pn.w - 2, 0.6);
  c.fillStyle = 'rgba(190,200,210,.5)'; c.fillRect(pn.x, pn.y + pn.h, pn.w, 0.8);
  // jardinières au pied de la façade : bac en terre cuite, buis, lavande et bougainvillier
  rr(c, T.x - 2, T.y + T.h - 4, T.w + 4, 5, 2); c.fillStyle = lgrad(c, T.x, 0, T.x + T.w, 0, '#c9825e', '#9a5a3e'); c.fill();
  for (let xx = T.x + 2, k = 0; xx < T.x + T.w; xx += 7, k++) { const cl = k % 5 === 2 ? '#b85a8a' : k % 3 === 1 ? '#8c7bb8' : mix(SAGE, PINEG, 0.4); circ(c, xx, T.y + T.h - 4.5, 2.8); c.fillStyle = cl; c.fill(); circ(c, xx - 0.9, T.y + T.h - 5.6, 1.3); c.fillStyle = 'rgba(255,220,160,.45)'; c.fill(); }
  // auvent d'entrée en porte-à-faux (acier et verre ; bois au chalet, caillebotis sur le module offshore) au-dessus de la porte
  { const cy0 = T.y + tp.doorY - 7, x0 = T.x - 18, x1 = T.x + 36, fb = T.y + T.h;
    const postC = tv === 'chalet' ? '#5a3a22' : tv === 'rig' ? '#e0a800' : '#7d8992';
    for (const px of [x0 + 3]) { c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, px + 2, fb + 1, 4, 1.4); c.fill(); c.fillStyle = lgrad(c, px - 1, 0, px + 1.4, 0, shade(postC, 0.3), shade(postC, -0.25)); c.fillRect(px - 1, cy0 + 3, 2.2, fb - cy0 - 3); }
    c.strokeStyle = postC; c.lineWidth = 0.8; c.beginPath(); c.moveTo(T.x, cy0 - 10); c.lineTo(x0 + 6, cy0); c.stroke(); // tirant
    if (tv === 'glass') { rr(c, x0, cy0 - 1, x1 - x0, 3.6, 1); c.fillStyle = 'rgba(170,215,235,.75)'; c.fill(); c.fillStyle = '#5b6770'; c.fillRect(x0, cy0 + 2, x1 - x0, 1.2); }
    else { rr(c, x0, cy0, x1 - x0, 3.6, 1); c.fillStyle = vgrad(c, cy0, cy0 + 3.6, tv === 'chalet' ? ['#8a5a34', '#5a3a22'] : tv === 'rig' ? ['#9aa5ad', '#5d6870'] : ['#f2f4f5', '#a9b3ba']); c.fill(); }
    if (tv === 'rig') { c.fillStyle = '#e0a800'; for (let xx = x0 + 1; xx < x1 - 2; xx += 6) c.fillRect(xx, cy0 + 2.2, 3, 1.4); }
    if (tv === 'chalet') { c.fillStyle = '#ffffff'; rr(c, x0 - 1, cy0 - 2.4, x1 - x0 + 2, 3, 1.5); c.fill(); }
    c.fillStyle = 'rgba(255,240,200,.7)'; for (const lx of [x0 + 12, x0 + 30]) { c.fillRect(lx, cy0 + 3.6, 4, 0.9); } // spots
    c.fillStyle = vgrad(c, cy0 + 3.6, cy0 + 12, ['rgba(10,20,30,.25)', 'rgba(10,20,30,0)']); c.fillRect(T.x + 1, cy0 + 3.6, x1 - T.x - 1, 8);
  }

  // v7.7 : le bâtiment du haut devient le QG de la base — enseigne, vitrine boutique/change
  { const qx = T.x + T.w * 0.52, qw = T.w * 0.44;
    rr(c, qx, T.y + tp.roofH + 2, qw, 13, 3); c.fillStyle = 'rgba(10,24,40,.92)'; c.fill();
    c.fillStyle = '#f3c463'; c.font = '800 9px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    { const br = brandOf();
      if (br) { c.fillStyle = br.c1; c.fillRect(qx, T.y + tp.roofH + 2, qw, 2.4); brandLogo(c, br.logo, qx + 8, T.y + tp.roofH + 8.5, 5, br.c1, br.c2);
        c.fillStyle = '#f8f6f0'; c.fillText((br.name || 'QG').toUpperCase(), qx + qw / 2 + 5, T.y + tp.roofH + 8.5, qw - 22); }
      else c.fillText('QG · BOUTIQUE · CHANGE', qx + qw / 2, T.y + tp.roofH + 8.5, qw - 6); }
    // auvent rayé de la boutique au rez-de-chaussée
    const ay = T.y + T.h - 22;
    for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#f4ead2' : '#c8552e'; poly(c, [qx + k * qw / 8, ay, qx + (k + 1) * qw / 8, ay, qx + (k + 1) * qw / 8 + 2, ay + 5, qx + k * qw / 8 + 2, ay + 5]); c.fill(); }
    c.fillStyle = 'rgba(255,214,140,.85)'; c.fillRect(qx + 3, ay + 6, qw - 6, 12); // vitrine éclairée
    c.fillStyle = 'rgba(90,55,20,.8)'; for (let k = 0; k < 4; k++) c.fillRect(qx + 6 + k * qw / 4, ay + 9, qw / 5, 6); // présentoirs
  }
  headStageFront(c, g, W, th, P, Lo, tvH);
  gradeLayer(o, W, H + 30, true); gradeLayer(o.fg, W, H, false);
  return o;
}

/* ===================== hélicoptères : types génériques aux proportions réelles =====================
   l : monoturbine léger à patins ; t : biturbine utilitaire à patins (empennage à dérives) ; o : biturbine moyen offshore à roues ;
   r : secours en montagne (treuil, phare, bande haute visibilité) ; v : affaires (fenestron, train rentrant, vitres teintées).
   Unités : px à l'échelle 1, nez à droite, sol (patins / roues) à y = 13. */
const HT = {
  l: { body: c => { c.beginPath(); c.moveTo(-11, -3); c.bezierCurveTo(-11, -8, -6, -10.5, 1, -10.8); c.bezierCurveTo(9, -11, 15, -7, 17.5, -1); c.bezierCurveTo(18.5, 3, 16, 7.5, 10, 8.5); c.lineTo(-4, 8.5); c.bezierCurveTo(-9, 8.5, -11.5, 5, -11, -3); c.closePath(); },
    boom: [-10, -6, -30, -5, -30, -2.6, -10, 1.8], fin: [-25.5, -4.8, -30.5, -14, -27.6, -14.4, -23, -5], vfin: [-27, -2.8, -30.5, 2.5, -28.4, 2.6, -25.5, -2.5],
    stab: [-23.5, -2.5, 6.5, 1.5], ep: 0, cowl: [-8, -13.4, 13, 3.6], hx: 0.6, hy: -15.4, R: 23, tr: [-30.2, -8.8, 4.4], fen: null, ex: -9.6, ey: -11.8,
    gear: 's', cross: [-5, 9], bx: -2.5, by: -13.8, b2x: 1, b2y: 9, sx: -30.4, sy: -3.4, gx: -21, gy: -1.8, rx: -19.5, ry: -2.9,
    ws: c => { c.beginPath(); c.moveTo(4, -10.3); c.bezierCurveTo(10, -10.3, 15, -6.5, 16.9, -1); c.lineTo(9.5, -0.6); c.bezierCurveTo(7.5, -4, 5.5, -7, 4, -10.3); c.closePath(); },
    chin: c => { c.beginPath(); c.moveTo(16.6, 0.8); c.bezierCurveTo(17.2, 3.5, 15.6, 6, 12.8, 7); c.lineTo(11.5, 1.4); c.closePath(); },
    win: [[-4.5, -8.6, 7, 6.4, 1.5], [-9.6, -7.2, 3.8, 4.8, 1.3]], door: [-5.6, -9.6, 9.2, 17.2], seams: [3.6, -10] },
  t: { body: c => { c.beginPath(); c.moveTo(-12, -2); c.bezierCurveTo(-12, -9, -7, -11.8, 0, -11.8); c.bezierCurveTo(8, -12, 14, -9, 17, -3); c.bezierCurveTo(19, 1, 18, 6.5, 12, 8.6); c.lineTo(-6, 8.6); c.bezierCurveTo(-10, 8.6, -12, 5, -12, -2); c.closePath(); },
    boom: [-11, -8.6, -30, -7.2, -30, -4.4, -11, -2.4], fin: [-26, -6.8, -31.6, -15.4, -28.6, -15.8, -23.6, -7.2], vfin: [-28, -4.6, -31.2, -0.6, -29.4, -0.4, -26.6, -4.4],
    stab: [-28.5, -7.4, 7, 1.6], ep: 1, cowl: [-9, -15.2, 16, 4], hx: 0.5, hy: -17, R: 23.5, tr: [-31.2, -10.6, 4.6], fen: null, ex: -10.6, ey: -13.6,
    gear: 's', cross: [-6, 9], bx: -4, by: -15.6, b2x: 2, b2y: 9.4, sx: -31.8, sy: -5.4, gx: -25, gy: -6.9, rx: -19, ry: -5.6,
    ws: c => { c.beginPath(); c.moveTo(5, -11.6); c.bezierCurveTo(11, -11.6, 15.4, -8, 17, -3); c.lineTo(10, -2.2); c.bezierCurveTo(8, -5, 6.5, -8.5, 5, -11.6); c.closePath(); },
    chin: c => { c.beginPath(); c.moveTo(17.6, -0.6); c.bezierCurveTo(18.4, 2.5, 17, 6, 14, 7.4); c.lineTo(12.6, 0.6); c.closePath(); },
    win: [[-3, -9.2, 6, 6, 1.4], [-9.6, -8.6, 4.6, 5.4, 1.4]], door: [-4.4, -10.4, 9.6, 17.6], seams: [4.4, -11] },
  o: { body: c => { c.beginPath(); c.moveTo(-14, -2.5); c.bezierCurveTo(-14, -9.5, -9, -12, -1, -12); c.lineTo(8, -12); c.bezierCurveTo(13, -12, 17, -8.5, 19, -3.5); c.bezierCurveTo(20.5, 1, 19.5, 6, 14, 8); c.lineTo(-8, 8.5); c.bezierCurveTo(-12, 8.5, -14, 5, -14, -2.5); c.closePath(); },
    boom: [-13, -9.2, -31, -9.6, -31, -6.6, -13, -1.6], fin: [-27, -8.8, -32.6, -17, -29.6, -17.3, -24.6, -9.2], vfin: null,
    stab: [-27.6, -8.9, 6, 1.4], ep: 0, cowl: [-10, -15.4, 19, 3.8], hx: 0.5, hy: -17, R: 24, tr: [-31, -14.2, 4.2], fen: null, ex: -11.6, ey: -13.6,
    gear: 'w', wh: [[-3, 11, 2], [13.5, 11.2, 1.8]], bx: -6, by: -15.8, b2x: 0, b2y: 9, sx: -32.4, sy: -8.4, gx: -24, gy: -8.4, rx: -21, ry: -6.6,
    ws: c => { c.beginPath(); c.moveTo(9, -11.7); c.bezierCurveTo(14, -11.6, 17.3, -8, 18.7, -3.6); c.lineTo(12, -3); c.bezierCurveTo(11, -6.5, 10, -9, 9, -11.7); c.closePath(); },
    chin: c => { c.beginPath(); c.moveTo(19.4, -1.8); c.bezierCurveTo(19.8, 1.8, 18.4, 5.4, 15.4, 7); c.lineTo(14, 0); c.closePath(); },
    win: [[-11, -8.6, 3.6, 4, 0.8], [-6.2, -8.6, 3.6, 4, 0.8], [-1.4, -8.6, 3.6, 4, 0.8], [3.4, -8.6, 3.6, 4, 0.8]], door: [7.2, -10.6, 4.6, 13], seams: [-13, 6.8] },
  v: { body: c => { c.beginPath(); c.moveTo(-12, -2); c.bezierCurveTo(-12, -9, -6, -11.2, 1, -11.2); c.bezierCurveTo(10, -11.2, 16, -7, 19.5, -1.5); c.bezierCurveTo(20.5, 2.5, 17.5, 6.5, 11, 8); c.lineTo(-5, 8); c.bezierCurveTo(-10, 8, -12, 4.5, -12, -2); c.closePath(); },
    boom: [-11, -7.6, -27, -6.2, -27, -2.6, -11, 0.4], fin: [-24.5, -6.4, -31, -16.2, -28, -16.4, -22.5, -6.8], vfin: null,
    stab: [-24, -3.6, 6, 1.4], ep: 1, cowl: [-8, -14, 14, 3.4], hx: 0.6, hy: -15.6, R: 23, tr: null, fen: [-28.4, -4.6, 5], ex: -9.6, ey: -12.4,
    gear: 'w', wh: [[-3, 11.4, 1.6], [12.5, 11.6, 1.4]], bx: -2, by: -14.4, b2x: 3, b2y: 8.6, sx: -30.6, sy: -15.8, gx: -18.6, gy: -3.4, rx: -18, ry: -3.9,
    ws: c => { c.beginPath(); c.moveTo(5, -10.7); c.bezierCurveTo(11, -10.7, 16, -7, 18.6, -2); c.lineTo(11, -1.6); c.bezierCurveTo(9, -4.5, 7, -8, 5, -10.7); c.closePath(); },
    chin: null, win: [[-4.3, -8.2, 5.6, 4.6, 2.3], [-9.6, -7.8, 4.8, 4.2, 2.1]], door: [-5.2, -9.4, 7.6, 16.4], seams: [3.8, -10.6] }
};
HT.r = Object.assign({}, HT.t, { base: 'r', hv: 1, winch: 1, win: [[-9.6, -8.6, 4.6, 5.4, 1.4]] });
/* v7.1 (B12) : modèles de flotte et appareils d'exception. Chaque géométrie garde le même schéma (base : classe de peinture v6 ;
   drapeaux d'équipement : hv bande haute visibilité, winch treuil, flir boule thermique, spot projecteur, cam boule de prise de vue, tank réservoir ventral,
   ski skis, flt flotteurs, hook crochet de levage, spon flotteurs de secours, ems damier sanitaire, pro carénage du prototype, eng moteur à pistons apparent,
   truss poutre en treillis, prop hélice propulsive ; rot : rotors multiples [hx, hy, R, bas du mât] ; box : [ox, oy, w, h] du sprite si plus grand). */
HT.l.base = 'l'; HT.t.base = 't'; HT.o.base = 'o'; HT.v.base = 'v';
HT.m7 = Object.assign({}, HT.l, { base: 'l', tr: null, fen: [-29.2, -5.8, 4.6], vfin: null, fin: [-25, -5, -30.6, -15.4, -27.4, -15.8, -22.6, -5.2], stab: [-24.5, -2.4, 6, 1.4], ep: 1,
  win: [[-3.8, -8.9, 6.6, 7, 1.7], [-10, -7.6, 5.6, 5.8, 1.6]], sx: -30.8, sy: -15.4, door: [-5, -9.8, 9, 17.4] });
HT.al = Object.assign({}, HT.l, { base: 'l', hv: 1, winch: 1, spot: 1, R: 24, win: [[-9.6, -7.2, 3.8, 4.8, 1.3]] });
HT.r.flir = 1; HT.r.spot = 1;
HT.ems = Object.assign({}, HT.t, { base: 't', ems: 1, tr: null, fen: [-30, -7.6, 4.8], vfin: null, win: [[-3, -9.2, 6, 6, 1.4]], door: [-11, -10, 6.4, 16.6], sx: -31.4, sy: -16 });
HT.h19 = Object.assign({}, HT.o, { base: 'o', spon: 1, R: 26,
  win: [[-12.4, -8.6, 3, 3.8, 0.8], [-8.6, -8.6, 3, 3.8, 0.8], [-4.8, -8.6, 3, 3.8, 0.8], [-1, -8.6, 3, 3.8, 0.8], [2.8, -8.6, 3, 3.8, 0.8]] });
HT.cam = Object.assign({}, HT.l, { cam: 1 });
HT.hyd = Object.assign({}, HT.l, { flt: 1 });
HT.feu = Object.assign({}, HT.t, { tank: 1, base: 't' });
HT.pol = Object.assign({}, HT.t, { ski: 1, base: 't' });
HT.pro = Object.assign({}, HT.v, { pro: 1, base: 'v' });
/* client VIP attrapable : biturbine d'affaires haut de gamme dédié — fuselage allongé et fuselé, nez fin,
   trois hublots ovales teintés, fenestron cerclé, train rentrant (carénages fermés, rien ne pend en vol). */
HT.vx = { base: 'v', vipx: 1, tint: 1,
  body: c => { c.beginPath(); c.moveTo(-17, -2.5); c.bezierCurveTo(-17, -9.5, -11, -12.4, -2, -12.6); c.bezierCurveTo(8, -12.8, 17, -9.5, 22.5, -4); c.bezierCurveTo(25.5, -0.5, 24, 4.5, 18, 7.2); c.bezierCurveTo(12, 9.2, 2, 9.4, -6, 9); c.lineTo(-11, 8.6); c.bezierCurveTo(-15.5, 8.2, -17, 3.5, -17, -2.5); c.closePath(); },
  boom: [-15.5, -8.2, -39, -6.4, -39, -2.4, -15.5, 1.2], fin: [-35.5, -6.2, -42, -17.6, -38.4, -17.9, -32.5, -6.6], vfin: [-37.5, -2.6, -40.5, 1.6, -38.6, 1.8, -35.6, -2.4],
  stab: [-33.5, -3.4, 7.5, 1.4], ep: 1, cowl: [-11.5, -15.2, 20, 3.8], hx: 0, hy: -17.6, R: 27, tr: null, fen: [-39.2, -4.4, 5.2], ex: -13, ey: -13.2,
  gear: 'r', wh: [], bx: -3, by: -15.8, b2x: 4, b2y: 9.2, sx: -41.8, sy: -17.4, gx: -25, gy: -3.2, rx: -26.5, ry: -4.9,
  ws: c => { c.beginPath(); c.moveTo(6, -12); c.bezierCurveTo(13, -11.8, 19.5, -8, 22.8, -2.6); c.lineTo(13.5, -1.2); c.bezierCurveTo(11, -4.5, 8.5, -8.5, 6, -12); c.closePath(); },
  chin: c => { c.beginPath(); c.moveTo(23.4, -0.6); c.bezierCurveTo(24.2, 2.6, 22.4, 5.6, 19.4, 6.8); c.lineTo(18.4, 0.4); c.closePath(); },
  win: [[-14.2, -8.6, 5.2, 4.6, 2.3], [-8.2, -8.8, 5.6, 4.8, 2.4], [-1.8, -8.8, 5.6, 4.8, 2.4]], door: [-9.2, -9.8, 8.6, 17.6], seams: [5.2, -15.6],
  box: [50, 23, 88, 42] };
HT.eco = Object.assign({}, HT.l, { base: 'l', win: [], ws: c => { c.beginPath(); c.moveTo(-1, -10.4); c.bezierCurveTo(8, -11.6, 15.6, -7, 17, -1); c.lineTo(8.6, 0.6); c.bezierCurveTo(5, -3, 1, -6, -1, -10.4); c.closePath(); } });
HT.coax = Object.assign({}, HT.t, { base: 't', tr: null, fen: null, boom: [-11, -8.6, -27, -7.6, -27, -4.6, -11, -2.4], fin: [-24, -6.8, -28, -14.6, -25.8, -14.8, -22.4, -7.2],
  vfin: [-25, -4.6, -28, 0.6, -26.2, 0.8, -23.6, -4.4], stab: [-28, -7.4, 6, 1.6], ep: 1, rot: [[0.5, -16.6, 21, -15.2], [0.5, -21.2, 21, -16.6]], box: [36, 24, 64, 41], by: -22.6, sx: -28, sy: -14.4 });
HT.tan = { base: 't',
  body: c => { c.beginPath(); c.moveTo(-30, -4); c.bezierCurveTo(-30, -10, -28, -12.4, -24, -12.4); c.lineTo(14, -12.5); c.bezierCurveTo(19, -12.5, 23, -8, 24.6, -3); c.bezierCurveTo(25.4, 2, 23, 6.5, 19, 8.5); c.lineTo(-26, 8.5); c.bezierCurveTo(-29, 8.5, -30, 5, -30, -4); c.closePath(); },
  boom: [-12, -11.8, -28, -19.2, -30.4, -9, -12, -6.2], fin: [-24, -18, -28.6, -21, -25.6, -21.4, -22, -18.4], vfin: null, stab: [-29, -12, 0.1, 0.1], ep: 0,
  cowl: [6, -15.4, 14, 3.2], hx: 13, hy: -17, R: 19, rot: [[13, -17, 19, -15], [-25, -22.6, 19, -19]], tr: null, fen: null, ex: -21, ey: -15,
  gear: 'w', wh: [[-21, 11, 2], [-11, 11, 2], [17, 11.2, 1.8]], bx: -25, by: -24.2, b2x: -2, b2y: 9, sx: -30.4, sy: -6, gx: -8, gy: -10.4, rx: -21.5, ry: -10.6,
  ws: c => { c.beginPath(); c.moveTo(16, -12); c.bezierCurveTo(20.5, -11.8, 23.4, -7.4, 24.2, -3); c.lineTo(18, -2.6); c.bezierCurveTo(17.5, -6, 17, -9, 16, -12); c.closePath(); },
  chin: c => { c.beginPath(); c.moveTo(24.8, -1.5); c.bezierCurveTo(25, 2, 23.4, 5, 21, 6.6); c.lineTo(19.6, 0); c.closePath(); },
  win: [[-25, -8.4, 3.2, 3.6, 1.5], [-19.6, -8.4, 3.2, 3.6, 1.5], [-14.2, -8.4, 3.2, 3.6, 1.5], [-8.8, -8.4, 3.2, 3.6, 1.5], [-3.4, -8.4, 3.2, 3.6, 1.5], [2, -8.4, 3.2, 3.6, 1.5]],
  door: [7.6, -10.6, 5, 15], seams: [-27, 5.4], box: [44, 26, 80, 42] };
HT.gyro = { base: 'l', prop: [-9.6, -3, 5.6], truss: 0,
  body: c => { c.beginPath(); c.moveTo(-6, -2); c.bezierCurveTo(-6, -7, -2, -9.5, 3, -9.5); c.bezierCurveTo(8, -9.5, 12, -6, 13, -1); c.bezierCurveTo(13.5, 3, 11, 6, 6, 6.5); c.lineTo(-3, 6.5); c.bezierCurveTo(-6, 6.5, -6.5, 3, -6, -2); c.closePath(); },
  boom: [-5, 3.2, -27, 2.6, -27, 4.2, -5, 5.2], fin: [-23, 2.6, -28, -8, -25.6, -8.4, -21.4, 2.6], vfin: [-24, 4.2, -27.6, 8.4, -25.6, 8.6, -22.6, 4.2], stab: [-27, 1.6, 6, 1.2], ep: 1,
  cowl: [-9, -7, 6, 6.4], hx: -0.5, hy: -19, R: 20, tr: null, fen: null, ex: -9, ey: -4,
  gear: 'w', wh: [[-1, 11, 1.7], [10, 11.2, 1.4]], bx: -0.5, by: -20.6, b2x: 2, b2y: 7, sx: -27.6, sy: -8.6, gx: -3, gy: -2, rx: null, ry: 0,
  ws: c => { c.beginPath(); c.moveTo(4, -9.3); c.bezierCurveTo(8, -9.3, 11.5, -6.5, 12.6, -2.5); c.lineTo(8, -2); c.bezierCurveTo(7, -5, 5.5, -7.5, 4, -9.3); c.closePath(); },
  chin: null, win: [], door: [2, -7, 0.1, 0.1], seams: [], box: [36, 23, 64, 38] };
HT.pis = { base: 'l', truss: 1, eng: 1,
  body: c => { c.beginPath(); c.moveTo(-2, 4); c.bezierCurveTo(-4, -6, 2, -12, 8, -12); c.bezierCurveTo(15, -12, 19, -5, 18, 1); c.bezierCurveTo(17.5, 5.5, 13, 8, 7, 8); c.lineTo(0, 8); c.bezierCurveTo(-2, 8, -2.5, 6, -2, 4); c.closePath(); },
  boom: [-3, -5, -30, -4.4, -30, -2.4, -3, 2], fin: [-27, -4.6, -30.5, -10, -28.6, -10.2, -26, -4.6], vfin: null, stab: [-26.5, -2.2, 4.5, 1.2], ep: 0,
  cowl: [-10, -9, 8, 10], hx: 4, hy: -16, R: 21, tr: [-30.4, -6.8, 3.8], fen: null, ex: -7, ey: -1,
  gear: 's', cross: [-1, 10], bx: 4, by: -17.5, b2x: 6, b2y: 8.5, sx: -30.6, sy: -3.4, gx: -14, gy: -3.6, rx: null, ry: 0,
  ws: c => { c.beginPath(); c.moveTo(-1.4, 2); c.bezierCurveTo(-3, -6, 2, -11.6, 8, -11.6); c.bezierCurveTo(14.6, -11.6, 18.4, -5, 17.6, 0.6); c.bezierCurveTo(12, 2.4, 4, 2.6, -1.4, 2); c.closePath(); },
  chin: null, win: [], door: [0, -6, 0.1, 0.1], seams: [] };
HT.grue = { base: 't', hook: 1,
  body: c => { c.beginPath(); c.moveTo(-14, -12); c.lineTo(10, -12.5); c.bezierCurveTo(17, -12.5, 21, -8, 21, -3); c.bezierCurveTo(21, 1, 18, 3.2, 13, 3.2); c.lineTo(8, 3.2); c.lineTo(5, -4.5); c.lineTo(-14, -4.5); c.closePath(); },
  boom: [-13, -11.6, -30, -10.6, -30, -7.6, -13, -5.4], fin: [-26, -10.4, -31, -19, -28.4, -19.4, -23.8, -10.6], vfin: null, stab: [-27, -9.4, 6, 1.4], ep: 0,
  cowl: [-9, -15.6, 18, 3.6], hx: 1, hy: -17.4, R: 24, tr: [-30.6, -14, 5], fen: null, ex: -10, ey: -14,
  gear: 'w', sy0: -5, wh: [[-10, 11, 2], [14, 11.2, 1.8]], bx: -3, by: -16.6, b2x: 0, b2y: -4, sx: -30.8, sy: -7, gx: -20, gy: -9, rx: -21, ry: -9.1,
  ws: c => { c.beginPath(); c.moveTo(13, -12); c.bezierCurveTo(17, -12, 20, -8.5, 20.6, -4); c.lineTo(15.6, -4); c.bezierCurveTo(15, -7, 14, -10, 13, -12); c.closePath(); },
  chin: c => { c.beginPath(); c.moveTo(20.8, -2.6); c.bezierCurveTo(21, 0.4, 19.4, 2.6, 16.6, 3); c.lineTo(16, -2.2); c.closePath(); },
  win: [[8.6, -10.6, 4, 5.4, 1.2], [5.6, -4, 2.6, 2.6, 0.8]], door: [8, -11, 5.4, 13], seams: [-6, 2] };
// modèles de flotte (ids moteur) -> géométrie, échelle et livrée d'usine
const MODEL = { mono5: { g: 'l', k: 0.96 }, mono7: { g: 'm7', k: 1 }, bi8: { g: 't', k: 1 }, bi12: { g: 'o', k: 1.04 }, ems: { g: 'ems', k: 1 }, heavy19: { g: 'h19', k: 1.14 },
  sar: { g: 'r', k: 1.04 }, alt: { g: 'al', k: 0.98 }, vip: { g: 'v', k: 1.02 }, ecole2: { g: 'eco', k: 0.9 }, cargoBi: { g: 't', k: 1.05 }, grandTour: { g: 'v', k: 1.08 } };
// silhouettes des appareils d'exception (champ shape du moteur, ou id)
const RSHAPE = { ambu: 'ems', camera: 'cam', sar: 'r', garde: 'r', lourd: 'h19', feu: 'feu', bombardier: 'feu', altitude: 'al', polaire: 'pol', vip: 'v', grue: 'grue', heritage: 'l',
  piston: 'pis', coax: 'coax', proto: 'pro', gyro: 'gyro', tandem: 'tan', ecole: 'eco', hydro: 'hyd' };
const RSCALE = { lourd: 1.14, tandem: 1.04, gyro: 0.9, piston: 0.9, ecole: 0.88, grue: 1.06 };
const TY2MODEL = { l: 'mono5', t: 'bi8', o: 'bi12', r: 'sar', v: 'vip' };
function geoOf(id) { // id de modèle, de silhouette ou de géométrie -> clé HT
  id = String(id || ''); if (HT[id]) return id;
  if (MODEL[id]) return MODEL[id].g; if (RSHAPE[id]) return RSHAPE[id]; return '';
}
let curTh = 'sea';
const SNOWY = { peak: 1, horn: 1, glacier: 1, refuge: 1, camp: 1, flagpeak: 1, observatory: 1, spires: 1, polar: 1, chalet: 1 };
// type d'appareil selon la destination (offshore pour plateformes et navires, secours pour la haute montagne, affaires pour le luxe)
function heliType(th, i) {
  const lk = (LMK[th] || LMK.sea)[i] || 'island';
  if (th === 'north' || { rig: 1, turbine: 1, ship: 1, tanker: 1, cruise: 1, whale: 1 }[lk]) return 'o';
  if ({ peak: 1, horn: 1, glacier: 1, refuge: 1, camp: 1, flagpeak: 1, observatory: 1, spires: 1, polar: 1, cliff: 1, gorge: 1 }[lk]) return 'r';
  if ({ casino: 1, yacht: 1, tower: 1, marina: 1, ring: 1, mosque: 1, oasis: 1 }[lk]) return 'v';
  return ['l', 't', 'v', 'l', 't'][i % 5];
}
// immatriculation fictive (F-H + 3 lettres), stable par base et par ligne
function regOf(th, i) { const R = rng(THK.indexOf(th) * 131 + i * 17 + 5); let s = 'F-H'; for (let k = 0; k < 3; k++) s += String.fromCharCode(65 + ((R() * 26) | 0)); return s; }

function glassFill(c, tint) { return tint ? vgrad(c, -12, 8, ['#7d97ad', '#2c4258', '#101e2e', '#060d16']) : vgrad(c, -12, 8, ['#a8cde4', '#406e92', '#182c44', '#081120']); }
/* ---------- livrées : {id, pat, a, b, c} normalisée depuis l'objet du moteur (G.livFor) ; null = couleurs d'origine */
const HEX6 = /^#[0-9a-f]{6}$/i, livNorm = new Map();
function livOf(l) {
  if (l && l.key && l.a && !l.pal) return l; // déjà normalisée
  if (!l || typeof l !== 'object' || !l.pal || l.id === 'std') return null;
  const p = l.pal, k = l.id + '|' + p.a + p.b + p.c + l.pat;
  let v = livNorm.get(k); if (v !== undefined) return v;
  v = null;
  if (typeof p.a === 'string' && HEX6.test(p.a)) {
    const b = typeof p.b === 'string' && HEX6.test(p.b) ? p.b : '#ffffff', cc = typeof p.c === 'string' && HEX6.test(p.c) ? p.c : shade(b, -0.35);
    v = { id: String(l.id), pat: LIV_PAT[l.pat] ? l.pat : 'solid', a: p.a, b, c: cc, key: '|L' + l.id + p.a + b + cc + l.pat };
  }
  if (livNorm.size > 200) livNorm.clear();
  livNorm.set(k, v); return v;
}
const LIV_PAT = { solid: 1, band: 1, chevron: 1, split: 1, swoosh: 1, checker: 1, cheat: 1 };
// livrées d'origine des lignes : compagnies génériques sobres (fond blanc, crème, gris ou marine, une bande de couleur, filet laiton)
const ROWLIV = [['#f8f6f0', '#e0442e', '#1d2433', 'swoosh'], ['#e8792b', '#fbf6ea', '#1d2433', 'band'], ['#0f9d94', '#fbf6ea', '#e9b949', 'band'], ['#f8f6f0', '#1f5fb8', '#ee7b5b', 'band'],
  ['#c8402c', '#fbf6ea', '#1d2433', 'split'], ['#1f7a4f', '#fbf6ea', '#e9b949', 'band'], ['#f8f6f0', '#7046b0', '#e9b949', 'swoosh'], ['#e9b02a', '#1d2433', '#f6efe3', 'cheat'],
  ['#1d4f9a', '#fbf6ea', '#ee7b5b', 'swoosh'], ['#f8f6f0', '#0f9d94', '#1d2433', 'chevron']].map((v, k) => ({ id: 'ligne' + k, a: v[0], b: v[1], c: v[2], pat: v[3], key: '|D' + k }));
function livForRow(G, S, b, i) { // i = -1 : navette
  const d = i >= 0 ? ROWLIV[i % ROWLIV.length] : null;
  let eq = null;
  if (G && typeof G.livFor === 'function') { try { eq = livOf(G.livFor(S, b.k, i)); } catch (_) { eq = null; } }
  if (eq) return eq; // livrée équipée : prioritaire
  const br = S && S.co && S.co.brand && S.co.brand.set ? S.co.brand : BRAND;
  if (br) return { id: 'compagnie', a: '#f8f6f0', b: br.c1, c: br.c2, pat: 'band', key: '|C' + br.c1 + br.c2 }; // couleurs de la compagnie
  return d;
}
function livForRow0(G, S, b, i) {
  if (!G || typeof G.livFor !== 'function') return null;
  try { return livOf(G.livFor(S, b.k, i)); } catch (_) { return null; }
}
/* -64 équipements de mission : affichés seulement sur les lignes dont le bonus
   réel les concerne (game.js shopExtApply) — treuil 128 : secours (x.sar) ;
   crochet 256 : fret ; flotteurs 512 : offshore + secours ; panier 1024 :
   ski + montagne ; caméra 2048 : secours + sanitaire. Les autres pièces
   (turbine, filtre, radar…) restent sur tous les appareils. mission :
   type de ligne normalisé (off = offshore) ; '*' = aperçu boutique (pièce
   visée forcée sur l'appareil réel) ; absent = hors ligne, rien de mission. */
const MISSION_PARTS = [[128, ['sar']], [256, ['cargo']], [512, ['off', 'offshore', 'sar']],
  [1024, ['ski', 'mount']], [2048, ['sar', 'med']]];
function partsForMission(bits, mission) {
  if (mission === '*') return bits;
  let out = bits;
  for (const [bit, types] of MISSION_PARTS) if (!mission || types.indexOf(mission) < 0) out &= ~bit;
  return out;
}
function heliSprite(col, tier, s, gold, spin, ty, reg, liv, store, mir, mission) {
  return heliSprite0(col, tier, s, gold, spin, ty, reg, liv, store, mir, mission);
}
function heliSprite0(col, tier, s, gold, spin, ty, reg, liv, store, mir, mission) {
  ty = HT[ty] ? ty : 'l'; reg = reg || ''; store = store || spr;
  const L = gold ? null : livOf(liv);
  const light = (typeof TINT !== 'undefined' && TINT && typeof GQ !== 'undefined' && GQ > 0) ? '|n' + (GQ * 2 + LT.eve) : '';
  const effParts = partsForMission(window.HT_PARTS | 0, mission);
  const key = col + tier + '|' + s + (gold ? 'g' : '') + (spin === 2 ? 'T' : spin ? 's' : '') + ty + reg + (L ? L.key : '') + (mir ? '|M' : '') + '|p' + effParts + '|L' + (window.HT_LVLSIG || '') + light;
  let o = store.get(key); if (o) return o;
  const bx = HT[ty].box, ox = bx ? bx[0] : 36, oy = bx ? bx[1] : 19, w = bx ? bx[2] : 64, h = bx ? bx[3] : 36;
  o = mk((w + 18) * s, (h + 12) * s); const c = o.c; // -63 : marge équipement
  o.prm = { col, tier, s, gold, spin, ty, reg, liv, store, mission }; o.mirSkin = !!mir;
  o.parts = effParts; o.mission = mission || '';
  o.skinKey = col + tier + '|' + s + (gold ? 'g' : '') + ty + reg + (L ? L.key : '');
  o.ox = ((mir ? w - ox : ox) + 9) * s; o.oy = (oy + 6) * s; o.s = s; o.g = HT[ty]; o.ty = ty; o.reg = reg;
  o.col = gold ? '#f5c518' : (L ? L.a : col); o.liv = L; o.tier = tier; o.gold = gold;
  // profil droit (dir = 1) ou flanc bâbord (dir = -1) : le même modèle, jamais un miroir
  const oldParts = window.HT_PARTS; window.HT_PARTS = effParts;
  try { heliSkinDraw(c, o, o.ox, o.oy, mir ? -1 : 1, 0, spin === 2 ? 'none' : spin ? 'disc' : 'parked'); }
  finally { window.HT_PARTS = oldParts; }
  o.c = null;
  if (store.size > 1200) store.clear();
  store.set(key, o); return o;
}
const PARTBIT = { rev: 1, off: 2, vip: 4, radio: 8, spd: 16, bst: 32, hq: 64, winch: 128, hook: 256, float: 512, ski: 1024, cam: 2048, seat: 4096, radar: 8192, filter: 16384 };
const PRESTIGE = ['#8d979e', '#e85d04', '#2b2f36', '#d4af37', '#e5e4e2', '#7fd1ff', '#c39be0'];
const prestCol = L => PRESTIGE[Math.min(PRESTIGE.length - 1, Math.floor((Math.max(1, L) - 1) / 10))];
const prestStep = L => ((Math.max(1, L) - 1) % 10) + 1; // 1..10 dans le cycle
function lvlPips(c, x, y, L, col) { const n = prestStep(L); c.fillStyle = col || prestCol(L);
  for (let k = 0; k < n; k++) { circ(c, x + k * 2.15, y, 0.82); c.fill(); } }
// ombre portée douce (silhouette floutée) ; disc : ombre légère du disque rotor en vol
function heliShadow(ty, s, disc) {
  const key = 'sh' + ty + s + (disc ? 'd' : ''); let o = spr.get(key); if (o) return o;
  const g = HT[ty] || HT.l, w = 70 * s, h = 16 * s; o = mk(w, h); const c = o.c; o.ox = 37 * s; o.oy = 8 * s;
  // -51 : ombre en dégradé doux dessiné directement (l'astuce shadowOffset rendait une ellipse noire pleine selon le DPR)
  c.translate(o.ox, o.oy);
  const soft = (cx, rx, ry, a) => { sv(c); c.translate(cx, 0); c.scale(1, ry / rx); c.fillStyle = rg(c, 0, 0, rx, ['rgba(26,18,38,' + a + ')', 'rgba(26,18,38,' + a * 0.45 + ')', 'rgba(26,18,38,0)']); c.fillRect(-rx, -rx, rx * 2, rx * 2); rs(c); };
  if (disc) soft(g.hx * s, g.R * s, 6 * s, 0.16);
  soft(3 * s, 17 * s, 4.2 * s, 0.5);
  c.fillStyle = 'rgba(26,18,38,.32)';
  c.fillRect(g.boom[2] * s, -0.8 * s, (g.boom[0] - g.boom[2]) * s, 1.6 * s);
  c.fillRect((g.stab[0]) * s, -2.6 * s, g.stab[2] * s, 5.2 * s);
  spr.set(key, o); return o;
}
// halo de feu (anticollision rouge, flash blanc)
function lampSpr(white) {
  const key = white ? 'lampW' : 'lampR'; let o = spr.get(key); if (o) return o;
  o = mk(14, 14); const c = o.c, g = c.createRadialGradient(7, 7, 0, 7, 7, 7);
  if (white) { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(235,245,255,.85)'); g.addColorStop(1, 'rgba(200,225,255,0)'); }
  else { g.addColorStop(0, 'rgba(255,235,225,1)'); g.addColorStop(0.18, 'rgba(255,60,50,.95)'); g.addColorStop(1, 'rgba(255,40,30,0)'); }
  c.fillStyle = g; c.fillRect(0, 0, 14, 14); spr.set(key, o); return o;
}
// minibus de piste (navette au sol) : caisse blanche, bas de caisse marine, liseré à la couleur de la base.
// Vue oblique : face avant (ou arrière) de face, flanc droit visible en fuite vers le haut à droite, toit au-dessus.
// Repère : (0, 0) = milieu du bas de la face visible, au sol. Flanc : plan (D, Z) -> (10 + KX·D, −KY·D − Z).
const BUS_L = 50, BUS_H = 22, BUS_Z0 = 3.6, BUS_KX = 0.22, BUS_KY = 0.5, BUS_WH = [8, 41];
// v7.1 (B12) : modèles de bus de piste (busFor du moteur) : caisse, vitrage, équipement de toit, roues ou chenilles, girouette
const BUSM = {
  van9: { k: 1, side: ['#c3cbd2', '#dde3e8', '#eef1f4'], low: ['#0b1a2b', '#1b3048'], face: ['#ffffff', '#e2e7eb'], roof: 'ac', txt: 'PISTE', sign: 'NAVETTE PISTE', wheel: 'w', nw: 3 },
  bus20: { k: 1.16, side: ['#c3cbd2', '#dde3e8', '#eef1f4'], low: ['#0b1a2b', '#1b3048'], face: ['#ffffff', '#e2e7eb'], roof: 'ac2', txt: 'BUS', sign: 'BUS DE PISTE', wheel: 'w', nw: 4 },
  ebus: { k: 1.1, side: ['#cfd6dc', '#e6ebef', '#f4f6f8'], low: ['#16553a', '#1f6f4a'], face: ['#ffffff', '#e4e9ec'], roof: 'batt', txt: 'PISTE', sign: '\u00c9LECTRIQUE', wheel: 'w', nw: 4, acc: '#2fbf71' },
  vipcar: { k: 0.94, side: ['#141a22', '#232c38', '#2d3846'], low: ['#07090c', '#11161c'], face: ['#2d3846', '#141a22'], roof: 'none', txt: 'VIP', sign: 'NAVETTE VIP', wheel: 'w', nw: 2, acc: '#d9b75a', dark: 1 },
  snow: { k: 1.02, side: ['#c4471a', '#e05a22', '#f07a3e'], low: ['#2b2f33', '#3a4046'], face: ['#f07a3e', '#c4471a'], roof: 'ski', txt: 'PISTE', sign: 'NAVETTE NEIGE', wheel: 'track', nw: 3 },
  '4x4': { k: 0.96, side: ['#4f5c3d', '#65734d', '#7a875f'], low: ['#24281f', '#353a2d'], face: ['#7a875f', '#4f5c3d'], roof: 'rack', txt: '4X4', sign: 'EXP\u00c9DITION', wheel: 'big', nw: 2 }
};
function busSprite(view, door, col, mir, bm) {
  const M = BUSM[bm] || BUSM.van9;
  const key = 'bus' + view + (door ? 'o' : 'c') + col + (mir ? 'm' : '') + (bm && BUSM[bm] ? bm : ''); let o = spr.get(key); if (o) return o;
  const ox = 12, oy = 51, L = BUS_L, H = BUS_H, Z0 = BUS_Z0;
  o = mk(37, 54); const c = o.c; c.translate(ox, oy); c.lineJoin = 'round';
  const glassV = (a, b) => vgrad(c, a, b, ['#5d7f95', '#2c475a', '#172937']);
  // ---- flanc droit (plan D, Z ; Z vers le haut) ----
  sv(c); c.transform(BUS_KX, -BUS_KY, 0, -1, 10, 0); if (view) { c.translate(L, 0); c.scale(-1, 1); }
  rr(c, 0, Z0, L, H - Z0 - 0.2, 1.2); c.fillStyle = vgrad(c, Z0, H, M.side); c.fill();
  c.fillStyle = vgrad(c, Z0, Z0 + 3.8, M.low); c.fillRect(0, Z0, L, 3.8);
  c.fillStyle = M.acc || col; c.fillRect(0, 7.7, L, 1.5);
  c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, 9.2, L, 0.4);
  // vitrages : cabine, porte coulissante, salle passagers
  const win = (d0, d1, z0, z1) => { c.fillStyle = glassV(z0, z1); c.fillRect(d0, z0, d1 - d0, z1 - z0); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(d0, z1 - 1.6, d1 - d0, 0.8); };
  win(1.2, 8.6, 11.6, 18.9);
  if (M.nw === 4) for (let k = 0; k < 4; k++) win(20.2 + k * 7, 26.4 + k * 7, 11.6, 18.9);
  else if (M.nw === 2) { win(20.2, 33.4, 11.6, 18.9); win(34.4, 47.8, 11.6, 18.9); }
  else for (const [a, bb] of [[20.2, 28.8], [29.8, 38.4], [39.4, 47.8]]) win(a, bb, 11.6, 18.9);
  if (M.dark) { c.fillStyle = 'rgba(8,10,14,.55)'; c.fillRect(1.2, 11.6, L - 2.4, 7.3); c.fillStyle = M.acc; c.fillRect(0, 10.6, L, 0.5); }
  if (door) { // porte ouverte : baie sombre, marche éclairée, silhouettes assises ; vantail glissé vers l'arrière
    c.fillStyle = '#0c1520'; c.fillRect(10.2, Z0 - 0.2, 8.6, 19.4 - Z0);
    c.fillStyle = 'rgba(255,214,140,.85)'; c.fillRect(10.4, Z0, 8.2, 0.9);
    c.fillStyle = 'rgba(255,236,190,.35)'; c.fillRect(10.4, 17.6, 8.2, 1.2);
    c.fillStyle = '#3a4a5a'; rr(c, 13, 8, 4.6, 6, 1.2); c.fill(); ell(c, 15.3, 16, 1.6, 2); c.fillStyle = '#2a3440'; c.fill();
    rr(c, 19.6, Z0 + 0.3, 8.6, 19.2 - Z0, 0.6); c.fillStyle = vgrad(c, Z0, 19.4, ['#c6ced5', '#e9edf0']); c.fill();
    c.fillStyle = glassV(10.4, 18.6); c.fillRect(20.4, 10.4, 7, 8.2);
    c.fillStyle = '#0b1a2b'; c.fillRect(19.6, Z0 + 0.3, 8.6, 3.5);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(19.2, Z0, 0.5, 19.6 - Z0);
  } else {
    c.fillStyle = glassV(10.4, 18.6); c.fillRect(10.8, 10.4, 7.6, 8.5);
    c.strokeStyle = 'rgba(30,42,54,.55)'; c.lineWidth = 0.45; c.strokeRect(10.2, Z0 + 0.2, 8.8, 19.2 - Z0);
    c.fillStyle = '#5b6772'; c.fillRect(10.9, 9.4, 1.6, 0.6);
  }
  c.strokeStyle = 'rgba(30,42,54,.4)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(9.5, Z0); c.lineTo(9.5, 19.6); c.stroke();
  // passages de roues : découpés (les roues, animées, sont dessinées dessous)
  c.globalCompositeOperation = 'destination-out'; for (const d of BUS_WH) { circ(c, d, 3.4, 4.3); c.fill(); } c.globalCompositeOperation = 'source-over';
  c.strokeStyle = '#0d1824'; c.lineWidth = 0.7; for (const d of BUS_WH) { c.beginPath(); c.arc(d, 3.4, 4.5, 0.05, PI - 0.05); c.stroke(); }
  rr(c, 0, Z0, L, H - Z0 - 0.2, 1.2); c.strokeStyle = 'rgba(20,30,40,.35)'; c.lineWidth = 0.45; c.stroke();
  rs(c);
  // ---- toit (plan X, D) ----
  sv(c); c.transform(1, 0, BUS_KX, -BUS_KY, 0, -H);
  rr(c, -10, 0, 20, L, 2.4); c.fillStyle = lgrad(c, -10, 0, 10, 0, '#ffffff', '#e4e9ed'); c.fill();
  c.strokeStyle = 'rgba(30,40,50,.3)'; c.lineWidth = 0.5; c.stroke();
  if (M.dark || M.roof === 'ski' || M.roof === 'rack') { rr(c, -10, 0, 20, L, 2.4); c.fillStyle = lgrad(c, -10, 0, 10, 0, M.side[2], M.side[0]); c.fill(); }
  if (M.roof === 'ac' || M.roof === 'ac2') { rr(c, -6.5, 19, 13, 13, 2); c.fillStyle = '#d9dfe4'; c.fill(); c.strokeStyle = 'rgba(30,40,50,.35)'; c.stroke(); // climatisation
    c.fillStyle = 'rgba(40,50,60,.25)'; for (let k = 0; k < 4; k++) c.fillRect(-4.5 + k * 3, 21.5, 1.4, 8);
    if (M.roof === 'ac2') { rr(c, -6.5, 35, 13, 9, 2); c.fillStyle = '#d9dfe4'; c.fill(); c.stroke(); } }
  else if (M.roof === 'batt') { for (let k = 0; k < 3; k++) { rr(c, -7, 12 + k * 11, 14, 9, 1.4); c.fillStyle = '#5f6b75'; c.fill(); c.fillStyle = '#2fbf71'; c.fillRect(-7, 12 + k * 11 + 4, 14, 0.8); } }
  else if (M.roof === 'ski') { c.fillStyle = '#2b2f33'; for (const xx of [-6, 6]) c.fillRect(xx - 0.6, 10, 1.2, 32); const sk = ['#ffd23f', '#3fa7ff', '#ff4f6d', '#ffffff']; for (let k = 0; k < 4; k++) { c.fillStyle = sk[k]; c.fillRect(-7.4 + k * 4, 8, 1.6, 36); } }
  else if (M.roof === 'rack') { c.strokeStyle = '#1e2219'; c.lineWidth = 0.9; c.strokeRect(-8, 8, 16, 34); c.beginPath(); for (let k = 1; k < 5; k++) { c.moveTo(-8, 8 + k * 6.8); c.lineTo(8, 8 + k * 6.8); } c.stroke();
    c.fillStyle = '#b53a1e'; rr(c, -6, 12, 5, 8, 0.8); c.fill(); rr(c, 1, 12, 5, 8, 0.8); c.fill(); c.fillStyle = '#c2a77a'; rr(c, -5, 26, 10, 12, 1.4); c.fill(); }
  const bd = view ? L - 6 : 6; c.fillStyle = '#2a3440'; rr(c, -2.2, bd - 1.6, 4.4, 3.2, 1); c.fill(); // socle du gyrophare
  rs(c);
  // marquage de toit « PISTE » (identification depuis la tour)
  sv(c); c.transform(1, 0, -BUS_KX, BUS_KY, 0, -H);
  c.fillStyle = M.dark ? M.acc : '#0f2338'; c.font = '800 6.4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (M.roof === 'ski' || M.roof === 'rack' || M.roof === 'batt') { /* toit encombré : pas de marquage */ }
  else if (mir) { c.translate(0, view ? -11.5 : -40); c.scale(-1, 1); c.fillText(M.txt, 0, 0, 18.5); } else c.fillText(M.txt, 0, view ? -11.5 : -40, 18.5);
  rs(c);
  // gyrophare
  { const bx = BUS_KX * bd, by = -H - BUS_KY * bd; rr(c, bx - 1.5, by - 3.2, 3, 2.6, 1.2); c.fillStyle = lg(c, bx - 1.5, 0, bx + 1.5, 0, ['#ffd27a', '#f29a12', '#b86800']); c.fill(); }
  // ---- face avant / arrière (plan X, Z) ----
  const face = () => { c.beginPath(); c.moveTo(-10, -Z0); c.lineTo(-10, -H + 2.6); c.quadraticCurveTo(-10, -H, -7.4, -H); c.lineTo(7.4, -H); c.quadraticCurveTo(10, -H, 10, -H + 2.6); c.lineTo(10, -Z0); c.closePath(); };
  for (const sg of [-1, 1]) { rr(c, sg * 7.4 - 1.8, -Z0 - 0.6, 3.6, Z0 + 0.8, 1); c.fillStyle = '#15191d'; c.fill(); } // pneus
  face(); c.fillStyle = lgrad(c, -10, 0, 10, 0, M.face[0], M.face[1]); c.fill();
  sv(c); face(); c.clip();
  c.fillStyle = vgrad(c, -7, -Z0, [M.low[1], M.low[0]]); c.fillRect(-11, -7, 22, 7 - Z0 + 0.1);
  c.fillStyle = M.acc || col; c.fillRect(-11, -10.4, 22, 1.4);
  rs(c);
  if (!view) {
    rr(c, -9, -20.2, 18, 8.8, 1.6); c.fillStyle = glassV(-20.2, -11.4); c.fill();
    c.fillStyle = 'rgba(255,255,255,.28)'; poly(c, [-6.5, -20.2, -3, -20.2, -7.5, -11.4, -9, -11.4, -9, -16]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)'; poly(c, [1, -20.2, 3, -20.2, -1, -11.4, -3, -11.4]); c.fill();
    c.strokeStyle = '#11161b'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(-6.5, -11.7); c.lineTo(-1, -13.6); c.moveTo(1.5, -11.7); c.lineTo(7, -13.6); c.stroke();
    c.fillStyle = '#0e1114'; c.fillRect(-7, -21.7, 14, 1.4); // girouette à LED
    c.fillStyle = '#ffb020'; c.font = '700 1.6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; if (mir) { sv(c); c.translate(0, -21); c.scale(-1, 1); c.fillText(M.sign, 0, 0, 13.2); rs(c); } else c.fillText(M.sign, 0, -21, 13.2);
    rr(c, -4, -9.1, 8, 1.9, 0.5); c.fillStyle = '#26303a'; c.fill();
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-3.4, -8.6, 6.8, 0.3);
    for (const sg of [-1, 1]) { rr(c, sg > 0 ? 5.6 : -9.2, -9.4, 3.6, 2, 0.8); c.fillStyle = '#eef4f8'; c.fill(); c.fillStyle = '#ff9f1a'; c.fillRect(sg > 0 ? 8.4 : -9.2, -9.2, 0.8, 1.6); }
    c.strokeStyle = '#1b2026'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-10, -16.5); c.lineTo(-11.6, -17.6); c.moveTo(10, -16.5); c.lineTo(11.6, -17.6); c.stroke();
    c.fillStyle = '#1b2026'; rr(c, -12.6, -19.6, 1.6, 3.6, 0.6); c.fill(); rr(c, 11, -19.6, 1.6, 3.6, 0.6); c.fill();
  } else {
    rr(c, -8.6, -19.6, 17.2, 7.2, 1.4); c.fillStyle = glassV(-19.6, -12.4); c.fill();
    c.fillStyle = 'rgba(255,255,255,.2)'; poly(c, [-5, -19.6, -2.6, -19.6, -6, -12.4, -8.4, -12.4]); c.fill();
    c.strokeStyle = 'rgba(30,42,54,.55)'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(0, -20.6); c.lineTo(0, -Z0 - 0.3); c.stroke();
    c.fillStyle = '#7a858f'; c.fillRect(-1.6, -11, 0.7, 1.4); c.fillRect(0.9, -11, 0.7, 1.4);
    for (const sg of [-1, 1]) { rr(c, sg > 0 ? 7.6 : -9.6, -12.6, 2, 5.4, 0.6); c.fillStyle = lg(c, 0, -12.6, 0, -7.2, ['#ff6b5e', '#c8231b']); c.fill(); c.fillStyle = '#ffa31a'; c.fillRect(sg > 0 ? 7.6 : -9.6, -13.6, 2, 0.9); }
  }
  rr(c, -2.6, -5.9, 5.2, 1.6, 0.3); c.fillStyle = '#f4f6f8'; c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.3; c.stroke();
  face(); c.strokeStyle = 'rgba(20,30,40,.4)'; c.lineWidth = 0.5; c.stroke();
  c.setTransform(1, 0, 0, 1, 0, 0); sunWash(c, 0, 0, o.cv.width, o.cv.height, 0.2);
  punch(o.cv, 1.1); o.ox = ox; o.oy = oy; spr.set(key, o); return o;
}

/* ===================== v7.2 sans minibus : allée piétonne à tapis roulant, jardins, équipage ===================== */
// repères locaux d'une ligne (g = rowGeo(i)) : bord gauche de l'aire (ax), allée [wk0, wk1], tapis au centre, jardin [0, gw]
function nbX(g) {
  const ax = Math.round(g.inf.x + 4), wk1 = ax - 4, wk0 = wk1 - 30;
  return { ax, wk0, wk1, ok: wk0 >= 6, bx: (wk0 + wk1) / 2, b0: wk0 + 7, b1: wk1 - 7, gw: wk0 - 3 };
}
// en-tête : même allée, palier haut (yL) d'où les passagers gagnent la porte de l'accueil à pied ; jardin à droite de l'allée
function nbHead(Lo) {
  const r0 = Lo.rows && Lo.rows[0], N = nbX({ inf: r0 ? r0.info : { x: 84 } });
  N.yL = Lo.head - 40; const HG = headGeo(Lo), px0 = Math.min(HG.T.x - 10, Lo.term.mgr.cx - Lo.term.mgr.r - 14); N.tugX0 = Math.max(N.wk1 + 70, px0 + 28); return N;
}
const VB = 30; // vitesse du tapis roulant (px/s)
// allée vue de dessus : dallage (pierre, bois ou caillebotis selon la base), tapis roulant entre deux garde-corps vitrés
function walkway(c, N, y0, y1, wy0, th, cap) {
  const x0 = N.wk0, x1 = N.wk1, w = x1 - x0, h = y1 - y0, wood = th === 'mount' || th === 'peak', steel = th === 'north';
  const shape = () => { if (cap) rr(c, x0, y0, w, h + 10, 9); else c.rect(x0, y0, w, h); };
  c.fillStyle = 'rgba(10,16,22,.2)'; c.fillRect(x1, y0 + (cap ? 8 : 0), 3, h - (cap ? 8 : 0)); // ombre portée (soleil à gauche)
  shape(); c.fillStyle = lgrad(c, x0, 0, x1, 0, wood ? '#c39467' : steel ? '#aab3ba' : th === 'city' ? '#efe6d4' : '#e9dcc5', wood ? '#946a45' : steel ? '#848f97' : th === 'city' ? '#d6c9b0' : '#cdbb9d'); c.fill();
  texture(c, 0.14, shape, x0, y0, w, h);
  sv(c); shape(); c.clip();
  const ph = ((wy0 % 9) + 9) % 9;
  c.fillStyle = wood ? 'rgba(60,36,18,.35)' : steel ? 'rgba(40,50,60,.3)' : 'rgba(120,100,76,.28)';
  for (let yy = y0 - ph; yy < y1; yy += wood ? 4.5 : 9) c.fillRect(x0, yy, w, 0.5); // joints (planches, dalles ou grilles)
  if (!wood && !steel) { c.fillStyle = 'rgba(255,250,240,.25)'; for (let yy = y0 - ph + 0.6; yy < y1; yy += 9) c.fillRect(x0, yy, w, 0.5); }
  if (steel) { c.fillStyle = 'rgba(30,40,50,.18)'; for (let yy = y0 + 2; yy < y1; yy += 3) c.fillRect(x0 + 1, yy, w - 2, 0.6); }
  rs(c);
  // tapis : bande graphite, peignes d'acier, garde-corps vitrés et main courante noire
  const b0 = N.b0, b1 = N.b1, t0 = y0 + (cap ? 7 : 0);
  c.fillStyle = lgrad(c, b0, 0, b1, 0, '#4b535b', '#5e666e'); c.fillRect(b0, t0, b1 - b0, y1 - t0);
  c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(b0 + 1, t0, 2, y1 - t0);
  for (const [gx, sg] of [[b0, -1], [b1, 1]]) {
    c.fillStyle = 'rgba(225,244,252,.7)'; c.fillRect(sg < 0 ? gx - 3 : gx + 0.6, t0, 2.4, y1 - t0); // verre
    c.fillStyle = '#1c2026'; c.fillRect(sg < 0 ? gx - 3.4 : gx + 2.6, t0, 1, y1 - t0); // main courante
    c.fillStyle = '#c3ccd2'; c.fillRect(sg < 0 ? gx - 0.6 : gx, t0, 0.6, y1 - t0); // peigne
  }
  if (cap) { rr(c, b0 - 3.4, t0 - 2, b1 - b0 + 6.8, 3, 1.2); c.fillStyle = '#1c2026'; c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(b0 - 2, t0 - 1.6, b1 - b0 + 4, 0.5); }
  // bornes lumineuses sur les bords de l'allée (allumées la nuit)
  const ph2 = ((wy0 % 32) + 32) % 32;
  for (let yy = y0 - ph2 + 16; yy < y1 - 2; yy += 32) if (yy > t0 + 4) for (const bx of [x0 + 2.4, x1 - 2.4]) { c.fillStyle = '#39424a'; circ(c, bx, yy, 1.3); c.fill(); c.fillStyle = '#f6eed6'; circ(c, bx - 0.3, yy - 0.3, 0.6); c.fill(); }
  if (!cap) { c.fillStyle = steel ? '#e0b400' : '#f3ede2'; c.fillRect(x0, y0, 1.2, h); c.fillRect(x1 - 1.2, y0, 1.2, h); }
}
// jardin de la ligne (à gauche de l'allée) : arbre de la base, massifs fleuris, banc, coin de l'équipage, chariots à bagages
function nbGarden(c, th, P, R, i, N) {
  const gw = N.gw; if (gw < 14) return;
  const ocean = P.kind === 'ocean', y0 = GY + 1, y1 = RH - 3;
  const shape = () => { c.beginPath(); c.moveTo(-2, y0); c.lineTo(gw - 4, y0); c.quadraticCurveTo(gw, y0, gw, y0 + 4); c.lineTo(gw, RH); c.lineTo(-2, RH); c.closePath(); };
  shape();
  c.fillStyle = ocean ? vgrad(c, y0, y1, ['#8b949b', '#6f7980']) : th === 'city' ? vgrad(c, y0, y1, ['#e8d4a8', '#d3bb8a']) : th === 'peak' ? vgrad(c, y0, y1, ['#b9ab98', '#9a8b77']) : vgrad(c, y0, y1, [shade(P.grass, 0.06), shade(P.grass, -0.16)]);
  c.fill(); texture(c, ocean || th === 'city' || th === 'peak' ? 0.18 : 0.08, shape, 0, y0, gw, y1 - y0);
  if (!ocean && th !== 'city' && th !== 'peak') { sv(c); shape(); c.clip(); c.fillStyle = 'rgba(255,255,255,.07)'; for (let yy = y0 + 4; yy < y1; yy += 8) c.fillRect(0, yy, gw, 3.5); rs(c); } // tonte
  c.fillStyle = ocean ? '#e0b400' : '#e9e1d2'; c.fillRect(gw - 1.4, y0 + 3, 1.6, RH - y0 - 3); c.fillStyle = 'rgba(60,50,40,.25)'; c.fillRect(gw - 2.2, y0 + 3, 0.8, RH - y0 - 3); // bordure côté allée
  c.fillStyle = vgrad(c, y0, y0 + 8, [SHC + '.2)', SHC + '0)']); c.fillRect(-2, y0, gw, 8);
  if (!ocean) for (let xx = 2; xx < gw - 3; xx += 5) { const hh = 2.6 + R() * 1.8; ell(c, xx, y0 + 0.6 - hh * 0.3, 3, hh * 0.65); c.fillStyle = mix(PINEG, SAGE, 0.25 + R() * 0.4); c.fill(); ell(c, xx - 0.9, y0 - hh * 0.55, 1.5, hh * 0.3); c.fillStyle = 'rgba(255,214,150,.32)'; c.fill(); } // haie basse
  else { c.fillStyle = '#e0b400'; c.fillRect(-2, y0 - 0.6, gw, 1.4); }
  const v = i % 4, cx = gw / 2;
  const tree = (x, by, h) => {
    if (th === 'sea') stonePine(c, x, by, h, R); else if (th === 'mount') pine(c, x, by, h * 0.85, mix(P.grass, '#1f4f33', 0.55), false);
    else if (th === 'city') palmT(c, x, by, h * 0.9, (R() - 0.5) * 6); else if (th === 'south') pine(c, x, by, h * 0.75, '#3f5f3a', false);
    else if (th === 'peak') { shrub(c, x, by, 4, '#6a7440', null, R); } else potPlant(c, x, by, 'olive', 0.9);
  };
  const flw = th === 'city' ? '#f08ab0' : th === 'peak' ? '#e9b949' : th === 'north' ? '#f2c230' : '#e2458f';
  if (v === 0) { tree(cx - 6, 96, 36); tree(gw - 8, 90, 22); if (gw >= 30) bench(c, Math.max(2, gw - 19), 118, 0.95); shrub(c, 6, 120, 3, '#4f8a45', flw, R); }
  else if (v === 1) { tree(8, 94, 28); shrub(c, cx - 8, 100, 4.2, '#4f8a45', flw, R); shrub(c, cx + 8, 106, 3.8, '#5e8f3e', '#f2c230', R); if (!ocean) potPlant(c, 7, 121, 'lav', 0.8); retroLamp(c, gw - 5, 121, 15); shrub(c, cx, 120, 3.4, '#4a7f42', '#ffffff', R); }
  else if (v === 2) { // coin de l'équipage : table haute sous parasol (personnages animés à part)
    const x = cx + 2, gy = 112; c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, x + 1, gy + 0.6, 8, 1.6); c.fill();
    c.fillStyle = '#5b6168'; c.fillRect(x - 0.5, gy - 16, 1, 16); c.fillStyle = '#ece8dc'; ell(c, x, gy - 6, 4.6, 1.4); c.fill(); c.fillStyle = '#7a8088'; c.fillRect(x - 0.4, gy - 5.6, 0.8, 5.6);
    const pc = th === 'north' ? '#e0b400' : P.accent || '#2f8f9d'; poly(c, [x - 10, gy - 14, x, gy - 18.5, x + 10, gy - 14]); c.fillStyle = pc; c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; poly(c, [x - 3.4, gy - 15.4, x, gy - 18.5, x + 3.4, gy - 15.4]); c.fill();
    c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x - 10, gy - 14, 20, 0.8); c.fillStyle = '#ffffff'; c.fillRect(x - 2.4, gy - 7.6, 1.6, 1.6); c.fillStyle = '#7a4a2a'; c.fillRect(x + 1, gy - 7.4, 1.4, 1.4); // gobelets
    tree(4, 100, 30); if (gw >= 34) shrub(c, gw - 6, 122, 3, '#4f8a45', flw, R);
  } else { // station de chariots à bagages
    const cs = cartSpr(3, i % 4), k = 0.56; for (let q = 0; q < (gw >= 36 ? 2 : 1); q++) c.drawImage(cs.cv, 3 + q * 17 - cs.ox * k, 106 + q * 9 - cs.oy * k, cs.w * k, cs.h * k);
    if (gw >= 30) tree(gw - 9, 98, 32); shrub(c, 6, 122, 3, '#5e8f3e', flw, R);
  }
}
// passage entre l'aire et l'allée (les passagers débarqués y marchent jusqu'au tapis)
function nbLink(c, N) {
  const x0 = N.wk1 - 1, x1 = N.ax + 2, y0 = 84, y1 = 96; if (x1 - x0 < 2) return;
  c.fillStyle = 'rgba(10,16,22,.16)'; c.fillRect(x0, y1, x1 - x0, 1.6);
  c.fillStyle = vgrad(c, y0, y1, ['#e6dac4', '#cdbd9f']); c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.fillStyle = 'rgba(120,100,76,.3)'; c.fillRect(x0, y0, x1 - x0, 0.6); c.fillRect(x0, y1 - 0.6, x1 - x0, 0.6);
}
function nbRowStatic(c, P, R, i, g, th) {
  const N = nbX(g); if (!N.ok) return N;
  nbGarden(c, th, P, R, i, N);
  walkway(c, N, 0, RH, 292 + i * RH, th, false);
  nbLink(c, N);
  return N;
}
// en-tête : allée qui monte jusqu'au palier, chemin piéton vers la porte, jardin et chariots à la place de l'ancien poste du minibus
function nbHeadStatic(c, g, Lo, W, H, th, P, R, px0, ty) {
  const N = nbHead(Lo); if (!N.ok) return;
  const yL = N.yL, T = g.T;
  // parvis piéton (ancien poste du minibus) : même dallage que le parvis de l'accueil, prolongé jusqu'à l'allée
  const x0 = N.wk1 + 3, x1 = px0 + 16, y0 = ty + 3, y1 = H - 7;
  if (x1 - x0 > 20) {
    const shape = () => rr(c, x0, y0, x1 - x0, y1 - y0, 8);
    c.fillStyle = SHC + '.22)'; rr(c, x0 + 3, y0 + 3, x1 - x0, y1 - y0, 8); c.fill();
    shape(); c.fillStyle = lgrad(c, x0, y0, x1, y1, '#ebe2d2', '#cbbfae'); c.fill();
    texture(c, 0.1, shape, x0, y0, x1 - x0, y1 - y0);
    sv(c); shape(); c.clip();
    { const sw = 24, sh = 12; for (let yy = y0 + 2, r = 0; yy < y1; yy += sh, r++) for (let xx = x0 - (r % 2) * sw / 2; xx < x1; xx += sw) { const v = R(); c.fillStyle = v < 0.3 ? 'rgba(120,96,70,.06)' : v < 0.55 ? 'rgba(255,250,240,.1)' : 'rgba(0,0,0,0)'; c.fillRect(xx, yy, sw, sh); }
      c.strokeStyle = 'rgba(120,100,80,.2)'; c.lineWidth = 0.45; c.beginPath(); for (let yy = y0 + 2, r = 0; yy < y1; yy += sh, r++) { c.moveTo(x0, yy + 0.2); c.lineTo(x1, yy + 0.2); for (let xx = x0 - (r % 2) * sw / 2; xx < x1; xx += sw) { c.moveTo(xx + 0.2, yy); c.lineTo(xx + 0.2, Math.min(y1, yy + sh)); } } c.stroke(); }
    // cheminement des passagers : bande de pierre claire du haut du tapis à la porte de l'accueil
    c.strokeStyle = 'rgba(255,252,244,.55)'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(N.wk1, yL - 3); c.quadraticCurveTo(lerp(N.wk1, T.x + 20, 0.55), yL - 6, T.x + 20, g.base + 4); c.stroke();
    c.strokeStyle = 'rgba(150,128,100,.28)'; c.lineWidth = 0.6; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(N.wk1, yL - 3); c.quadraticCurveTo(lerp(N.wk1, T.x + 20, 0.55), yL - 6, T.x + 20, g.base + 4); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
    rs(c);
    c.fillStyle = '#b3a795'; rr(c, x0, y1 - 4, x1 - x0, 4, 2); c.fill(); // bordure basse
    // jardinières, bancs, chariots à bagages garés : en bordure, le centre reste dégagé
    const pk = th === 'sea' || th === 'south' || th === 'city' ? 'olive' : 'lav';
    potPlant(c, x0 + 7, y1 - 5, pk, 0.8); if (x1 - x0 > 60) potPlant(c, x0 + 7, y0 + 30, pk === 'olive' ? 'lav' : 'olive', 0.7);
    if (x1 - x0 > 70) bench(c, x0 + 16, y1 - 5, 0.9);
    const cs = cartSpr(4, 1), k = 0.56; if (x1 - x0 > 110) c.drawImage(cs.cv, x0 + 74 - cs.ox * k, y1 - 6 - cs.oy * k, cs.w * k, cs.h * k);
  }
  walkway(c, N, yL - 10, H, yL - 10, th, true);
}
/* ===================== v7.4 sans accueil : ciel de la base, décor naturel continu, passagers qui s'éloignent ===================== */
function ntHz(Lo) { const s = Lo && Lo.sky, h = (Lo && Lo.head) || 132; return Math.round(clamp(s && +s.horizon > 0 ? +s.horizon : h - 28, 40, h - 8)); }
function ntHaze(P) { return mix(P.sky[2], P.sky[3], 0.3); } // brume lumineuse du lointain (bas du ciel, haut de la 1re ligne)
let skyCache = null, coinAll = -9, lastCoin = new Float32Array(10).fill(-9);
// lointain propre à chaque base, posé sur l'horizon du ciel (coordonnées du calque, base des reliefs noyée dans la brume)
function skyHorizon(c, W, th, P, R, hz, H, o) {
  const hzc = ntHaze(P), A = mix(P.far2, hzc, 0.2), B = mix(P.far, hzc, 0.12), bot = H + 30, VLs = o.vl = [], BL = o.blink = [];
  if (th === 'sea') { // Esterel et caps de la Riviera en grand : reliefs hauts et contrastés, village et phare lisibles
    ridge(c, W, hz + 10, 36 + R() * 8, mix('#7e7ba2', '#5a5c84', 0.26), hzc, R, false, bot);
    VL = VLs; coastFar(c, W, hz + 16, P, R, 1, 1.6, false); coastFar(c, W, hz + 18, P, R, -1, 1.25, false); VL = null;
    const lx = W * 0.86, ly = hz + 16; c.fillStyle = '#f8f3e8'; c.fillRect(lx - 3, ly - 27, 6, 27); c.fillStyle = '#d02f26';
    c.fillRect(lx - 3, ly - 21, 6, 5); c.fillRect(lx - 3, ly - 11, 6, 5); c.fillRect(lx - 4.2, ly - 30.4, 8.4, 3.6);
    c.fillStyle = '#ffe98a'; c.fillRect(lx - 1.8, ly - 29.6, 3.6, 2.2); BL.push(lx, ly - 28.6, 1);
  } else if (th === 'mount') { // Mont-Blanc et aiguilles enneigées, deux plans
    ridge(c, W, hz + 4, 34 + R() * 8, A, hzc, R, true, bot);
    ridge(c, W, hz + 16, 20 + R() * 6, B, hzc, R, true, bot);
    for (let k = 0; k < 5; k++) { const x = 14 + R() * (W - 28), y = hz + 13 + R() * 6; c.fillStyle = mix('#f3ead8', hzc, 0.35); c.fillRect(x, y - 1.6, 2.2, 1.6); VLs.push(x + 1, y - 0.8); } // hameaux
  } else if (th === 'city') { // ligne des tours de la ville, la grande aiguille, dunes au premier plan
    ridge(c, W, hz + 18, 8 + R() * 4, mix(P.far2, hzc, 0.5), hzc, R, false, bot);
    const tc = mix(mix('#7f9cb8', P.sky[2], 0.3), hzc, 0.25), x0 = W * 0.18, n = Math.round((W - x0) / 15);
    for (let k = 0; k < n; k++) { const bx = x0 + k * 14 + R() * 6, bh = 10 + R() * 30 * (1 - Math.abs(k / n - 0.45)), bw = 6 + R() * 6, ty = hz + 12 - bh;
      c.fillStyle = vgrad(c, ty, hz + 20, [mix(tc, '#ffe2b0', 0.22), tc]); c.fillRect(bx, ty, bw, bh + 20); c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(bx, ty, bw * 0.3, bh + 20);
      for (let yy = ty + 2.5; yy < hz + 8; yy += 3.2) for (let xx = bx + 1.2; xx < bx + bw - 1; xx += 2.4) if (R() < 0.3) VLs.push(xx, yy);
      if (bh > 26) BL.push(bx + bw / 2, ty - 0.5, 0); }
    const nx = W * 0.7, nb = hz + 14; c.fillStyle = mix(tc, P.sky[1], 0.1);
    poly(c, [nx - 6, nb, nx + 6, nb, nx + 3.4, nb - 30, nx + 1.6, nb - 50, nx + 0.5, nb - 66, nx - 0.5, nb - 66, nx - 1.6, nb - 50, nx - 3.4, nb - 30]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.32)'; poly(c, [nx - 6, nb, nx - 2, nb, nx - 0.6, nb - 50, nx - 0.5, nb - 66, nx - 1.6, nb - 50, nx - 3.4, nb - 30]); c.fill();
    for (let yy = nb - 60; yy < nb - 4; yy += 4) VLs.push(nx - 0.4 + (yy % 2), yy); BL.push(nx, nb - 66, 0);
  } else if (th === 'north') { // mer du Nord au large : plateformes, éoliennes, navire de ravitaillement
    c.fillStyle = vgrad(c, hz + 6, bot, [mix(P.water[1], hzc, 0.55), mix(P.water[0], hzc, 0.45)]); c.fillRect(0, hz + 6, W, bot - hz - 6);
    c.fillStyle = hexA(mix(hzc, '#ffffff', 0.4), 0.7); c.fillRect(0, hz + 6, W, 0.9);
    const rig = (x, s) => { const col = mix('#4a5866', hzc, 0.35), by = hz + 6;
      c.fillStyle = col; for (const lx of [-9, -3, 3, 9]) c.fillRect(x + lx * s - 0.6, by - 8 * s, 1.2, 8 * s + 1); c.fillRect(x - 12 * s, by - 11 * s, 24 * s, 3 * s); c.fillRect(x - 10 * s, by - 15 * s, 13 * s, 4 * s);
      poly(c, [x + 4 * s, by - 11 * s, x + 6 * s, by - 26 * s, x + 7 * s, by - 26 * s, x + 9 * s, by - 11 * s]); c.fill();
      c.strokeStyle = col; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x - 12 * s, by - 10 * s); c.lineTo(x - 19 * s, by - 20 * s); c.stroke();
      o.flare = o.flare || []; o.flare.push(x - 19 * s, by - 20 * s); BL.push(x + 6.5 * s, by - 26 * s, 0); for (let k = 0; k < 4; k++) VLs.push(x - 10 * s + k * 5 * s, by - 9.5 * s); };
    rig(W * 0.22, 1); rig(W * 0.64, 0.75);
    o.turb = []; for (let k = 0; k < 4; k++) { const x = W * 0.38 + k * 11, by = hz + 6, h = 16 - k * 0.8; c.fillStyle = mix('#e6ecf0', hzc, 0.45); c.fillRect(x - 0.4, by - h, 0.8, h); o.turb.push(x, by - h, 5.5 - k * 0.2); BL.push(x, by - h - 0.6, 0); }
    { const x = W * 0.86, by = hz + 7, col = mix('#2f4858', hzc, 0.3); c.fillStyle = col; poly(c, [x - 14, by - 3, x + 12, by - 3, x + 9, by, x - 12, by]); c.fill(); c.fillRect(x + 4, by - 8, 6, 5); c.fillStyle = mix('#e0a800', hzc, 0.3); c.fillRect(x - 10, by - 5, 10, 2); VLs.push(x + 7, by - 6); }
  } else if (th === 'south') { // Fitz Roy et Cerro Torre : aiguilles de granit, glaciers
    ridge(c, W, hz + 16, 16 + R() * 6, B, hzc, R, true, bot);
    const sp = (x, h, w) => { const col = mix(P.far, hzc, 0.22), by = hz + 14; c.fillStyle = col; c.beginPath(); c.moveTo(x - w, by);
      const n = 5; for (let k = 0; k <= n; k++) { const u = k / n, px = x - w + u * 2 * w, py = by - h * (0.35 + 0.65 * Math.pow(Math.sin(u * PI), 3)) * (0.82 + 0.18 * Math.sin(k * 2.3 + x)); c.lineTo(px, py); if (k < n) c.lineTo(px + w / n, by - h * 0.32 * (0.7 + R() * 0.4)); }
      c.lineTo(x + w, by); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.55)'; poly(c, [x - w * 0.5, by - h * 0.45, x - w * 0.15, by - h * 0.92, x + w * 0.05, by - h * 0.5]); c.fill(); };
    sp(W * 0.3, 50, 22); sp(W * 0.55, 38, 16); sp(W * 0.8, 30, 14);
    ridge(c, W, hz + 22, 8 + R() * 4, mix(B, P.ground, 0.25), hzc, R, false, bot);
  } else if (th === 'ice') { // volcans et glacier, maisons colorées au bord de l'eau
    ridge(c, W, hz + 10, 24 + R() * 6, B, hzc, R, true, bot);
    const vx = W * 0.72; c.fillStyle = mix(P.rock, hzc, 0.25); poly(c, [vx - 26, hz + 16, vx - 6, hz - 16, vx + 6, hz - 16, vx + 26, hz + 16]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)'; poly(c, [vx - 9, hz - 10, vx - 6, hz - 16, vx + 6, hz - 16, vx + 9, hz - 10]); c.fill();
    c.fillStyle = 'rgba(255,140,60,.8)'; ell(c, vx, hz - 16, 4, 1.2); c.fill();
    for (let k = 0; k < 6; k++) { const x = W * 0.08 + k * 9, col = ['#c84a3c', '#e8b83c', '#3c7ab8', '#f2eee4', '#4a9a5c', '#e4783c'][k]; c.fillStyle = mix(col, hzc, 0.3); c.fillRect(x, hz + 9, 6, 5); poly(c, [x - 0.6, hz + 9, x + 3, hz + 5.6, x + 6.6, hz + 9]); c.fillStyle = mix('#3a3f46', hzc, 0.3); c.fill(); VLs.push(x + 3, hz + 11.4); }
  } else if (th === 'japan') { // Fuji enneigé, pagode, torii rouge
    ridge(c, W, hz + 14, 16 + R() * 5, B, hzc, R, false, bot);
    const fx = W * 0.62; c.fillStyle = mix('#5a7292', hzc, 0.3); poly(c, [fx - 44, hz + 16, fx - 8, hz - 26, fx + 8, hz - 26, fx + 44, hz + 16]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; poly(c, [fx - 13, hz - 18, fx - 8, hz - 26, fx + 8, hz - 26, fx + 13, hz - 18, fx + 6, hz - 15, fx, hz - 18, fx - 6, hz - 15]); c.fill();
    const px = W * 0.2; c.fillStyle = mix('#8a3c34', hzc, 0.3); for (let k = 0; k < 4; k++) { const w = 12 - k * 2.2, y = hz + 12 - k * 6; c.fillRect(px - w / 2 + 1.6, y - 4, w - 3.2, 4); poly(c, [px - w / 2, y - 4, px, y - 7.4, px + w / 2, y - 4]); c.fill(); }
    const tx = W * 0.88; c.fillStyle = mix('#c83c34', hzc, 0.25); c.fillRect(tx - 8, hz - 2, 16, 2); c.fillRect(tx - 6, hz + 3, 12, 1.4); c.fillRect(tx - 6.4, hz, 1.8, 13); c.fillRect(tx + 4.6, hz, 1.8, 13);
  } else if (th === 'canyon') { // strates rouges en terrasses
    for (let k = 0; k < 4; k++) { const y = hz - 8 + k * 8, col = mix(['#b4744e', '#c98a5c', '#a85c3c', '#d99a68'][k], hzc, 0.3); c.fillStyle = col; c.beginPath(); c.moveTo(0, bot); c.lineTo(0, y + 6);
      for (let x = 0; x <= W; x += 18) c.lineTo(x, y + ((x / 18 + k) % 3) * 2.4); c.lineTo(W, bot); c.closePath(); c.fill(); }
    const mx = W * 0.78; c.fillStyle = mix('#9a5034', hzc, 0.25); poly(c, [mx - 16, hz + 14, mx - 10, hz - 12, mx + 10, hz - 12, mx + 16, hz + 14]); c.fill();
  } else if (th === 'safari') { // Kilimandjaro, acacias, girafes au loin
    ridge(c, W, hz + 16, 10 + R() * 4, B, hzc, R, false, bot);
    const kx = W * 0.3; c.fillStyle = mix('#7a6c58', hzc, 0.35); poly(c, [kx - 52, hz + 16, kx - 14, hz - 18, kx + 14, hz - 18, kx + 52, hz + 16]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; poly(c, [kx - 17, hz - 14, kx - 14, hz - 18, kx + 14, hz - 18, kx + 17, hz - 14]); c.fill();
    for (const ax of [W * 0.66, W * 0.84]) { c.strokeStyle = mix('#5a4630', hzc, 0.3); c.lineWidth = 1.4; c.beginPath(); c.moveTo(ax, hz + 14); c.lineTo(ax + 1, hz + 2); c.moveTo(ax + 1, hz + 2); c.lineTo(ax - 8, hz - 3); c.moveTo(ax + 1, hz + 2); c.lineTo(ax + 9, hz - 2); c.stroke(); ell(c, ax + 1, hz - 4, 14, 3); c.fillStyle = mix('#6f8a3c', hzc, 0.3); c.fill(); }
  } else if (th === 'carib') { // îles vertes, phare, voiliers
    ridge(c, W, hz + 12, 14 + R() * 5, mix(B, '#3f7a5c', 0.3), hzc, R, false, bot);
    VL = VLs; coastFar(c, W, hz + 16, P, R, -1, 0.8, false); VL = null;
    const lx = W * 0.14; c.fillStyle = '#f2eee6'; c.fillRect(lx - 1.2, hz + 2, 2.4, 10); c.fillStyle = '#d0453a'; c.fillRect(lx - 1.2, hz + 5, 2.4, 1.6); c.fillRect(lx - 1.2, hz + 9, 2.4, 1.6); BL.push(lx, hz + 1.6, 1);
    for (const bx of [W * 0.5, W * 0.72]) { c.fillStyle = 'rgba(255,255,255,.9)'; poly(c, [bx, hz + 8, bx, hz - 2, bx + 6, hz + 8]); c.fill(); c.fillStyle = mix('#8a5a3c', hzc, 0.3); c.fillRect(bx - 4, hz + 8, 11, 1.6); }
  } else if (th === 'aus') { // Uluru et voiles de Sydney
    ridge(c, W, hz + 16, 8 + R() * 4, B, hzc, R, false, bot);
    const ux = W * 0.66; c.fillStyle = mix('#b85c38', hzc, 0.25); c.beginPath(); c.moveTo(ux - 34, hz + 15); c.quadraticCurveTo(ux - 30, hz - 6, ux - 12, hz - 9); c.lineTo(ux + 16, hz - 9); c.quadraticCurveTo(ux + 32, hz - 4, ux + 34, hz + 15); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,220,180,.35)'; c.beginPath(); c.moveTo(ux - 30, hz + 15); c.quadraticCurveTo(ux - 28, hz - 4, ux - 12, hz - 9); c.lineTo(ux - 2, hz - 9); c.quadraticCurveTo(ux - 12, hz + 2, ux - 14, hz + 15); c.closePath(); c.fill();
    const sx = W * 0.2; c.fillStyle = 'rgba(250,248,242,.95)'; for (let k = 0; k < 3; k++) { const h = 14 - k * 3.4, x = sx + k * 7; c.beginPath(); c.moveTo(x, hz + 13); c.quadraticCurveTo(x + 1, hz + 13 - h, x + 5.4, hz + 13); c.closePath(); c.fill(); }
  } else { // Himalaya : géants enneigés, drapeaux de prières sur un col
    ridge(c, W, hz + 2, 44 + R() * 8, A, hzc, R, true, bot);
    ridge(c, W, hz + 18, 22 + R() * 6, B, hzc, R, true, bot);
    const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'], fx = W * 0.12; c.strokeStyle = mix('#3a3f46', hzc, 0.4); c.lineWidth = 0.5; c.beginPath(); c.moveTo(fx, hz + 10); c.quadraticCurveTo(fx + 20, hz + 16, fx + 42, hz + 12); c.stroke();
    for (let k = 0; k < 9; k++) { const u = (k + 0.5) / 9, x = fx + u * 42, y = hz + 10 + 6 * 4 * u * (1 - u) * 0.9 + (12 - 10) * u; c.fillStyle = mix(FL[k % 5], hzc, 0.35); c.fillRect(x - 1, y, 2, 2.4); }
  }
}
// ciel de la bande du haut (jour) ; NSKY : variante sans ciel ni soleil (la nuit est peinte dessous)
function buildSky(W, th, P, Lo) {
  const H = Lo.head, hz = ntHz(Lo), o = mk(W, H + 30), c = o.c, R = rng(THK.indexOf(th) * 37 + 11), hzc = ntHaze(P);
  o.hz = hz; o.H = H;
  if (!NSKY) {
    c.fillStyle = vgrad(c, 0, H, [P.sky[0], mix(P.sky[0], P.sky[1], 0.6), mix(P.sky[1], P.sky[2], 0.75), hzc]); c.fillRect(0, 0, W, H + 30);
    const sx = W * 0.15, sy = hz - 12; o.sun = [sx, sy];
    c.fillStyle = rg(c, sx, sy, W * 0.85, [hexA(P.sun, 0.3), hexA(P.sun, 0.09), hexA(P.sun, 0)]); c.fillRect(0, 0, W, H + 30);
    c.fillStyle = rg(c, sx, sy, 44, ['rgba(255,248,226,.9)', 'rgba(255,224,170,.42)', 'rgba(255,214,150,0)']); c.fillRect(sx - 50, sy - 50, 100, 100);
    circ(c, sx, sy, 10.5); c.fillStyle = '#fff2d2'; c.fill(); circ(c, sx, sy, 8); c.fillStyle = '#fffbf1'; c.fill();
  }
  // cirrus d'altitude, puis petits cumulus voilés posés sur le lointain (les grands nuages dérivent, dessinés à part)
  c.strokeStyle = 'rgba(255,255,255,' + (NSKY ? 0.12 : 0.3) + ')'; c.lineCap = 'round';
  for (let k = 0; k < 4; k++) { const cx = R() * W, cy = 14 + R() * (hz - 50), L = 40 + R() * 60; c.lineWidth = 0.7 + R() * 1.2; c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + L * 0.5, cy - 2 - R() * 3, cx + L, cy + 1); c.stroke(); }
  for (let k = 0; k < 3; k++) goldCloud(c, W * (0.32 + k * 0.27) + R() * 16, hz - 8 + R() * 6, 0.32 + R() * 0.12, R, NSKY ? 0.35 : 0.7, P.sky[2], mix('#ffffff', P.sun, 0.25));
  skyHorizon(c, W, th, P, R, hz, H, o);
  if (!NSKY) { c.fillStyle = vgrad(c, hz + 8, H, [hexA(hzc, 0), hexA(hzc, 0.08), hexA(hzc, 0.34)]); c.fillRect(0, hz + 8, W, H - hz - 8 + 2); c.fillStyle = hzc; c.fillRect(0, H, W, 30); } // brume légère : elle ne doit plus noyer le décor de l'horizon
  punch(o.cv, 1.05, 1);
  return o;
}
// couleur du bas du ciel de nuit (raccord avec le haut de la 1re ligne)
function ntNightHz(u) { const s = clamp((u - 0.58) / 0.42, 0, 1); return mix(mix(LT.eve ? '#ec9f86' : '#f2aba6', '#2c3a6c', s), '#16214a', 0.25 * s); }
function skyNightV(W, Lo, q, th, P) {
  const sc = skyCache; if (!sc) return null;
  let v = sc.nv; const ek = q * 2 + LT.eve; if (v && v.q === ek) return v;
  const H = Lo.head, hz = sc.hz, Gr = gradeAt(q, LT.eve), k = NK;
  if (!v) v = sc.nv = { q: -1, cv: null, bg: mk(W, H + 30), t: mk(W, H + 30) };
  v.q = ek; v.cv = v.bg.cv;
  let c;
  if (q >= 12) {
    if (!sc.ns) { NSKY = 1; try { sc.ns = buildSky(W, th, P, Lo); } finally { NSKY = 0; } }
    gradeInto(v.t, sc.ns, W, H + 30, Gr, 0, hz - 10, H + 40, W * 0.12);
    c = clearCv(v.bg); skyNight(c, W, 0, H + 30, H + 4, Gr.u, THK.indexOf(th) * 19 + 5, [W * 0.8, 62], 120); c.drawImage(v.t.cv, 0, 0, W, H + 30);
    const nh = ntNightHz(Gr.u); c.fillStyle = vgrad(c, hz - 2, H, [hexA(nh, 0), hexA(nh, 0.55), hexA(nh, 0.97)]); c.fillRect(0, hz - 2, W, H - hz + 2); c.fillStyle = nh; c.fillRect(0, H, W, 30);
  } else {
    c = gradeInto(v.bg, sc, W, H + 30, Gr, 0, H * 8, H * 9, W * 0.12).c;
    if (Gr.glow > 0.01) { c.globalCompositeOperation = 'screen'; c.fillStyle = rg(c, W * (LT.eve ? 0.12 : 0.88), hz, W * 0.8, [hexA(Gr.gc, 0.36 * Gr.glow), hexA(Gr.gc, 0.1 * Gr.glow), hexA(Gr.gc, 0)]); c.fillRect(0, 0, W, H + 30); c.globalCompositeOperation = 'source-over'; }
  }
  if (k > 0.01) { // fenêtres des villes et des villages, feux des plateformes
    const vl = sc.vl || []; sv(c); c.globalCompositeOperation = 'lighter';
    for (let s = 0; s < vl.length; s += 2) { if (th === 'city') { c.fillStyle = (s / 2) % 3 ? 'rgba(255,206,120,' + (0.8 * k) + ')' : 'rgba(200,230,255,' + (0.6 * k) + ')'; c.fillRect(vl[s] - 0.5, vl[s + 1] - 0.6, 1.1, 1.3); }
      else { nDot(c, vl[s], vl[s + 1], (s / 2) % 3 ? '#ffc870' : '#fff0c8', 2.4, 0.8 * k); c.fillStyle = 'rgba(255,236,190,' + (0.9 * k) + ')'; c.fillRect(vl[s] - 0.45, vl[s + 1] - 0.45, 0.9, 0.9); } }
    rs(c);
  }
  return v;
}

/* v7.7 : vie du décor lointain, propre à chaque base — animations lentes et légères dans la
   bande du haut (jamais sur les lignes ni les boutons), voilées par la brume, éteintes en
   mouvement réduit. Quelques traits par image, aucun état conservé. */
function decorLife(c, W, th, P, hz, clock) {
  if (REDUCED || !QLT.anim) return;
  const hzc = ntHaze(P), dim = 1 - 0.45 * NK, t = clock;
  const sil = (col, a) => hexA(mix(col, hzc, 0.42), a * dim);
  const cross = (sp, off) => ((t * sp + off) % (W + 160)) - 80; // traversée lente, boucle
  sv(c); c.lineCap = 'round'; c.lineJoin = 'round';
  if (th === 'sea' || th === 'carib') { // voilier qui traverse, sillage et clapotis
    const x = cross(th === 'sea' ? 7 : 9, th === 'sea' ? 40 : 190), y = hz + 13 + Math.sin(t * 0.9 + x * 0.02) * 1.1;
    c.strokeStyle = 'rgba(255,255,255,' + (0.4 * dim) + ')'; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(x - 16, y + 2.4); c.quadraticCurveTo(x - 6, y + 3.4, x + 2, y + 2.2); c.stroke();
    c.fillStyle = sil('#5a3c2c', 0.95); poly(c, [x - 8, y, x + 9, y, x + 6, y + 2.6, x - 5, y + 2.6]); c.fill();
    c.strokeStyle = sil('#3a3f46', 0.9); c.lineWidth = 0.7; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 13); c.stroke();
    c.fillStyle = 'rgba(252,250,244,' + (0.92 * dim) + ')'; poly(c, [x + 0.8, y - 12.6, x + 0.8, y - 1, x + 7.4, y - 1]); c.fill();
    c.fillStyle = sil(th === 'sea' ? '#e8e2d4' : '#f2d8e2', 0.9); poly(c, [x - 0.8, y - 11, x - 0.8, y - 1, x - 6, y - 1]); c.fill();
    for (let k = 0; k < 7; k++) { const gx = ((k * 61 + t * 13) % (W + 30)) - 15, gy = hz + 8 + (k % 3) * 4.5; c.fillStyle = 'rgba(255,240,205,' + ((0.16 + 0.14 * Math.sin(t * 2.2 + k * 1.7)) * dim) + ')'; c.fillRect(gx, gy, 5 + (k % 3) * 3, 0.8); }
    if (NK > 0.04) { // faisceau du phare qui balaie (position du phare de skyHorizon)
      const lx = th === 'sea' ? W * 0.86 : W * 0.14, ly = th === 'sea' ? hz - 12.6 : hz + 1.6, a = Math.sin(t * 0.45) * 0.5 + (th === 'sea' ? PI : 0);
      const g = c.createLinearGradient(lx, ly, lx + Math.cos(a) * 90, ly + Math.sin(a) * 90);
      g.addColorStop(0, 'rgba(255,242,192,' + (0.34 * NK) + ')'); g.addColorStop(1, 'rgba(255,242,192,0)');
      c.fillStyle = g; poly(c, [lx, ly, lx + Math.cos(a - 0.07) * 90, ly + Math.sin(a - 0.07) * 90, lx + Math.cos(a + 0.07) * 90, ly + Math.sin(a + 0.07) * 90]); c.fill();
    }
  } else if (th === 'mount') { // télécabine sur son câble + parapente qui tourne
    const x0 = W * 0.06, y0 = hz - 30, x1 = W * 0.52, y1 = hz + 8;
    c.strokeStyle = sil('#3a3f46', 0.55); c.lineWidth = 0.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    for (let k = 0; k < 2; k++) { const u = 0.5 + 0.46 * Math.sin(t * 0.11 + k * PI), x = lerp(x0, x1, u), y = lerp(y0, y1, u);
      c.strokeStyle = sil('#3a3f46', 0.8); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 3); c.stroke();
      c.fillStyle = sil(k ? '#d1495b' : '#2f6fd4', 0.95); rr(c, x - 3.4, y + 3, 6.8, 5, 1.2); c.fill();
      c.fillStyle = 'rgba(220,240,252,' + (0.85 * dim) + ')'; c.fillRect(x - 2.6, y + 4, 5.2, 2); }
    const px = W * 0.8 + Math.cos(t * 0.35) * 17, py = hz - 34 + Math.sin(t * 0.7) * 3.4;
    c.strokeStyle = sil('#e06428', 0.95); c.lineWidth = 1.7; c.beginPath(); c.arc(px, py + 4.6, 7.6, PI * 1.12, PI * 1.88); c.stroke();
    c.strokeStyle = sil('#3a3f46', 0.7); c.lineWidth = 0.45; c.beginPath(); c.moveTo(px - 6.8, py + 1.8); c.lineTo(px, py + 7.4); c.lineTo(px + 6.8, py + 1.8); c.stroke();
    c.fillStyle = sil('#2c343c', 0.95); circ(c, px, py + 8.2, 1.5); c.fill();
  } else if (th === 'city') { // avion de ligne au loin, traînée de condensation
    const x = cross(21, 120), y = hz - 52 + Math.sin(t * 0.5) * 2;
    c.strokeStyle = 'rgba(255,255,255,' + (0.4 * dim) + ')'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(x - 58, y + 1.6); c.quadraticCurveTo(x - 28, y + 2.6, x - 7, y + 0.8); c.stroke();
    c.fillStyle = sil('#eef2f5', 0.95); ell(c, x, y, 7.4, 1.7); c.fill();
    poly(c, [x - 1, y, x + 2.6, y - 4.6, x + 4.4, y]); c.fill();
    poly(c, [x - 7, y - 0.4, x - 8.6, y - 3.6, x - 5.6, y - 0.6]); c.fill();
    if ((t * 1.4) % 1 < 0.12) glowAt(c, '#ff3b30', x - 1, y + 1.4, 3, 0.8);
  } else if (th === 'north') { // crêtes de houle qui défilent, navire qui tangue
    c.lineWidth = 0.9;
    for (let k = 0; k < 9; k++) { const gx = ((k * 53 + t * 16) % (W + 40)) - 20, gy = hz + 9 + (k % 3) * 4;
      c.strokeStyle = 'rgba(235,248,255,' + ((0.2 + 0.13 * Math.sin(t * 1.8 + k * 2.1)) * dim) + ')';
      c.beginPath(); c.moveTo(gx, gy); c.quadraticCurveTo(gx + 6, gy - 1.6, gx + 13, gy); c.stroke(); }
    const x = W * 0.86, y = hz + 7 + Math.sin(t * 0.8) * 0.9; // reflet du navire de ravitaillement
    c.fillStyle = 'rgba(255,240,205,' + (0.22 * dim) + ')'; c.fillRect(x - 8, y + 1.4, 16, 0.8);
  } else if (th === 'south' || th === 'canyon') { // condor / aigle en thermique, ailes immobiles
    const cx = W * (th === 'south' ? 0.62 : 0.4), cy = hz - 40, a = t * 0.32;
    const x = cx + Math.cos(a) * 26, y = cy + Math.sin(a) * 6.5, bank = Math.cos(a) * 0.35, w = th === 'south' ? 11 : 9;
    c.strokeStyle = sil('#2c2620', 0.92); c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(x - w, y - bank * w * 0.4 - 1.4); c.quadraticCurveTo(x - w * 0.4, y + 1, x, y);
    c.quadraticCurveTo(x + w * 0.4, y + 1, x + w, y + bank * w * 0.4 - 1.4); c.stroke();
    c.fillStyle = sil('#2c2620', 0.92); ell(c, x, y + 0.4, 2.6, 1.1); c.fill();
    if (th === 'canyon') for (let k = 0; k < 6; k++) { const gx = ((k * 67 + t * 11) % (W + 30)) - 15; c.fillStyle = 'rgba(190,232,245,' + ((0.14 + 0.1 * Math.sin(t * 2 + k * 1.9)) * dim) + ')'; c.fillRect(gx, hz + 13 + (k % 2) * 3.4, 7, 0.8); } // rivière Colorado
  } else if (th === 'peak') { // neige soufflée des arêtes, scintillement des sommets
    for (let k = 0; k < 3; k++) { const x = W * (0.24 + k * 0.27), y = hz - 30 - (k % 2) * 9, ph = (t * 0.24 + k * 0.37) % 1;
      c.fillStyle = 'rgba(255,255,255,' + (0.3 * (1 - ph) * dim) + ')';
      ell(c, x + ph * 26, y - ph * 3, 5 + ph * 13, 1.6 + ph * 2.2); c.fill(); }
    for (let k = 0; k < 8; k++) { const x = W * (0.1 + k * 0.11), y = hz - 24 - ((k * 37) % 17), tw = Math.sin(t * 2.6 + k * 2.4);
      if (tw > 0.72) { c.fillStyle = 'rgba(255,252,240,' + (0.85 * dim) + ')'; c.fillRect(x - 0.5, y - 2, 1, 4); c.fillRect(x - 2, y - 0.5, 4, 1); } }
  } else if (th === 'ice') { // aurores la nuit, panache de vapeur du volcan le jour
    if (NK > 0.08) for (let b = 0; b < 2; b++) {
      c.beginPath(); c.moveTo(-10, hz - 52 + b * 9);
      for (let x = 0; x <= W + 10; x += 22) c.lineTo(x, hz - 52 + b * 9 + Math.sin(x * 0.016 + t * 0.5 + b * 1.8) * 7);
      for (let x = W + 10; x >= -10; x -= 22) c.lineTo(x, hz - 34 + b * 9 + Math.sin(x * 0.016 + t * 0.5 + b * 1.8) * 7);
      c.closePath(); c.fillStyle = 'rgba(90,240,170,' + (0.13 * NK * (1 - b * 0.4)) + ')'; c.fill(); }
    const vx = W * 0.72; for (let k = 0; k < 3; k++) { const ph = (t * 0.16 + k / 3) % 1;
      c.fillStyle = 'rgba(245,248,250,' + (0.34 * (1 - ph) * dim) + ')';
      ell(c, vx + ph * 15, hz - 19 - ph * 17, 3.4 + ph * 8, 2 + ph * 3.4); c.fill(); }
  } else if (th === 'japan') { // pétales de cerisier portés par le vent
    for (let k = 0; k < 11; k++) { const sp = 9 + (k % 4) * 3.4, x = ((k * 47 + t * sp) % (W + 24)) - 12;
      const y = hz - 34 + ((k * 29) % 38) + Math.sin(t * 1.6 + k * 1.9) * 3.2;
      c.fillStyle = 'rgba(246,196,214,' + (0.75 * dim) + ')';
      ell(c, x, y, 1.7, 1); c.fill(); }
  } else if (th === 'safari') { // girafe en silhouette qui marche lentement dans la plaine
    const x = W * 0.52 + Math.sin(t * 0.07) * W * 0.16, y = hz + 14, dir = Math.cos(t * 0.07) >= 0 ? 1 : -1, st = Math.sin(t * 2.2);
    c.strokeStyle = sil('#6b4a2c', 0.92); c.lineCap = 'round';
    c.lineWidth = 1.5; c.beginPath();
    c.moveTo(x - 4.4, y - 7); c.lineTo(x - 4.4 + st * 1.7, y); c.moveTo(x + 4.4, y - 7); c.lineTo(x + 4.4 - st * 1.7, y); c.stroke();
    c.fillStyle = sil('#8a6238', 0.94); ell(c, x, y - 8.6, 6.4, 3); c.fill();
    c.strokeStyle = sil('#8a6238', 0.94); c.lineWidth = 2.4; c.beginPath();
    c.moveTo(x + dir * 5.2, y - 10); c.lineTo(x + dir * 9.4, y - 19); c.stroke();
    c.fillStyle = sil('#8a6238', 0.94); ell(c, x + dir * 10.6, y - 19.6, 2.4, 1.3); c.fill();
    c.strokeStyle = sil('#6b4a2c', 0.9); c.lineWidth = 0.7; c.beginPath();
    c.moveTo(x - dir * 6.2, y - 9.4); c.quadraticCurveTo(x - dir * 7.6, y - 5.4, x - dir * 7.2, y - 3.4); c.stroke();
    for (let k = 0; k < 5; k++) { const gx = ((k * 71 + t * 7) % (W + 24)) - 12; c.fillStyle = 'rgba(220,190,120,' + (0.16 * dim) + ')'; ell(c, gx, hz + 15.4, 6, 1); c.fill(); }
  } else if (th === 'aus') { // kangourou qui bondit dans le bush, reflets sur la baie
    const u = (t * 0.045) % 1, x = -24 + u * (W + 48), hop = Math.abs(Math.sin(t * 3.4)), y = hz + 14.6 - hop * 4.6;
    c.strokeStyle = sil('#7a4a30', 0.94); c.lineCap = 'round';
    c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - 1, y - 4.6); c.quadraticCurveTo(x + 1.6, y - 8.6, x + 3.4, y - 10.6); c.stroke();
    c.lineWidth = 1.7; c.beginPath(); c.moveTo(x - 1.6, y - 4.2); c.quadraticCurveTo(x - 7.6, y - 2.6, x - 10.6, y + 0.6); c.stroke();
    c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 0.6, y - 4); c.lineTo(x + 2.6 - hop * 1.6, y + 0.8); c.stroke();
    c.fillStyle = sil('#7a4a30', 0.94); ell(c, x + 4.4, y - 11.4, 2, 1.2); c.fill();
    c.strokeStyle = sil('#7a4a30', 0.94); c.lineWidth = 0.8; c.beginPath(); c.moveTo(x + 3.6, y - 12.2); c.lineTo(x + 3.2, y - 14.6); c.moveTo(x + 4.8, y - 12.2); c.lineTo(x + 5, y - 14.8); c.stroke();
    for (let k = 0; k < 6; k++) { const gx = ((k * 59 + t * 12) % (W + 30)) - 15; c.fillStyle = 'rgba(255,240,205,' + ((0.13 + 0.1 * Math.sin(t * 2.1 + k * 1.6)) * dim) + ')'; c.fillRect(gx, hz + 12.6 + (k % 2) * 2.6, 6, 0.8); }
  }
  rs(c);
}
function drawSkyHead(c, Lo, W, th, P, sy, clock) {
  if (!skyCache) skyCache = buildSky(W, th, P, Lo);
  const H = Lo.head, hz = skyCache.hz, par = Math.round(Math.max(0, sy) * 0.22 * DPR) / DPR; // parallaxe : le ciel défile moins vite
  const V = GQ > 0 ? skyNightV(W, Lo, GQ, th, P) : skyCache, cv = V ? V.cv : skyCache.cv;
  if (par > 0) c.drawImage(cv, 0, 0, cv.width, Math.max(1, Math.round(DPR)), 0, 0, W, par + 1);
  c.drawImage(cv, 0, par, W, H + 30);
  sv(c); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.translate(0, par);
  const nt = LT.star, k = NK;
  // grands nuages qui dérivent lentement (trois plans) ; plus discrets sous l'argent écrit dans le ciel
  const cs = tintOf(cloudSprite());
  for (let q = 0; q < 4; q++) {
    const s = 0.42 + (q % 3) * 0.2, sp = 1.6 + s * 4, span = W + 120, x = ((q * 151 + clock * sp) % span) - 100, y = 26 + ((q * 37) % Math.max(8, hz - 58));
    const a = (y < 72 ? 0.5 : 0.75) * (0.75 + s * 0.3) * (1 - 0.55 * nt); if (a < 0.03) continue;
    c.globalAlpha = a; c.drawImage(cs.cv, x, y, 90 * s, 36 * s);
  }
  c.globalAlpha = 1;
  if (GQ < 12) for (let q = 0; q < 2; q++) { const x = ((clock * (10 + q * 4) + q * 210) % (W + 80)) - 40, y = hz - 26 + q * 9 + Math.sin(clock * 1.1 + q) * 3; birds(c, x, y, 2 + q, clock + q * 3, 1); }
  // éoliennes au large (Mer du Nord), torchère des plateformes
  if (skyCache.turb) { const T = skyCache.turb, col = GQ > 0 ? 'rgba(170,180,195,.6)' : 'rgba(240,244,247,.75)'; c.strokeStyle = col; c.lineWidth = 0.6;
    for (let q = 0; q < T.length; q += 3) { const a0 = clock * 1.4 + q; c.beginPath(); for (let b = 0; b < 3; b++) { const a = a0 + b * TAU / 3; c.moveTo(T[q], T[q + 1]); c.lineTo(T[q] + Math.cos(a) * T[q + 2], T[q + 1] + Math.sin(a) * T[q + 2]); } c.stroke(); } }
  if (skyCache.flare) { const F = skyCache.flare; for (let q = 0; q < F.length; q += 2) { const f = 0.75 + 0.25 * Math.sin(clock * 9 + q) * Math.sin(clock * 5.3); glowAt(c, '#ff9a3c', F[q], F[q + 1] - 1.5, 3.4 + 1.6 * k, (0.55 + 0.4 * k) * f); c.fillStyle = '#ffd27a'; ell(c, F[q], F[q + 1] - 1.4, 0.9, 1.6 * f); c.fill(); } }
  // feux d'obstacle rouges qui clignotent (tours, aiguille, plateformes, phare)
  if (k > 0.05) { const B = skyCache.blink || [], on = (clock * 0.8) % 1 < 0.5; for (let q = 0; q < B.length; q += 3) { if (B[q + 2]) { const f = (clock * 0.25 + q * 0.1) % 1; glowAt(c, '#fff2c0', B[q], B[q + 1], 7, k * (f < 0.12 ? 1 : 0.25)); } else if (on) glowAt(c, '#ff3b30', B[q], B[q + 1], 3.2, 0.9 * k); } }
  decorLife(c, W, th, P, hz, clock);
  // étoile filante, de loin en loin
  if (nt > 0.5 && !REDUCED) { const per = 19, u = (clock % per) / 0.8; if (u < 1) { const n = Math.floor(clock / per), x0 = W * (0.3 + 0.5 * ((n * 0.618) % 1)), y0 = 16 + ((n * 23) % 30), x = x0 - u * 46, y = y0 + u * 18;
    c.strokeStyle = 'rgba(230,238,255,' + (0.8 * (1 - u) * nt) + ')'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 16, y - 6); c.stroke(); } }
  rs(c);
}
// bande gauche d'une ligne (ancienne allée) : décor naturel continu propre à la base, sentier par lequel les passagers s'éloignent
function ntPath(c, ax, col, edge) {
  const path = () => { c.beginPath(); c.moveTo(ax + 4, 90); c.bezierCurveTo(ax - 26, 89, ax - 40, 96, ax - 60, 97); c.bezierCurveTo(ax - 72, 98, ax - 82, 95, -4, 96); };
  c.lineCap = 'round'; path(); c.strokeStyle = 'rgba(30,24,16,.16)'; c.lineWidth = 9; c.stroke();
  path(); c.strokeStyle = col; c.lineWidth = 7; c.stroke();
  path(); c.strokeStyle = edge; c.lineWidth = 2.2; c.stroke(); c.lineCap = 'butt';
}
function ntRowStatic(c, P, R, i, g, th) {
  const ax = Math.round(g.inf.x + 4); if (ax < 24) return;
  const v = i % 3, flw = th === 'city' ? '#f08ab0' : th === 'peak' ? '#e9b949' : th === 'south' ? '#f2c230' : th === 'mount' ? '#c79be8' : '#e2458f';
  sv(c); c.beginPath(); c.rect(-2, 0, ax + 2, RH); c.clip();
  if (th === 'north') { // la mer à gauche du pont : bord peint, garde-corps, échelle de coupée et vedette de relève amarrée
    const top = GY - 4, de = ax - 16;
    c.fillStyle = vgrad(c, top, RH, [mix(P.water[1], P.sky[3], 0.3), P.water[0], mix(P.water[0], P.water[1], 0.4)]); c.fillRect(-2, top, de + 2, RH - top);
    waterDetail(c, 0, de, top, RH, R, -40);
    c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 6; k++) { const yy = top + 8 + R() * (RH - top - 10), xx = R() * (de - 12); c.fillRect(xx, yy, 6 + R() * 8, 0.7); }
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(de, top, 6, RH - top); c.fillStyle = '#56616b'; c.fillRect(de + 1, top, 5, RH - top); c.fillStyle = '#e0a800'; for (let yy = top + 2; yy < RH; yy += 12) c.fillRect(de + 1, yy, 5, 6);
    c.strokeStyle = '#d9a400'; c.lineWidth = 1; c.beginPath(); c.moveTo(de + 3, top - 6); c.lineTo(de + 3, RH); c.stroke(); c.fillStyle = '#c99a00'; for (let yy = top - 6; yy < RH; yy += 9) c.fillRect(de + 1.6, yy, 2.8, 1.4);
    if (v !== 2) { const bx = 18, by = 88 + v * 3; c.fillStyle = 'rgba(255,255,255,.55)'; ell(c, bx + 2, by + 3, 22, 2); c.fill(); c.fillStyle = v ? '#2f4858' : '#b33a2e'; poly(c, [bx - 18, by - 4, bx + 20, by - 4, bx + 16, by + 2, bx - 15, by + 2]); c.fill();
      c.fillStyle = '#eef2f5'; c.fillRect(bx - 4, by - 11, 13, 7); c.fillStyle = '#2b3a46'; c.fillRect(bx - 2, by - 9.6, 9, 2.4); c.fillStyle = '#e0a800'; c.fillRect(bx - 16, by - 6, 8, 2); c.strokeStyle = 'rgba(30,30,30,.5)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(bx + 18, by - 3); c.lineTo(de, by - 8); c.stroke(); }
    else { for (let k = 0; k < 3; k++) { const x = 10 + k * 18, y = 84 + (k % 2) * 6; ell(c, x, y, 3.2, 1.3); c.fillStyle = k % 2 ? '#e0a800' : '#d3262e'; c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(x - 0.4, y - 5, 0.8, 4); } } // bouées
    { // v7.5 : palier de relève (caillebotis acier au ras de l'eau) où se tient l'équipage de la ligne
      const py = 100; c.fillStyle = 'rgba(6,24,40,.35)'; c.fillRect(-2, py + 2, de + 4, RH - py);
      c.fillStyle = '#5e6973'; c.fillRect(-2, py, de + 2, RH - py); c.fillStyle = 'rgba(20,26,32,.35)'; for (let x = 0; x < de; x += 3) c.fillRect(x, py + 3, 0.6, RH - py - 3); for (let y = py + 3; y < RH; y += 3) c.fillRect(0, y, de, 0.5);
      c.fillStyle = '#e0a800'; c.fillRect(-2, py, de + 2, 2.4); c.fillStyle = '#1d2228'; for (let x = 0; x < de; x += 8) c.fillRect(x, py, 4, 2.4);
      c.strokeStyle = 'rgba(235,240,244,.9)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-2, py - 7); c.lineTo(de, py - 7); for (let x = 2; x < de; x += 12) { c.moveTo(x, py - 7); c.lineTo(x, py); } c.stroke();
      c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-2, py - 1.4, de + 2, 1); }
    rs(c); return;
  }
  const pc = th === 'city' ? '#e6c690' : th === 'mount' ? '#ddd2b6' : th === 'south' ? '#d6bd86' : th === 'peak' ? '#cbb99c' : '#eadbb8';
  ntPath(c, ax, pc, hexA(shade(pc, 0.18), 0.7));
  const st = () => { for (let k = 0; k < 9; k++) { const x = 4 + R() * (ax - 8), y = 96 + (R() - 0.5) * 3; c.fillStyle = 'rgba(90,70,50,.22)'; ell(c, x, y, 1.2 + R(), 0.6); c.fill(); } };
  st(); if (i % 2 === 0) retroLamp(c, ax - 24, 100, 13);
  const gr = th === 'city' ? '#b4a060' : th === 'peak' ? '#8a8f55' : th === 'south' ? '#a7a656' : P.grass;
  for (let k = 0; k < 12; k++) tuft(c, R() * ax, 102 + R() * 24, shade(gr, -0.3));
  if (th === 'sea') { // garrigue : pins parasols, cyprès, lentisques en fleurs, rochers
    if (v === 0) { stonePine(c, 22, 86, 38, R); cypress(c, 64, 84, 22); shrub(c, 12, 118, 4, '#5e8f3e', flw, R); shrub(c, 56, 122, 3.4, '#4f8a45', '#ffffff', R); }
    else if (v === 1) { cypress(c, 14, 86, 26); cypress(c, 24, 85, 20); stonePine(c, 58, 86, 32, R); shrub(c, 30, 116, 4.2, '#5e8f3e', flw, R); rock(c, [62, 124, 65, 118, 72, 117, 76, 124], shade(P.rock, -0.05)); }
    else { stonePine(c, 40, 85, 36, R); shrub(c, 10, 120, 3.8, '#4f8a45', flw, R); shrub(c, 68, 116, 3.6, '#5e8f3e', '#f2c230', R); rock(c, [8, 108, 11, 103, 17, 102, 20, 108], shade(P.rock, -0.08)); }
  } else if (th === 'mount') { // alpage : épicéas, rochers, fleurs, clôture de bois le long du sentier
    pine(c, 18 + v * 6, 86, 34 - v * 3, mix(P.grass, '#1f4f33', 0.55), false); pine(c, 58 - v * 8, 84, 24, mix(P.grass, '#1f4f33', 0.5), false);
    if (v !== 1) pine(c, 36, 83, 16, mix(P.grass, '#1f4f33', 0.45), false);
    rock(c, [ax - 26, 124, ax - 22, 116, ax - 14, 115, ax - 10, 124], P.rock);
    c.fillStyle = '#7a5a3c'; for (let x = 6; x < ax - 6; x += 14) { c.fillRect(x, 99, 1.4, 7); } c.fillRect(4, 101, ax - 10, 1); c.fillRect(4, 104, ax - 10, 0.8);
    const fl = ['#ffffff', '#ffe066', '#c79be8', '#ff8aa0']; for (let k = 0; k < 24; k++) { c.fillStyle = fl[k % 4]; circ(c, R() * ax, 108 + R() * 18, 0.75); c.fill(); }
  } else if (th === 'city') { // désert : dattiers, ghaf, dunes ridées
    c.lineWidth = 0.8; for (let k = 0; k < 8; k++) { const yy = 104 + R() * 20, xx = R() * ax, L = 12 + R() * 18; c.strokeStyle = 'rgba(140,90,40,.2)'; c.beginPath(); c.moveTo(xx, yy); c.bezierCurveTo(xx + L * 0.3, yy - 2, xx + L * 0.6, yy + 2, xx + L, yy); c.stroke(); }
    palm(c, 20 + v * 10, 86, 32 - v * 3, -3); if (v !== 2) palm(c, 60, 84, 22, 4); else shrub(c, 62, 84, 6, '#7d8a3c', null, R);
    shrub(c, 14, 120, 3.4, '#8a9645', null, R); shrub(c, ax - 18, 122, 3, '#7d8a3c', flw, R);
  } else if (th === 'south') { // steppe patagonne : lengas couchées par le vent, calafates, rochers
    pine(c, 20 + v * 8, 86, 26, '#3f5f3a', false); shrub(c, 52, 84, 5, '#5a6b3a', '#f2c230', R); if (v !== 1) pine(c, 64, 85, 18, '#46603a', false);
    shrub(c, 12, 118, 4, '#6b7440', '#f2c230', R); rock(c, [ax - 30, 124, ax - 26, 117, ax - 17, 116, ax - 13, 124], P.rock); shrub(c, 40, 124, 3, '#6b7440', null, R);
  } else if (th === 'ice') { // lave noire, mousse, chute d'eau au loin
    rock(c, [6, 88, 12, 74, 26, 72, 34, 88], P.rock); rock(c, [ax - 30, 124, ax - 24, 114, ax - 14, 113, ax - 9, 124], P.rock);
    shrub(c, 46, 84, 4.2, '#5e7a4a', '#c86aa0', R); shrub(c, 16, 120, 3.8, '#6a8a52', null, R); shrub(c, 58, 122, 3.2, '#5e7a4a', '#ffffff', R);
    c.fillStyle = 'rgba(200,232,245,.85)'; c.fillRect(70, 66, 3.4, 20); c.fillStyle = 'rgba(255,255,255,.7)'; ell(c, 71.7, 87, 5, 1.6); c.fill();
  } else if (th === 'japan') { // cerisiers, pins, lanterne de pierre
    shrub(c, 22 + v * 8, 84, 6.4, '#e8a8bc', '#f6d4e0', R); pine(c, 58 - v * 6, 85, 26, '#2f5f42', false); shrub(c, 14, 120, 4, '#e8a8bc', '#ffffff', R); shrub(c, ax - 20, 122, 3.4, '#4f8a4a', null, R);
    const lx = 42; c.fillStyle = '#9a968e'; c.fillRect(lx - 1, 108, 2, 8); c.fillRect(lx - 3.4, 104, 6.8, 4); poly(c, [lx - 4.6, 104, lx, 99.4, lx + 4.6, 104]); c.fill(); c.fillStyle = '#ffe9b0'; c.fillRect(lx - 1.4, 105.2, 2.8, 2);
  } else if (th === 'canyon' || th === 'aus') { // roche rouge en strates, buissons secs
    for (let k = 0; k < 3; k++) { c.fillStyle = ['#b4744e', '#c98a5c', '#a85c3c'][k]; c.fillRect(0, 80 + k * 5, ax, 3.4); }
    rock(c, [10, 88, 16, 76, 30, 74, 38, 88], P.rock); shrub(c, 56, 84, 4, '#8a9645', null, R); shrub(c, 16, 120, 3.6, '#7d8a3c', null, R); rock(c, [ax - 28, 124, ax - 22, 115, ax - 13, 114, ax - 8, 124], P.rock);
  } else if (th === 'safari') { // acacia parapluie, herbes hautes
    const axx = 30 + v * 10; c.strokeStyle = '#6b4a2c'; c.lineWidth = 2; c.beginPath(); c.moveTo(axx, 88); c.lineTo(axx + 2, 68); c.moveTo(axx + 2, 68); c.lineTo(axx - 12, 60); c.moveTo(axx + 2, 68); c.lineTo(axx + 16, 61); c.stroke();
    ell(c, axx + 2, 58, 24, 4.6); c.fillStyle = '#6f8a3c'; c.fill(); ell(c, axx - 6, 55.4, 13, 2.6); c.fillStyle = '#84a34c'; c.fill();
    shrub(c, 12, 120, 4, '#8a9645', null, R); shrub(c, ax - 18, 122, 3.6, '#7d8a3c', '#f2c230', R);
    c.strokeStyle = 'rgba(190,160,80,.8)'; c.lineWidth = 0.7; for (let k = 0; k < 16; k++) { const x = R() * ax, y = 108 + R() * 18; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 3, y - 4 - R() * 3); c.stroke(); }
  } else if (th === 'carib') { // palmiers et fleurs
    palm(c, 20 + v * 10, 86, 34 - v * 3, -3); if (v !== 2) palm(c, 60, 84, 23, 4);
    shrub(c, 14, 120, 3.8, '#4f9a4a', '#e45c7c', R); shrub(c, ax - 18, 122, 3.4, '#5fae5c', '#f2c230', R);
  } else { // haute vallée : rochers, genévriers, chorten blanc et drapeaux de prières
    rock(c, [6, 88, 10, 76, 22, 72, 30, 80, 32, 88], shade(P.rock, 0.05)); rock(c, [ax - 34, 124, ax - 28, 112, ax - 16, 110, ax - 10, 124], P.rock);
    shrub(c, 44, 84, 4.6, '#5d6b3a', null, R); shrub(c, 16, 120, 4, '#6a7440', '#e9b949', R);
    if (v === 1) { const x = 54; c.fillStyle = '#efe9dc'; c.fillRect(x - 6, 80, 12, 5); c.fillRect(x - 4, 74, 8, 6); poly(c, [x - 3, 74, x + 3, 74, x, 66]); c.fill(); c.fillStyle = '#c9a24a'; c.fillRect(x - 0.6, 62, 1.2, 4); c.fillStyle = 'rgba(60,50,40,.2)'; c.fillRect(x + 2, 74, 2, 11); }
    else { const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a']; c.strokeStyle = '#4a4036'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(10, 72); c.lineTo(10, 88); c.moveTo(70, 70); c.lineTo(70, 86); c.stroke(); c.lineWidth = 0.4; c.beginPath(); c.moveTo(10, 72); c.quadraticCurveTo(40, 82, 70, 70); c.stroke();
      for (let k = 0; k < 10; k++) { const u = (k + 0.5) / 10, x = 10 + u * 60, y = 72 + 2 * u * (1 - u) * 10 * 2 - u * 2; c.fillStyle = FL[k % 5]; c.fillRect(x - 1.4, y, 2.8, 3.4); } }
  }
  rs(c);
}
// v7.5 : coin d'équipage de la ligne (bande naturelle à gauche de l'aire) : toutes les personnes affectées à la ligne, toujours visibles,
// prénom discret sous les pieds (placé dans la grille). Rangée de devant (3 places) puis rangée du fond en quinconce (2 + 2 places).
const CSLOT = [[68, 119], [41, 119], [14, 119], [54.5, 103], [27.5, 103], [77, 103], [5, 103]];
function ntRowAnim(c, row, clock) {
  const i = row.i, y = row.y, L = CW.ln[i] || [];
  let n = 0;
  const one = (f, k) => { const s = CSLOT[n++], pp = pingPong(clock, 13 + k * 2.7, k * 0.31 + i * 0.17);
    // trajet vivant : intérieur du terminal (bas) -> passerelle -> tarmac, pause de travail à chaque bout ; badge prénom suit
    const x0 = 16 + (n - 1) * 9, x1 = 84 + ((n - 1) % 3) * 9, x = lerp(x0, x1, pp[0]), fy = y + lerp(116, 94, pp[0]), dir = pp[1];
    const mode = pp[2] ? 'walk' : (k % 2 ? 'marsh' : 'idle');
    drawFig(c, f, mode, pp[2] ? (clock * 1.6 + k * 0.37) % 1 : (clock / 3.6 + k * 0.29) % 1, pp[2] ? 10 : 8, x, fy, PH, dir, 0.95); crewSeen(f, x, fy, 0.95); nameQ(f, x, fy, 2, 112);
    if (f.rest || f.fat >= 85) { c.font = '700 7px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(38,49,62,.75)'; c.fillText('Zzz', x + 7, fy - PH - 4 + Math.sin(clock * 2 + k) * 1.2); } // v7.7 tranche B : pilote au repos ou très fatigué
    else if (f.fat >= 70) { c.font = '800 8px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e07a2e'; c.fillText('!', x + 7, fy - PH - 4); } };
  const off = L.length > 4 ? Math.floor(clock / 18) % L.length : 0; // -51 : 4 personnes max au coin équipage, rotation lente
  for (let k = 0; k < L.length && n < 4; k++) one(L[(k + off) % L.length], k);
  if (CW.hangarF && CW.hangarI === i && CW.hangarAt < FRN - 1 && n < 4) one(CW.hangarF, 9);
}
// voie de service : enrobé, lignes de rive blanches, tirets jaunes axiaux (calés sur le monde), bordures béton
const RD0 = 40, RD1 = 84, LANE_D = 51, LANE_U = 73, BUS_G = 10;
function serviceRoad(c, y0, y1, wy0, top) {
  const h = y1 - y0;
  c.fillStyle = 'rgba(10,16,22,.18)'; c.fillRect(RD0 - 2, y0, RD1 - RD0 + 5, h);
  const shape = () => { if (top) rr(c, RD0, y0, RD1 - RD0, h + 8, 9); else c.rect(RD0, y0, RD1 - RD0, h); };
  shape(); c.fillStyle = lgrad(c, RD0, 0, RD1, 0, '#55565d', '#3e4047'); c.fill();
  texture(c, 0.13, shape, RD0, y0, RD1 - RD0, h);
  sv(c); shape(); c.clip(); tarmacDetail(c, RD0, y0, RD1, y1, (wy0 | 0) + 11, 0.8); rs(c);
  c.fillStyle = 'rgba(0,0,0,.1)'; for (const lx of [LANE_D - 5, LANE_D + 5, LANE_U - 5, LANE_U + 5]) c.fillRect(lx - 1.5, y0 + (top ? 6 : 0), 3, h - (top ? 6 : 0)); // traces de roulement
  c.fillStyle = '#d8cfc0'; if (!top) { c.fillRect(RD0 - 1.4, y0, 1.4, h); c.fillRect(RD1, y0, 1.4, h); }
  c.fillStyle = 'rgba(250,244,232,.85)'; const e0 = y0 + (top ? 8 : 0); c.fillRect(RD0 + 2.2, e0, 1.2, y1 - e0); c.fillRect(RD1 - 3.4, e0, 1.2, y1 - e0);
  c.fillStyle = HONEY; const ph = ((wy0 % 16) + 16) % 16;
  for (let yy = y0 - ph; yy < y1; yy += 16) { const a = Math.max(yy, e0 + 4), b = Math.min(yy + 8, y1); if (b > a) c.fillRect((RD0 + RD1) / 2 - 0.6, a, 1.2, b - a); }
}
// arrêt du minibus devant l'hélisurface de la ligne : « STOP » au sol, ligne d'arrêt, passage piéton vers le groupe de voyageurs
function busStop(c) {
  // arrêt le long de l'abri (voie descendante) : zigzag jaune contre la bordure, « BUS » peint dans la voie
  c.strokeStyle = 'rgba(242,194,48,.9)'; c.lineWidth = 1; c.lineJoin = 'miter'; c.beginPath();
  for (let k = 0, yy = 52; yy <= 80; yy += 4, k++) { const xx = RD0 + 4.2 + (k % 2 ? 3.2 : 0); if (k) c.lineTo(xx, yy); else c.moveTo(xx, yy); }
  c.stroke();
  sv(c); c.translate(LANE_D + 2, 60); c.scale(1, 1.45); c.fillStyle = 'rgba(242,194,48,.85)'; c.font = '800 5.4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BUS', 0, 0, 16); rs(c);
  // passage piéton : de l'aire à l'abri
  c.fillStyle = 'rgba(255,255,255,.9)';
  for (let xx = RD0 + 3; xx < RD1 - 2; xx += 5) c.fillRect(xx, 86, 2.8, 9);
  c.fillStyle = 'rgba(0,0,0,.12)'; for (let xx = RD0 + 3; xx < RD1 - 2; xx += 5) c.fillRect(xx + 2.8, 86, 0.5, 9);
}

function cloudSprite() {
  if (cloudSpr) return cloudSpr;
  const o = mk(90, 36), c = o.c, P = TH[curTh] || TH.sea;
  goldCloud(c, 44, 27, 0.78, rng(77), 1, P.sky[1]);
  cloudSpr = o; return o;
}

/* ===================== particules, textes, pi\u00e8ces vers le HUD ===================== */
const PMAX = 400;
const px = new Float32Array(PMAX), py = new Float32Array(PMAX), pvx = new Float32Array(PMAX), pvy = new Float32Array(PMAX),
  pl = new Float32Array(PMAX), pm = new Float32Array(PMAX), pk = new Uint8Array(PMAX), pc = new Uint8Array(PMAX), psz = new Float32Array(PMAX);
let pn = 0, puffCol = '#e6dccb';
const CONF = ['#ef4f4f', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc', '#ff9f1c', '#ffffff'];
function addP(x, y, vx, vy, life, kind, col, size) {
  let k = pn < PMAX ? pn++ : (Math.random() * PMAX) | 0;
  px[k] = x; py[k] = y; pvx[k] = vx; pvy[k] = vy; pl[k] = life; pm[k] = life; pk[k] = kind; pc[k] = col; psz[k] = size;
}
function burst(x, y, kind) { if (!QLT.part) return;
  if (kind === 'coins') for (let k = 0; k < 14; k++) { const a = -PI / 2 + (Math.random() - 0.5) * 2.2, v = 90 + Math.random() * 120; addP(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.9 + Math.random() * 0.4, 0, 0, 3.5 + Math.random() * 2); }
  else if (kind === 'confetti' || kind === 'beacon') beacon(x, y + 6, 26, 0); // plus de confettis : balisage qui s'allume en séquence
  else if (kind === 'tier') beacon(x, y, 24, 1);
  else if (kind === 'ring') { addP(x, y, 0, 0, 0.55, 4, 0, 46); addP(x, y, 0, 0, 0.4, 4, 1, 28); }
  else if (kind === 'puff') for (let k = 0; k < 7; k++) { const a = Math.random() * TAU, v = 15 + Math.random() * 25; addP(x, y, Math.cos(a) * v, Math.sin(a) * v * 0.4 - 8, 0.7, 3, 0, 5 + Math.random() * 4); }
  else for (let k = 0; k < 12; k++) { const a = Math.random() * TAU, v = 30 + Math.random() * 70; addP(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.6 + Math.random() * 0.4, 2, 0, 3 + Math.random() * 3); }
}
/* balisage en séquence (chenillard) : feux verts « en état de vol » posés sur une ellipse, allumés un à un, 600 ms au plus.
   mode 0 : retour d'embauche / ouverture ; mode 1 : palier ×2 sur le feu de l'hélisurface (deux tours, ambre puis vert) */
const BEAC = []; for (let k = 0; k < 8; k++) BEAC.push({ on: 0, x: 0, y: 0, r: 0, t: 0, m: 0 });
let bcN = 0;
function beacon(x, y, r, m) { if (!QLT.part) return; const b = BEAC[bcN]; bcN = (bcN + 1) % BEAC.length; b.on = 1; b.x = x; b.y = y; b.r = r; b.t = 0; b.m = m || 0; }
function stepBeacons(c, dt) {
  for (let q = 0; q < BEAC.length; q++) {
    const b = BEAC[q]; if (!b.on) continue; b.t += dt; const D = 0.6; if (b.t >= D) { b.on = 0; continue; }
    const n = 12, ry = b.r * 0.34, fade = b.t > D - 0.18 ? (D - b.t) / 0.18 : 1;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU - PI / 2 + 0.3, on = b.t - k * (0.32 / n); if (on < 0) continue;
      const lx = b.x + Math.cos(a) * b.r, ly = b.y + Math.sin(a) * ry, pk = Math.max(0, 1 - on / 0.22);
      const col = b.m === 1 && on < 0.12 ? '#ffd36a' : '#a8f0b4';
      glowAt(c, col, lx, ly, 4 + 5 * pk, (0.5 + 0.5 * pk) * fade);
      c.globalAlpha = fade; c.fillStyle = '#f4fff6'; circ(c, lx, ly, 1.1); c.fill(); c.globalAlpha = 1;
    }
  }
}
const TMAX = 40, texts = [];
for (let k = 0; k < TMAX; k++) texts.push({ on: 0, x: 0, y: 0, s: '', c: '#fff', big: 0, t: 0, rise: 34 });
let tNext = 0;
// rise : hauteur de montée (px) ; permet de garder un texte flottant à l'écart des étiquettes
function text(x, y, str, color, big, rise, minX, keep) { // minX : borne gauche (le texte reste à droite de la pastille du nom) ; keep : toujours visible à l'écran
  const t = texts[tNext]; tNext = (tNext + 1) % TMAX;
  t.on = 1; t.x = x; t.y = y; t.w = 0; t.pw = 0; t.off = 0; t.minX = minX || 0; t.s = String(str); t.c = color || '#ffffff'; t.big = big ? 1 : 0; t.t = 0; t.keep = keep || 0;
  if (t.s.charAt(0) === '+' && t.s.indexOf('\u20ac') > 0 && (!color || color === '#ffffff' || color === '#ffe066')) t.c = '#ffd36a'; // gains : ambre « afficheur »
  t.rise = rise != null ? rise : big ? 50 : 34;
}
const FMAX = 60, fly = [];
for (let k = 0; k < FMAX; k++) fly.push({ on: 0, sx: 0, sy: 0, cx: 0, cy: 0, t: 0, d: 1 });
let fNext = 0, hudX = 60, hudY = 30, hudAt = -1e9;
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// cible des pièces : le montant d'argent du HUD (mesuré au plus une fois par seconde)
function hudTarget() {
  const t = performance.now(); if (t - hudAt < 1000) return; hudAt = t;
  try {
    if (!mnyEl) mnyEl = document.getElementById('mny');
    if (mnyEl) { const r = mnyEl.getBoundingClientRect(); if (r.width > 0) { hudX = r.left + Math.min(r.width * 0.5, 50); hudY = r.top + r.height / 2; } }
  } catch (_) { /* rien */ }
}
function flyCoin(sx, sy, delay, small) { if (!QLT.part) return;
  const f = fly[fNext]; fNext = (fNext + 1) % FMAX;
  f.on = 1; f.sm = small ? 1 : 0; f.sx = sx + (Math.random() - 0.5) * 30; f.sy = sy + (Math.random() - 0.5) * 16;
  f.cx = sx - 30 - Math.random() * 90; f.cy = Math.min(sy, 200) - 70 - Math.random() * 70; f.t = -delay; f.d = 0.6 + Math.random() * 0.2;
}
const WMAX = 24, walkers = [];
for (let k = 0; k < WMAX; k++) walkers.push({ on: 0, t: 0, c: 0 });
let wNext = 0;
function addWalker(delay) { const w = walkers[wNext]; wNext = (wNext + 1) % WMAX; w.on = 1; w.t = -delay; w.c = (Math.random() * 8) | 0; }

let walkNear = 0, unloadT = -99, termIdleT = -99;
const SH_PARK = 5;
let lastClock = -1, parSy = -1, parAt = -9, lastRowText = new Float32Array(10);

/* ===================== « jus » : réactions aux achats, secousses, appuis =====================
   Aucun crochet supplémentaire n'est nécessaire : on compare l'état de la base d'une frame à l'autre
   (niveaux, paliers, chefs) et on écoute les appuis (pointerdown) pour un retour immédiat.
   Index des étapes : 0..9 = lignes, 10 = navette, 11 = terminal. */
const NEVER = -99;
const popT = new Float32Array(12).fill(NEVER), tierT = new Float32Array(12).fill(NEVER), hireT = new Float32Array(12).fill(NEVER),
  pressT = new Float32Array(14).fill(NEVER), mgrT = new Float32Array(12).fill(NEVER), idleT = new Float32Array(10).fill(NEVER), infoT = new Float32Array(10).fill(NEVER);
let lastOpenRow = -1;
const prev = { em: -1, k: -1, pres: -1, rl: new Int32Array(10), mr: new Uint8Array(10), sl: 0, tl: 0, ms: 0, mt: 0 };
let FRN = 0, shakeA = 0, flashA = 0, flashC = '#ffffff', cashFlash = NEVER, hudPulse = 0, nowClock = 0, mnyEl = null, mnyScale = 1;
let lastLo = null, lastSY = 0, lastW = 390, lastH = 760, tipK = -1;
const ripples = []; for (let k = 0; k < 6; k++) ripples.push({ on: 0, x: 0, y: 0, t: 0 });
let rNext = 0;
function shake(a) { if (a > shakeA) shakeA = a; }
function since(t) { const d = nowClock - t; return d < 0 ? 99 : d; }
function stageTiers(G, kind, L) { const C = G.CFG; return G.tiers(L, kind === 'r' ? C.mile : kind === 's' ? C.shMile : C.teMile); }
// tant que la fiche d'amélioration recouvre le monde, les rebonds sont mis en attente et rejoués à sa fermeture
let sheetEl = null, sheetWas = false;
const pendPop = new Uint8Array(12), pendTier = new Uint8Array(12), pendTxt = new Uint8Array(10);
function tierTexts(row, m) { // m : 1 = Production ×2, 2 = +1 hélico (gardés à l'écran)
  const mx = row.info.x + row.info.w + 6;
  if (m & 1) text(row.destX, row.y + 40, 'Production \u00d72', '#ffffff', true, 12, mx, 1);
  if (m & 2) text(row.destX, row.y + ((m & 1) ? 61 : 48), '+1 h\u00e9lico', '#ffffff', false, 12, mx, (m & 1) ? 22 : 1);
}
function markPop(k, tier, x, y, hidden) {
  if (hidden) { pendPop[k] = 1; if (tier) pendTier[k] = 1; return; }
  popT[k] = nowClock; spark(x, y); if (tier) tierT[k] = nowClock;
}
function trackState(G, b, Lo) {
  const C = G.CFG;
  if (!sheetEl && typeof document !== 'undefined') sheetEl = document.getElementById('sheet');
  const hidden = !!(sheetEl && sheetEl.classList.contains('open'));
  if (!hidden && sheetWas) { // la fiche vient de se fermer : on rejoue les rebonds
    for (let k = 0; k < 12; k++) if (pendPop[k]) {
      const U = k < 10 ? Lo.rows[k] : NOTERM ? null : k === 10 ? Lo.shuttle : Lo.term;
      if (U) { popT[k] = nowClock + 0.08; if (pendTier[k]) { tierT[k] = nowClock + 0.08; shake(4); } spark(U.btn.x + U.btn.w / 2, U.btn.y + U.btn.h / 2); }
      pendPop[k] = 0; pendTier[k] = 0;
    }
    for (let k = 0; k < 10; k++) if (pendTxt[k]) { if (Lo.rows[k]) tierTexts(Lo.rows[k], pendTxt[k]); pendTxt[k] = 0; }
  }
  sheetWas = hidden;
  if (prev.k !== b.k) { // changement de base : on mémorise sans réagir
    prev.em = -1; prev.k = b.k; prev.pres = b.pres; prev.rl.set(b.rl); prev.mr.set(b.mr); prev.sl = b.sl; prev.tl = b.tl; prev.ms = b.ms; prev.mt = b.mt;
    idleT.fill(NEVER); LRT.fill(-1); LLAND.fill(NEVER); pendTxt.fill(0); return;
  }
  { const e = +b.earned; if (e > 0 && e < Infinity) { const m = Math.floor(Math.log10(e) / 3); // jalon de cumul (1 M, 1 Md, 1 Bn…) : banderole tirée par un hélico
      if (prev.em >= 2 && m > prev.em && m >= 2) recordBanner('RECORD \u00b7 ' + fmt(Math.pow(1000, m)) + NB + '\u20ac encaiss\u00e9s');
      prev.em = m; } }
  if (b.pres !== prev.pres) { // agrandissement
    if (b.pres > prev.pres) { shake(7); flashA = 0.55; flashC = '#fff3bf'; }
    prev.pres = b.pres; prev.rl.set(b.rl); prev.mr.set(b.mr); prev.sl = b.sl; prev.tl = b.tl; prev.ms = b.ms; prev.mt = b.mt; return;
  }
  for (let i = 0; i < 10; i++) {
    const L = b.rl[i], P0 = prev.rl[i];
    if (L > P0) {
      const row = Lo.rows[i];
      if (P0 === 0) { shake(4); flashA = Math.max(flashA, 0.25); flashC = '#ffffff'; }
      else if (row) {
        const up = G.tiers(L, C.mile) > G.tiers(P0, C.mile);
        markPop(i, up, row.btn.x + row.btn.w / 2, row.btn.y + row.btn.h / 2, hidden);
        const m = (up ? 1 : 0) | (G.tiers(L, C.heliVisAt || C.heliAt) > G.tiers(P0, C.heliVisAt || C.heliAt) ? 2 : 0);
        if (up) { shake(3); beacon(row.padX, row.padY, 24, 1); }
        if (m) { if (hidden) pendTxt[i] |= m; else tierTexts(row, m); }
      }
    }
    if (b.mr[i] && !prev.mr[i] && Lo.rows[i]) { hireT[i] = nowClock; burst(Lo.rows[i].mgr.cx, Lo.rows[i].mgr.cy, 'ring'); burst(Lo.rows[i].mgr.cx, Lo.rows[i].mgr.cy, 'confetti'); burst(Lo.rows[i].mgr.cx, Lo.rows[i].mgr.cy, 'sparkle'); }
    prev.rl[i] = L; prev.mr[i] = b.mr[i];
  }
  const st = NOTERM ? [] : NOBUS ? [['t', b.tl, prev.tl, Lo.term, 11]] : [['s', b.sl, prev.sl, Lo.shuttle, 10], ['t', b.tl, prev.tl, Lo.term, 11]];
  for (const [kind, L, P0, U, k] of st) {
    if (L > P0) {
      const up = stageTiers(G, kind, L) > stageTiers(G, kind, P0);
      markPop(k, up, U.btn.x + U.btn.w / 2, U.btn.y + U.btn.h / 2, hidden);
      if (up) { shake(5); burst(U.btn.x + U.btn.w / 2, U.btn.y + U.btn.h / 2, 'ring'); }
    }
  }
  if (!NOBUS && b.ms && !prev.ms) { hireT[10] = nowClock; burst(Lo.shuttle.mgr.cx, Lo.shuttle.mgr.cy, 'ring'); burst(Lo.shuttle.mgr.cx, Lo.shuttle.mgr.cy, 'confetti'); burst(Lo.shuttle.mgr.cx, Lo.shuttle.mgr.cy, 'sparkle'); }
  if (b.mt && !prev.mt && !NOTERM) { hireT[11] = nowClock; burst(Lo.term.mgr.cx, Lo.term.mgr.cy, 'ring'); burst(Lo.term.mgr.cx, Lo.term.mgr.cy, 'confetti'); burst(Lo.term.mgr.cx, Lo.term.mgr.cy, 'sparkle'); }
  prev.sl = b.sl; prev.tl = b.tl; prev.ms = b.ms; prev.mt = b.mt;
}
function spark(x, y) { for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + Math.random() * 0.3, v = 70 + Math.random() * 60; addP(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.45 + Math.random() * 0.2, 2, 0, 3 + Math.random() * 2.5); } }
// appui immédiat : le bouton s'enfonce dès le contact, avant même l'ouverture de la fiche
function hitStage(x, y) {
  const Lo = lastLo; if (!Lo) return -1;
  const inR = (r, p) => x >= r.x - p && x <= r.x + r.w + p && y >= r.y - p && y <= r.y + r.h + p, inC = m => Math.hypot(x - m.cx, y - m.cy) <= m.r + 8;
  for (const r of Lo.rows) {
    if (y < r.y || y > r.y + r.h) continue;
    if (r.locked) { if (inR(r.open, 0)) { lastOpenRow = r.i; return 12; } return -1; }
    if (r.det && inR(r.det, 4)) return 200 + r.i;
    if (inC(r.mgr)) return 100 + r.i;
    if (inR(r.btn, 8)) return r.i;
    return -1;
  }
  if (!NOBUS && inC(Lo.shuttle.mgr)) return 110;
  if (NOTERM) return ACCM && AG.acc && inR(AG.acc.btn, 8) ? 11 : -1;
  if (inC(Lo.term.mgr)) return 111;
  if (!NOBUS && inR(Lo.shuttle.btn, 8)) return 10;
  if (inR(Lo.term.btn, 8)) return 11;
  return -1;
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pointerdown', e => {
    try {
      const t = e.target; if (!t || !t.closest || !t.closest('#world')) return;
      const x = e.clientX, y = e.clientY + lastSY, k = hitStage(x, y);
      if (k >= 200) infoT[k - 200] = nowClock;
      else if (k >= 100) mgrT[k - 100] = nowClock;
      else if (k >= 0) { pressT[k] = nowClock; if (k <= 11) { heldK = k; heldAt = nowClock; } }
      const r = ripples[rNext]; rNext = (rNext + 1) % ripples.length; r.on = 1; r.x = x; r.y = y; r.t = 0;
    } catch (_) { /* rien */ }
  }, { passive: true, capture: true });
  const up = () => { heldK = -1; };
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, up, { passive: true, capture: true });
  window.addEventListener('scroll', up, { passive: true, capture: true });
}
let heldAt = NEVER;

/* ===================== personnages : style illustré semi-réaliste =====================
   Unités : un adulte mesure 100 (pieds en y = 0, sommet du crâne en y = -100), ~7 têtes ; x vers la droite.
   Lumière en haut à gauche (reflets à gauche, ombres à droite), ombre de contact douce.
   Chaque variante × pose × image d'animation est peinte une seule fois dans un petit canevas (spr), puis copiée. */
function lg(c, x0, y0, x1, y1, st) { const g = c.createLinearGradient(x0, y0, x1, y1); for (let k = 0; k < st.length; k++) g.addColorStop(k / (st.length - 1), st[k]); return g; }
function rg(c, x, y, r, st) { const g = c.createRadialGradient(x, y, 0, x, y, r); for (let k = 0; k < st.length; k++) g.addColorStop(k / (st.length - 1), st[k]); return g; }
const lerp = (a, b, t) => a + (b - a) * t;
// membre effilé (capsule) ombré comme un cylindre éclairé d'en haut à gauche ; dk : assombrissement (membre du fond)
function limb(c, p, q, w1, w2, col, dk) {
  const x1 = p[0], y1 = p[1], x2 = q[0], y2 = q[1], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-3, a = Math.atan2(dy, dx);
  let nx = -dy / L, ny = dx / L; if (nx * -0.8 + ny * -0.6 < 0) { nx = -nx; ny = -ny; }
  if (dk) col = shade(col, dk);
  c.beginPath(); c.arc(x1, y1, w1 / 2, a + PI / 2, a + PI * 1.5); c.arc(x2, y2, w2 / 2, a - PI / 2, a + PI / 2); c.closePath();
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, h = Math.max(w1, w2) / 2;
  c.fillStyle = lg(c, mx + nx * h, my + ny * h, mx - nx * h, my - ny * h, [shade(col, 0.22), col, shade(col, -0.12), shade(col, -0.38)]); c.fill();
}
function crease(c, x0, y0, cx, cy, x1, y1, a, w) { c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.strokeStyle = 'rgba(20,16,30,' + a + ')'; c.lineWidth = w || 0.6; c.lineCap = 'round'; c.stroke(); }
const add = (p, a, L) => [p[0] + Math.sin(a) * L, p[1] + Math.cos(a) * L];

/* ---------- distribution de la population ---------- */
const SKN = ['#f3d3bf', '#e9b994', '#d39d74', '#b07850', '#86573a', '#5e3b28'];
const HCOL = { blk: '#1d1816', dbr: '#3a2a20', brn: '#6a4630', aub: '#8a3d22', bln: '#d1ab6b', gry: '#9d9a95', wht: '#dcd8d1', red: '#a8502a' };
// tenue : top (suit, blazer, shirt, pilot, tee, polo, hoodie, coat, dress, cardigan, puffer, coverall), bs : bas (tr, jeans, shorts, skirt)
const PAX = [
  { id: 'biz', sk: SKN[0], hr: HCOL.dbr, hs: 'side', top: 'suit', tc: '#30363f', sh: '#f3f5f7', tie: '#7d2030', bot: '#2c3139', shoe: '#18181b', hold: 'brief', bagc: '#4a3324' },
  { id: 'bizw', f: 1, sk: SKN[4], hr: HCOL.blk, hs: 'bun', top: 'blazer', tc: '#1f2f50', sh: '#eef1f5', bs: 'skirt', bot: '#1f2f50', shoe: '#141416', tights: 1, hold: 'roll', bagc: '#25282d' },
  { id: 'tour', sk: SKN[2], hr: HCOL.dbr, hs: 'short', hat: 'cap', hatc: '#2f6db0', gl: 'sun', top: 'tee', tc: '#eef0f1', prt: '#3d7fd6', bs: 'shorts', bot: '#c7b089', shoe: '#e4e4e2', hold: 'back', bagc: '#e2702a' },
  { id: 'tourw', f: 1, sk: SKN[1], hr: HCOL.bln, hs: 'long', hat: 'sunhat', hatc: '#e6d3a1', gl: 'sun', top: 'dress', tc: '#de6656', shoe: '#c39463', hold: 'hand', bagc: '#a8743f' },
  { id: 'dad', sk: SKN[5], hr: HCOL.blk, hs: 'buzz', beard: 'stub', top: 'polo', tc: '#2e7a5a', bs: 'jeans', bot: '#3d577a', shoe: '#5a4636', hold: 'roll', bagc: '#1d8585' },
  { id: 'kid', kid: 1, sk: SKN[5], hr: HCOL.blk, hs: 'curly', top: 'tee', tc: '#f4c430', prt: '#e94f37', bs: 'shorts', bot: '#3b6ea5', shoe: '#e94f37', hold: 'back', bagc: '#d1363c' },
  { id: 'vip', sk: SKN[1], hr: HCOL.wht, hs: 'side', gl: 'sun', top: 'suit', tc: '#141518', sh: '#ffffff', tie: '#5c4a1f', sq: 1, bot: '#141518', shoe: '#0d0d0f', hold: 0 },
  { id: 'mom', f: 1, sk: SKN[3], hr: HCOL.brn, hs: 'pony', top: 'cardigan', tc: '#8e6a9e', sh: '#f1ece4', bs: 'tr', bot: '#2c2f3a', shoe: '#e9e6e1', hold: 'hand', bagc: '#3a2c26' },
  { id: 'hike', f: 1, sk: SKN[0], hr: HCOL.red, hs: 'curly', hat: 'beanie', hatc: '#2e6e74', top: 'puffer', tc: '#6b7a3a', bs: 'jeans', bot: '#334a6e', shoe: '#5c4632', hold: 'back', bagc: '#c0392b', big: 1 },
  { id: 'old', sk: SKN[1], hr: HCOL.gry, hs: 'bald', gl: 'spec', beard: 'full', age: 1, hat: 'flat', hatc: '#6d5a45', top: 'coat', tc: '#b89b6e', sh: '#e9e2d4', bs: 'tr', bot: '#4a4640', shoe: '#3b2a1e', hold: 'roll', bagc: '#7a2531' },
  { id: 'teen', sk: SKN[3], hr: HCOL.dbr, hs: 'short', top: 'hoodie', tc: '#8c9399', bs: 'jeans', bot: '#2b3a52', shoe: '#f2f2f2', hold: 'duffel', bagc: '#2d3a4a' },
  { id: 'chic', f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'bob', gl: 'sun', top: 'coat', tc: '#c49a6c', sh: '#1d1d22', bs: 'tr', bot: '#1d1d22', shoe: '#7a1f2b', hold: 'hand', bagc: '#1d1d22' },
  { id: 'bizb', f: 0, sk: SKN[4], hr: HCOL.blk, hs: 'buzz', beard: 'full', top: 'blazer', tc: '#5a6b7d', sh: '#ffffff', bs: 'tr', bot: '#2a2f38', shoe: '#5a3b26', hold: 'roll', bagc: '#3f4a55' }
];
// tenues d'hiver pour les bases froides (montagne, Grand Nord, Patagonie, Himalaya)
const PAX_COLD = { tour: { top: 'puffer', tc: '#c0392b', bs: 'jeans', bot: '#36455c', hat: 'beanie', hatc: '#2d2d33', shoe: '#5c4632' },
  tourw: { top: 'puffer', tc: '#f2efe8', hs: 'long', hat: 'beanie', hatc: '#c0392b', shoe: '#5c4632', bs: 'jeans', bot: '#2f3d55' },
  kid: { top: 'puffer', tc: '#f4c430', bs: 'jeans', bot: '#3b6ea5', hat: 'beanie', hatc: '#e94f37' } };
const STAFF = {
  marsh: { id: 'marsh', sk: SKN[2], hr: HCOL.dbr, hs: 'short', top: 'polo', tc: '#1f2b3a', vest: 'o', ear: '#d8262b', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a', wands: 1 },
  marsh2: { id: 'marsh2', f: 1, sk: SKN[4], hr: HCOL.blk, hs: 'pony', top: 'polo', tc: '#1f2b3a', vest: 'y', ear: '#f2b705', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a', wands: 1 },
  marsh3: { id: 'marsh3', sk: SKN[0], hr: HCOL.bln, hs: 'buzz', beard: 'stub', top: 'polo', tc: '#1f2b3a', vest: 'y', ear: '#2f9e44', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a', wands: 1 },
  fuel: { id: 'fuel', sk: SKN[3], hr: HCOL.blk, hs: 'short', top: 'coverall', tc: '#2b3d57', vest: 'y', ear: '#d8262b', bot: '#2b3d57', refl: 1, shoe: '#1a1a1a', hold: 'hips' },
  mech: { id: 'mech', sk: SKN[1], hr: HCOL.brn, hs: 'short', hat: 'cap', hatc: '#1f2b3a', beard: 'stub', top: 'coverall', tc: '#34495e', bot: '#34495e', shoe: '#1a1a1a', neck: '#2c3136', hold: 'tool', bagc: '#c62828' },
  pilot: { id: 'pilot', sk: SKN[2], hr: HCOL.dbr, hs: 'side', gl: 'sun', top: 'pilot', tc: '#f4f6f8', tie: '#1b2230', bs: 'tr', bot: '#1d2636', shoe: '#0f0f10', neck: '#2c3136', hold: 'flight', bagc: '#1c1f24' },
  ramp: { id: 'ramp', sk: SKN[1], hr: HCOL.brn, hs: 'short', top: 'polo', tc: '#1f2b3a', vest: 'y', ear: '#2f9e44', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a' },
  ramp2: { id: 'ramp2', f: 1, sk: SKN[3], hr: HCOL.dbr, hs: 'pony', top: 'polo', tc: '#1f2b3a', vest: 'o', ear: '#d8262b', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a' },
  pilotw: { id: 'pilotw', f: 1, sk: SKN[0], hr: HCOL.bln, hs: 'bun', gl: 'sun', top: 'pilot', tc: '#f4f6f8', tie: '#1b2230', bs: 'tr', bot: '#1d2636', shoe: '#0f0f10', hold: 'flight', bagc: '#1c1f24' }
};
function paxOf(k) {
  const P = PAX[k % PAX.length], cold = curTh === 'mount' || curTh === 'north' || curTh === 'south' || curTh === 'peak', o = cold && PAX_COLD[P.id];
  if (!o) return P;
  const key = P.id + '~c'; let Q = PAX_COLD[key]; if (!Q) { Q = PAX_COLD[key] = Object.assign({}, P, o, { id: key }); } return Q;
}

/* ---------- squelette ---------- */
// mode : 'idle' (face, 3/4 vers la droite), 'walk' (profil vers la droite), 'marsh' (signaux de guidage), 'rest' (guide, bâtons baissés)
function skel(P, mode, t) {
  const kid = !!P.kid, f = !!P.f, A = TAU * t;
  const shY = kid ? -76 : -80, hipY = kid ? -46 : -49, thl = kid ? 22 : 24, shl = kid ? 20 : 21, ual = kid ? 13.5 : 17, fal = kid ? 11.5 : 14;
  const S = { kid, ual, fal, hs: kid ? 1.28 : 1, sw: kid ? 7.2 : f ? 8.7 : 10, hw: f ? 4.6 : 4.2 };
  if (mode === 'walk') {
    S.view = 's';
    const s = Math.sin(A), co = Math.cos(A);
    const leg = (th, fl) => { const k = add([0, 0], th, thl); return [k, add(k, th - fl, shl)]; };
    const n = leg(0.44 * s, 0.06 + 0.8 * Math.pow(Math.max(0, co), 1.3)), fr = leg(-0.44 * s, 0.06 + 0.8 * Math.pow(Math.max(0, -co), 1.3));
    const lift = -4 - Math.max(n[1][1], fr[1][1]); // le pied d'appui reste au sol : le rebond vient tout seul
    const hip = [0, lift];
    S.hip = hip; S.kn = [n[0][0], n[0][1] + lift]; S.an = [n[1][0], n[1][1] + lift]; S.kf = [fr[0][0], fr[0][1] + lift]; S.af = [fr[1][0], fr[1][1] + lift];
    S.fpn = clamp(0.44 * s - (0.06 + 0.8 * Math.pow(Math.max(0, co), 1.3)), -0.7, 0.5); S.fpf = clamp(-0.44 * s - (0.06 + 0.8 * Math.pow(Math.max(0, -co), 1.3)), -0.7, 0.5);
    const sh = [hip[0] + 1.6, hip[1] + (shY - hipY)]; S.sh = sh;
    const am = P.hold === 'brief' || P.hold === 'flight' || P.hold === 'duffel' ? 0.16 : 0.36;
    let ua = -am * s, fa = ua + 0.28 + 0.22 * Math.max(0, -s);
    if (P.hold === 'roll') { ua = -0.42; fa = -0.55; }
    if (P.hold === 'hand') { ua = 0.05; fa = 1.2; }
    S.en = add(sh, ua, ual); S.wn = add(S.en, fa, fal);
    const ub = 0.36 * s * (P.hold === 'back' ? 0.8 : 1); S.ef = add(sh, ub, ual); S.wf = add(S.ef, ub + 0.3 + 0.2 * Math.max(0, s), fal);
    S.head = [sh[0] + 1.3, sh[1] - (kid ? 13.3 : 12)]; S.turn = 1;
    return S;
  }
  S.view = 'f';
  const w = Math.sin(A), br = Math.sin(A * 2), still = mode === 'marsh' || mode === 'rest';
  const hx = still ? w * 0.25 : w * 0.9, hy = hipY + Math.abs(w) * 0.25;
  const st = (P.wands || P.hold === 'hips') ? 6 : 4.4;
  S.ha = [hx - S.hw, hy + w * 0.45]; S.hb = [hx + S.hw, hy - w * 0.45];
  S.aa = [-st, -4]; S.ab = [st, -4];
  S.ka = [lerp(S.ha[0], S.aa[0], 0.53) - 0.3 + (w > 0 ? w * 0.7 : 0), lerp(S.ha[1], S.aa[1], 0.53)];
  S.kb = [lerp(S.hb[0], S.ab[0], 0.53) + 0.3 + (w < 0 ? w * 0.7 : 0), lerp(S.hb[1], S.ab[1], 0.53)];
  const cx = hx * 0.35, sy = shY + br * 0.3;
  S.sa = [cx - S.sw, sy - w * 0.35]; S.sb = [cx + S.sw, sy + w * 0.35];
  const look = P.wands ? 0 : clamp(Math.sin(PI * ((t + (P.id.length % 4) * 0.25) % 1 - 0.5) / 0.3), 0, 1) * ((t * 4 + P.id.length) % 2 < 1 ? 0.5 : -0.55);
  S.head = [cx * 1.1 + 0.3, sy - (kid ? 13.3 : 12) + br * 0.1]; S.turn = 0.22 + look;
  const hang = (s0, sg) => { const e = [s0[0] + sg * 1.5, s0[1] + ual]; return [e, [e[0] + sg * 0.1 + 0.3, e[1] + fal]]; };
  let A1 = hang(S.sa, -1), B1 = hang(S.sb, 1);
  const h = P.hold;
  if (mode === 'marsh') { // « monter / décoller » : bras à l'horizontale, avant-bras qui battent vers le haut
    const u = 0.5 - 0.5 * Math.cos(A);
    const ea = add(S.sa, -PI / 2 - 0.25, ual), eb = add(S.sb, PI / 2 + 0.25, ual);
    const fa = -PI / 2 - 0.55 - u * 0.95;
    A1 = [ea, add(ea, fa, fal)]; B1 = [eb, add(eb, -fa, fal)];
  } else if (mode === 'rest' && P.wands) {
    A1 = [[S.sa[0] - 1.8, S.sa[1] + ual], [S.sa[0] - 0.6, S.sa[1] + ual + fal - 1]]; B1 = [[S.sb[0] + 1.8, S.sb[1] + ual], [S.sb[0] + 0.6, S.sb[1] + ual + fal - 1]];
  } else if (h === 'roll') { B1 = [[S.sb[0] + 3, S.sb[1] + ual * 0.95], [S.sb[0] + 4.6, hy + 3]]; }
  else if (h === 'back') { A1 = [[S.sa[0] - 1.2, S.sa[1] + 15], [S.sa[0] + 3.4, S.sa[1] + 8]]; }
  else if (h === 'hand') { B1 = [[S.sb[0] + 1.6, S.sb[1] + 14.5], [S.sb[0] - 1.6, S.sb[1] + 6.8]]; }
  else if (h === 'hips') { A1 = [[S.sa[0] - 5.4, S.sa[1] + 12], [hx - S.hw - 3.6, hy - 6]]; B1 = [[S.sb[0] + 5.4, S.sb[1] + 12], [hx + S.hw + 3.6, hy - 6]]; }
  else if (h === 'tool') { A1 = [[S.sa[0] - 1.6, S.sa[1] + ual], [S.sa[0] + 2.6, S.sa[1] + ual + 3.5]]; }
  S.ea = A1[0]; S.wa = A1[1]; S.eb = B1[0]; S.wb = B1[1];
  return S;
}

/* ---------- tête ---------- */
const IRIS = ['#5a3a22', '#3d2516', '#4a6b8a', '#5b7a3d', '#7a5a2e'];
// visage de face (3/4 vers la droite, tour τ) ; hi : 0 = dans le monde, 1 = buste, 2 = portrait
function headPath(c, hx, hy, tu) {
  c.beginPath(); c.moveTo(hx - 6, hy - 1);
  c.bezierCurveTo(hx - 6.1, hy + 3.4, hx - 3.8 + tu, hy + 6.9, hx + tu * 1.6, hy + 7.3);
  c.bezierCurveTo(hx + 3.4 + tu * 1.3, hy + 6.9, hx + 6, hy + 3.2, hx + 6, hy - 1);
  c.ellipse(hx, hy - 1, 6, 7, 0, 0, PI, true); c.closePath();
}
function headF(c, P, hx, hy, tu, hi) {
  const sk = P.sk, dk = shade(sk, -0.42), xc = hx + tu * 2.2, old = P.age;
  hair(c, P, hx, hy, tu, 0, hi);
  // oreilles
  for (const sg of [-1, 1]) {
    const ex = hx + sg * 6 + tu * 0.9 - (sg > 0 ? tu * 1.4 : 0), ey = hy + 0.3;
    ell(c, ex, ey, 1.3, 2.1); c.fillStyle = sg < 0 ? shade(sk, 0.02) : shade(sk, -0.16); c.fill();
    if (hi) { c.beginPath(); c.arc(ex - sg * 0.1, ey, 0.75, -PI / 2, PI / 2, sg > 0); c.strokeStyle = hexA(dk, 0.5); c.lineWidth = 0.28; c.stroke(); }
  }
  headPath(c, hx, hy, tu);
  c.fillStyle = lg(c, hx - 5, hy - 7, hx + 5, hy + 7, [shade(sk, 0.14), sk, shade(sk, -0.1)]); c.fill();
  sv(c); headPath(c, hx, hy, tu); c.clip();
  // côté à l'ombre, orbites, dessous du menton
  c.fillStyle = rg(c, hx + 7.4, hy + 1.5, 6.4, [hexA(dk, 0.55), hexA(dk, 0)]); c.fillRect(hx - 8, hy - 9, 16, 18);
  if (hi) {
    for (const sg of [-1, 1]) { c.fillStyle = rg(c, xc + sg * 2.5, hy - 0.9, 2.4, [hexA(dk, 0.22), hexA(dk, 0)]); c.fillRect(hx - 8, hy - 5, 16, 8); }
    c.fillStyle = rg(c, xc - 2.6, hy - 4.6, 4, ['rgba(255,255,255,.2)', 'rgba(255,255,255,0)']); c.fillRect(hx - 8, hy - 9, 16, 9);
    c.fillStyle = rg(c, xc - 3.2, hy + 2.2, 2.2, ['rgba(255,240,230,.14)', 'rgba(255,240,230,0)']); c.fillRect(hx - 8, hy - 2, 10, 8);
    if (P.f) { for (const sg of [-1, 1]) { c.fillStyle = rg(c, xc + sg * 3.2 - 0.4, hy + 2.4, 2, ['rgba(214,96,92,.2)', 'rgba(214,96,92,0)']); c.fillRect(hx - 8, hy, 16, 6); } }
  }
  // barbe
  if (P.beard === 'stub' || P.beard === 'full') {
    c.beginPath(); c.moveTo(hx - 6.2, hy + 0.6); c.bezierCurveTo(hx - 5.6, hy + 3.6, hx - 3 + tu, hy + 4.2, xc - 1.8, hy + 3.9);
    c.quadraticCurveTo(xc, hy + 3.2, xc + 1.8, hy + 3.9); c.bezierCurveTo(hx + 3 + tu, hy + 4.2, hx + 5.6, hy + 3.6, hx + 6.2, hy + 0.6);
    c.lineTo(hx + 6.5, hy + 9); c.lineTo(hx - 6.5, hy + 9); c.closePath();
    c.fillStyle = P.beard === 'full' ? hexA(P.hr, 0.95) : hexA(mix(P.hr, sk, 0.2), 0.3); c.fill();
    if (P.beard === 'full' && hi) { c.strokeStyle = hexA(shade(P.hr, 0.35), 0.5); c.lineWidth = 0.22; c.beginPath(); for (let k = -4; k <= 4; k++) { c.moveTo(xc + k * 1.1, hy + 4.6 + Math.abs(k) * 0.1); c.lineTo(xc + k * 1.2, hy + 6 + (4 - Math.abs(k)) * 0.25); } c.stroke(); }
  }
  rs(c);
  if (hi) { headPath(c, hx, hy, tu); c.strokeStyle = hexA(shade(sk, -0.55), 0.35); c.lineWidth = 0.3; c.stroke(); }
  const ey = hy - 0.5;
  if (!hi) { // dans le monde : traits suggérés (sourcils, regard, ombre du nez, bouche)
    c.fillStyle = hexA(mix(P.hr, '#2a1c14', 0.5), 0.75); c.fillRect(xc - 3.5, ey - 1.9, 2.4, 0.7); c.fillRect(xc + 1.1, ey - 1.9, 2.2 - tu, 0.7);
    c.fillStyle = 'rgba(30,20,16,.85)'; ell(c, xc - 2.3, ey, 0.85, 0.6); c.fill(); ell(c, xc + 2.3 - tu * 0.4, ey, 0.8 - tu * 0.2, 0.6); c.fill();
    c.fillStyle = hexA(dk, 0.55); poly(c, [xc + 0.5, ey + 0.3, xc + 1.3 + tu, hy + 2.9, xc - 0.3, hy + 3.2]); c.fill();
    c.fillStyle = hexA(mix(sk, '#7a2e2a', 0.5), 0.85); ell(c, xc, hy + 4.5, 1.6, 0.45); c.fill();
  } else {
    const w1 = 1.3 * (1 + tu * 0.12), w2 = 1.3 * (1 - tu * 0.4), iris = IRIS[(P.sk.charCodeAt(2) + P.hr.charCodeAt(3)) % IRIS.length];
    const brow = mix(P.hr, '#2a1c14', P.hr === HCOL.bln || P.hr === HCOL.wht || P.hr === HCOL.gry ? 0.35 : 0.15);
    for (const [ex, w, sg] of [[xc - 2.45, w1, -1], [xc + 2.45 - tu * 0.3, w2, 1]]) {
      // paupière, blanc de l'œil, iris, pupille, reflet
      const eye = () => { c.beginPath(); c.moveTo(ex - w, ey + 0.05); c.quadraticCurveTo(ex - w * 0.15, ey - 1.15, ex + w, ey - 0.12); c.quadraticCurveTo(ex + w * 0.05, ey + 0.85, ex - w, ey + 0.05); c.closePath(); };
      eye(); c.fillStyle = '#efe9e3'; c.fill();
      sv(c); eye(); c.clip();
      const ix = ex + tu * 0.35 + 0.05; circ(c, ix, ey - 0.12, 0.66); c.fillStyle = rg(c, ix - 0.15, ey - 0.3, 0.75, [shade(iris, 0.35), iris, shade(iris, -0.45)]); c.fill();
      circ(c, ix, ey - 0.12, 0.3); c.fillStyle = '#0d0b0b'; c.fill();
      c.fillStyle = 'rgba(40,20,10,.28)'; c.fillRect(ex - w, ey - 1.2, w * 2, 0.55);
      rs(c);
      circ(c, ix - 0.24, ey - 0.38, 0.15); c.fillStyle = 'rgba(255,255,255,.95)'; c.fill();
      c.beginPath(); c.moveTo(ex - w - 0.05, ey + 0.05); c.quadraticCurveTo(ex - w * 0.15, ey - 1.15, ex + w + 0.1, ey - 0.12);
      c.strokeStyle = '#2a1a14'; c.lineWidth = P.f ? 0.42 : 0.3; c.stroke();
      if (P.f) { c.beginPath(); c.moveTo(ex + sg * w * 0.9, ey - 0.15 - (sg > 0 ? 0 : 0.05)); c.lineTo(ex + sg * (w + 0.5), ey - 0.6); c.lineWidth = 0.25; c.stroke(); }
      c.beginPath(); c.moveTo(ex - w * 0.8, ey + 0.45); c.quadraticCurveTo(ex, ey + 0.95, ex + w * 0.85, ey + 0.2); c.strokeStyle = hexA(dk, 0.45); c.lineWidth = 0.16; c.stroke();
      c.beginPath(); c.moveTo(ex - w * 0.8, ey - 0.95); c.quadraticCurveTo(ex, ey - 1.65, ex + w * 0.9, ey - 0.75); c.strokeStyle = hexA(dk, 0.35); c.lineWidth = 0.18; c.stroke();
      if (old) { c.beginPath(); c.moveTo(ex + sg * (w + 0.3), ey + 0.1); c.lineTo(ex + sg * (w + 1), ey - 0.3); c.moveTo(ex + sg * (w + 0.3), ey + 0.4); c.lineTo(ex + sg * (w + 1), ey + 0.6); c.strokeStyle = hexA(dk, 0.35); c.lineWidth = 0.15; c.stroke(); }
      // sourcil effilé
      const bi = sg < 0 ? ex + w * 0.95 : ex - w * 0.95, bo = sg < 0 ? ex - w * 1.15 : ex + w * 1.1, th = P.f ? 0.42 : 0.62;
      c.beginPath(); c.moveTo(bi, ey - 1.55); c.quadraticCurveTo(ex, ey - 2.55 - th * 0.4, bo, ey - 1.75); c.quadraticCurveTo(ex, ey - 2.25 + th * 0.2, bi, ey - 1.55 + th);
      c.closePath(); c.fillStyle = brow; c.fill();
    }
    // nez : arête éclairée, ombre côté droit, narines, ombre portée
    const nx = xc + tu * 0.9, ny = hy + 2.7;
    c.beginPath(); c.moveTo(xc - 0.35, ey - 0.6); c.quadraticCurveTo(xc - 0.4 + tu * 0.4, hy + 1.2, nx - 0.3, ny - 0.4); c.strokeStyle = 'rgba(255,250,240,.22)'; c.lineWidth = 0.45; c.stroke();
    c.beginPath(); c.moveTo(xc + 0.7, ey + 0.6); c.quadraticCurveTo(xc + 1.0 + tu * 0.4, hy + 1.4, nx + 1.1, ny + 0.2); c.lineTo(nx + 0.4, ny + 0.1); c.quadraticCurveTo(xc + 0.4 + tu * 0.4, hy + 1.2, xc + 0.7, ey + 0.6); c.fillStyle = hexA(dk, 0.22); c.fill();
    ell(c, nx, ny + 0.95, 1.5, 0.45); c.fillStyle = hexA(dk, 0.28); c.fill();
    c.beginPath(); c.moveTo(nx - 1.25, ny + 0.2); c.quadraticCurveTo(nx - 1.4, ny + 0.85, nx - 0.6, ny + 0.75); c.moveTo(nx + 1.2, ny + 0.15); c.quadraticCurveTo(nx + 1.35, ny + 0.8, nx + 0.55, ny + 0.75);
    c.strokeStyle = hexA(shade(sk, -0.55), 0.6); c.lineWidth = 0.26; c.stroke();
    circ(c, nx - 0.25, ny - 0.15, 0.4); c.fillStyle = 'rgba(255,250,240,.22)'; c.fill();
    if (old) { c.beginPath(); c.moveTo(nx - 1.4, ny + 0.6); c.quadraticCurveTo(xc - 2.6, hy + 4, xc - 2.4, hy + 5.2); c.moveTo(nx + 1.5, ny + 0.6); c.quadraticCurveTo(xc + 2.6, hy + 4, xc + 2.3, hy + 5.2); c.strokeStyle = hexA(dk, 0.28); c.lineWidth = 0.22; c.stroke(); }
    // bouche
    const my = hy + 4.55, mw = 1.85, lip = P.f ? mix(sk, '#b8323f', 0.5) : mix(sk, '#a4524a', 0.38), mx0 = xc - mw, mx1 = xc + mw * (1 - tu * 0.25);
    c.beginPath(); c.moveTo(mx0, my); c.quadraticCurveTo(xc - 0.8, my - 0.65, xc - 0.1, my - 0.45); c.quadraticCurveTo(xc + 0.3, my - 0.65, mx1, my);
    c.quadraticCurveTo(xc, my + 0.25, mx0, my); c.fillStyle = shade(lip, -0.18); c.fill();
    c.beginPath(); c.moveTo(mx0 + 0.15, my + 0.05); c.quadraticCurveTo(xc, my + 1.35, mx1 - 0.1, my + 0.05); c.quadraticCurveTo(xc, my + 0.3, mx0 + 0.15, my + 0.05); c.fillStyle = lip; c.fill();
    ell(c, xc - 0.3, my + 0.62, 0.55, 0.18); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill();
    c.beginPath(); c.moveTo(mx0 - 0.1, my - 0.12); c.quadraticCurveTo(xc, my + 0.35, mx1 + 0.1, my - 0.12); c.strokeStyle = hexA(shade(sk, -0.65), 0.75); c.lineWidth = 0.22; c.stroke();
    ell(c, xc, my + 1.75, 1.1, 0.35); c.fillStyle = hexA(dk, 0.2); c.fill();
    if (P.beard === 'full' || P.beard === 'mous') { c.beginPath(); c.moveTo(mx0 - 0.4, my + 0.1); c.quadraticCurveTo(xc - 0.8, my - 1.4, xc, my - 0.85); c.quadraticCurveTo(xc + 0.8, my - 1.4, mx1 + 0.4, my + 0.1); c.quadraticCurveTo(xc, my - 0.35, mx0 - 0.4, my + 0.1); c.fillStyle = P.hr; c.fill(); }
  }
  if (P.gl) glasses(c, P, xc, ey, tu, hi);
  hair(c, P, hx, hy, tu, 1, hi);
  if (P.ear) earDef(c, P.ear, hx, hy, tu, hi);
}
function glasses(c, P, xc, ey, tu, hi) {
  const w1 = 1.75 * (1 + tu * 0.1), w2 = 1.75 * (1 - tu * 0.35), x1 = xc - 2.45, x2 = xc + 2.45 - tu * 0.3;
  if (P.gl === 'sun') {
    for (const [x, w] of [[x1, w1], [x2, w2]]) {
      c.beginPath(); c.moveTo(x - w, ey - 1.1); c.lineTo(x + w, ey - 1.15); c.quadraticCurveTo(x + w + 0.1, ey + 1.6, x, ey + 1.55); c.quadraticCurveTo(x - w - 0.2, ey + 1.4, x - w, ey - 1.1); c.closePath();
      c.fillStyle = lg(c, 0, ey - 1.2, 0, ey + 1.6, ['#3d5466', '#151d24', '#0c1014']); c.fill();
      if (hi) { c.strokeStyle = '#b89b5e'; c.lineWidth = 0.18; c.stroke(); c.beginPath(); c.moveTo(x - w * 0.6, ey - 0.6); c.lineTo(x - w * 0.1, ey + 0.6); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.3; c.stroke(); }
    }
    c.beginPath(); c.moveTo(x1 + w1, ey - 1); c.lineTo(x2 - w2, ey - 1); c.moveTo(x1 - w1, ey - 1); c.lineTo(x1 - w1 - 2.2 + tu, ey - 0.8); c.strokeStyle = hi ? '#a8894e' : '#2a2a2a'; c.lineWidth = hi ? 0.22 : 0.5; c.stroke();
  } else {
    for (const [x, w] of [[x1, w1], [x2, w2]]) { rr(c, x - w, ey - 1.05, w * 2, 2.1, 0.8); c.fillStyle = 'rgba(200,225,240,.14)'; c.fill(); c.strokeStyle = '#3a2c24'; c.lineWidth = hi ? 0.26 : 0.4; c.stroke(); }
    c.beginPath(); c.moveTo(x1 + w1, ey - 0.4); c.quadraticCurveTo(xc, ey - 0.9, x2 - w2, ey - 0.4); c.moveTo(x1 - w1, ey - 0.6); c.lineTo(x1 - w1 - 2.2 + tu, ey - 0.4); c.strokeStyle = '#3a2c24'; c.lineWidth = hi ? 0.26 : 0.4; c.stroke();
  }
}
function earDef(c, col, hx, hy, tu, hi) {
  c.beginPath(); c.ellipse(hx + tu * 0.3, hy - 1, 7.4, 8.4, 0, PI * 1.03, PI * 1.97); c.strokeStyle = '#2a2f35'; c.lineWidth = 1.3; c.stroke();
  if (hi) { c.beginPath(); c.ellipse(hx + tu * 0.3, hy - 1, 7.4, 8.4, 0, PI * 1.15, PI * 1.5); c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 0.4; c.stroke(); }
  for (const sg of [1, -1]) {
    const x = hx + sg * 6.6 + tu * 0.6 - (sg > 0 ? tu * 1.2 : 0), y = hy + 0.2, w = sg > 0 ? 2.2 - tu * 1.2 : 2.6;
    rr(c, x - w / 2, y - 2.9, w, 5.8, 1.1); c.fillStyle = lg(c, x - w / 2, y - 3, x + w / 2, y + 3, [shade(col, 0.3), col, shade(col, -0.4)]); c.fill();
    rr(c, x - w / 2 - 0.1, y - 1.2, w + 0.2, 0.6, 0.2); c.fillStyle = 'rgba(0,0,0,.25)'; c.fill();
  }
}
// cheveux : couche 0 derrière la tête, couche 1 devant ; chapeaux en couche 1
function capPath(c, hx, hy, tu, top, line, side) {
  c.beginPath(); c.moveTo(hx - 6.3, hy + side); c.lineTo(hx - 6.45, hy - 2);
  c.bezierCurveTo(hx - 6.9, hy - 7.6, hx - 3, hy - top, hx + 0.5, hy - top);
  c.bezierCurveTo(hx + 4.6, hy - top + 0.1, hx + 6.9, hy - 6.6, hx + 6.45, hy - 2);
  c.lineTo(hx + 6.25, hy + side); c.lineTo(hx + 5.5, hy + side);
  c.bezierCurveTo(hx + 5.4, hy - 2.4, hx + 4.8, hy - line + 0.6, hx + 2.5 + tu, hy - line);
  c.quadraticCurveTo(hx + tu, hy - line - 0.6, hx - 2.6 + tu, hy - line);
  c.bezierCurveTo(hx - 4.8, hy - line + 0.6, hx - 5.4, hy - 2.4, hx - 5.5, hy + side); c.closePath();
}
function hairFill(c, P, y0, y1) { const h = P.hr; return lg(c, -6, y0, 6, y1, [shade(h, 0.28), h, shade(h, -0.32)]); }
function strands(c, P, hx, hy, pts) {
  c.strokeStyle = hexA(shade(P.hr, 0.45), 0.35); c.lineWidth = 0.22; c.beginPath();
  for (let k = 0; k < pts.length; k += 6) { c.moveTo(hx + pts[k], hy + pts[k + 1]); c.quadraticCurveTo(hx + pts[k + 2], hy + pts[k + 3], hx + pts[k + 4], hy + pts[k + 5]); }
  c.stroke();
}
function hair(c, P, hx, hy, tu, layer, hi) {
  const s = P.hs, hat = P.hat;
  sv(c);
  if (layer === 0) {
    if (s === 'long') { c.beginPath(); c.moveTo(hx - 6.8, hy - 3); c.bezierCurveTo(hx - 8.6, hy + 4, hx - 8.6, hy + 10, hx - 7, hy + 13.5); c.lineTo(hx + 7.4, hy + 13.5); c.bezierCurveTo(hx + 8.8, hy + 9, hx + 8.6, hy + 3, hx + 6.8, hy - 3); c.closePath(); c.fillStyle = hairFill(c, P, hy - 8, hy + 14); c.fill(); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(hx - 5, hy + 2, 10, 12); }
    else if (s === 'bob') { c.beginPath(); c.moveTo(hx - 6.8, hy - 3); c.bezierCurveTo(hx - 8, hy + 2, hx - 7.8, hy + 5, hx - 6.4, hy + 6.4); c.lineTo(hx + 6.8, hy + 6.4); c.bezierCurveTo(hx + 8, hy + 5, hx + 8, hy + 2, hx + 6.8, hy - 3); c.closePath(); c.fillStyle = hairFill(c, P, hy - 8, hy + 7); c.fill(); }
    else if (s === 'bun') { circ(c, hx - 0.4, hy - 9.1, 2.7); c.fillStyle = hairFill(c, P, hy - 12, hy - 6); c.fill(); }
    else if (s === 'pony') { c.beginPath(); c.moveTo(hx + 4.6, hy - 5); c.bezierCurveTo(hx + 9.5, hy - 4, hx + 9, hy + 5, hx + 7.4, hy + 10); c.bezierCurveTo(hx + 7.2, hy + 5, hx + 6.6, hy + 1, hx + 4.6, hy - 1); c.closePath(); c.fillStyle = hairFill(c, P, hy - 6, hy + 10); c.fill(); }
    else if (s === 'afro') { circ(c, hx, hy - 3.2, 9.4); c.fillStyle = hairFill(c, P, hy - 12, hy + 6); c.fill(); }
    if (hat === 'sunhat') { c.beginPath(); c.ellipse(hx + 0.4, hy - 4.6, 11.6, 3.1, -0.04, PI, TAU); c.fillStyle = shade(P.hatc, -0.18); c.fill(); }
    rs(c); return;
  }
  const hf = hairFill(c, P, hy - 9, hy + 2);
  if (hat !== 'beanie' && hat !== 'flat') {
    if (s === 'short') { capPath(c, hx, hy, tu, 9.1, 5, 0.6); c.fillStyle = hf; c.fill(); if (hi) strands(c, P, hx, hy, [-4, -7.5, -1, -9, 3, -8.4, -5, -5, -2, -7, 1.5, -7.6, 1, -6.2, 3.6, -7.4, 5.4, -5]); }
    else if (s === 'side') {
      capPath(c, hx, hy, tu, 9.7, 5.3, 0.4); c.fillStyle = hf; c.fill();
      c.beginPath(); c.moveTo(hx - 2.6, hy - 9.4); c.bezierCurveTo(hx + 1, hy - 10.4, hx + 6, hy - 8.6, hx + 6.3, hy - 4.2); c.bezierCurveTo(hx + 4, hy - 6.8, hx + 1, hy - 6.6, hx - 2.4, hy - 5.6); c.closePath(); c.fillStyle = hexA(shade(P.hr, 0.12), 0.9); c.fill();
      c.beginPath(); c.moveTo(hx - 2.6, hy - 9.3); c.quadraticCurveTo(hx - 2.8, hy - 7, hx - 2.5, hy - 5.6); c.strokeStyle = hexA(shade(P.hr, -0.45), 0.8); c.lineWidth = 0.35; c.stroke();
      if (hi) strands(c, P, hx, hy, [-1.6, -9, 2.5, -9.6, 5.6, -6, -1.8, -7.6, 2, -8.2, 5, -5, -5, -6, -4.5, -8, -3, -9]);
    }
    else if (s === 'buzz') { capPath(c, hx, hy, tu, 8.4, 5.4, 0.2); c.fillStyle = hexA(P.hr, 0.82); c.fill(); }
    else if (s === 'bald') {
      for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(hx + sg * 6.4, hy + 0.6); c.quadraticCurveTo(hx + sg * 6.9, hy - 3.5, hx + sg * 5.4, hy - 5.6); c.quadraticCurveTo(hx + sg * 5.4, hy - 2.5, hx + sg * 5.5, hy + 0.6); c.closePath(); c.fillStyle = hf; c.fill(); }
      if (!hat) { ell(c, hx - 2, hy - 6.2, 2.4, 1.2); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill(); }
    }
    else if (s === 'long' || s === 'bob') {
      capPath(c, hx, hy, tu, 9.4, s === 'bob' ? 3.6 : 4.8, 0.6); c.fillStyle = hf; c.fill();
      for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(hx + sg * 5.2, hy - 4.6); c.bezierCurveTo(hx + sg * 7.4, hy - 1, hx + sg * 7.3, hy + 4, hx + sg * (s === 'bob' ? 6.6 : 6.9), hy + (s === 'bob' ? 6.4 : 9.5)); c.lineTo(hx + sg * 5.6, hy + (s === 'bob' ? 6.2 : 8.6)); c.bezierCurveTo(hx + sg * 6.2, hy + 3, hx + sg * 6, hy - 1, hx + sg * 4.6, hy - 3.6); c.closePath(); c.fillStyle = hf; c.fill(); }
      if (hi) strands(c, P, hx, hy, [-3, -8.6, -6.4, -5, -6.8, 2, 2, -9, 5.8, -6, 6.9, 2, -0.5, -9, -3.4, -6.6, -4.4, -4.2]);
    }
    else if (s === 'bun' || s === 'pony') { capPath(c, hx, hy, tu, 9, 5.4, 0.2); c.fillStyle = hf; c.fill(); if (hi) strands(c, P, hx, hy, [-4.6, -5, -3, -8, 0, -9, 4.6, -5, 3, -8, 0, -9, -1.5, -5.6, -1, -8, 0, -9, 1.6, -5.6, 1.3, -8, 0, -9]); }
    else if (s === 'curly' || s === 'afro') {
      capPath(c, hx, hy, tu, 9.4, 5, 0.4); c.fillStyle = hf; c.fill();
      const R = s === 'afro' ? 8.6 : 6.9;
      for (let k = 0; k <= 12; k++) { const a = PI * (1.02 + k * 0.08), x = hx + Math.cos(a) * R, y = hy - 2.3 + Math.sin(a) * (R + 0.6); circ(c, x, y, s === 'afro' ? 1.9 : 1.45); c.fillStyle = k % 2 ? shade(P.hr, 0.1) : P.hr; c.fill(); if (hi) { circ(c, x - 0.4, y - 0.5, 0.5); c.fillStyle = hexA(shade(P.hr, 0.45), 0.35); c.fill(); } }
    }
  } else if (s === 'long' || s === 'bob' || s === 'curly') {
    for (const sg of [-1, 1]) { c.beginPath(); c.moveTo(hx + sg * 5.6, hy - 3); c.bezierCurveTo(hx + sg * 7.2, hy, hx + sg * 7.2, hy + 4, hx + sg * 6.8, hy + (s === 'long' ? 9 : 5)); c.lineTo(hx + sg * 5.6, hy + (s === 'long' ? 8 : 4.6)); c.quadraticCurveTo(hx + sg * 6, hy, hx + sg * 5.2, hy - 3); c.closePath(); c.fillStyle = hf; c.fill(); }
  }
  if (hat === 'cap') {
    c.beginPath(); c.ellipse(hx, hy - 3.4, 6.8, 6.3, 0, PI, TAU); c.closePath(); c.fillStyle = lg(c, hx - 6, hy - 9, hx + 6, hy - 3, [shade(P.hatc, 0.3), P.hatc, shade(P.hatc, -0.35)]); c.fill();
    c.beginPath(); c.moveTo(hx - 3 + tu * 3, hy - 3.9); c.quadraticCurveTo(hx + 4 + tu * 4, hy - 5.4, hx + 8.4 + tu * 2, hy - 2.6); c.quadraticCurveTo(hx + 3 + tu * 3, hy - 2.1, hx - 3 + tu * 3, hy - 3.2); c.closePath(); c.fillStyle = shade(P.hatc, -0.3); c.fill();
    if (hi) { circ(c, hx + 0.6, hy - 9.6, 0.6); c.fillStyle = shade(P.hatc, -0.2); c.fill(); }
  } else if (hat === 'sunhat') {
    c.beginPath(); c.ellipse(hx, hy - 5.2, 6.1, 4.8, 0, PI, TAU); c.closePath(); c.fillStyle = lg(c, hx - 6, hy - 10, hx + 6, hy - 4, [shade(P.hatc, 0.25), P.hatc, shade(P.hatc, -0.25)]); c.fill();
    c.fillStyle = '#7a3b2e'; c.fillRect(hx - 6, hy - 6.2, 12.1, 1.3);
    c.beginPath(); c.ellipse(hx + 0.4, hy - 4.6, 11.6, 3.1, -0.04, 0, PI); c.closePath(); c.fillStyle = lg(c, 0, hy - 5, 0, hy - 1.5, [shade(P.hatc, 0.15), shade(P.hatc, -0.2)]); c.fill();
    c.fillStyle = 'rgba(40,20,10,.25)'; c.fillRect(hx - 6, hy - 4.6, 12, 1.2);
  } else if (hat === 'beanie') {
    c.beginPath(); c.ellipse(hx, hy - 3.6, 6.9, 7, 0, PI, TAU); c.closePath(); c.fillStyle = lg(c, hx - 6, hy - 11, hx + 6, hy - 3, [shade(P.hatc, 0.3), P.hatc, shade(P.hatc, -0.35)]); c.fill();
    rr(c, hx - 7, hy - 5.4, 14, 2.6, 1); c.fillStyle = shade(P.hatc, -0.12); c.fill();
    if (hi) { c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.25; c.beginPath(); for (let x = -6; x <= 6; x += 1.2) { c.moveTo(hx + x, hy - 5.2); c.lineTo(hx + x, hy - 3); } c.stroke(); }
  } else if (hat === 'flat') {
    c.beginPath(); c.ellipse(hx - 0.2, hy - 4.4, 6.8, 4.8, 0, PI, TAU); c.closePath(); c.fillStyle = lg(c, hx - 6, hy - 9, hx + 6, hy - 4, [shade(P.hatc, 0.25), P.hatc, shade(P.hatc, -0.3)]); c.fill();
    c.beginPath(); c.moveTo(hx - 4 + tu * 2, hy - 4.6); c.quadraticCurveTo(hx + 3 + tu * 3, hy - 5.2, hx + 6.6 + tu * 2, hy - 3.2); c.quadraticCurveTo(hx + 1, hy - 3.2, hx - 4 + tu * 2, hy - 3.8); c.closePath(); c.fillStyle = shade(P.hatc, -0.32); c.fill();
  }
  rs(c);
}
// tête de profil (vers la droite) pour la marche
function headS(c, P, hx, hy, hi) {
  const sk = P.sk, dk = shade(sk, -0.42), s = P.hs;
  if (s === 'long') { c.beginPath(); c.moveTo(hx - 1, hy - 7.6); c.bezierCurveTo(hx - 8, hy - 6, hx - 8.4, hy + 6, hx - 6, hy + 13); c.lineTo(hx - 1.4, hy + 12); c.bezierCurveTo(hx - 3, hy + 6, hx - 2, hy, hx - 1, hy - 7.6); c.fillStyle = hairFill(c, P, hy - 8, hy + 13); c.fill(); }
  if (s === 'pony') { c.beginPath(); c.moveTo(hx - 5, hy - 4); c.bezierCurveTo(hx - 10, hy - 3, hx - 10, hy + 5, hx - 8.5, hy + 9); c.bezierCurveTo(hx - 8, hy + 4, hx - 7, hy + 1, hx - 5, hy - 1); c.closePath(); c.fillStyle = hairFill(c, P, hy - 5, hy + 9); c.fill(); }
  if (s === 'bun') { circ(c, hx - 5.6, hy - 5.6, 2.6); c.fillStyle = hairFill(c, P, hy - 9, hy - 3); c.fill(); }
  // nuque
  c.beginPath(); c.moveTo(hx - 3.2, hy + 3); c.lineTo(hx - 3.6, hy + 9); c.lineTo(hx + 2.6, hy + 9); c.lineTo(hx + 2.6, hy + 5); c.closePath(); c.fillStyle = shade(sk, -0.12); c.fill();
  c.beginPath(); c.arc(hx - 0.6, hy - 1.2, 6.5, PI * 0.55, PI * 1.92);
  c.quadraticCurveTo(hx + 5.2, hy - 4.4, hx + 5.5, hy - 2.2); c.lineTo(hx + 7.3, hy + 1.3); c.lineTo(hx + 5.9, hy + 2.3);
  c.quadraticCurveTo(hx + 6.3, hy + 3.4, hx + 5.7, hy + 3.9); c.quadraticCurveTo(hx + 6.0, hy + 5.6, hx + 4.6, hy + 6.6); c.quadraticCurveTo(hx + 2.4, hy + 7.4, hx + 0.6, hy + 5.8);
  c.quadraticCurveTo(hx - 1.6, hy + 5.6, hx - 3.2, hy + 4.2); c.closePath();
  c.fillStyle = lg(c, hx - 4, hy - 7, hx + 6, hy + 7, [shade(sk, 0.16), sk, shade(sk, -0.14)]); c.fill();
  c.fillStyle = 'rgba(30,20,16,.85)'; ell(c, hx + 4.2, hy - 0.6, 0.6, 0.55); c.fill();
  c.fillStyle = hexA(mix(P.hr, '#2a1c14', 0.5), 0.8); c.fillRect(hx + 3.2, hy - 2.4, 2.2, 0.6);
  c.fillStyle = hexA(mix(sk, '#7a2e2a', 0.5), 0.8); c.fillRect(hx + 4.6, hy + 3.6, 1.3, 0.45);
  ell(c, hx - 1.2, hy + 0.4, 1.3, 2); c.fillStyle = shade(sk, -0.08); c.fill();
  if (P.beard === 'stub' || P.beard === 'full') { c.beginPath(); c.moveTo(hx - 1.6, hy + 2); c.quadraticCurveTo(hx + 1, hy + 4, hx + 5.6, hy + 4); c.quadraticCurveTo(hx + 6, hy + 5.6, hx + 4.6, hy + 6.6); c.quadraticCurveTo(hx + 1.6, hy + 7.4, hx - 1.6, hy + 4.4); c.closePath(); c.fillStyle = P.beard === 'full' ? P.hr : hexA(P.hr, 0.3); c.fill(); }
  // cheveux
  const hf = hairFill(c, P, hy - 9, hy + 2);
  if (s !== 'bald' || !P.hat) {
    c.beginPath();
    if (s === 'bald') { c.moveTo(hx - 6.6, hy + 1); c.quadraticCurveTo(hx - 7.4, hy - 4, hx - 4.5, hy - 6); c.lineTo(hx - 3, hy - 2); c.closePath(); }
    else {
      const vol = s === 'afro' ? 3 : s === 'curly' ? 1.4 : s === 'side' ? 0.9 : 0.5, back = s === 'long' || s === 'bob' ? 6 : 3.4;
      c.moveTo(hx - 3, hy + back); c.bezierCurveTo(hx - 7.8 - vol, hy + back - 2, hx - 8 - vol, hy - 8 - vol, hx - 1, hy - 8.4 - vol);
      c.bezierCurveTo(hx + 3.6, hy - 8.6 - vol, hx + 5.8, hy - 6.6, hx + 5.6, hy - 4.2); c.quadraticCurveTo(hx + 3, hy - 5.6, hx + 0.4, hy - 4.6);
      c.quadraticCurveTo(hx - 0.6, hy - 2, hx - 1.4, hy - 1.2); c.quadraticCurveTo(hx - 2.4, hy + 1.4, hx - 1.6, hy + back - 0.6); c.closePath();
    }
    c.fillStyle = s === 'buzz' ? hexA(P.hr, 0.82) : hf; c.fill();
  }
  if (P.hat === 'cap') { c.beginPath(); c.arc(hx - 0.6, hy - 3.2, 6.6, PI, TAU); c.closePath(); c.fillStyle = lg(c, hx - 6, hy - 9, hx + 6, hy - 3, [shade(P.hatc, 0.3), P.hatc, shade(P.hatc, -0.35)]); c.fill(); c.beginPath(); c.moveTo(hx + 4.6, hy - 4.2); c.quadraticCurveTo(hx + 8, hy - 4.6, hx + 10.4, hy - 3); c.lineTo(hx + 5.6, hy - 2.6); c.closePath(); c.fillStyle = shade(P.hatc, -0.3); c.fill(); }
  else if (P.hat === 'beanie') { c.beginPath(); c.arc(hx - 0.6, hy - 3.4, 6.9, PI, TAU); c.closePath(); c.fillStyle = lg(c, hx - 6, hy - 10, hx + 6, hy - 3, [shade(P.hatc, 0.3), P.hatc, shade(P.hatc, -0.35)]); c.fill(); rr(c, hx - 7.5, hy - 5, 14, 2.4, 1); c.fillStyle = shade(P.hatc, -0.12); c.fill(); }
  else if (P.hat === 'sunhat') { c.beginPath(); c.arc(hx - 0.4, hy - 4.8, 5.8, PI, TAU); c.closePath(); c.fillStyle = P.hatc; c.fill(); ell(c, hx, hy - 4.6, 11, 1.6); c.fillStyle = shade(P.hatc, -0.1); c.fill(); c.fillStyle = '#7a3b2e'; c.fillRect(hx - 6.2, hy - 6, 11.6, 1.2); }
  else if (P.hat === 'flat') { c.beginPath(); c.arc(hx - 0.6, hy - 4, 6.6, PI, TAU); c.closePath(); c.fillStyle = P.hatc; c.fill(); c.beginPath(); c.moveTo(hx + 4.6, hy - 4.4); c.quadraticCurveTo(hx + 7.6, hy - 4.6, hx + 8.8, hy - 3.2); c.lineTo(hx + 5, hy - 3.2); c.closePath(); c.fillStyle = shade(P.hatc, -0.3); c.fill(); }
  if (P.gl === 'sun') { c.beginPath(); c.moveTo(hx + 3.2, hy - 1.6); c.lineTo(hx + 6, hy - 1.7); c.lineTo(hx + 5.6, hy + 0.8); c.lineTo(hx + 3.6, hy + 0.7); c.closePath(); c.fillStyle = '#141b22'; c.fill(); c.fillStyle = '#2a2a2a'; c.fillRect(hx - 1, hy - 1.6, 4.4, 0.45); }
  else if (P.gl === 'spec') { c.strokeStyle = '#3a2c24'; c.lineWidth = 0.4; c.strokeRect(hx + 3.4, hy - 1.6, 2.4, 1.9); c.beginPath(); c.moveTo(hx - 1, hy - 1.2); c.lineTo(hx + 3.4, hy - 1); c.stroke(); }
  if (P.ear) { c.beginPath(); c.arc(hx - 0.8, hy - 1, 7.6, PI * 1.2, PI * 1.75); c.strokeStyle = '#2a2f35'; c.lineWidth = 1.3; c.stroke(); rr(c, hx - 2.8, hy - 2.6, 3.6, 5.6, 1.3); c.fillStyle = P.ear; c.fill(); }
}

/* ---------- corps ---------- */
function torsoF(c, sa, sb, ha, hb, hem, fl, kid) {
  const cx = (sa[0] + sb[0]) / 2, ny = Math.min(sa[1], sb[1]) - 2.4, nk = kid ? 2.4 : 3;
  const wy = lerp(sa[1], ha[1], 0.64), wa = lerp(sa[0], ha[0], 0.6) + 1.7, wb = lerp(sb[0], hb[0], 0.6) - 1.7;
  c.beginPath(); c.moveTo(cx - nk, ny);
  c.quadraticCurveTo(sa[0] + 2.6, ny + 0.4, sa[0] - 0.4, sa[1] - 0.6); c.quadraticCurveTo(sa[0] - 2.7, sa[1] + 1.4, sa[0] - 2.0, sa[1] + 7);
  c.quadraticCurveTo(wa - 0.6, wy - 6, wa, wy); c.quadraticCurveTo(ha[0] - 4.6, lerp(wy, hem, 0.5), ha[0] - 4.3 - fl, hem);
  c.lineTo(hb[0] + 4.3 + fl, hem); c.quadraticCurveTo(hb[0] + 4.6, lerp(wy, hem, 0.5), wb, wy);
  c.quadraticCurveTo(wb + 0.6, wy - 6, sb[0] + 2.0, sb[1] + 7); c.quadraticCurveTo(sb[0] + 2.7, sb[1] + 1.4, sb[0] + 0.4, sb[1] - 0.6);
  c.quadraticCurveTo(sb[0] - 2.6, ny + 0.4, cx + nk, ny); c.closePath();
  return { cx, ny, wy };
}
function clothFill(c, col, x0, x1, y0, y1) { return lg(c, x0, y0, x1, y1, [shade(col, 0.2), col, shade(col, -0.1), shade(col, -0.32)]); }
function shoeF(c, a, col, f) {
  const x = a[0], y = a[1];
  c.beginPath(); c.moveTo(x - 2.4, y + 0.5); c.quadraticCurveTo(x - 2.6, y + 4, x - 1.6, y + 4.1); c.lineTo(x + (f ? 3 : 3.8), y + 4.1); c.quadraticCurveTo(x + (f ? 3.4 : 4.4), y + 2.4, x + 2, y + 0.9); c.quadraticCurveTo(x, y - 0.2, x - 2.4, y + 0.5); c.closePath();
  c.fillStyle = lg(c, x - 2, y, x + 3, y + 4, [shade(col, 0.35), col, shade(col, -0.35)]); c.fill();
  c.fillStyle = 'rgba(255,255,255,.22)'; ell(c, x - 0.6, y + 1.5, 1, 0.5); c.fill();
}
function shoeS(c, a, col, pitch, dk) {
  sv(c); c.translate(a[0], a[1]); c.rotate(-clamp(pitch, -0.5, 0.45) * 0.6);
  c.beginPath(); c.moveTo(-2.2, -0.6); c.lineTo(2, -0.6); c.quadraticCurveTo(6.4, 0.6, 6.4, 3.2); c.lineTo(6.2, 4.1); c.lineTo(-2.6, 4.1); c.quadraticCurveTo(-3, 1.5, -2.2, -0.6); c.closePath();
  c.fillStyle = lg(c, 0, -1, 0, 4, [shade(col, 0.3 + (dk || 0)), shade(col, dk || 0), shade(col, -0.35 + (dk || 0))]); c.fill(); rs(c);
}
function hand(c, w, e, sk, dk) {
  const a = Math.atan2(w[1] - e[1], w[0] - e[0]); sv(c); c.translate(w[0] + Math.cos(a) * 1.8, w[1] + Math.sin(a) * 1.8); c.rotate(a - PI / 2);
  ell(c, 0, 0, 1.7, 2.4); c.fillStyle = lg(c, -1.7, -2, 1.7, 2, [shade(sk, 0.12 + (dk || 0)), shade(sk, -0.2 + (dk || 0))]); c.fill(); rs(c);
}
function wand(c, e, w) {
  const a = Math.atan2(w[1] - e[1], w[0] - e[0]), x0 = w[0] + Math.cos(a) * 1.4, y0 = w[1] + Math.sin(a) * 1.4, x1 = w[0] + Math.cos(a) * 12, y1 = w[1] + Math.sin(a) * 12;
  sv(c); c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 4; k++) { const u = 0.35 + k * 0.22, x = lerp(x0, x1, u), y = lerp(y0, y1, u); c.fillStyle = rg(c, x, y, 5.5, ['rgba(255,140,40,.32)', 'rgba(255,110,20,0)']); c.fillRect(x - 6, y - 6, 12, 12); }
  rs(c);
  c.lineCap = 'round'; c.strokeStyle = '#2a2a2a'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(w[0], w[1]); c.lineTo(x0 + Math.cos(a) * 1.6, y0 + Math.sin(a) * 1.6); c.stroke();
  c.strokeStyle = '#ff6a10'; c.lineWidth = 2.1; c.beginPath(); c.moveTo(x0 + Math.cos(a) * 1.6, y0 + Math.sin(a) * 1.6); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = '#ffd9a0'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x0 + Math.cos(a) * 2.4, y0 + Math.sin(a) * 2.4); c.lineTo(x1 - Math.cos(a) * 0.6, y1 - Math.sin(a) * 0.6); c.stroke();
}
function suitcase(c, x, w, col, tilt, hi) { // valise à roulettes debout, poignée télescopique jusqu'à la main w
  sv(c); c.translate(x, 0); c.rotate(tilt || 0);
  rr(c, -4.2, -21, 8.4, 19, 1.8); c.fillStyle = lg(c, -4, -21, 4, -2, [shade(col, 0.3), col, shade(col, -0.35)]); c.fill();
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-4.2, -15, 8.4, 0.7); c.fillRect(-4.2, -8, 8.4, 0.7);
  c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(-3.4, -20.2, 1.2, 17);
  c.fillStyle = '#1b1b1b'; circ(c, -2.8, -1.2, 1.2); c.fill(); circ(c, 2.8, -1.2, 1.2); c.fill();
  rs(c);
  c.strokeStyle = '#8a9298'; c.lineWidth = 0.8; c.beginPath(); const bx = x + Math.sin(tilt || 0) * 21; c.moveTo(bx - 1.6, -21 * Math.cos(tilt || 0)); c.lineTo(w[0] - 1.2, w[1] + 1.6); c.moveTo(bx + 1.6, -21 * Math.cos(tilt || 0)); c.lineTo(w[0] + 1.2, w[1] + 1.6); c.stroke();
  c.fillStyle = '#26292d'; rr(c, w[0] - 2, w[1] + 0.6, 4, 1.6, 0.6); c.fill();
}
function bagAt(c, kind, w, col) {
  if (kind === 'brief' || kind === 'flight') {
    const x = w[0], y = w[1] + 2.4, bw = kind === 'flight' ? 9 : 10, bh = kind === 'flight' ? 7.5 : 7;
    c.strokeStyle = shade(col, -0.3); c.lineWidth = 0.8; c.beginPath(); c.moveTo(x - 1.6, y + 0.6); c.lineTo(x - 1.6, y - 0.8); c.lineTo(x + 1.6, y - 0.8); c.lineTo(x + 1.6, y + 0.6); c.stroke();
    rr(c, x - bw / 2, y + 0.6, bw, bh, 1); c.fillStyle = lg(c, x - 5, y, x + 5, y + 8, [shade(col, 0.3), col, shade(col, -0.35)]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(x - bw / 2 + 0.6, y + 1.2, bw - 1.2, 0.6); c.fillStyle = '#c9a85a'; c.fillRect(x - 0.8, y + 2.2, 1.6, 0.9);
  } else if (kind === 'tool') {
    const x = w[0], y = w[1] + 2.2;
    c.strokeStyle = '#30343a'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 2.4, y + 1.6); c.lineTo(x - 2, y); c.lineTo(x + 2, y); c.lineTo(x + 2.4, y + 1.6); c.stroke();
    rr(c, x - 6, y + 1.4, 12, 6.4, 0.8); c.fillStyle = lg(c, x - 6, y, x + 6, y + 8, ['#ef5350', col, '#8e1b1b']); c.fill();
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x - 6, y + 3.6, 12, 0.6); c.fillStyle = '#c9cfd4'; c.fillRect(x - 1, y + 2.6, 2, 1);
  } else if (kind === 'duffel') {
    const x = w[0], y = w[1] + 1;
    ell(c, x + 1, y + 4, 7, 3.6); c.fillStyle = lg(c, x - 6, y, x + 6, y + 8, [shade(col, 0.3), col, shade(col, -0.35)]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(x - 4.6, y + 2.4); c.lineTo(x + 6, y + 2.4); c.stroke();
  }
}
function backpackF(c, P, sa, sb, ha) { // sac à dos vu de face : seuls les côtés et les bretelles dépassent
  const big = P.big, col = P.bagc, x0 = sa[0] - 0.6 - (big ? 1.5 : 0), x1 = sb[0] + 0.6 + (big ? 1.5 : 0), y0 = sa[1] - (big ? 7 : 1), y1 = ha[1] - (big ? 0 : 3);
  rr(c, x0, y0, x1 - x0, y1 - y0, 3); c.fillStyle = shade(col, -0.25); c.fill();
  if (big) { rr(c, x0 + 2, y0 - 3, x1 - x0 - 4, 5, 2.5); c.fillStyle = '#4a5a3a'; c.fill(); }
}
function strapsF(c, P, sa, sb) {
  c.strokeStyle = shade(P.bagc, -0.15); c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
  c.moveTo(sa[0] + 3.2, sa[1] - 1.2); c.quadraticCurveTo(sa[0] + 2.4, sa[1] + 6, sa[0] + 1.6, sa[1] + 15);
  c.moveTo(sb[0] - 3.2, sb[1] - 1.2); c.quadraticCurveTo(sb[0] - 2.4, sb[1] + 6, sb[0] - 1.6, sb[1] + 15); c.stroke();
}
// buste vêtu de face (vêtement du haut + détails) ; partagé par les personnages en pied
function topF(c, P, S, hi) {
  const sa = S.sa, sb = S.sb, ha = S.ha, hb = S.hb, t = P.top, col = P.tc;
  const hem = t === 'coat' ? -27 : t === 'dress' ? -29 : t === 'coverall' ? ha[1] + 2 : t === 'suit' || t === 'blazer' || t === 'cardigan' || t === 'puffer' || t === 'hoodie' ? ha[1] + 4.5 : ha[1] + 1;
  const fl = t === 'coat' ? 2.6 : t === 'dress' ? 4.6 : 0;
  const g = torsoF(c, sa, sb, ha, hb, hem, fl, S.kid), cx = g.cx, ny = g.ny, wy = g.wy;
  c.fillStyle = clothFill(c, col, sa[0] - 3, sb[0] + 3, ny, hem); c.fill();
  sv(c); torsoF(c, sa, sb, ha, hb, hem, fl, S.kid); c.clip();
  c.fillStyle = 'rgba(15,10,25,.16)'; c.fillRect(cx + 1.5, ny, sb[0] + 6 - cx, hem - ny); // ombre propre côté droit
  if (t === 'suit' || t === 'blazer' || t === 'coat' || t === 'cardigan') {
    const vy = t === 'cardigan' ? wy + 3 : t === 'coat' ? wy - 4 : wy - 2;
    poly(c, [cx - 3.2, ny, cx + 3.2, ny, cx + 0.2, vy]); c.fillStyle = P.sh || '#f3f3f3'; c.fill();
    if (P.tie) { poly(c, [cx - 0.9, ny + 1.6, cx + 1.1, ny + 1.6, cx + 1.5, vy - 1.5, cx + 0.2, vy + 0.6, cx - 1.1, vy - 1.5]); c.fillStyle = lg(c, cx - 1, 0, cx + 1.5, 0, [shade(P.tie, 0.25), shade(P.tie, -0.2)]); c.fill(); poly(c, [cx - 1, ny + 0.2, cx + 1.2, ny + 0.2, cx + 0.8, ny + 2, cx - 0.6, ny + 2]); c.fill(); }
    // revers
    c.fillStyle = shade(col, 0.16); poly(c, [cx - 3.4, ny - 0.2, cx - 0.2, vy, cx - 2.8, vy - 4, cx - 5, ny + 4]); c.fill();
    c.fillStyle = shade(col, -0.2); poly(c, [cx + 3.4, ny - 0.2, cx + 0.6, vy, cx + 3, vy - 4, cx + 5, ny + 4]); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(cx + 0.2, vy); c.lineTo(cx + 0.4, hem); c.stroke();
    c.fillStyle = 'rgba(0,0,0,.45)'; for (let k = 0; k < (t === 'coat' ? 3 : 2); k++) { circ(c, cx + 1.3, vy + 2.5 + k * 5, 0.55); c.fill(); if (t === 'coat') { circ(c, cx - 2.4, vy + 2.5 + k * 5, 0.55); c.fill(); } }
    if (P.sq) { poly(c, [sa[0] + 3, wy - 7, sa[0] + 6, wy - 7, sa[0] + 5.4, wy - 5.6, sa[0] + 3.4, wy - 5.6]); c.fillStyle = '#e8e2d0'; c.fill(); }
    if (t === 'coat') { c.fillStyle = shade(col, -0.18); c.fillRect(sa[0] - 4, wy - 0.5, sb[0] - sa[0] + 8, 2.2); c.fillStyle = '#6d5532'; c.fillRect(cx - 1.2, wy - 0.6, 2.4, 2.4); }
    crease(c, sa[0] + 1, wy + 2, cx - 3, wy + 1, cx - 1, wy + 5, 0.18);
  } else if (t === 'shirt' || t === 'pilot') {
    poly(c, [cx - 3.2, ny - 0.4, cx - 0.2, ny + 3.4, cx - 2.4, ny + 3.6]); c.fillStyle = shade(col, -0.08); c.fill();
    poly(c, [cx + 3.2, ny - 0.4, cx + 0.2, ny + 3.4, cx + 2.4, ny + 3.6]); c.fillStyle = shade(col, -0.18); c.fill();
    if (P.tie) { poly(c, [cx - 0.8, ny + 3, cx + 1, ny + 3, cx + 1.3, wy - 1, cx + 0.1, wy + 1, cx - 1, wy - 1]); c.fillStyle = P.tie; c.fill(); }
    c.strokeStyle = 'rgba(60,70,80,.3)'; c.lineWidth = 0.4; c.strokeRect(sa[0] + 2.4, ny + 6.5, 4, 4.4); c.strokeRect(sb[0] - 6.2, ny + 6.5, 4, 4.4);
    if (t === 'pilot') { c.fillStyle = '#d8b04a'; c.fillRect(sa[0] + 2.6, ny + 5, 3.8, 0.8); }
    c.fillStyle = '#20232a'; c.fillRect(ha[0] - 4.6, hem - 2.2, hb[0] - ha[0] + 9.2, 1.8); c.fillStyle = '#b9a46a'; c.fillRect(cx - 0.9, hem - 2.2, 1.8, 1.8);
  } else if (t === 'tee' || t === 'polo') {
    c.beginPath(); c.ellipse(cx, ny - 0.2, 3.3, 2.2, 0, 0, PI); c.fillStyle = shade(col, -0.25); c.fill();
    if (t === 'polo') { poly(c, [cx - 3.4, ny - 0.6, cx, ny + 1.6, cx - 3.2, ny + 2.6]); c.fillStyle = shade(col, 0.1); c.fill(); poly(c, [cx + 3.4, ny - 0.6, cx, ny + 1.6, cx + 3.2, ny + 2.6]); c.fillStyle = shade(col, -0.12); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; circ(c, cx + 0.2, ny + 3.5, 0.4); c.fill(); circ(c, cx + 0.2, ny + 5.4, 0.4); c.fill(); }
    if (P.prt) { circ(c, cx + 0.5, wy - 5, 3); c.fillStyle = hexA(P.prt, 0.85); c.fill(); poly(c, [cx - 2.6, wy - 3.6, cx + 3.6, wy - 3.6, cx + 0.5, wy - 7]); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); }
    crease(c, sa[0] + 1.5, wy + 1, cx - 2, wy + 3, cx, wy + 2, 0.16);
  } else if (t === 'hoodie') {
    c.beginPath(); c.ellipse(cx, ny + 0.6, 5.6, 3, 0, 0, PI); c.fillStyle = shade(col, -0.22); c.fill();
    c.strokeStyle = '#e8e8e8'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(cx - 1.4, ny + 2.5); c.lineTo(cx - 1.6, ny + 8); c.moveTo(cx + 1.4, ny + 2.5); c.lineTo(cx + 1.5, ny + 7.4); c.stroke();
    rr(c, cx - 5.4, wy + 0.5, 10.8, 6, 2); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.5; c.stroke();
    c.fillStyle = shade(col, -0.15); c.fillRect(ha[0] - 5, hem - 2.4, hb[0] - ha[0] + 10, 2.4);
  } else if (t === 'puffer') {
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.5; c.beginPath(); for (let y = ny + 5; y < hem - 1; y += 4.6) { c.moveTo(sa[0] - 3, y); c.quadraticCurveTo(cx, y + 1.4, sb[0] + 3, y); } c.moveTo(cx + 0.3, ny); c.lineTo(cx + 0.3, hem); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.18)'; for (let y = ny + 2.6; y < hem - 2; y += 4.6) { ell(c, sa[0] + 3, y, 3, 1); c.fill(); }
    rr(c, cx - 3.8, ny - 1.6, 7.6, 3.4, 1.5); c.fillStyle = shade(col, -0.1); c.fill();
  } else if (t === 'dress') {
    c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 14; k++) { circ(c, sa[0] - 3 + (k * 5.3) % 24, wy + 4 + ((k * 7) % 22), 0.6); c.fill(); }
    c.fillStyle = shade(col, -0.25); c.fillRect(sa[0] - 2, wy - 0.4, sb[0] - sa[0] + 4, 1.4);
    crease(c, cx - 2, wy + 4, cx - 4, hem - 6, cx - 5, hem, 0.2); crease(c, cx + 2, wy + 4, cx + 4, hem - 6, cx + 6, hem, 0.25);
  } else if (t === 'coverall') {
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(cx + 0.3, ny + 1); c.lineTo(cx + 0.3, hem); c.stroke();
    c.strokeRect(sa[0] + 2.2, ny + 6, 4, 4); c.fillStyle = '#e6e6e6'; c.fillRect(sb[0] - 6.4, ny + 6.4, 4, 1.6);
    c.fillStyle = shade(col, -0.2); c.fillRect(ha[0] - 5, wy + 2, hb[0] - ha[0] + 10, 1.6);
    poly(c, [cx - 3.2, ny - 0.4, cx - 0.2, ny + 3.4, cx - 2.4, ny + 3.6]); c.fillStyle = shade(col, 0.12); c.fill();
    poly(c, [cx + 3.2, ny - 0.4, cx + 0.2, ny + 3.4, cx + 2.4, ny + 3.6]); c.fillStyle = shade(col, -0.12); c.fill();
  }
  rs(c);
  if (P.vest) vestF(c, P, sa, sb, ha, hb, cx, ny, wy);
  if (t === 'pilot') epaulettes(c, sa, sb, ny, cx);
  if (P.neck) { // casque radio autour du cou
    c.strokeStyle = '#2a2f35'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - 4.2, ny + 1); c.quadraticCurveTo(cx, ny + 3.6, cx + 4.2, ny + 1); c.stroke();
    for (const sg of [-1, 1]) { ell(c, cx + sg * 4.4, ny + 0.6, 1.8, 2.2); c.fillStyle = sg < 0 ? '#3a4047' : '#24282d'; c.fill(); }
  }
}
function epaulettes(c, sa, sb, ny, cx) {
  for (const [s0, sg] of [[sa, -1], [sb, 1]]) {
    sv(c); const mx = (s0[0] + cx + sg * 3) / 2, my = (s0[1] + ny) / 2 - 0.4; c.translate(mx, my); c.rotate(sg * 0.16);
    rr(c, -3.4, -0.9, 6.8, 1.9, 0.6); c.fillStyle = '#1b2230'; c.fill(); c.fillStyle = '#d8b04a'; for (let k = 0; k < 3; k++) c.fillRect(-1.8 + k * 1.3 + (sg > 0 ? 0.6 : -0.6), -0.7, 0.55, 1.5);
    rs(c);
  }
}
function vestF(c, P, sa, sb, ha, hb, cx, ny, wy) {
  const hem = ha[1] + 2, path = () => { c.beginPath(); c.moveTo(cx - 3.8, ny + 0.4); c.lineTo(sa[0] + 1.4, sa[1] - 0.4); c.quadraticCurveTo(sa[0] - 0.6, sa[1] + 3, sa[0] + 0.4, sa[1] + 7.6); c.quadraticCurveTo(lerp(sa[0], ha[0], 0.6) + 1.4, wy - 4, lerp(sa[0], ha[0], 0.6) + 1.2, wy); c.lineTo(ha[0] - 4.1, hem); c.lineTo(hb[0] + 4.1, hem); c.lineTo(lerp(sb[0], hb[0], 0.6) - 1.2, wy); c.quadraticCurveTo(lerp(sb[0], hb[0], 0.6) - 1.4, wy - 4, sb[0] - 0.4, sb[1] + 7.6); c.quadraticCurveTo(sb[0] + 0.6, sb[1] + 3, sb[0] - 1.4, sb[1] - 0.4); c.lineTo(cx + 3.8, ny + 0.4); c.lineTo(cx + 0.6, ny + 9); c.lineTo(cx - 0.4, ny + 9); c.closePath(); };
  const V = P.vest === 'o' ? ['#ffb878', '#ff7a1a', '#c7520c'] : ['#f6ff8a', '#d8f22e', '#9fb81a'];
  path(); c.fillStyle = lg(c, sa[0], ny, sb[0], hem, V); c.fill();
  sv(c); path(); c.clip();
  c.fillStyle = 'rgba(20,20,10,.12)'; c.fillRect(cx + 1.5, ny, 12, hem - ny);
  for (const y of [wy - 3.6, wy + 3.6]) { c.fillStyle = lg(c, 0, y, 0, y + 2.4, ['#f4f6f7', '#b5bcc2', '#8e979e']); c.fillRect(sa[0] - 4, y, sb[0] - sa[0] + 8, 2.4); }
  for (const x of [sa[0] + 2.4, sb[0] - 4.6]) { c.fillStyle = lg(c, x, 0, x + 2.2, 0, ['#f4f6f7', '#a9b1b7']); c.fillRect(x, ny - 2, 2.2, wy - 3.6 - ny + 2); }
  rs(c);
}
function drawFront(c, P, S, hi) {
  const sk = P.sk, bs = P.top === 'coverall' ? 'tr' : P.top === 'dress' ? 'bare' : (P.bs || 'tr'), bc = P.bot || '#2c3139', kid = S.kid;
  if (P.hold === 'back') backpackF(c, P, S.sa, S.sb, S.ha);
  hair(c, P, S.head[0], S.head[1], S.turn, 0, hi);
  // jambes
  const legW = kid ? 0.82 : 1;
  for (const [h, k, a, dk] of [[S.ha, S.ka, S.aa, 0], [S.hb, S.kb, S.ab, -0.1]]) {
    if (bs === 'tr' || bs === 'jeans') { limb(c, h, k, 8.4 * legW, 6.6 * legW, bc, dk); limb(c, k, [a[0], a[1] + 0.4], 6.6 * legW, 5.6 * legW, bc, dk); }
    else if (bs === 'shorts') { limb(c, k, a, 4.8 * legW, 3.6 * legW, sk, dk); limb(c, h, k, 7.4 * legW, 5.6 * legW, sk, dk); limb(c, h, [lerp(h[0], k[0], 0.62), lerp(h[1], k[1], 0.62)], 8.8 * legW, 7.6 * legW, bc, dk); }
    else { const lc = P.tights ? '#3a3236' : sk; limb(c, h, k, 6.8, 5, lc, dk); limb(c, k, a, 4.8, 3.4, lc, dk); }
    shoeF(c, a, P.shoe, P.f && !P.wands);
  }
  if (bs === 'tr' || bs === 'jeans' || bs === 'shorts') { poly(c, [S.ha[0] - 3, S.ha[1] - 1, S.hb[0] + 3, S.hb[1] - 1, (S.ha[0] + S.hb[0]) / 2 + 0.6, S.ha[1] + 6.5]); c.fillStyle = shade(bc, -0.08); c.fill(); }
  if (bs === 'jeans') { c.strokeStyle = 'rgba(255,230,180,.35)'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(S.ha[0], S.ha[1] + 1); c.lineTo(S.ka[0] - 0.4, S.ka[1]); c.stroke(); }
  if (P.refl) { for (const [k, a] of [[S.ka, S.aa], [S.kb, S.ab]]) { const y = lerp(k[1], a[1], 0.45); c.fillStyle = '#d7dde1'; c.fillRect(lerp(k[0], a[0], 0.45) - 3.2, y, 6.4, 1.6); } }
  if (bs === 'tr' || bs === 'jeans') { crease(c, S.ka[0] - 2, S.ka[1] - 1, S.ka[0], S.ka[1] + 1, S.ka[0] + 2, S.ka[1] - 0.6, 0.22); crease(c, S.kb[0] - 2, S.kb[1] - 1, S.kb[0], S.kb[1] + 1, S.kb[0] + 2, S.kb[1] - 0.6, 0.25); }
  if (bs === 'skirt') { const wy = lerp(S.sa[1], S.ha[1], 0.64); poly(c, [S.ha[0] - 3.6, wy + 2, S.hb[0] + 3.6, wy + 2, S.hb[0] + 5.4, -31, S.ha[0] - 5.4, -31]); c.fillStyle = clothFill(c, bc, S.ha[0] - 6, S.hb[0] + 6, wy, -31); c.fill(); crease(c, S.hb[0] - 1, wy + 6, S.hb[0], -38, S.hb[0] + 1.6, -32, 0.25); }
  // cou
  const hx = S.head[0], hy = S.head[1], hs = S.hs;
  limb(c, [hx - 0.2, hy + 5 * hs], [(S.sa[0] + S.sb[0]) / 2, Math.min(S.sa[1], S.sb[1]) - 1], 5.4, 5.8, sk);
  c.fillStyle = hexA(shade(sk, -0.5), 0.45); ell(c, hx + 0.4, hy + 7.2 * hs, 3, 1.3); c.fill();
  // bras du fond (B) puis torse puis bras de devant
  const sleeve = P.top === 'tee' || P.top === 'polo' || P.top === 'pilot' ? 'short' : P.top === 'dress' ? 'none' : 'long';
  const arm = (s0, e, w, dk) => {
    if (sleeve === 'long') { limb(c, s0, e, 5.6, 4.8, P.tc, dk); limb(c, e, w, 4.8, 4, P.tc, dk); }
    else { limb(c, e, w, 3.9, 3.2, sk, dk); limb(c, s0, e, 4.6, 3.8, sleeve === 'short' ? sk : sk, dk); if (sleeve === 'short') limb(c, s0, [lerp(s0[0], e[0], 0.42), lerp(s0[1], e[1], 0.42)], 6, 5.4, P.tc, dk); }
    hand(c, w, e, sk, dk);
  };
  const bFront = P.hold === 'hand' || P.hold === 'hips' || S.wb[1] < S.sb[1] + 6;
  if (!bFront) arm(S.sb, S.eb, S.wb, -0.06);
  if (P.hold === 'roll') suitcase(c, S.wb[0] + 1.2, S.wb, P.bagc, 0);
  topF(c, P, S, hi);
  if (P.hold === 'back') strapsF(c, P, S.sa, S.sb);
  if (P.hold === 'hand') { // sac à main à l'épaule
    c.strokeStyle = shade(P.bagc, -0.2); c.lineWidth = 0.7; c.beginPath(); c.moveTo(S.sb[0] - 1.6, S.sb[1] - 1); c.quadraticCurveTo(S.sb[0] + 3.4, S.sb[1] + 8, S.sb[0] + 2.8, S.ha[1] - 6); c.stroke();
    rr(c, S.sb[0] - 0.2, S.ha[1] - 7, 7.2, 6.4, 1.6); c.fillStyle = lg(c, S.sb[0], S.ha[1] - 7, S.sb[0] + 7, S.ha[1], [shade(P.bagc, 0.3), P.bagc, shade(P.bagc, -0.3)]); c.fill();
  }
  arm(S.sa, S.ea, S.wa, 0);
  if (bFront) arm(S.sb, S.eb, S.wb, -0.04);
  if (P.hold === 'brief' || P.hold === 'tool' || P.hold === 'flight' || P.hold === 'duffel') bagAt(c, P.hold, S.wb, P.bagc);
  if (P.wands) { wand(c, S.ea, S.wa); wand(c, S.eb, S.wb); }
  headF(c, P, hx, hy, S.turn, hi);
}
function torsoS(c, sh, hip, hem, P, kid) {
  const x = sh[0], y = sh[1], hx = hip[0], d = kid ? 0.8 : 1, ch = P.f ? 1.2 : 0;
  c.beginPath(); c.moveTo(x + 2.2, y - 2.6); c.quadraticCurveTo(x + 5.4 * d, y - 0.5, x + (5.8 + ch) * d, y + 8);
  c.quadraticCurveTo(x + 5 * d, y + 13, hx + 4.4 * d, lerp(y, hip[1], 0.64)); c.quadraticCurveTo(hx + 5.4 * d, hip[1] - 2, hx + 5.2 * d + (hem > hip[1] + 6 ? 2.4 : 0), hem);
  c.lineTo(hx - 5.4 * d - (hem > hip[1] + 6 ? 2 : 0), hem); c.quadraticCurveTo(hx - 5.8 * d, hip[1] - 4, hx - 4.4 * d, lerp(y, hip[1], 0.64));
  c.quadraticCurveTo(x - 5.6 * d, y + 9, x - 4.6 * d, y + 1.5); c.quadraticCurveTo(x - 3.4, y - 2.8, x - 1.4, y - 3); c.closePath();
}
function drawSide(c, P, S, hi) {
  const sk = P.sk, bs = P.top === 'coverall' ? 'tr' : P.top === 'dress' ? 'bare' : (P.bs || 'tr'), bc = P.bot || '#2c3139', kid = S.kid, lw = kid ? 0.82 : 1;
  const t = P.top, hem = t === 'coat' ? -27 : t === 'dress' ? -29 : S.hip[1] + (t === 'suit' || t === 'blazer' || t === 'cardigan' || t === 'puffer' || t === 'hoodie' ? 4.5 : 1.5);
  const sleeve = t === 'tee' || t === 'polo' || t === 'pilot' ? 'short' : t === 'dress' ? 'none' : 'long';
  const arm = (e, w, dk) => {
    if (sleeve === 'long') { limb(c, S.sh, e, 5.4, 4.6, P.tc, dk); limb(c, e, w, 4.6, 3.8, P.tc, dk); }
    else { limb(c, S.sh, e, 4.4, 3.6, sk, dk); limb(c, e, w, 3.8, 3.1, sk, dk); if (sleeve === 'short') limb(c, S.sh, [lerp(S.sh[0], e[0], 0.42), lerp(S.sh[1], e[1], 0.42)], 6, 5.2, P.tc, dk); }
    hand(c, w, e, sk, dk);
  };
  if (P.hold === 'roll') { const w = S.wn; c.save(); suitcase(c, w[0] - 6, w, P.bagc, -0.45); c.restore(); }
  arm(S.ef, S.wf, -0.2);
  const leg = (k, a, pitch, dk) => {
    if (bs === 'tr' || bs === 'jeans') { limb(c, S.hip, k, 8 * lw, 6.4 * lw, bc, dk); limb(c, k, a, 6.4 * lw, 5.4 * lw, bc, dk); }
    else if (bs === 'shorts') { limb(c, k, a, 4.8 * lw, 3.6 * lw, sk, dk); limb(c, S.hip, k, 7.2 * lw, 5.6 * lw, sk, dk); limb(c, S.hip, [lerp(S.hip[0], k[0], 0.62), lerp(S.hip[1], k[1], 0.62)], 8.6 * lw, 7.6 * lw, bc, dk); }
    else { const lc = P.tights ? '#3a3236' : sk; limb(c, S.hip, k, 6.6, 5, lc, dk); limb(c, k, a, 4.8, 3.4, lc, dk); }
    if (P.refl) { const y = lerp(k[1], a[1], 0.45); c.fillStyle = dk ? '#aab1b6' : '#d7dde1'; c.fillRect(lerp(k[0], a[0], 0.45) - 2.8, y, 5.6, 1.6); }
    shoeS(c, [a[0], a[1] - 0.2], P.shoe, pitch, dk);
  };
  leg(S.kf, S.af, S.fpf, -0.16); leg(S.kn, S.an, S.fpn, 0);
  if (P.hold === 'back') { rr(c, S.sh[0] - 9.5 - (P.big ? 2 : 0), S.sh[1] - (P.big ? 6 : 0.5), 6 + (P.big ? 2 : 0), 20 + (P.big ? 6 : 0), 2.4); c.fillStyle = lg(c, S.sh[0] - 10, 0, S.sh[0] - 3, 0, [shade(P.bagc, 0.25), P.bagc, shade(P.bagc, -0.3)]); c.fill(); }
  const hx = S.head[0], hy = S.head[1];
  limb(c, [hx - 0.6, hy + 5], [S.sh[0] + 0.4, S.sh[1] - 1], 5, 5.6, sk);
  if (bs === 'skirt') { poly(c, [S.hip[0] - 5.4, S.hip[1] - 6, S.hip[0] + 5, S.hip[1] - 6, S.hip[0] + 8 + Math.max(0, S.kn[0]) * 0.4, -31, S.hip[0] - 7 + Math.min(0, S.kf[0]) * 0.4, -31]); c.fillStyle = clothFill(c, bc, -6, 6, S.hip[1] - 6, -31); c.fill(); }
  torsoS(c, S.sh, S.hip, hem, P, kid); c.fillStyle = clothFill(c, P.tc, S.sh[0] - 5, S.sh[0] + 6, S.sh[1], hem); c.fill();
  sv(c); torsoS(c, S.sh, S.hip, hem, P, kid); c.clip();
  if (P.vest) { const V = P.vest === 'o' ? '#ff7a1a' : '#d8f22e'; c.fillStyle = V; c.fillRect(S.sh[0] - 7, S.sh[1] - 1, 15, S.hip[1] + 2 - S.sh[1] + 1); c.fillStyle = '#d7dde1'; c.fillRect(S.sh[0] - 7, S.sh[1] + 12, 15, 2.2); c.fillRect(S.sh[0] - 7, S.sh[1] + 19, 15, 2.2); }
  c.fillStyle = 'rgba(15,10,25,.14)'; c.fillRect(S.sh[0] - 8, S.sh[1] + 12, 18, 40);
  if (t === 'suit' || t === 'blazer' || t === 'coat') { poly(c, [S.sh[0] + 2, S.sh[1] - 3, S.sh[0] + 6.4, S.sh[1] + 0.5, S.sh[0] + 5.6, S.sh[1] + 9]); c.fillStyle = P.sh || '#fff'; c.fill(); if (P.tie) { poly(c, [S.sh[0] + 4.8, S.sh[1] - 0.6, S.sh[0] + 6, S.sh[1] + 0.4, S.sh[0] + 6.2, S.sh[1] + 9, S.sh[0] + 5.2, S.sh[1] + 8]); c.fillStyle = P.tie; c.fill(); } }
  if (t === 'pilot') { c.fillStyle = '#1b2230'; c.fillRect(S.sh[0] - 2.4, S.sh[1] - 2.2, 5, 1.6); c.fillStyle = '#d8b04a'; c.fillRect(S.sh[0] - 1.6, S.sh[1] - 2, 0.5, 1.2); c.fillRect(S.sh[0] - 0.4, S.sh[1] - 2, 0.5, 1.2); c.fillRect(S.sh[0] + 0.8, S.sh[1] - 2, 0.5, 1.2); if (P.tie) { c.fillStyle = P.tie; poly(c, [S.sh[0] + 4.2, S.sh[1] - 1, S.sh[0] + 5.6, S.sh[1], S.sh[0] + 5.8, S.sh[1] + 10, S.sh[0] + 4.6, S.sh[1] + 9]); c.fill(); } c.fillStyle = '#20232a'; c.fillRect(S.hip[0] - 6, hem - 2.2, 12, 1.8); }
  if (t === 'puffer') { c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.5; c.beginPath(); for (let y = S.sh[1] + 4; y < hem; y += 4.6) { c.moveTo(S.sh[0] - 7, y); c.quadraticCurveTo(S.sh[0], y + 1.3, S.sh[0] + 8, y); } c.stroke(); }
  if (t === 'coat') { c.fillStyle = shade(P.tc, -0.18); c.fillRect(S.sh[0] - 8, lerp(S.sh[1], S.hip[1], 0.64) - 1, 18, 2.2); }
  if (t === 'dress') { c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 10; k++) { circ(c, S.sh[0] - 6 + (k * 5.3) % 14, S.sh[1] + 16 + ((k * 7) % 30), 0.6); c.fill(); } }
  if (t === 'hoodie') { c.beginPath(); c.ellipse(S.sh[0] - 3.4, S.sh[1] - 0.6, 3.2, 2.4, 0.4, 0, TAU); c.fillStyle = shade(P.tc, -0.2); c.fill(); }
  rs(c);
  if (P.hold === 'back') { c.strokeStyle = shade(P.bagc, -0.2); c.lineWidth = 1.4; c.beginPath(); c.moveTo(S.sh[0] - 2, S.sh[1] - 2); c.quadraticCurveTo(S.sh[0] + 3.6, S.sh[1] + 2, S.sh[0] - 0.6, S.sh[1] + 15); c.stroke(); }
  if (P.hold === 'hand') { c.strokeStyle = shade(P.bagc, -0.2); c.lineWidth = 0.7; c.beginPath(); c.moveTo(S.sh[0] - 1, S.sh[1] - 1.5); c.lineTo(S.sh[0] - 2, S.hip[1] - 4); c.stroke(); rr(c, S.sh[0] - 6, S.hip[1] - 5, 7.4, 6.4, 1.6); c.fillStyle = lg(c, S.sh[0] - 6, 0, S.sh[0] + 1, 0, [shade(P.bagc, 0.3), P.bagc, shade(P.bagc, -0.3)]); c.fill(); }
  if (P.neck) { c.strokeStyle = '#2a2f35'; c.lineWidth = 1; c.beginPath(); c.moveTo(S.sh[0] - 2, S.sh[1] - 2.6); c.quadraticCurveTo(S.sh[0] + 2, S.sh[1] + 0.4, S.sh[0] + 4.4, S.sh[1] - 2.2); c.stroke(); ell(c, S.sh[0] + 0.6, S.sh[1] - 1.6, 1.8, 2.2); c.fillStyle = '#3a4047'; c.fill(); }
  arm(S.en, S.wn, 0);
  if (P.hold === 'brief' || P.hold === 'flight' || P.hold === 'duffel') bagAt(c, P.hold, S.wn, P.bagc);
  headS(c, P, hx, hy, hi);
}
function contact(c, x, rx) { sv(c); c.translate(x + 2, 0.5); c.scale(1, 0.24); c.fillStyle = rg(c, 0, 0, rx, ['rgba(10,14,20,.42)', 'rgba(10,14,20,.2)', 'rgba(10,14,20,0)']); circ(c, 0, 0, rx); c.fill(); rs(c); }
// sprite d'un personnage : hpx = taille d'un adulte en px CSS ; f / nf = image d'animation
const FIG_BOX = [42, 118, 10], FIG_BOXW = [54, 128, 10]; // demi-largeur, hauteur au-dessus des pieds, marge sous les pieds (unités)
function figSpr(P, mode, f, nf, hpx) {
  const key = 'fg' + P.id + mode + f + '/' + nf + '|' + hpx; let o = spr.get(key); if (o) return o;
  const k0 = hpx / 100, k = k0 * (P.kid ? 0.6 : 1), B = P.wands ? FIG_BOXW : FIG_BOX;
  o = mk(B[0] * 2 * k0, (B[1] + B[2]) * k0); const c = o.c;
  c.translate(B[0] * k0, B[1] * k0); c.scale(k, k);
  c.lineJoin = 'round';
  const S = skel(P, mode, f / nf);
  contact(c, mode === 'walk' ? 0 : 0.5, P.wands ? 15 : P.hold === 'roll' ? 16 : 13);
  if (S.view === 's') drawSide(c, P, S, 0); else drawFront(c, P, S, 0);
  c.setTransform(1, 0, 0, 1, 0, 0); sunWash(c, 0, 0, o.cv.width, o.cv.height, 0.2);
  punch(o.cv, 1.12); o.ox = B[0] * k0; o.oy = B[1] * k0; spr.set(key, o); return o;
}
// dessine le personnage, pieds en (x, fy) ; dir < 0 : regarde à gauche ; sc : échelle (perspective)
function drawFig(c, P, mode, t, nf, x, fy, hpx, dir, sc) {
  if (!QLT.pers && !(P && (P.cid || String(P.id || '').indexOf('chef') === 0))) return;
  const f = ((Math.floor(t * nf) % nf) + nf) % nf, o0 = figSpr(P, mode, f, nf, hpx), o = TINT && GQ > 0 ? tintLit(o0, 0.42, 0) : o0, s = sc || 1;
  if (dir < 0) { sv(c); c.translate(x, fy); c.scale(-s, s); c.drawImage(o.cv, -o.ox, -o.oy, o.w, o.h); rs(c); }
  else c.drawImage(o.cv, x - o.ox * s, fy - o.oy * s, o.w * s, o.h * s);
}

/* ---------- bustes : portraits des chefs et agents de comptoir ---------- */
// rôles : 'pilot' (chemise d'aviateur, galons, casque radio), 'ground' (chef de piste : gilet haute visibilité, casque antibruit au cou),
// 'ops' (chef des opérations : veste, cravate ou foulard, badge, oreillette), 'agent' (agent de comptoir : veste et foulard)
function bustBody(c, P, role, hi) {
  const sk = P.sk, col = P.tc;
  // cou
  const neck = () => { c.beginPath(); c.moveTo(-3.3, 0.5); c.quadraticCurveTo(-3.2, 5, -4.2, 9); c.lineTo(4.6, 9); c.quadraticCurveTo(3.6, 5, 3.7, 0.5); c.closePath(); };
  neck(); c.fillStyle = lg(c, -3, 0, 4, 0, [shade(sk, 0.04), shade(sk, -0.2)]); c.fill();
  sv(c); neck(); c.clip(); c.fillStyle = lg(c, 0, 1, 0, 6.5, [hexA(shade(sk, -0.55), 0.75), hexA(shade(sk, -0.55), 0)]); c.fillRect(-5, 0.5, 10.5, 6); rs(c);
  // épaules et torse
  const body = () => { c.beginPath(); c.moveTo(-4, 6.6); c.bezierCurveTo(-8, 7.6, -13.4, 8.4, -15.4, 12.4); c.lineTo(-18, 34); c.lineTo(18, 34); c.lineTo(15.6, 12.4); c.bezierCurveTo(13.6, 8.4, 8.4, 7.6, 4.4, 6.6); c.closePath(); };
  body(); c.fillStyle = clothFill(c, col, -14, 14, 8, 30); c.fill();
  sv(c); body(); c.clip();
  c.fillStyle = rg(c, 9, 22, 14, ['rgba(10,10,30,.3)', 'rgba(10,10,30,0)']); c.fillRect(-18, 8, 36, 26);
  c.translate(0, -2.6);
  if (role === 'pilot') {
    // col ouvert ou cravate, poches de poitrine, insigne ailé
    poly(c, [-3.8, 9.2, 0.2, 15.6, -4.6, 15.4, -6.4, 10.2]); c.fillStyle = shade(col, 0.08); c.fill();
    poly(c, [4.2, 9.2, 0.4, 15.6, 5.2, 15.4, 6.8, 10.2]); c.fillStyle = shade(col, -0.14); c.fill();
    if (P.tie) { poly(c, [-0.8, 12, 1.4, 12, 1.9, 26, 0.3, 28, -1.3, 26]); c.fillStyle = lg(c, -1, 0, 2, 0, [shade(P.tie, 0.3), P.tie]); c.fill(); poly(c, [-1.1, 10.6, 1.6, 10.6, 1.2, 12.6, -0.7, 12.6]); c.fill(); }
    else { poly(c, [-2.2, 10.4, 2.6, 10.4, 0.2, 15]); c.fillStyle = shade(sk, -0.1); c.fill(); }
    c.strokeStyle = 'rgba(60,70,80,.28)'; c.lineWidth = 0.35; c.strokeRect(-10.5, 19, 6, 6.5); c.strokeRect(5, 19, 6, 6.5);
    c.beginPath(); c.moveTo(0.3, 15); c.lineTo(0.4, 34); c.stroke();
    c.fillStyle = '#d8b04a'; poly(c, [-10.6, 17.4, -7.5, 16.8, -4.4, 17.4, -7.5, 18.2]); c.fill(); circ(c, -7.5, 17.4, 0.7); c.fill();
    crease(c, -14, 26, -10, 24, -7, 28, 0.15, 0.3); crease(c, 14, 26, 10, 23, 7, 29, 0.2, 0.3);
  } else if (role === 'ground') {
    // polo sombre + gilet haute visibilité, bandes rétroréfléchissantes
    poly(c, [-3.8, 9.2, 0, 13.2, -4.2, 14, -6, 10]); c.fillStyle = shade(col, 0.15); c.fill(); poly(c, [4.2, 9.2, 0.2, 13.2, 4.6, 14, 6.4, 10]); c.fillStyle = shade(col, -0.1); c.fill();
    const V = P.vest === 'o' ? ['#ffc08a', '#ff7a1a', '#c4500c'] : ['#f6ff8a', '#d8f22e', '#9fb81a'];
    const vest = () => { c.beginPath(); c.moveTo(-6.6, 10.4); c.bezierCurveTo(-10, 11, -12.4, 12.6, -13, 16); c.lineTo(-13.6, 34); c.lineTo(13.6, 34); c.lineTo(13.2, 16); c.bezierCurveTo(12.6, 12.6, 10.4, 11, 7, 10.4); c.lineTo(1.4, 22); c.lineTo(-1, 22); c.closePath(); };
    vest(); c.fillStyle = lg(c, -13, 10, 13, 34, V); c.fill();
    sv(c); vest(); c.clip();
    for (const y of [24, 30]) { c.fillStyle = lg(c, 0, y, 0, y + 2.6, ['#f6f8f9', '#b9c0c6', '#8f989f']); c.fillRect(-14, y, 28, 2.6); }
    for (const x of [-9.6, 6.8]) { c.fillStyle = lg(c, x, 0, x + 2.8, 0, ['#f6f8f9', '#a9b1b7']); c.fillRect(x, 8, 2.8, 16); }
    c.fillStyle = 'rgba(20,20,10,.14)'; c.fillRect(2, 8, 14, 26);
    rs(c);
    c.fillStyle = '#1d2a38'; rr(c, 4.4, 14.5, 3.4, 6.5, 0.8); c.fill(); c.fillStyle = '#3d4b59'; c.fillRect(5.2, 12, 0.9, 3); c.fillStyle = '#7ee08f'; c.fillRect(5.2, 15.6, 1.8, 1); // talkie-walkie
  } else { // 'ops' / 'agent' : veste à revers, chemise, cravate ou foulard
    const sh = P.sh || '#f3f5f7';
    poly(c, [-4, 9, 4.4, 9, 0.4, 24]); c.fillStyle = sh; c.fill();
    if (P.tie) { poly(c, [-0.9, 12, 1.5, 12, 2, 22, 0.4, 24, -1.2, 22]); c.fillStyle = lg(c, -1, 0, 2, 0, [shade(P.tie, 0.3), P.tie]); c.fill(); poly(c, [-1.2, 10.3, 1.7, 10.3, 1.2, 12.4, -0.7, 12.4]); c.fill(); }
    if (P.scarf) { c.beginPath(); c.moveTo(-4, 9.6); c.quadraticCurveTo(0.2, 13.6, 4.4, 9.6); c.lineTo(3.6, 12.6); c.quadraticCurveTo(0.2, 15.6, -3.2, 12.6); c.closePath(); c.fillStyle = P.scarf; c.fill(); poly(c, [0.4, 13.6, 3.6, 18, 1.6, 19, -0.6, 15]); c.fillStyle = shade(P.scarf, -0.15); c.fill(); }
    // revers
    c.fillStyle = shade(col, 0.18); poly(c, [-4.2, 9, 0, 24, -3.4, 19, -7.6, 12.6]); c.fill();
    c.fillStyle = shade(col, -0.22); poly(c, [4.6, 9, 0.8, 24, 4, 19, 8, 12.6]); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(-3.4, 19); c.lineTo(-5.4, 17.6); c.moveTo(4, 19); c.lineTo(6, 17.6); c.stroke();
    if (role === 'ops') { c.fillStyle = '#ffffff'; rr(c, -11.5, 21, 6, 3.6, 0.6); c.fill(); c.fillStyle = P.badge || '#1f5f99'; c.fillRect(-11.5, 21, 6, 1.1); c.fillStyle = 'rgba(40,50,60,.6)'; c.fillRect(-10.6, 22.8, 3.6, 0.5); c.fillRect(-10.6, 23.6, 2.4, 0.4); }
    else { c.fillStyle = '#d8b04a'; poly(c, [-10.4, 20, -8, 19.4, -5.6, 20, -8, 20.8]); c.fill(); }
    crease(c, -14, 27, -10, 25, -7, 29, 0.15, 0.3);
  }
  rs(c);
  if (role === 'pilot') { // galons d'épaule
    for (const sg of [-1, 1]) { sv(c); c.translate(sg * 10.2, 9.7); c.rotate(sg * 0.32); rr(c, -4.4, -1.15, 8.8, 2.3, 0.7); c.fillStyle = lg(c, 0, -1.2, 0, 1.2, ['#2b3445', '#141a26']); c.fill(); c.fillStyle = '#e0b84e'; for (let k = 0; k < 4; k++) c.fillRect(-2.8 + k * 1.5 + sg * 0.5, -0.95, 0.65, 1.9); circ(c, -sg * 3.4, 0, 0.5); c.fillStyle = '#c9a03c'; c.fill(); rs(c); }
  }
  if (role === 'ground' && P.neckEar) { // casque antibruit autour du cou
    c.strokeStyle = '#2a2f35'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-6, 8.4); c.quadraticCurveTo(0, 13, 6.4, 8.4); c.stroke();
    for (const sg of [-1, 1]) { sv(c); c.translate(sg * 6.6, 8.6); c.rotate(sg * -0.5); rr(c, -1.6, -2.4, 3.2, 4.8, 1.2); c.fillStyle = lg(c, 0, -2.4, 0, 2.4, [shade(P.neckEar, 0.3), P.neckEar, shade(P.neckEar, -0.35)]); c.fill(); rs(c); }
  }
  body(); c.strokeStyle = 'rgba(10,10,20,.25)'; c.lineWidth = 0.3; c.stroke();
}
function headset(c, hx, hy, tu, mic) { // casque d'aviation : arceau rembourré, grosses coquilles, micro-perche
  c.beginPath(); c.ellipse(hx + tu * 0.3, hy - 1.2, 7.3, 8.6, 0, PI * 1.04, PI * 1.96); c.strokeStyle = '#30353b'; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.ellipse(hx + tu * 0.3, hy - 1.2, 7.3, 8.6, 0, PI * 1.3, PI * 1.7); c.strokeStyle = '#1d2024'; c.lineWidth = 2.1; c.stroke();
  c.beginPath(); c.ellipse(hx + tu * 0.3, hy - 1.2, 7.3, 8.6, 0, PI * 1.32, PI * 1.5); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 0.5; c.stroke();
  for (const sg of [1, -1]) {
    const x = hx + sg * 6.7 + tu * 0.6 - (sg > 0 ? tu * 1.3 : 0), y = hy + 0.6, w = sg > 0 ? 2.4 - tu * 1.2 : 3.2;
    rr(c, x - w / 2, y - 3.4, w, 6.8, 1.4); c.fillStyle = lg(c, x - w / 2, y - 3, x + w / 2, y + 3, ['#6b737c', '#3a4047', '#1c1f23']); c.fill();
    if (sg < 0) { rr(c, x + w / 2 - 0.6, y - 3, 1, 6, 0.4); c.fillStyle = '#4a5058'; c.fill(); }
  }
  if (mic) { const x0 = hx - 6.4 + tu * 0.6, y0 = hy + 2.6; c.beginPath(); c.moveTo(x0, y0); c.bezierCurveTo(x0 + 0.4, y0 + 3.6, hx - 2.6 + tu * 2, hy + 5.4, hx - 1.2 + tu * 2.2, hy + 4.8); c.strokeStyle = '#1d2024'; c.lineWidth = 0.55; c.stroke(); ell(c, hx - 1.0 + tu * 2.2, hy + 4.7, 0.95, 0.75); c.fillStyle = '#15171a'; c.fill(); }
}
function bust(c, P, role, hi) {
  bustBody(c, P, role, hi);
  const tu = P.turn !== undefined ? P.turn : 0.18;
  headF(c, P, 0, -5, tu, hi);
  if (role === 'pilot' && P.hset) headset(c, 0, -5, tu, true);
  if (role === 'ops' && P.ear1) { ell(c, -6 + tu * 0.9, -4.6, 1.1, 1.4); c.fillStyle = '#1d2024'; c.fill(); c.beginPath(); c.moveTo(-6 + tu, -3.4); c.quadraticCurveTo(-6.6, 2, -4.6, 9); c.strokeStyle = 'rgba(30,30,35,.8)'; c.lineWidth = 0.35; c.stroke(); }
}
// chefs : une personne différente par ligne (âge, genre, carnation, coiffure)
const CHIEFS = {
  r: [
    { sk: SKN[1], hr: HCOL.dbr, hs: 'side', tc: '#f4f6f8', tie: '#1b2230', hset: 1 },
    { f: 1, sk: SKN[4], hr: HCOL.blk, hs: 'bun', tc: '#eef3f8', hset: 1 },
    { sk: SKN[0], hr: HCOL.gry, hs: 'short', beard: 'full', age: 1, tc: '#f4f6f8', tie: '#1b2230', gl: 'spec' },
    { sk: SKN[3], hr: HCOL.blk, hs: 'buzz', tc: '#e7eef6', hset: 1 },
    { f: 1, sk: SKN[0], hr: HCOL.red, hs: 'pony', tc: '#f4f6f8', tie: '#1b2230' },
    { sk: SKN[5], hr: HCOL.blk, hs: 'bald', beard: 'stub', tc: '#f4f6f8', hset: 1 },
    { f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'bob', tc: '#eef3f8', tie: '#1b2230' },
    { sk: SKN[1], hr: HCOL.bln, hs: 'side', beard: 'stub', tc: '#f4f6f8', hset: 1 },
    { f: 1, sk: SKN[3], hr: HCOL.dbr, hs: 'curly', tc: '#f4f6f8', hset: 1 },
    { sk: SKN[2], hr: HCOL.wht, hs: 'side', age: 1, beard: 'mous', tc: '#f4f6f8', tie: '#1b2230' }
  ],
  s: { sk: SKN[3], hr: HCOL.blk, hs: 'buzz', beard: 'full', tc: '#1f2b3a', vest: 'o', neckEar: '#d8262b' },
  t: { f: 1, sk: SKN[1], hr: HCOL.brn, hs: 'bob', tc: '#22324f', sh: '#f4f6f8', scarf: '#e0a514', ear1: 1, badge: '#c2255c' }
};
const PT_BG = ['#c8dbe8', '#e5d6c3', '#cfe0d0', '#e3cfd6', '#d3d3e6', '#e6dfc7', '#c9e0e0', '#e0d2c4', '#d2dbe8', '#ddd5cc', '#c9d7e2', '#e2d9cf'];
function portraitSprite(kind, idx, r) {
  const key = 'pt' + kind + idx + '|' + r; let o = spr.get(key); if (o) return o;
  o = mk(r * 2 + 4, r * 2 + 6); const c = o.c, cx = r + 1, cy = r + 1;
  ell(c, cx, cy + 1.5, r, r); c.fillStyle = 'rgba(10,20,30,.22)'; c.fill();
  const bg = PT_BG[idx % PT_BG.length], acc = DISC[idx % DISC.length];
  circ(c, cx, cy, r); c.fillStyle = lg(c, cx - r, cy - r, cx + r, cy + r, [mix('#5d7894', bg, 0.18), '#34506b', '#1a2f45']); c.fill();
  sv(c); circ(c, cx, cy, r - 1); c.clip();
  c.fillStyle = rg(c, cx - r * 0.3, cy - r * 0.35, r * 1.1, ['rgba(255,255,255,.45)', 'rgba(255,255,255,0)']); c.fillRect(cx - r, cy - r, r * 2, r * 2);
  const base = kind === 'r' ? CHIEFS.r[idx % CHIEFS.r.length] : CHIEFS[kind];
  const P = Object.assign({ id: 'pt' + kind + idx, hold: 0 }, base);
  sv(c); c.translate(cx, cy); c.scale(r / 17, r / 17); c.translate(0.5, 1.6);
  c.lineJoin = 'round';
  bust(c, P, kind === 'r' ? 'pilot' : kind === 's' ? 'ground' : 'ops', 2);
  rs(c);
  c.fillStyle = rg(c, cx, cy, r, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(10,20,40,.18)']); c.fillRect(cx - r, cy - r, r * 2, r * 2); // vignettage
  rs(c);
  circ(c, cx, cy, r - 0.5); c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 1.4; c.stroke();
  o.r = r; spr.set(key, o); return o;
}
// agent de comptoir (buste), animé : k = agent, f = image (0..5), work = au travail (tamponne)
const AGENTS = [
  { sk: SKN[0], hr: HCOL.dbr, hs: 'bun', f: 1, tc: '#22324f', scarf: '#e0a514' },
  { sk: SKN[4], hr: HCOL.blk, hs: 'short', tc: '#22324f', tie: '#c2255c', sh: '#f4f6f8' },
  { sk: SKN[2], hr: HCOL.blk, hs: 'long', f: 1, tc: '#22324f', scarf: '#c2255c' },
  { sk: SKN[1], hr: HCOL.bln, hs: 'side', tc: '#22324f', tie: '#e0a514', sh: '#f4f6f8', gl: 'spec' },
  { sk: SKN[5], hr: HCOL.blk, hs: 'curly', f: 1, tc: '#22324f', scarf: '#2bb39a' },
  { sk: SKN[3], hr: HCOL.dbr, hs: 'buzz', beard: 'stub', tc: '#22324f', tie: '#2bb39a', sh: '#f4f6f8' }
];
function agentSpr(k, f, work, hpx) {
  const key = 'ag' + k + '|' + f + (work ? 'w' : '') + '|' + hpx; let o = spr.get(key); if (o) return o;
  const s = hpx / 36; o = mk(40 * s, 40 * s); const c = o.c;
  c.translate(20 * s, 22 * s); c.scale(s, s); c.lineJoin = 'round';
  const ph = f / 6 * TAU, P = Object.assign({ id: 'ag' + k, turn: work ? 0.1 + 0.2 * Math.sin(ph) : 0.15 + 0.32 * Math.sin(ph) * (k % 2 ? 1 : -1) }, AGENTS[k % AGENTS.length]);
  c.translate(0, work ? Math.sin(ph) * 0.5 : 0);
  bust(c, P, 'agent', 1);
  if (work) { // bras qui tamponne les cartes d'embarquement (la main reste au-dessus du comptoir)
    const u = Math.abs(Math.sin(ph * 1.5)), s0 = [11, 8.6], e = [15.5, 15.5], w = [9.5 + u * 0.8, 9.6 - u * 3.4];
    limb(c, s0, e, 5.6, 4.8, P.tc); limb(c, e, w, 4.8, 4, P.tc); hand(c, w, e, P.sk);
    rr(c, w[0] - 2.6, w[1] - 3.6, 3.2, 2.6, 0.6); c.fillStyle = '#2b2f36'; c.fill(); c.fillStyle = '#c62828'; c.fillRect(w[0] - 2.6, w[1] - 1.4, 3.2, 0.8);
  }
  o.ox = 20 * s; o.oy = 22 * s; spr.set(key, o); return o;
}

// voyageur assis au salon d'attente (buste au-dessus du dossier, tête qui tourne doucement)
function seatSpr(k, f, hpx) {
  const key = 'seat' + k + '|' + f + '|' + hpx + curTh; let o = spr.get(key); if (o) return o;
  const s = hpx / 36; o = mk(40 * s, 40 * s); const c = o.c;
  c.translate(20 * s, 22 * s); c.scale(s, s); c.lineJoin = 'round';
  const Q = paxOf(k), P = Object.assign({}, Q, { id: 'seat' + k, turn: 0.2 * Math.sin(f / 6 * TAU) * (k % 2 ? 1 : -1), tc: Q.tc || '#5a6b7d', sh: Q.sh || shade(Q.tc || '#5a6b7d', 0.5) });
  bust(c, P, 'seat', 1);
  o.ox = 20 * s; o.oy = 22 * s; spr.set(key, o); return o;
}
// chariot à bagages : plateau, poignée, valises empilées (sprite par nombre de valises)
const LUGC = ['#2d3a4a', '#7a2531', '#1d8585', '#4a3324', '#c0392b', '#25282d', '#c9962f', '#5b6b7d'];
function cartSpr(nb, v) {
  const key = 'cart' + nb + '|' + v; let o = spr.get(key); if (o) return o;
  o = mk(34, 26); const c = o.c; c.translate(3, 22); c.lineJoin = 'round';
  sv(c); c.translate(16, 1.2); c.scale(1, 0.22); c.fillStyle = rg(c, 0, 0, 17, ['rgba(10,14,20,.4)', 'rgba(10,14,20,0)']); circ(c, 0, 0, 17); c.fill(); rs(c);
  c.strokeStyle = '#59636b'; c.lineWidth = 1; c.lineCap = 'round'; c.beginPath(); c.moveTo(1, -2); c.lineTo(-1.5, -12); c.lineTo(1.2, -12.6); c.stroke();
  rr(c, 0, -3.4, 29, 2, 0.6); c.fillStyle = lg(c, 0, -3.4, 0, -1.4, ['#c3ccd3', '#6d7880']); c.fill();
  for (const wx of [4, 25]) { circ(c, wx, -0.6, 1.5); c.fillStyle = '#1d2024'; c.fill(); circ(c, wx - 0.3, -0.9, 0.5); c.fillStyle = '#8a949b'; c.fill(); }
  const R = rng(nb * 7 + v * 13 + 1), sl = [[2, -3.4, 9, 6.5], [11.4, -3.4, 8.6, 7.4], [20.4, -3.4, 8, 6], [3.5, -9.9, 8.4, 5.6], [12.4, -10.8, 9, 6.2], [7, -16.4, 9.6, 4.8]];
  for (let q = 0; q < Math.min(nb, 6); q++) {
    const [x, y, w, h] = sl[q], col = LUGC[(q * 3 + v * 5 + (R() * 3 | 0)) % LUGC.length];
    rr(c, x, y - h, w, h, 1.1); c.fillStyle = lg(c, x, y - h, x + w, y, [shade(col, 0.3), col, shade(col, -0.35)]); c.fill();
    c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x + 0.6, y - h * 0.5, w - 1.2, 0.5);
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(x + 0.6, y - h + 0.5, w - 1.2, 0.6);
    c.fillStyle = shade(col, -0.45); c.fillRect(x + w / 2 - 1.2, y - h - 0.7, 2.4, 0.7);
    if (q % 2 === 0) { c.fillStyle = '#f2efe6'; c.fillRect(x + w - 2.6, y - h + 1.4, 1.6, 2.2); }
  }
  o.ox = 3; o.oy = 22; spr.set(key, o); return o;
}

// chef : un seul toucher. Cercle « + » vide = embaucher (étiquette de prix dessous) ; portrait = boost ×2 (anneau d'état + étiquette)
// half : demi-largeur max de l'étiquette (garde 6 px avec le bouton « Niv. » et le stock)

function mmss(ms) { const t = Math.ceil(ms / 1000), mn = (t / 60) | 0, sc = t % 60; return mn + ':' + (sc < 10 ? '0' : '') + sc; }
const TAG_H = 14, tagCache = new Map(); let tagMeas = null;
function tagSprite(st, txt, maxW) {
  const key = st + '|' + txt + '|' + maxW; let o = tagCache.get(key); if (o) return o;
  if (tagCache.size > 160) tagCache.clear();
  const font = '600 9px ' + FONT, icon = st === 'rdy' || st === 'on' || st === 'cd' ? 10 : 0, track = st === 'rdy' || st === 'emb' ? '0.6px' : '0px';
  const q0 = tagMeas || (tagMeas = mk(1, 1).c); q0.font = font; spc(q0, track); const tw0 = q0.measureText(txt).width; spc(q0, '0px');
  const w = Math.min(maxW, Math.ceil(tw0 + icon + 12)), h = TAG_H, pad = 2;
  o = mk(w + pad * 2, h + pad * 2 + 1); const c = o.c; c.translate(pad, pad);
  // plaque nominative sous le cadre : liseré métal, face noire ; bouton orange rétroéclairé quand l'embauche est possible
  const acc = st === 'buy' || st === 'emb';
  sv(c); softShadow(c, 0.3, 3, 1); rr(c, 0, 0, w, h, 2.5); c.fillStyle = '#8b939c'; c.fill(); rs(c);
  rr(c, 0, 0, w, h, 2.5); c.fillStyle = vgrad(c, 0, h, ['#c3c9cf', '#8b939c', '#5d646b']); c.fill();
  rr(c, 1.5, 1.5, w - 3, h - 3, 1.5); c.fillStyle = acc ? vgrad(c, 1.5, h - 1.5, ['#ff8f4d', ACC, '#c04708']) : vgrad(c, 1.5, h - 1.5, ['#1f2124', '#0e0f11']); c.fill();
  const tw = Math.min(tw0, w - icon - 8), x0 = w / 2 - (tw + icon) / 2, my = h / 2;
  const fg = acc ? '#ffffff' : st === 'on' ? SIGN_Y : st === 'rdy' ? ACC_L : st === 'cd' ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.82)';
  if (st === 'rdy' || st === 'on') { c.fillStyle = fg; bolt(c, x0 + 4.2, my, 1); c.fill(); }
  else if (st === 'cd') { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1; circ(c, x0 + 4.2, my, 3.4); c.stroke(); c.beginPath(); c.moveTo(x0 + 4.2, my - 2); c.lineTo(x0 + 4.2, my); c.lineTo(x0 + 5.6, my + 0.9); c.stroke(); }
  c.font = font; spc(c, track); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = fg;
  if (st === 'on') { c.shadowColor = 'rgba(244,196,48,.45)'; c.shadowBlur = 3 * DPR; }
  c.fillText(txt, x0 + icon, my + 0.5, tw); spc(c, '0px'); c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)';
  o.pad = pad; tagCache.set(key, o); return o;
}
// halo doré mis en cache (dégradé radial calculé une fois), opacité variable au dessin
function glow(c, cx, cy, r, e, rgb, a) {
  const key = 'glow' + r + '|' + e + '|' + rgb; let o = spr.get(key);
  if (!o) { const R = r + e; o = mk(R * 2, R * 2); const g = o.c.createRadialGradient(R, R, r * 0.75, R, R, R); g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); o.c.fillStyle = g; circ(o.c, R, R, R); o.c.fill(); spr.set(key, o); }
  c.globalAlpha = clamp(a, 0, 1); c.drawImage(o.cv, cx - o.w / 2, cy - o.h / 2, o.w, o.h); c.globalAlpha = 1;
}
function avatarIn(c, m, kind, idx, hired, st, frac, pulse, clock) {
  const cx = m.cx, cy = m.cy, r = m.r;
  if (!hired) { // poste de chef vacant : cadre vide, silhouette, « + » lumineux
    const can = st !== 'no';
    if (can) glow(c, cx, cy, r, 7, '228,88,11', 0.1 + 0.14 * pulse); // halo orangé discret : « ça s'achète »
    const key = 'mgrF' + r + (can ? 1 : 0); let o = spr.get(key);
    if (!o) {
      const E = r + 5; o = mk(E * 2, E * 2); const q = o.c, x0 = E - r + 2.5, iw = r * 2 - 5;
      metalBox(q, E - r, E - r, r * 2, r * 2, 3.5, true);
      blackFace(q, x0, x0, iw, iw, 2);
      sv(q); rr(q, x0, x0, iw, iw, 2); q.clip();
      q.fillStyle = 'rgba(150,162,176,.2)'; circ(q, E, E + 1.5, 5.4); q.fill(); ell(q, E, E + r + 2, r * 0.66, r * 0.58); q.fill();
      rs(q);
      q.fillStyle = 'rgba(244,196,48,.85)'; q.font = '600 6.5px ' + FONT; spc(q, '1px'); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('CHEF', E + 0.5, E - r + 8.6); spc(q, '0px');
      sv(q); if (can) { q.shadowColor = 'rgba(255,122,51,.8)'; q.shadowBlur = 4 * DPR; }
      q.strokeStyle = can ? ACC_L : 'rgba(255,255,255,.8)'; q.lineWidth = 2; q.lineCap = 'round'; q.beginPath();
      q.moveTo(E - 5, E + 3.5); q.lineTo(E + 5, E + 3.5); q.moveTo(E, E - 1.5); q.lineTo(E, E + 8.5); q.stroke(); rs(q);
      spr.set(key, o);
    }
    c.drawImage(o.cv, cx - o.w / 2, cy - o.h / 2, o.w, o.h);
    return;
  }
  const ps = photoSprite(kind, idx, r);
  c.drawImage(ps.cv, cx - ps.w / 2, cy - ps.w / 2, ps.w, ps.h);
  if (st === 'on' || st === 'cd') { // jauge du boost : réglette lumineuse en haut du cadre
    const bx = cx - r + 5, bw = r * 2 - 10, by = cy - r + 4.5;
    rr(c, bx - 1.2, by - 1.2, bw + 2.4, 4.4, 1.5); c.fillStyle = 'rgba(8,10,12,.78)'; c.fill();
    c.fillStyle = st === 'on' ? SIGN_Y : 'rgba(255,255,255,.8)'; c.fillRect(bx, by, Math.max(1, bw * frac), 2);
  } else { // prêt : voyant ⚡ orange au coin du cadre (action possible)
    const bx = cx + r - 3, by = cy - r + 3, s = 1 + 0.08 * pulse;
    sv(c); c.translate(bx, by); c.scale(s, s);
    circ(c, 0, 0, 6.5); c.fillStyle = ACC; c.fill(); c.strokeStyle = '#e8ecef'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#ffffff'; bolt(c, 0, 0, 0.95); c.fill();
    rs(c);
  }
}

/* ===================== style « avionique » : panneaux mats, une seule couleur d'accent ===================== */
const NAVY = '#1d2433', ACC = '#e0694a', ACC_L = '#f2936f', PANEL = 'rgba(29,36,51,.9)', HAIR = 'rgba(246,239,227,.24)';
/* ===================== mobilier d'aire (style des panneaux de piste) : boîtier métal, face noire, lettrage rétroéclairé ===================== */
const SIGN_Y = '#e9b949';
function metalBox(c, x, y, w, h, r, sh) {
  if (sh) { sv(c); softShadow(c, 0.35, 4, 2); rr(c, x, y, w, h, r); c.fillStyle = '#8b939c'; c.fill(); rs(c); }
  rr(c, x, y, w, h, r); c.fillStyle = vgrad(c, y, y + h, ['#c3c9cf', '#8b939c', '#5d646b']); c.fill();
  rr(c, x + 0.5, y + 0.5, w - 1, h - 1, Math.max(0.5, r - 0.5)); c.strokeStyle = 'rgba(28,32,36,.5)'; c.lineWidth = 1; c.stroke();
}
function blackFace(c, x, y, w, h, r) {
  rr(c, x, y, w, h, r); c.fillStyle = vgrad(c, y, y + h, ['#1f2124', '#0e0f11']); c.fill();
  c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + r, y, w - r * 2, 1); // feuillure : ombre du cadre sur la face
}
function rivets(c, x, y, w, h, d) { c.fillStyle = '#d7dce0'; for (const [bx, by] of [[x + d, y + d], [x + w - d, y + d], [x + d, y + h - d], [x + w - d, y + h - d]]) { circ(c, bx, by, 0.9); c.fill(); } }
// bouton-poussoir lumineux (orange rétroéclairé = action possible ; gris éteint sinon)
function pushCap(c, x, y, w, h, on, press) {
  rr(c, x - 1.2, y - 1.2, w + 2.4, h + 2.4, 3.4); c.fillStyle = '#25292d'; c.fill();
  const py = press ? 1 : 0;
  if (on) { sv(c); c.shadowColor = 'rgba(255,122,51,.65)'; c.shadowBlur = 5 * DPR; rr(c, x, y + py, w, h - py, 2.4); c.fillStyle = vgrad(c, y, y + h, ['#ff8f4d', ACC, '#bf4607']); c.fill(); rs(c); }
  else { rr(c, x, y + py, w, h - py, 2.4); c.fillStyle = vgrad(c, y, y + h, ['#4c535a', '#353a40', '#25292d']); c.fill(); }
  rr(c, x + 1, y + py + 1, w - 2, (h - py) * 0.42, 1.8); c.fillStyle = on ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.06)'; c.fill();
  if (press) { rr(c, x, y + py, w, h - py, 2.4); c.fillStyle = 'rgba(0,0,0,.16)'; c.fill(); }
}
// pied de boîtier : poteau galvanisé, platine et ombre au sol (sous le boîtier)
function pedestal(c, cx, yb) {
  let o = spr.get('ped'); if (!o) {
    o = mk(40, 12); const q = o.c;
    q.fillStyle = 'rgba(0,0,0,.26)'; ell(q, 22, 8.4, 15, 2.2); q.fill();
    q.fillStyle = lg(q, 16.5, 0, 23.5, 0, ['#4a5056', '#b3bac1', '#4a5056']); q.fillRect(16.5, 0, 7, 7);
    q.fillStyle = '#3b4046'; q.fillRect(12.5, 6, 15, 2.2);
    spr.set('ped', o);
  }
  c.drawImage(o.cv, cx - 20, yb - 1, o.w, o.h);
}
// compteur lumineux (caisse de l'hélisurface, afficheur de charge du minibus) : même largeur que l'ancienne pastille
const ctrCache = new Map();
function counter(c, x, y, str, dim, legs, font) {
  c.font = font || ('600 12px ' + FONT); const w = Math.ceil(c.measureText(str).width + 14);
  const key = str + '|' + (dim ? 1 : 0) + (legs ? 1 : 0) + '|' + w; let o = ctrCache.get(key);
  if (!o) {
    if (ctrCache.size > 80) ctrCache.clear();
    const p = 4; o = mk(w + p * 2, 18 + p * 2 + 6); const q = o.c; q.translate(p, p);
    if (legs) { q.fillStyle = 'rgba(0,0,0,.26)'; ell(q, w / 2 + 2, 21.6, w / 2 - 1, 2); q.fill(); q.fillStyle = '#3b4046'; q.fillRect(5, 16, 2.4, 5); q.fillRect(w - 7.4, 16, 2.4, 5); }
    metalBox(q, 0, 0, w, 18, 2.5, true); blackFace(q, 1.8, 1.8, w - 3.6, 14.4, 1.5);
    q.font = '700 12px ' + FONT; q.textAlign = 'center'; q.textBaseline = 'middle';
    if (!dim) { q.shadowColor = 'rgba(244,196,48,.5)'; q.shadowBlur = 4 * DPR; }
    q.fillStyle = dim ? 'rgba(244,196,48,.5)' : SIGN_Y; q.fillText(str, w / 2, 9.6, w - 7);
    o.p = p; ctrCache.set(key, o);
  }
  c.drawImage(o.cv, x - w / 2 - o.p, y - 9 - o.p, o.w, o.h);
  return w;
}
// panneau de direction (face jaune, lettrage et flèche noirs, comme sur les aires) : indication « Touche »
const hintCache = new Map();
function hintSign(str, dir) {
  const key = str + '|' + dir; let o = hintCache.get(key); if (o) return o;
  const q0 = mk(1, 1).c; q0.font = '600 13px ' + FONT; const tw = q0.measureText(str).width, w = Math.ceil(tw + 34), h = 24, p = 5;
  o = mk(w + p * 2, h + p * 2 + 2); const q = o.c; q.translate(p, p);
  metalBox(q, 0, 0, w, h, 3, true);
  rr(q, 2, 2, w - 4, h - 4, 1.6); q.fillStyle = vgrad(q, 2, h - 2, ['#ffd650', SIGN_Y, '#ddaa16']); q.fill();
  q.fillStyle = '#111214';
  if (dir === 'd') { q.fillRect(11.2, 6.5, 2.6, 7); poly(q, [7.2, 12.5, 17.8, 12.5, 12.5, 18.5]); q.fill(); }
  else { q.fillRect(9, 10.7, 9, 2.6); poly(q, [6.4, 12, 12.4, 6.8, 12.4, 17.2]); q.fill(); }
  q.font = '600 13px ' + FONT; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText(str, 23, h / 2 + 0.5);
  o.p = p; o.bw = w; hintCache.set(key, o); return o;
}
// cadre métallique de portrait (poste de chef) : la photo occupe le carré du cercle de toucher
function photoSprite(kind, idx, r) {
  const key = 'ph' + kind + idx + '|' + r; let o = spr.get(key); if (o) return o;
  const E = r + 4; o = mk(E * 2, E * 2 + 2); const c = o.c, cx = E, cy = E;
  metalBox(c, cx - r, cy - r, r * 2, r * 2, 3.5, true);
  const ix = cx - r + 2.5, iw = r * 2 - 5;
  const bg = PT_BG[idx % PT_BG.length];
  sv(c); rr(c, ix, ix, iw, iw, 2); c.clip();
  c.fillStyle = lg(c, ix, ix, ix + iw, ix + iw, [mix('#5d7894', bg, 0.18), '#34506b', '#1a2f45']); c.fillRect(ix, ix, iw, iw);
  c.fillStyle = rg(c, cx - r * 0.3, cy - r * 0.35, r * 1.1, ['rgba(255,255,255,.4)', 'rgba(255,255,255,0)']); c.fillRect(ix, ix, iw, iw);
  const base = kind === 'r' ? CHIEFS.r[idx % CHIEFS.r.length] : CHIEFS[kind];
  const P = Object.assign({ id: 'pt' + kind + idx, hold: 0 }, base);
  sv(c); c.translate(cx, cy); c.scale(r / 17, r / 17); c.translate(0.5, 2.4); c.lineJoin = 'round';
  bust(c, P, kind === 'r' ? 'pilot' : kind === 's' ? 'ground' : 'ops', 2);
  rs(c);
  c.fillStyle = rg(c, cx, cy, r * 1.3, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(10,20,40,.25)']); c.fillRect(ix, ix, iw, iw);
  rs(c);
  rr(c, ix + 0.5, ix + 0.5, iw - 1, iw - 1, 1.6); c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1; c.stroke();
  o.r = r; spr.set(key, o); return o;
}
/* ===================== cycle 7 : interface fondue dans le décor =====================
   Chaque ligne : abri bus + parking (à gauche de la voie de service) | aire asphaltée de l'hélisurface, nom peint au pochoir |
   potelet de l'étiquette de visite | chef debout | cabine d'exploitation dont l'enseigne lumineuse est le bouton d'amélioration.
   Les parties fixes (abri, parking, aire, cabine, potelet, pochoir) sont dans le cache de la ligne (assombries la nuit avec le décor) ;
   seules les parties vivantes (enseigne, afficheur de l'abri, indicateurs du chef, étiquette) sont peintes dans la passe d'interface. */
/* ===================== grille de collision unique des étiquettes du canvas =====================
   Chaque frame, les commandes touchables du décor (cabines, chefs, étiquettes de visite, noms peints, plaques « Ouvrir »,
   afficheurs) puis chaque étiquette ou texte dessiné s'inscrivent dans une seule liste de rectangles (coordonnées écran, px CSS).
   Une étiquette mobile cherche une place libre (marge LB_M) parmi des positions candidates ; sinon elle n'est pas dessinée.
   HTR.labelBoxes() renvoie les rectangles de la dernière frame (tests de chevauchement 320–430 px). */
const LB_M = 3, LBMAX = 260, LBA = [], LBP = [];
for (let k = 0; k < LBMAX; k++) LBA.push({ x: 0, y: 0, w: 0, h: 0, k: '', t: 0 });
let LBN = 0, LBOY = 0, LBlast = [], LBvh = 800;
function lbReset(oy, vh) { LBN = 0; LBOY = oy; LBvh = vh; }
// t : 0 = commande (touchable), 1 = étiquette fixe, 2 = étiquette mobile / texte
function lbAdd(x, y, w, h, k, t) {
  if (LBN >= LBMAX || !(w > 0) || !(h > 0)) return null;
  const b = LBA[LBN++]; b.x = x; b.y = y - LBOY; b.w = w; b.h = h; b.k = k; b.t = t || 0; return b;
}
function lbHit(x, y, w, h, m, skip) {
  y -= LBOY; if (m == null) m = LB_M;
  for (let k = 0; k < LBN; k++) { const b = LBA[k]; if (b === skip) continue;
    if (x < b.x + b.w + m && x + w > b.x - m && y < b.y + b.h + m && y + h > b.y - m) return b; }
  return null;
}
// place un rectangle (x, y = coin haut gauche, monde) au premier décalage libre de la liste ; renvoie [dx, dy] ou null
function lbFit(x, y, w, h, k, t, cand, bounds) {
  const C = cand || LB_ZERO;
  for (let q = 0; q < C.length; q += 2) {
    const xx = x + C[q], yy = y + C[q + 1];
    if (bounds && (xx < bounds[0] || xx + w > bounds[1] || yy - LBOY < bounds[2] || yy + h - LBOY > bounds[3])) continue;
    if (!lbHit(xx, yy, w, h)) { lbAdd(xx, yy, w, h, k, t); return LB_RES(C[q], C[q + 1]); }
  }
  return null;
}
const LB_ZERO = [0, 0], LB_R = [0, 0];
function LB_RES(dx, dy) { LB_R[0] = dx; LB_R[1] = dy; return LB_R; }
function lbFinish() { // copie publiée pour les tests : seulement ce qui est à l'écran
  LBlast = [];
  for (let k = 0; k < LBN; k++) { const b = LBA[k]; if (b.y + b.h < 0 || b.y > LBvh) continue; LBlast.push({ x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.w.toFixed(1), h: +b.h.toFixed(1), kind: b.k, t: b.t }); }
}
function labelBoxes() { return LBlast.map(b => Object.assign({}, b)); }
/* ---- objets touchables du décor liés aux événements (rempli par l'équipe art phase 2) ----
   pkAdd(x, y, w, h, {kind, id, act, i}) pendant le dessin (coordonnées monde) ; HTR.pick(x, y) (monde, px CSS) -> objet ou null */
const PK = []; let PKN = 0, PKlast = [];
function pkAdd(x, y, w, h, o) { if (PKN >= 128) return; let p = PK[PKN]; if (!p) p = PK[PKN] = {}; PKN++; p.x = x; p.y = y; p.w = w; p.h = h; p.o = o; }
// HTR.pick(x, y, monde) : x en px CSS ; y en coordonnées ÉCRAN du canvas (clientY - haut du monde), comme index.html l'appelle.
// monde === true : y en coordonnées monde (avec le défilement). Sans 3e argument, on essaie l'écran puis le monde.
// Ne vole jamais un toucher destiné à une commande (cabine, chef, plaque « Ouvrir »…), sauf l'étiquette de visite de la ligne visée.
function pickAt(x, wy) {
  const sy = wy - lastSY;
  for (let pass = 0; pass < 2; pass++) // v7.1 : les objets d'action (événements, act) passent avant le décor (flotte, bus, équipage, entretien : sans act)
  for (let k = PKlast.length - 1; k >= 0; k--) { const p = PKlast[k], m = 6; if (!p.o.act !== !!pass) continue; if (!(x >= p.x - m && x <= p.x + p.w + m && wy >= p.y - m && wy <= p.y + p.h + m)) continue;
    let blk = false; for (const b of LBlast) if (b.t === 0 && b.kind !== p.o.allow && x >= b.x && x <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) { blk = true; break; }
    if (blk) continue; const r = { kind: p.o.kind, id: p.o.id, act: p.o.act, i: p.o.i }; if (p.o.bk != null) r.bk = p.o.bk; return r; }
  return null;
}
function pick(x, y, world) {
  x = +x; y = +y; if (!(x === x) || !(y === y) || !PKlast.length) return null;
  const r = world === true ? pickAt(x, y) : pickAt(x, y + lastSY) || (world === false ? null : pickAt(x, y));
  if (r && r.kind === 'crew') { // prénom discret au toucher
    let n = CNM.get(r.id) || ''; if (!n) for (const F of [CW.boss].concat(CW.pad, CW.mech, ...CW.cabin.filter(Boolean), CW.desk, [CW.hangar], ...CW.padX.filter(Boolean))) if (F && F.cid === r.id) { n = F.cn; break; }
    if (n) { TAG.id = r.id; TAG.n = n; TAG.t = nowClock; }
  }
  return r;
}
function pickList() { return PKlast.map(p => ({ x: +p.x.toFixed(1), y: +(p.y - lastSY).toFixed(1), w: p.w, h: p.h, act: p.o.act, i: p.o.i, id: p.o.id })); }
function rowGeo(i) { // repères de la ligne (coordonnées locales) tirés de la mise en page courante
  const r = lastLo && lastLo.rows && lastLo.rows[i];
  if (!r) return { px: 126, py: 79, bt: { x: 252, y: 80, w: 58, h: 42 }, mg: { cx: 231, cy: 101, r: 15 }, mx: { x: 178, y: 94, w: 32, h: 32 }, inf: { x: 90, y: 92, w: 82, h: 20 } };
  const y = r.y;
  return { px: r.padX, py: r.padY - y, bt: { x: r.btn.x, y: r.btn.y - y, w: r.btn.w, h: r.btn.h }, mg: { cx: r.mgr.cx, cy: r.mgr.cy - y, r: r.mgr.r },
    mx: r.mx ? { x: r.mx.x, y: r.mx.y - y, w: r.mx.w, h: r.mx.h } : null, inf: { x: r.info.x, y: r.info.y - y, w: r.info.w, h: r.info.h } };
}
const SHEL = { x: 2, w: 30, top: 63, gy: 85 }; // abri bus (pieds des voyageurs à l'abri : y 84 à 91)
const KSIGN = 17; // hauteur de l'enseigne lumineuse sur le toit de la cabine
// petite voiture garée, vue de face (ou de l'arrière), à l'échelle des personnages
function carFront(c, x, gy, col, rear) {
  c.fillStyle = 'rgba(8,12,16,.3)'; ell(c, x + 0.5, gy + 0.4, 8.5, 1.6); c.fill();
  c.fillStyle = '#16191c'; c.fillRect(x - 7, gy - 2.6, 2.6, 2.8); c.fillRect(x + 4.4, gy - 2.6, 2.6, 2.8); // pneus
  rr(c, x - 7.6, gy - 7.6, 15.2, 5.6, 1.6); c.fillStyle = lgrad(c, x - 7, 0, x + 7, 0, shade(col, 0.18), shade(col, -0.18)); c.fill(); // caisse
  poly(c, [x - 5.6, gy - 7.4, x + 5.6, gy - 7.4, x + 4.2, gy - 11.6, x - 4.2, gy - 11.6]); c.fillStyle = shade(col, -0.05); c.fill(); // pavillon
  poly(c, [x - 5, gy - 7.6, x + 5, gy - 7.6, x + 3.8, gy - 11, x - 3.8, gy - 11]); c.fillStyle = vgrad(c, gy - 11, gy - 7.6, ['#9cc0d4', '#3c5a6c']); c.fill(); // pare-brise
  c.fillStyle = 'rgba(255,255,255,.35)'; poly(c, [x - 3.2, gy - 10.8, x - 1.8, gy - 10.8, x - 3.4, gy - 7.8, x - 4.6, gy - 7.8]); c.fill();
  c.fillStyle = rear ? '#c8231b' : '#eef3f6'; c.fillRect(x - 6.6, gy - 6.4, 2.4, 1.2); c.fillRect(x + 4.2, gy - 6.4, 2.4, 1.2); // feux
  c.fillStyle = '#20262b'; c.fillRect(x - 2.6, gy - 4.4, 5.2, 1.4); // calandre / plaque
  c.fillStyle = '#f1f3f4'; c.fillRect(x - 2, gy - 4.1, 4, 0.8);
}
// trottoir, abri bus (verre, toit plat, caisson publicitaire), parking en épi et panneau « P », lampadaire
function shelterStatic(c, P, R, i) {
  const sx = SHEL.x, sw = SHEL.w, top = SHEL.top, gy = SHEL.gy;
  // trottoir pavé le long de la voie
  c.fillStyle = 'rgba(10,16,22,.16)'; c.fillRect(0, 71, RD0, 31);
  c.fillStyle = vgrad(c, 70, 100, ['#ddd3c3', '#c6baa8']); c.fillRect(0, 70, RD0 - 1.4, 30);
  texture(c, 0.18, () => c.rect(0, 70, RD0 - 1.4, 30), 0, 70, RD0, 30);
  c.strokeStyle = 'rgba(90,100,110,.28)'; c.lineWidth = 0.5; c.beginPath();
  for (let yy = 75; yy < 100; yy += 5) { c.moveTo(0, yy + 0.25); c.lineTo(RD0 - 1.5, yy + 0.25); }
  for (let xx = 4; xx < RD0 - 1; xx += 7) { c.moveTo(xx + 0.25, 70); c.lineTo(xx + 0.25, 100); }
  c.stroke();
  c.fillStyle = '#e6e9ea'; c.fillRect(0, 70, RD0 - 1.4, 1); c.fillStyle = '#8d959b'; c.fillRect(0, 99.4, RD0 - 1.4, 1.2); // bordures
  // parking : enrobé, places marquées, deux voitures
  c.fillStyle = vgrad(c, 100, RH, ['#5d5c60', '#4c4e55']); c.fillRect(0, 100.6, RD0 - 1.4, RH - 100.6);
  texture(c, 0.24, () => c.rect(0, 100.6, RD0 - 1.4, RH - 100.6), 0, 100, RD0, RH - 100);
  c.fillStyle = 'rgba(255,255,255,.75)'; for (const xx of [1, 19.5, 38]) c.fillRect(xx - 0.5, 104, 1, 21); c.fillRect(0, 124.4, RD0 - 1.4, 0.9);
  const cc = ['#c62f2f', '#e9ecef', '#2a4a7a', '#3b3f44', '#8c97a1', '#1f5d4a', '#c9a227'];
  const a = cc[(i * 3 + 1) % cc.length], b2 = cc[(i * 5 + 4) % cc.length];
  carFront(c, 10, 121, a, i % 2); if (i % 3 !== 1) carFront(c, 29, 121.5, b2, (i + 1) % 2);
  // panneau « P » (bleu) au coin du parking
  c.fillStyle = '#4a545c'; c.fillRect(2.4, 94, 0.9, 10); rr(c, 0.4, 89.2, 5, 5, 0.8); c.fillStyle = '#1f5fbf'; c.fill();
  c.fillStyle = '#ffffff'; c.font = '700 4.2px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', 2.9, 91.9);
  // abri : ombre, montants, vitrage, banc, caisson lumineux à gauche, toit plat
  c.fillStyle = 'rgba(10,16,22,.22)'; ell(c, sx + sw / 2 + 2, gy + 0.6, sw / 2 + 3, 2); c.fill();
  c.fillStyle = 'rgba(190,220,235,.32)'; c.fillRect(sx + 7, top + 4, sw - 8, gy - top - 6); // vitrage du fond
  c.fillStyle = 'rgba(255,255,255,.35)'; poly(c, [sx + 12, top + 4, sx + 16, top + 4, sx + 10, gy - 3, sx + 7, gy - 3]); c.fill();
  c.fillStyle = 'rgba(255,255,255,.18)'; poly(c, [sx + 22, top + 4, sx + 24, top + 4, sx + 19, gy - 3, sx + 17, gy - 3]); c.fill();
  c.fillStyle = '#5d676f'; c.fillRect(sx + 9, gy - 8.5, sw - 11, 1.4); c.fillRect(sx + 10, gy - 7.2, 0.8, 4.4); c.fillRect(sx + sw - 3, gy - 7.2, 0.8, 4.4); // banc
  // caisson publicitaire (affiche rétroéclairée)
  const pc = ['#1b6fa8', '#d9572b', '#2f8f5b', '#8a3f9a', '#c79a1b'][i % 5];
  c.fillStyle = '#39424a'; c.fillRect(sx, top + 3, 7.4, gy - top - 3);
  c.fillStyle = vgrad(c, top + 5, gy - 3, [shade(pc, 0.35), pc, shade(pc, -0.25)]); c.fillRect(sx + 1, top + 5, 5.4, gy - top - 9);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(sx + 1.8, top + 7, 3.8, 1); c.fillRect(sx + 1.8, top + 9, 2.6, 0.7);
  c.fillStyle = 'rgba(255,255,255,.5)'; circ(c, sx + 3.7, gy - 9, 1.6); c.fill();
  c.fillStyle = '#6b757d'; for (const xx of [sx + 7.4, sx + sw - 0.9]) c.fillRect(xx - 0.6, top + 3, 1.4, gy - top - 3); // montants
  rr(c, sx - 1.5, top, sw + 3, 3.6, 0.8); c.fillStyle = vgrad(c, top, top + 3.6, ['#7b858d', '#4c555c']); c.fill(); // toit
  c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(sx - 1, top + 0.4, sw + 2, 0.6);
  // potelet d'arrêt (pictogramme bus) au bord du trottoir
  c.fillStyle = '#4a545c'; c.fillRect(RD0 - 4.2, 74, 0.9, 13);
  rr(c, RD0 - 6.6, 70.6, 5.6, 4.4, 0.8); c.fillStyle = '#f2f4f5'; c.fill(); c.fillStyle = '#1f5fbf'; c.fillRect(RD0 - 6.1, 71.1, 4.6, 1.3);
  c.fillStyle = '#2a3238'; c.fillRect(RD0 - 5.6, 73, 3.6, 1.4);
  lampPost(c, RD0 - 2.5, 98);
}
// aire de l'hélisurface : enrobé, joints, filet de bord, ligne de guidage jaune depuis le passage piéton ; quai vers la cabine
function apronStatic(c, g, P, th, R, i) {
  const x0 = NOBUS ? Math.round(g.inf.x + 4) : RD1 + 4, x1 = g.inf.x + g.inf.w + 4, y0 = NOTERM ? 74 : 68, kx1 = g.bt.x + g.bt.w + 6, ky0 = g.bt.y + g.bt.h - 16;
  const shape = () => { c.beginPath(); c.moveTo(x0, y0 + 4); c.quadraticCurveTo(x0, y0, x0 + 4, y0); c.lineTo(x1 - 6, y0); c.quadraticCurveTo(x1 + 4, y0, x1 + 8, ky0 - 2); c.lineTo(kx1 - 4, ky0); c.quadraticCurveTo(kx1, ky0, kx1, ky0 + 4); c.lineTo(kx1, RH); c.lineTo(x0, RH); c.closePath(); };
  sv(c); c.translate(1.5, 2); shape(); c.fillStyle = 'rgba(10,16,22,.18)'; c.fill(); rs(c);
  const nth = th === 'north';
  shape(); c.fillStyle = vgrad(c, y0, RH, nth ? ['#a6a19a', '#857f78'] : ['#5f6068', '#45474f']); c.fill();
  texture(c, 0.14, shape, x0, y0, kx1 - x0, RH - y0);
  sv(c); shape(); c.clip();
  // dalles : joints sciés, légères variations de teinte d'une dalle à l'autre
  const sw = 26, sh = 15;
  for (let yy = y0; yy < RH; yy += sh) for (let xx = x0; xx < kx1; xx += sw) { const v = R(); c.fillStyle = v < 0.4 ? 'rgba(20,16,24,.07)' : v < 0.7 ? 'rgba(255,240,220,.05)' : 'rgba(0,0,0,0)'; c.fillRect(xx, yy, sw, sh); }
  c.strokeStyle = 'rgba(25,22,30,.3)'; c.lineWidth = 0.5; c.beginPath();
  for (let xx = x0 + sw; xx < kx1; xx += sw) { c.moveTo(xx + 0.25, y0); c.lineTo(xx + 0.25, RH); }
  for (let yy = y0 + sh; yy < RH; yy += sh) { c.moveTo(x0, yy + 0.25); c.lineTo(kx1, yy + 0.25); } c.stroke();
  c.strokeStyle = 'rgba(255,240,220,.08)'; c.beginPath(); for (let xx = x0 + sw; xx < kx1; xx += sw) { c.moveTo(xx + 0.9, y0); c.lineTo(xx + 0.9, RH); } c.stroke();
  tarmacDetail(c, x0, y0 + 4, kx1, RH, x0 * 7 + kx1 + g.inf.w, 1, g.inf);
  ell(c, g.px, g.py + 2, 44, 15); c.fillStyle = 'rgba(8,8,12,.16)'; c.fill(); // aire de poser noircie par les gaz d'échappement
  c.fillStyle = lgrad(c, x0, 0, kx1, 0, 'rgba(255,214,160,.1)', 'rgba(20,24,50,.08)'); c.fillRect(x0, y0, kx1 - x0, RH - y0);
  c.fillStyle = vgrad(c, y0, y0 + 10, [SHC + '.18)', SHC + '0)']); c.fillRect(x0, y0, kx1 - x0, 10); // occlusion sous la haie
  rs(c);
  shape(); c.strokeStyle = '#8f8a82'; c.lineWidth = 2.4; c.stroke(); shape(); c.strokeStyle = '#efe9de'; c.lineWidth = 1; c.stroke(); // bordure granit
  // haie basse en bord d'aire : buis taillé, touffes de lavande (Riviera) ou graminées selon la base
  { const hy = y0 + 0.5, lav = th === 'sea' || th === 'mount' || th === 'south', fl = th === 'city' ? '#e7a7b8' : th === 'peak' ? '#e9b949' : '#9a86c6';
    if (!nth) for (let xx = x0 + 6; xx < x1 - 4; xx += 5.5) { const hh = 3 + R() * 2.2, cl = mix(PINEG, SAGE, 0.3 + R() * 0.4);
      ell(c, xx + 1.2, hy + 0.8, 3.6, 1.2); c.fillStyle = SHC + '.22)'; c.fill();
      ell(c, xx, hy - hh * 0.5, 3.2, hh * 0.7); c.fillStyle = cl; c.fill(); ell(c, xx - 1, hy - hh * 0.75, 1.8, hh * 0.35); c.fillStyle = 'rgba(255,214,150,.35)'; c.fill();
      if (lav && R() < 0.55) { c.fillStyle = fl; for (let q = 0; q < 3; q++) c.fillRect(xx - 1.6 + q * 1.4, hy - hh - 1.6 - R() * 1.6, 0.8, 2.2); } } }
  // ligne de guidage jaune : du passage piéton au centre de l'aire
  c.lineCap = 'butt'; c.beginPath(); c.moveTo(x0 + 2, 90); c.quadraticCurveTo(g.px - 30, 90, g.px - 24, 82); c.strokeStyle = 'rgba(10,10,14,.55)'; c.lineWidth = 2.6; c.stroke();
  c.beginPath(); c.moveTo(x0 + 2, 90); c.quadraticCurveTo(g.px - 30, 90, g.px - 24, 82); c.strokeStyle = '#f2bf3a'; c.lineWidth = 1.3; c.stroke();
  if (NOTERM && i != null) { // cheminement piéton de la passerelle vers l'aire : rives blanches, zébras, numéro de porte au pochoir
    c.strokeStyle = 'rgba(251,250,244,.85)'; c.lineWidth = 1.1; c.beginPath();
    c.moveTo(x0 + 2, 86); c.lineTo(g.px - 14, 86); c.moveTo(x0 + 2, 94.5); c.lineTo(g.px - 14, 94.5); c.stroke();
    c.fillStyle = 'rgba(251,250,244,.75)';
    for (let zx = x0 + 6; zx < x0 + 26; zx += 5) poly(c, [zx, 94, zx + 2.6, 94, zx + 4.6, 87, zx + 2, 87]), c.fill();
    sv(c); c.translate(x0 + 13, 103); c.scale(1, 0.62);
    c.fillStyle = 'rgba(20,28,38,.78)'; circ(c, 0, 0, 7); c.fill(); c.strokeStyle = '#f2bf3a'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#ffffff'; c.font = '800 8px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P' + (i + 1), 0, 0.4); rs(c); }
  // socle béton + aire de poser
  ell(c, g.px + 9, g.py + 7, 34, 9); c.fillStyle = SHC + '.24)'; c.fill();
  ell(c, g.px, g.py + 3, 30, 9.5); c.fillStyle = '#8a7f74'; c.fill();
  ell(c, g.px, g.py + 1.5, 30, 9.5); c.fillStyle = lgrad(c, g.px - 30, g.py - 8, g.px + 30, g.py + 11, '#f1e8d8', '#c6b9a6'); c.fill();
  helipad(c, g.px, g.py, 24, 0);
}
// nom de la ligne tracé au doigt dans le sol (sable de la plage, neige, terre ou poussière selon la base) :
// lettres creusées, sillon humide plus foncé, bord relevé clair en bas, petites irrégularités de main
const PN_IN = 5; // retrait : le tracé commence après la bordure granit de l'aire
function paintName(c, inf, name, R, P, th) {
  const s = String(name || '').toUpperCase(), w = inf.w - PN_IN - 1, h = inf.h;
  // matière du sol selon la base : sable partout où il y en a, sinon l'équivalent « tracé au doigt »
  const MAT = {
    sea:   ['#f6dcaa', '#e3bd7e', 'rgba(146,98,48,.88)', 'rgba(255,248,226,.9)', 'rgba(120,80,38,.5)'],
    carib: ['#f8e8bc', '#e8cc8e', 'rgba(150,104,52,.88)', 'rgba(255,250,230,.9)', 'rgba(124,84,40,.5)'],
    aus:   ['#f0d4a0', '#d8a86a', 'rgba(140,82,38,.9)',  'rgba(255,244,218,.9)', 'rgba(116,64,30,.5)'],
    city:  ['#f4d592', '#dfae5e', 'rgba(148,96,40,.9)',  'rgba(255,246,220,.9)', 'rgba(120,74,30,.5)'],
    canyon:['#eec898', '#d69e62', 'rgba(138,78,36,.9)',  'rgba(255,242,214,.9)', 'rgba(112,60,28,.5)'],
    safari:['#ecd9a8', '#d3b06e', 'rgba(142,100,46,.9)', 'rgba(255,248,226,.9)', 'rgba(116,80,36,.5)'],
    ice:   ['#565b5a', '#3c4140', 'rgba(18,22,22,.92)',  'rgba(214,224,226,.75)','rgba(10,14,14,.55)'],
    peak:  ['#f6f9fc', '#dbe7f2', 'rgba(104,132,168,.9)','rgba(255,255,255,.95)','rgba(96,124,160,.45)'],
    mount: ['#eef3f6', '#d4e2ea', 'rgba(102,130,158,.9)','rgba(255,255,255,.95)','rgba(94,120,148,.45)'],
    japan: ['#e8dcc0', '#cbb488', 'rgba(126,96,58,.9)', 'rgba(255,250,236,.9)', 'rgba(104,76,44,.5)'],
    south: ['#e2cf9e', '#c2a468', 'rgba(128,94,44,.9)',  'rgba(255,246,222,.9)', 'rgba(104,72,34,.5)'],
    north: ['#d8dcdf', '#b4bcc0', 'rgba(84,96,104,.92)', 'rgba(255,255,255,.85)','rgba(70,82,90,.5)']
  };
  const M = MAT[th] || MAT.sea;
  // plaque de sol irrégulière (bord ondulé, comme une zone de sable lissée à la main) par-dessus l'enrobé
  const px = inf.x - 3, py = inf.y - 4, pw = inf.w + 9, ph = h + 9;
  const blob = () => { c.beginPath();
    const pts = [];
    for (let k = 0; k <= 8; k++) pts.push([px + pw * k / 8, py + (R() - 0.5) * 2.4]);
    for (let k = 1; k <= 3; k++) pts.push([px + pw + (R() - 0.5) * 2.4, py + ph * k / 3]);
    for (let k = 7; k >= 0; k--) pts.push([px + pw * k / 8, py + ph + (R() - 0.5) * 2.4]);
    for (let k = 2; k >= 1; k--) pts.push([px + (R() - 0.5) * 2.4, py + ph * k / 3]);
    c.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k <= pts.length; k++) { const a = pts[k - 1], b = pts[k % pts.length];
      c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.closePath(); };
  blob(); c.fillStyle = vgrad(c, py, py + ph, [M[0], M[1]]); c.fill();
  sv(c); blob(); c.clip();
  // grain du sable / de la neige : mouchetis clairs et foncés, rides douces
  for (let k = 0; k < 80; k++) { c.fillStyle = R() < 0.55 ? 'rgba(255,252,240,.35)' : M[4];
    c.globalAlpha = 0.25 + R() * 0.5; c.fillRect(px + R() * pw, py + R() * ph, 0.7 + R() * 1.1, 0.6); }
  c.globalAlpha = 1; c.lineWidth = 0.8;
  for (let k = 0; k < 6; k++) { const yy = py + 3 + R() * (ph - 6), xx = px + R() * pw * 0.7, L = 12 + R() * 22;
    c.strokeStyle = M[4]; c.globalAlpha = 0.35; c.beginPath(); c.moveTo(xx, yy);
    c.quadraticCurveTo(xx + L / 2, yy - 1.6, xx + L, yy); c.stroke();
    c.strokeStyle = M[3]; c.beginPath(); c.moveTo(xx, yy - 0.9);
    c.quadraticCurveTo(xx + L / 2, yy - 2.5, xx + L, yy - 0.9); c.stroke(); }
  c.globalAlpha = 1; rs(c);
  // lettres : calque séparé pour creuser le sillon et l'éroder légèrement
  const o = mk(w + 6, h + 6), q = o.c; q.translate(3, 3);
  const HAND = '"Comic Sans MS", "Segoe Print", "Bradley Hand", cursive, ' + FONT;
  const fit = (f, sp) => { q.font = '700 ' + f + 'px ' + HAND; spc(q, sp + 'px'); return q.measureText(s).width; };
  let lines = [s], f = 11, sp = 0.6, sx = 1;
  for (const [ff, ss] of [[11, 0.6], [10.5, 0.4], [10, 0.3], [9.5, 0.2], [9, 0.1]]) { f = ff; sp = ss; const m = fit(f, sp); sx = Math.min(1, (w - 1) / m); if (sx >= 0.72) break; }
  if (sx < 0.72) {
    const ws = s.split(' '); let best = null; fit(9, 0.4);
    for (let k = 1; k < ws.length; k++) { const a = ws.slice(0, k).join(' '), b = ws.slice(k).join(' '), m = Math.max(q.measureText(a).width, q.measureText(b).width); if (!best || m < best.m) best = { a, b, m }; }
    if (best) { lines = [best.a, best.b]; f = 9; sp = 0.4; sx = Math.min(1, (w - 1) / best.m); }
  }
  q.font = '700 ' + f + 'px ' + HAND; spc(q, sp + 'px'); q.textAlign = 'left'; q.textBaseline = 'middle';
  q.lineJoin = 'round'; q.lineCap = 'round';
  const lh = f + 1.2, y0 = h / 2 - (lines.length - 1) * lh / 2;
  // chaque lettre posée à la main : micro-rotation et hauteur irrégulières, déterministes par ligne
  const drawLine = (txt, yy, dx, dy, style, lw, jit) => {
    let xx = dx, n = 0; q.fillStyle = style; q.strokeStyle = style; q.lineWidth = lw;
    for (const ch of txt) { const cw = q.measureText(ch).width + sp, j = jit[n++];
      if (ch !== ' ') { sv(q); q.translate((xx + cw / 2) * sx, yy + dy + j[0]);
        q.rotate(j[1]); q.scale(sx, j[2]);
        q.strokeText(ch, -cw / 2, 0); q.fillText(ch, -cw / 2, 0); rs(q); }
      xx += cw; } };
  for (let k = 0; k < lines.length; k++) {
    const jit = [...lines[k]].map(() => [(R() - 0.5) * 1.1, (R() - 0.5) * 0.055, 1 + (R() - 0.5) * 0.05]);
    drawLine(lines[k], y0 + k * lh, 0.8, 1.4, M[3], 1.9, jit);   // bord relevé clair, en bas du sillon
    drawLine(lines[k], y0 + k * lh, 0, 0, M[2], 2.1, jit);       // sillon creusé, sable humide foncé (-51 : contraste renforcé)
    drawLine(lines[k], y0 + k * lh, -0.35, -0.55, M[4], 0.8, jit); // ombre du bord haut du sillon
  }
  // érosion : grains qui retombent dans le tracé + petits tas de sable rejeté
  q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000';
  for (let k = 0; k < 30; k++) { q.globalAlpha = 0.12 + R() * 0.28; q.fillRect(R() * w, R() * h, 0.5 + R(), 0.4 + R() * 0.6); }
  q.globalAlpha = 1; q.globalCompositeOperation = 'source-over';
  c.drawImage(o.cv, inf.x - 3 + PN_IN, inf.y - 3, o.w, o.h);
  // grains rejetés autour des lettres et trace de doigt qui s'éloigne à la fin du mot
  for (let k = 0; k < 46; k++) { c.fillStyle = R() < 0.6 ? M[3] : M[4]; c.globalAlpha = 0.35 + R() * 0.45;
    ell(c, inf.x + PN_IN + R() * w, inf.y + 2 + R() * (h - 2), 0.6 + R() * 0.9, 0.45); c.fill(); }
  c.globalAlpha = 0.5; c.strokeStyle = M[2]; c.lineWidth = 1.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(inf.x + PN_IN + w - 2, inf.y + h - 3);
  c.quadraticCurveTo(inf.x + inf.w + 3, inf.y + h + 1, inf.x + inf.w + 7, inf.y + h - 2); c.stroke();
  c.globalAlpha = 1;
}
// cabine d'exploitation (préfabriqué : bardage nervuré, toit plat débordant, porte, guichet) ; l'enseigne du toit est dessinée à part
function kioskBody(c, x, y, w, h, tone, th) {
  const ry = y + KSIGN, wy = ry + 3.6, gy = y + h;
  const wood = th === 'mount' || th === 'peak';
  longShadow(c, x, gy + 0.6, w, gy - ry, 0.3, 0.75); aoFoot(c, x - 2, gy + 0.4, w + 4, 0.4);
  // supports de l'enseigne
  c.fillStyle = '#3c454c'; for (const bx of [x + 9, x + w - 10]) c.fillRect(bx, ry - 1.5, 1.6, 2.5);
  // murs
  rr(c, x, wy, w, gy - wy, 1); c.fillStyle = wood ? lgrad(c, x, 0, x + w, 0, '#a8754a', '#6a4428') : lgrad(c, x, 0, x + w, 0, '#fbf4e8', '#d6c8b2'); c.fill();
  texture(c, 0.14, () => rr(c, x, wy, w, gy - wy, 1), x, wy, w, gy - wy);
  c.fillStyle = wood ? 'rgba(40,22,10,.35)' : 'rgba(120,96,70,.12)';
  if (wood) for (let yy = wy + 3; yy < gy - 2; yy += 3.2) c.fillRect(x, yy, w, 0.6); else for (let xx = x + 3; xx < x + w - 1; xx += 3) c.fillRect(xx, wy + 1, 0.7, gy - wy - 2);
  c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x + w - 6, wy, 6, gy - wy);
  c.fillStyle = '#9b8f80'; c.fillRect(x - 0.5, gy - 2.4, w + 1, 2.4); // socle
  // porte (à hauteur d'homme) et guichet vitré avec tablette
  const dx = x + 5, dh = 16;
  c.fillStyle = '#4b565f'; c.fillRect(dx - 0.6, gy - dh - 2.6, 10.4, dh + 0.4);
  c.fillStyle = vgrad(c, gy - dh - 2, gy - 2.4, ['#7f9aab', '#3c5566']); c.fillRect(dx + 0.4, gy - dh - 1.6, 8.4, 6.4);
  c.fillStyle = '#6a7680'; c.fillRect(dx + 0.4, gy - dh + 5.2, 8.4, dh - 8.2);
  c.fillStyle = '#e3e7ea'; c.fillRect(dx + 6.8, gy - 10.5, 1.2, 2.2);
  const gx = x + 20, gw = w - 25, gt = wy + 2.4, gh = 6.4; // guichet (la plaque émaillée du niveau se visse dessous)
  c.fillStyle = '#8f9aa3'; c.fillRect(gx - 1, gt - 1, gw + 2, gh + 2);
  c.fillStyle = vgrad(c, gt, gt + gh, ['#f1d2a8', '#8fa9b8', '#2c4152']); c.fillRect(gx, gt, gw, gh);
  c.fillStyle = 'rgba(255,240,215,.4)'; poly(c, [gx + 4, gt, gx + 8, gt, gx + 3, gt + gh, gx - 1 + 1, gt + gh]); c.fill();
  c.fillStyle = '#c9d0d5'; c.fillRect(gx - 1.6, gt + gh + 0.6, gw + 3.2, 1.4); // tablette
  // toit plat débordant, liseré couleur de la base
  rr(c, x - 2.5, ry, w + 5, 4.2, 1); c.fillStyle = vgrad(c, ry, ry + 4.2, wood ? ['#4a3324', '#2b1d14'] : ['#36405a', INK]); c.fill();
  c.fillStyle = 'rgba(255,226,180,.4)'; c.fillRect(x - 2, ry + 0.4, w + 4, 0.7);
  c.fillStyle = tone; c.fillRect(x - 2.5, ry + 3, w + 5, 1.2);
  c.fillStyle = vgrad(c, ry + 4.2, ry + 9, [SHC + '.3)', SHC + '0)']); c.fillRect(x, ry + 4.2, w, 5); // ombre de l'avancée de toit
  sunWash(c, x - 3, ry, w + 6, gy - ry, 0.2);
  // antenne radio sur le côté (gyrophare dessiné à part)
  c.fillStyle = '#4a545c'; c.fillRect(x + w - 1.6, ry - 11, 0.9, 11.5); c.fillRect(x + w - 3.2, ry - 9.5, 4.2, 0.6);
}
// potelet de l'étiquette de visite (borne de piste jaune et noire, crochet)
function mxPost(c, cx, top, gy) {
  c.fillStyle = 'rgba(10,16,22,.25)'; ell(c, cx + 1.5, gy + 0.4, 4.5, 1.3); c.fill();
  c.fillStyle = lgrad(c, cx - 1.6, 0, cx + 1.6, 0, '#e6b400', '#a37f00'); c.fillRect(cx - 1.6, top, 3.2, gy - top);
  c.fillStyle = '#1d2024'; for (let yy = top + 3; yy < gy - 2; yy += 6) c.fillRect(cx - 1.6, yy, 3.2, 2.6);
  c.fillStyle = '#5d666d'; rr(c, cx - 2.2, top - 1.6, 4.4, 2, 0.8); c.fill();
  c.strokeStyle = '#c3c9cf'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx + 1.6, top + 1.6); c.lineTo(cx + 4, top + 1.6); c.lineTo(cx + 4, top + 3); c.stroke();
}
// personnages des chefs (en pied) : uniforme selon le poste ; variante « à la radio » pendant le boost
const CHEFFIG = new Map();
function chefFig(kind, idx, talk) {
  const key = kind + idx; let P = CHEFFIG.get(key); if (P) return P;
  const B = kind === 'r' ? CHIEFS.r[idx % CHIEFS.r.length] : CHIEFS[kind];
  P = { id: 'chef' + key, f: B.f, sk: B.sk, hr: B.hr, hs: B.hs === 'bald' ? 'buzz' : B.hs, beard: B.beard, gl: B.gl === 'spec' ? 'spec' : undefined, shoe: '#0f0f10' };
  if (kind === 'r') Object.assign(P, { top: 'pilot', tc: B.tc || '#f4f6f8', tie: B.tie || '#1b2230', bs: 'tr', bot: '#1d2636', neck: '#2c3136' });
  else if (kind === 's') Object.assign(P, { top: 'polo', tc: '#1f2b3a', vest: 'o', ear: '#d8262b', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a' });
  else Object.assign(P, { top: 'blazer', tc: '#22324f', bot: '#22324f', scarf: B.scarf, shoe: '#1a1a1a' });
  P.hold = idx % 3 === 1 ? 'hips' : 0; // (boost : même tenue, animation plus vive et gyrophare de la cabine)
  CHEFFIG.set(key, P); return P;
}
function chefState(G, S, b, kind, idx, key, hired, now, clock) {
  const C = G.CFG;
  if (!hired) { const cost = G.mgrCost(kind, b, kind === 'r' ? idx : 0, S); return { st: cost <= b.cash ? 'buy' : 'no', cost }; }
  const bo = b.bo[key] || 0, cd = b.cd[key] || 0, start = cd - C.boostCd * 1000;
  if (bo > now) { const len = bo > start && cd > now ? bo - start : C.boostDur * (G.boostLen ? G.boostLen(S) : 1) * 1000; return { st: 'on', frac: clamp((bo - now) / len, 0, 1), left: bo - now }; }
  if (cd > now) return { st: 'cd', left: cd - now };
  return { st: 'rdy' };
}
// chef en pied (passe du décor : assombri la nuit comme les autres personnages)
function chefDraw(c, m, kind, idx, hired, on, clock, dir) {
  if (!hired) return;
  const P = chefFig(kind, idx, on), t = (clock / (on ? 1.8 : 4.2) + idx * 0.23) % 1;
  drawFig(c, P, 'idle', t, 8, m.cx, m.cy + 9, PH * 1.15, dir || -1);
}
// indicateurs du chef (passe d'interface) : poste vacant = marquage au sol + petite plaque de prix ; boost prêt = pastille ⚡ ;
// boost actif = minuterie ambre ; recharge = minuterie grise discrète
function chip(c, x, y, str, font, bg, fg, h) {
  c.font = font; const w = Math.ceil(c.measureText(str).width) + 9, hh = h || 13;
  rr(c, x - w / 2, y - hh / 2, w, hh, hh / 2); c.fillStyle = bg; c.fill();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, x, y + 0.5);
  return w;
}
function chefUI(c, m, kind, idx, hired, G, S, b, key, clock, k, now) {
  const cx = m.cx, cy = m.cy, st = chefState(G, S, b, kind, idx, key, hired, now, clock);
  const tq = since(mgrT[k]), th = since(hireT[k]);
  if (!hired) {
    const can = st.st === 'buy', fy = cy + 9;
    // emplacement vacant : empreinte peinte au sol (pointillés), silhouette fantôme
    sv(c); c.translate(cx, fy); c.scale(1, 0.32); circ(c, 0, 0, 9.5); rs(c);
    c.setLineDash([2, 2]); c.strokeStyle = can ? 'rgba(255,140,70,.95)' : 'rgba(242,194,48,.8)'; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
    const P = chefFig(kind, idx, false), o = figSpr(P, 'idle', 0, 8, PH * 1.15);
    c.globalAlpha = 0.22; sv(c); c.translate(cx, fy); c.scale(-1, 1); c.drawImage(o.cv, -o.ox, -o.oy, o.w, o.h); rs(c); c.globalAlpha = 1;
    // plaque « Chef » sur un petit pied
    let s = 1; if (tq < 0.3) s = 1 - 0.08 * Math.sin(Math.min(1, tq / 0.3) * PI);
    const py = cy - 3;
    c.fillStyle = '#4a545c'; c.fillRect(cx - 0.5, py + 8, 1, fy - py - 8);
    sv(c); if (s !== 1) { c.translate(cx, py); c.scale(s, s); c.translate(-cx, -py); }
    // plaque émaillée tenue dans le cadre du chef (≥ 6 px de la cabine et de l'étiquette de visite) : la police se réduit, jamais écrasée
    const w = m.r * 2, h = 19; let ps = eur(st.cost), pf = 0;
    for (const fs of [9, 8.4, 7.8, 7.2, 6.6]) { c.font = '700 ' + fs + 'px ' + FONT; if (c.measureText(ps).width <= w - 4) { pf = fs; break; } }
    if (!pf) { ps = fmt(st.cost).replace(/[\s\u202f]/g, '') + '\u20ac'; pf = 6.6; for (const fs of [8, 7.4, 6.8, 6.2]) { c.font = '700 ' + fs + 'px ' + FONT; if (c.measureText(ps).width <= w - 3) { pf = fs; break; } } }
    if (can && HALO && haloFor('mgr', { i: idx })) glow(c, cx, py, 12, 7, '228,88,11', 0.1 + 0.07 * Math.sin(clock * 5 + idx));
    rr(c, cx - w / 2, py - h / 2, w, h, 3); c.fillStyle = can ? 'rgba(214,92,26,.62)' : 'rgba(22,28,34,.44)'; c.fill();
    if (!can) { c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1; rr(c, cx - w / 2 + 0.5, py - h / 2 + 0.5, w - 1, h - 1, 2.5); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '600 6.4px ' + FONT; spc(c, '0.8px'); c.fillStyle = can ? 'rgba(255,255,255,.85)' : 'rgba(242,194,48,.85)'; c.fillText('CHEF', cx + 0.4, py - 4.2); spc(c, '0px');
    c.font = '700 ' + pf + 'px ' + FONT; c.fillStyle = can ? '#ffffff' : 'rgba(255,255,255,.7)'; c.fillText(ps, cx, py + 3.6);
    rs(c);
    return;
  }
  if (th < 0.8) { const u = th / 0.8; circ(c, cx, cy, 8 + u * 16); c.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - u)) + ')'; c.lineWidth = 1.5; c.stroke(); }
  const hy = cy - 15; // au-dessus de la tête
  if (st.st === 'rdy') { // boost disponible : bâton lumineux de placeur ambre qui clignote dans la main du chef (pas de pastille)
    const pu = 0.5 + 0.5 * Math.sin(clock * 4.5 + idx), pr = tq < 0.3 ? 1 - 0.3 * Math.sin(Math.min(1, tq / 0.3) * PI) : 1;
    const hx = cx - 4.2, hy2 = cy + 2, tx = cx - 7.6, ty2 = cy - 3.4;
    glowAt(c, '#ffb547', tx + 1, ty2 + 1, 5 + 2 * pu, (0.25 + 0.35 * pu) * pr);
    c.lineCap = 'round'; c.strokeStyle = '#3a2a16'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(hx, hy2); c.lineTo(hx - 1, hy2 - 2); c.stroke();
    c.strokeStyle = pu > 0.5 ? '#ffd27a' : '#ff9f2e'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(hx - 1, hy2 - 2); c.lineTo(tx, ty2); c.stroke();
    c.strokeStyle = 'rgba(255,250,230,.8)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(hx - 1.3, hy2 - 2.5); c.lineTo(tx + 0.3, ty2 + 0.5); c.stroke();
  } else if (st.st === 'on') {
    const str = mmss(st.left); fitF(c, str, '700', 8, 6, 19); const w = Math.min(m.r * 2, c.measureText(str).width + 11); // tient dans le cadre du chef
    c.fillStyle = 'rgba(12,16,20,.66)'; rr(c, cx - w / 2, hy - 6, w, 12, 6); c.fill();
    c.fillStyle = SIGN_Y; bolt(c, cx - w / 2 + 4.6, hy, 0.7); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, cx + 3, hy + 0.5);
    c.fillStyle = 'rgba(244,196,48,.85)'; c.fillRect(cx - w / 2 + 4, hy + 5, Math.max(1, (w - 8) * st.frac), 1.2);
  } else if (st.st === 'cd') {
    const str = mmss(st.left); fitF(c, str, '600', 8, 6, 19); const w = Math.min(m.r * 2, c.measureText(str).width + 10);
    c.fillStyle = 'rgba(12,16,20,.42)'; rr(c, cx - w / 2, hy - 5.5, w, 11, 5.5); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.8; circ(c, cx - w / 2 + 5, hy, 2.4); c.stroke(); c.beginPath(); c.moveTo(cx - w / 2 + 5, hy - 1.4); c.lineTo(cx - w / 2 + 5, hy); c.lineTo(cx - w / 2 + 6, hy + 0.6); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.72)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, cx + 2.5, hy + 0.5);
  }
}
// enseigne lumineuse de la cabine = bouton d'amélioration (orange rétroéclairé seulement si l'achat est possible)
const signCache = new Map();
function signFace(w, bi, press) {
  const cs = bi.maxed ? 'MAX' : eur(bi.cost), q0 = bi.isMax ? 'Max +' + fmt(bi.n) : bi.n > 1 ? '+' + fmt(bi.n) : '';
  const nt = NK > 0.5 ? 1 : 0; // -51 : plaques moins agressives la nuit
  const key = w + '|' + (bi.afford ? 1 : 0) + (bi.maxed ? 1 : 0) + (bi.cross ? 1 : 0) + press + '|' + q0 + '|' + cs + '|' + Math.floor(bi.prog * 8) + '|' + nt;
  let o = signCache.get(key); if (o) return o;
  if (signCache.size > 240) signCache.clear();
  const h = KSIGN - 2, p = 3; o = mk(w + p * 2, h + p * 2); const c = o.c; c.translate(p, p);
  const on = bi.afford, py = press ? 0.8 : 0;
  // caisson : cadre alu fin, face diffusante
  rr(c, 0, 0, w, h, 1.6); c.fillStyle = '#58626a'; c.fill();
  rr(c, 1, 1 + py, w - 2, h - 2 - py, 1); c.fillStyle = on ? vgrad(c, 1, h - 1, nt ? ['#c2692f', '#a34c13', '#7e3a0e'] : ['#ef7d3c', '#d95a10', '#b3470a']) : vgrad(c, 1, h - 1, ['#2a3239', '#1a2026']); c.fill();
  if (on) { c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(1.5, 1.5 + py, w - 3, (h - 3) * 0.4); }
  c.textBaseline = 'middle'; const my = h / 2 + 0.6 + py;
  if (bi.maxed) { c.textAlign = 'center'; c.font = '700 9px ' + FONT; spc(c, '1px'); c.fillStyle = 'rgba(244,196,48,.85)'; c.fillText('MAX', w / 2 + 0.5, my); spc(c, '0px'); }
  else {
    let x0 = 4, tw = w - 8;
    if (q0) { c.font = '700 7px ' + FONT; const qw = c.measureText(q0).width + 5; rr(c, 3, my - 4.6, qw, 9.2, 2); c.fillStyle = on ? 'rgba(255,246,235,.85)' : 'rgba(255,255,255,.14)'; c.fill();
      c.fillStyle = on ? ACC : 'rgba(255,255,255,.8)'; c.textAlign = 'left'; c.fillText(q0, 5.5, my + 0.2); x0 = 3 + qw + 2; tw = w - x0 - 3; }
    for (const fs of [10.5, 9.5, 8.8, 8, 7.4, 6.8]) { c.font = '700 ' + fs + 'px ' + FONT; if (c.measureText(cs).width <= tw) break; }
    c.textAlign = 'center'; c.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,.66)'; c.fillText(cs, x0 + tw / 2, my);
  }
  // progression vers le prochain palier : fil lumineux sous la face
  const lit = bi.maxed ? 1 : bi.prog;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(1.5, h - 1, w - 3, 1);
  c.fillStyle = on ? '#ffd9b8' : 'rgba(244,196,48,.75)'; c.fillRect(1.5, h - 1, Math.max(0, (w - 3) * lit), 1);
  o.p = p; signCache.set(key, o); return o;
}
// réduit la police (pas d'écrasement par maxWidth) : renvoie la taille retenue
function fitF(c, str, wt, f0, fmin, maxW) { let f = f0; c.font = wt + ' ' + f + 'px ' + FONT; while (f > fmin && c.measureText(str).width > maxW) { f -= 0.4; c.font = wt + ' ' + f + 'px ' + FONT; } return f; }
// niveau sur la façade de la cabine : plaque émaillée crème rivetée (lisible sur bois comme sur bardage) ;
// le chiffre roule comme un compteur mécanique à chaque achat (tambour vertical, 160 ms)
const lvPrev = new Array(12).fill(''), lvCur = new Array(12).fill(''), lvAt = new Float32Array(12).fill(NEVER);
const lvSpr = new Map();
function kioskLevel(c, bt, L, maxed, tiersN, k) {
  const px = bt.x + 18.5, pw = bt.w - 21.5, ph = 7.6, py = bt.y + KSIGN + 3.6 + 11.2;
  const s = maxed ? 'MAX' : fmt(L);
  if (k != null && lvCur[k] !== s) { if (lvCur[k] !== '') { lvPrev[k] = lvCur[k]; lvAt[k] = nowClock; } lvCur[k] = s; }
  const u = since(lvAt[k == null ? 0 : k]) / 0.16, anim = k != null && u < 1 && !REDUCED;
  const key = pw + '|' + (anim ? '' : s) + '|' + tiersN;
  let o = lvSpr.get(key);
  if (!o) { // plaque en cache (dessinée une fois par valeur)
    if (lvSpr.size > 200) lvSpr.clear();
    o = mk(pw + 2, ph + 2); const q = o.c; lvPlate(q, 0, 0, pw, ph, anim ? '' : s, tiersN); lvSpr.set(key, o);
  }
  c.drawImage(o.cv, px, py, o.w, o.h);
  if (anim) { // tambour : l'ancien chiffre monte, le nouveau arrive par le bas
    const tN = tiersN > 99 ? '99+' : String(tiersN); c.font = '800 4.8px ' + FONT;
    const tS = tiersN > 0 ? 6.4 + c.measureText(tN).width : 0; c.font = '700 4.6px ' + FONT; spc(c, '0.3px'); const lw = c.measureText('NIV').width + 1.4; spc(c, '0px');
    const iw = pw - 5 - tS, tx = px + 2.8 + lw, my = py + ph / 2 + 0.4, e = 1 - (1 - u) * (1 - u), d = ph * 0.95;
    sv(c); c.beginPath(); c.rect(px + 1, py + 0.8, pw - 2, ph - 1.6); c.clip(); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#1d2733';
    c.font = '800 ' + fitF(c, lvPrev[k], '800', 6.8, 4.6, iw - lw - 1) + 'px ' + FONT; c.globalAlpha = 1 - e; c.fillText(lvPrev[k], tx, my - d * e);
    c.font = '800 ' + fitF(c, s, '800', 6.8, 4.6, iw - lw - 1) + 'px ' + FONT; c.globalAlpha = 1; c.fillText(s, tx, my + d * (1 - e));
    rs(c);
  }
}
function lvPlate(c, px, py, pw, ph, s, tiersN) {
  c.fillStyle = 'rgba(20,14,8,.35)'; rr(c, px + 0.4, py + 0.8, pw, ph, 1.6); c.fill();
  c.fillStyle = vgrad(c, py, py + ph, ['rgba(248,243,230,.88)', 'rgba(236,228,208,.82)']); rr(c, px, py, pw, ph, 1.6); c.fill();
  c.strokeStyle = 'rgba(70,58,40,.45)'; c.lineWidth = 0.5; rr(c, px + 0.25, py + 0.25, pw - 0.5, ph - 0.5, 1.4); c.stroke();
  c.fillStyle = '#b9ae98'; circ(c, px + 1.6, py + ph / 2, 0.55); c.fill(); circ(c, px + pw - 1.6, py + ph / 2, 0.55); c.fill();
  const tN = tiersN > 99 ? '99+' : String(tiersN); c.font = '800 4.8px ' + FONT;
  const tS = tiersN > 0 ? 6.4 + c.measureText(tN).width : 0, iw = pw - 5 - tS;
  c.textBaseline = 'middle'; c.textAlign = 'left';
  c.font = '700 4.6px ' + FONT; spc(c, '0.3px'); const lw = c.measureText('NIV').width + 1.4; c.fillStyle = 'rgba(90,72,48,.85)'; c.fillText('NIV', px + 2.8, py + ph / 2 + 0.3); spc(c, '0px');
  const my = py + ph / 2 + 0.4;
  if (s) { c.font = '800 ' + fitF(c, s, '800', 6.8, 4.6, iw - lw - 1) + 'px ' + FONT; c.fillStyle = '#1d2733'; c.fillText(s, px + 2.8 + lw, my); }
  if (tiersN > 0) { const sx = px + pw - tS - 1.2; star(c, sx + 2.6, my - 0.3, 2.6, 1.1, 0); c.fillStyle = '#b7861a'; c.fill(); c.font = '800 4.8px ' + FONT; c.fillStyle = '#5a4520'; c.fillText(tN, sx + 5.4, my + 0.2); }
}
function upBtn(c, bt, bi, clock, k, tiersN) {
  const x = bt.x, y = bt.y, w = bt.w;
  const tp = since(popT[k]), tq = since(pressT[k]), tt = since(tierT[k]), held = heldK === k;
  const press = held || tq < 0.12 ? 1 : 0;
  kioskLevel(c, bt, bi.L, bi.maxed, tiersN || 0, k);
  const f = signFace(w, bi, press), sy = y;
  if (bi.afford && !held && HALO && haloFor('line', { i: k })) glow(c, x + w / 2, sy + KSIGN / 2, Math.round(w / 2 - 6), 7, '255,120,40', 0.12 + 0.07 * Math.sin(clock * 3.2 + k * 0.7)); // -51 : pulsation réservée au meilleur achat
  if (NQ > 0) glow(c, x + w / 2, sy + KSIGN / 2, Math.round(w / 2 - 8), 10, bi.afford ? '255,140,60' : '190,210,230', (bi.afford ? 0.1 : 0.05) * NQ / 10);
  c.drawImage(f.cv, x - f.p, sy - f.p, f.w, f.h);
  if (tp < 0.25) { rr(c, x, sy, w, KSIGN - 2, 1.6); c.fillStyle = 'rgba(255,255,255,' + (0.35 * (1 - tp / 0.25)) + ')'; c.fill(); }
  if (tt < 0.8) { const a = 1 - tt / 0.8; rr(c, x - 2 - tt * 8, sy - 2 - tt * 8, w + 4 + tt * 16, KSIGN + 2 + tt * 16, 3 + tt * 8); c.strokeStyle = 'rgba(255,255,255,' + 0.8 * a + ')'; c.lineWidth = 1.5; c.stroke(); }
}
// v7.7 : bouton d'amélioration compact et translucide (62×34, plaque verre/ardoise) posé sur la cabine :
// prix + niveau lisibles, voyant vert quand abordable, décor visible au travers et autour.
function rowUpBtn(c, bt, bi, clock, k, tiersN) {
  const x = bt.x, y = bt.y, w = bt.w, h = bt.h;
  const tp = since(popT[k]), tq = since(pressT[k]), tt = since(tierT[k]), held = heldK === k;
  const press = held || tq < 0.12 ? 1.5 : 0, on = bi.afford;
  if (on && !held && HALO && haloFor('line', { i: k })) glow(c, x + w / 2, y + h / 2, Math.round(w / 2 - 4), 10, '255,120,40', 0.12 + 0.06 * Math.sin(clock * 3.2 + k * 0.7));
  sv(c); softShadow(c, 0.25, 2.5, 1.2); rr(c, x, y + press, w, h - press, 8);
  c.fillStyle = on ? vgrad(c, y, y + h, ['rgba(255,138,69,.8)', 'rgba(228,88,11,.74)', 'rgba(196,74,8,.7)']) : vgrad(c, y, y + h, ['rgba(58,69,79,.6)', 'rgba(35,43,51,.54)']); c.fill(); rs(c);
  rr(c, x + 0.5, y + 0.5 + press, w - 1, h - 1 - press, 7.5);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x + 4, y + 2.5 + press, w - 8, 7); // reflet de verre
  // voyant : vert allumé quand abordable, éteint sinon
  const vx = x + 8, vy = y + 10 + press;
  if (on) glowAt(c, '#57e389', vx, vy, 6, 0.55 + 0.3 * Math.sin(clock * 4 + k));
  circ(c, vx, vy, 3); c.fillStyle = on ? '#57e389' : 'rgba(255,255,255,.22)'; c.fill();
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 0.8; c.stroke();
  c.textBaseline = 'middle';
  // prix en gros (ou MAX), badge +n si achat multiple
  const cs = bi.maxed ? 'MAX' : eur(bi.cost), q0 = bi.maxed ? '' : bi.isMax ? 'Max +' + fmt(bi.n) : bi.n > 1 ? '+' + fmt(bi.n) : '';
  let tx = x + 14, tw = w - 18;
  if (q0) { c.font = '700 8px ' + FONT; const qw = c.measureText(q0).width + 6;
    rr(c, x + w - qw - 4, y + 4 + press, qw, 11, 3); c.fillStyle = on ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.16)'; c.fill();
    c.fillStyle = on ? ACC : 'rgba(255,255,255,.85)'; c.textAlign = 'center'; c.fillText(q0, x + w - qw / 2 - 4, y + 10 + press);
    tw = w - 18 - qw - 2; }
  fitF(c, cs, '800', 13.5, 8, tw);
  c.textAlign = 'left'; c.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,.92)';
  c.fillText(cs, tx, y + 11 + press);
  // niveau dessous, bien lisible
  const lv = bi.maxed ? 'Niveau max' : 'NIV ' + fmt(bi.L) + (tiersN > 0 ? '  ★' + (tiersN > 99 ? '99+' : tiersN) : '');
  fitF(c, lv, '700', 9.5, 7, w - 14);
  c.fillStyle = on ? 'rgba(255,255,255,.92)' : 'rgba(244,196,48,.9)';
  c.fillText(lv, x + 7, y + h - 9);
  // progression vers le prochain palier
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + 5, y + h - 4, w - 10, 2);
  c.fillStyle = on ? '#ffd9b8' : 'rgba(244,196,48,.8)';
  c.fillRect(x + 5, y + h - 4, Math.max(0, (w - 10) * (bi.maxed ? 1 : bi.prog)), 2);
  if (tp < 0.25) { rr(c, x, y, w, h, 8); c.fillStyle = 'rgba(255,255,255,' + (0.35 * (1 - tp / 0.25)) + ')'; c.fill(); }
  if (tt < 0.8) { const a = 1 - tt / 0.8; rr(c, x - 2 - tt * 8, y - 2 - tt * 8, w + 4 + tt * 16, h + 4 + tt * 16, 8 + tt * 8); c.strokeStyle = 'rgba(255,255,255,' + 0.8 * a + ')'; c.lineWidth = 1.5; c.stroke(); }
}
// gyrophare ambre sur le toit de la cabine (boost actif) et lumière du guichet la nuit
function kioskLights(c, bt, on, clock) {
  const bx = bt.x + bt.w - 1.2, by = bt.y + KSIGN - 12.2;
  if (on) { const f = 0.5 + 0.5 * Math.sin(clock * 9); glow(c, bx, by, 2, 7, '255,170,40', 0.35 + 0.5 * f); c.fillStyle = f > 0.5 ? '#ffd27a' : '#f29a12'; circ(c, bx, by, 1.6); c.fill(); }
  else { c.fillStyle = '#8a5a14'; circ(c, bx, by, 1.3); c.fill(); }
}
// afficheur « prochain bus » de l'abri : montant en attente sur la ligne (diodes ambre)
// afficheur « prochain bus » de l'abri : montant en attente sur la ligne (diodes ambre), en écriture courte (« 13Md »)
const bivCache = new Map();
function bivDisplay(c, y, n, dim) {
  const x = SHEL.x + 5.2, w = SHEL.w - 4.4, top = y + SHEL.top + 3.4, h = 10.4;
  c.fillStyle = '#4c555c'; c.fillRect(x + 3, top - 1, 0.8, 1.2); c.fillRect(x + w - 4, top - 1, 0.8, 1.2);
  rr(c, x, top, w, h, 1.2); c.fillStyle = '#0c0f12'; c.fill();
  c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x + 1, top + 1, w - 2, 1);
  lbAdd(x, top, w, h, 'afficheurAbri', 1);
  if (!dim && NQ > 0) glow(c, x + w / 2, top + h / 2, 9, 7, '255,180,60', 0.12 * NQ / 10);
  // chiffre court sans espace ni « € » ; la police se réduit (jamais d'écrasement) ; sinon jauge de remplissage
  let key = dim ? '-' : fmt(n).replace(/[\s\u202f]/g, '');
  let f = bivCache.get(key);
  if (f === undefined) {
    const k0 = key; f = 0;
    for (const cand of [k0, k0.replace(/^(\d+),\d+/, '$1')]) { // sinon sans décimale (« 57Bd »)
      for (const fs of [8, 7.4, 6.8, 6.2, 5.8]) { c.font = '700 ' + fs + 'px ' + FONT; if (c.measureText(cand).width <= w - 2.5) { f = fs; break; } }
      if (f) { f = cand === k0 ? f : -f; break; }
    }
    if (bivCache.size > 300) bivCache.clear(); bivCache.set(k0, f);
  }
  if (f < 0) { key = key.replace(/^(\d+),\d+/, '$1'); f = -f; }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (dim) { c.fillStyle = 'rgba(244,176,48,.35)'; c.fillRect(x + w / 2 - 4, top + h / 2 - 0.5, 8, 1.2); return; }
  if (f) { c.font = '700 ' + f + 'px ' + FONT; c.fillStyle = '#ffb22e'; c.fillText(key, x + w / 2, top + h / 2 + 0.6); }
  else { c.fillStyle = '#ffb22e'; for (let k = 0; k < 5; k++) c.fillRect(x + 2.5 + k * (w - 5) / 5, top + 3, (w - 5) / 5 - 1, h - 6); }
}

// ---------- v7.2 : flux des passagers vers l'accueil (sans minibus) ----------
// débarqués à l'aire, ils marchent jusqu'à l'allée, montent sur le tapis roulant (debout, valise à la main) et gagnent l'en-tête,
// puis la porte de l'accueil à pied. Coordonnées monde ; seuls les passagers visibles sont dessinés.
const RIDE = []; for (let k = 0; k < 64; k++) RIDE.push({ on: 0, x: 0, y: 0, c: 0, st: 0, t: 0 });
function rideAdd(x, y, ci) { for (let k = 0; k < RIDE.length; k++) { const r = RIDE[k]; if (!r.on) { r.on = 1; r.x = x; r.y = y; r.c = ci; r.st = 0; r.t = 0; return 1; } } return 0; }
let helpOff = 0, helpAt = -9;
function paxFlow(c, Lo, W, y0, y1, clock, dt) {
  const N = nbHead(Lo); if (!N.ok) { for (let k = 0; k < RIDE.length; k++) RIDE[k].on = 0; return; }
  const rows = Lo.rows; let yb = Lo.head; for (let q = 0; q < rows.length; q++) if (!rows[q].locked) yb = rows[q].y + RH;
  // stries du tapis qui défilent vers le haut
  const ya = Math.max(y0, N.yL - 3), ye = Math.min(y1, yb);
  if (ye > ya && !REDUCED) { const ph = (clock * VB) % 4; c.fillStyle = 'rgba(255,255,255,.1)'; for (let yy = Math.floor((ya + ph) / 4) * 4 - ph; yy < ye; yy += 4) if (yy >= ya) c.fillRect(N.b0 + 0.6, yy, N.b1 - N.b0 - 1.2, 0.9); }
  { const fy = rows.length ? rows[rows.length - 1].y + RH : Lo.head; // bout de l'allée (début du pied de base)
    if (fy > y0 - 14 && fy < y1 + 2) { const wd = curTh === 'mount' || curTh === 'peak', st = curTh === 'north';
      c.fillStyle = 'rgba(10,16,22,.2)'; rr(c, N.wk0 + 1.5, fy - 2, N.wk1 - N.wk0, 13, 7); c.fill();
      c.fillStyle = wd ? '#a77b52' : st ? '#97a1a8' : '#dccdb2'; rr(c, N.wk0, fy - 4, N.wk1 - N.wk0, 13, 7); c.fill();
      c.fillStyle = '#1c2026'; rr(c, N.b0 - 3.4, fy - 4, N.b1 - N.b0 + 6.8, 3, 1.2); c.fill(); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(N.b0 - 2, fy - 3.4, N.b1 - N.b0 + 4, 0.5); } }
  const HG = headGeo(Lo), T = HG.T, dx = T.x + 20, dy = HG.base + 2;
  if (y0 < Lo.head) { // équipage qui bavarde sur le parvis, près du banc
    const px0 = Math.min(T.x - 10, Lo.term.mgr.cx - Lo.term.mgr.r - 14), x0 = N.wk1 + 3, wd = px0 + 16 - x0, gy = Lo.head - 12;
    if (wd > 70) { drawFig(c, STAFF.pilotw, 'idle', (clock / 4.6) % 1, 8, x0 + 44, gy, PH, -1, 0.95); drawFig(c, STAFF.mech, 'idle', (clock / 3.7 + 0.4) % 1, 8, x0 + 55, gy + 1, PH, -1, 0.95); }
  }
  for (let k = 0; k < RIDE.length; k++) {
    const r = RIDE[k]; if (!r.on) continue;
    if (r.st === 0) { r.y -= VB * dt; if (r.y <= N.yL) { r.st = 1; r.t = 0; r.y = N.yL; } }
    else { r.t += dt; if (r.t >= 3.2) { r.on = 0; continue; } }
    const P = paxOf(r.c % PAX.length);
    if (r.st === 0) { if (r.y > y0 - 4 && r.y < y1 + 24) drawFig(c, P, 'idle', (clock / 3.4 + r.c * 0.13) % 1, 8, r.x, r.y, PH, r.c & 1 ? 1 : -1, 0.9); }
    else {
      const u = r.t / 3.2, a = clamp((1 - u) / 0.12, 0, 1), sx = N.wk1 - 2, xx = u < 0.12 ? lerp(r.x, sx, u / 0.12) : lerp(sx, dx, (u - 0.12) / 0.88), yy = u < 0.12 ? N.yL - 2 * (u / 0.12) : lerp(N.yL - 2, dy, (u - 0.12) / 0.88);
      if (yy > y0 - 4 && yy < y1 + 24) { if (a < 1) c.globalAlpha = a; drawFig(c, P, 'walk', (r.t * 1.6 + k * 0.37) % 1, 10, xx, yy, PH, 1, 0.9 - 0.12 * u); c.globalAlpha = 1; }
    }
  }
}
// équipage au repos dans les jardins (coin café des lignes 2, 6…, mécanicien aux chariots des lignes 3, 7…)
function nbRowAnim(c, row, clock) {
  const g = rowGeo(row.i), N = nbX(g); if (!N.ok || N.gw < 20) return;
  const v = row.i % 4, y = row.y;
  if (v === 2) { const x = N.gw / 2 + 2; drawFig(c, STAFF.pilot, 'idle', (clock / 4.4 + row.i * 0.2) % 1, 8, x - 8, y + 116, PH, 1, 0.95); if (N.gw >= 34) drawFig(c, STAFF.mech, 'idle', (clock / 3.9 + 0.5) % 1, 8, x + 9, y + 117, PH, -1, 0.95); }
  else if (v === 3 && N.gw >= 30) drawFig(c, STAFF.ramp, 'idle', (clock / 4.1 + row.i * 0.3) % 1, 8, N.gw - 4, y + 121, PH, -1, 0.92);
}
// voyageurs qui quittent l'aire, traversent au passage piéton et rejoignent l'abri
const XW = []; for (let k = 0; k < 40; k++) XW.push({ on: 0, i: 0, t0: 0, c: 0, d: 0 }); let xwN = 0;
const XWK = new Float64Array(40).fill(-1);
function xwSpawn(i, key, k) {
  const sl = i * 4 + (k & 3); if (XWK[sl] === key) return; XWK[sl] = key;
  const w = XW[xwN]; xwN = (xwN + 1) % XW.length; w.on = 1; w.i = i; w.t0 = nowClock; w.c = (i * 5 + key * 3 + k * 7) | 0; w.d = 0.4 * (k & 1);
}
function xwDraw(c, row, padX) {
  const y = row.y, i = row.i, ax = padX - 32, bx = RD1 + 2, cx = RD0 - 2, sp = 24;
  for (let k = 0; k < XW.length; k++) {
    const w = XW[k]; if (!w.on || w.i !== i) continue;
    if (NOTERM) { // ils reviennent au terminal : aire -> pied de passerelle -> montée -> porte d'embarquement
      const t = nowClock - w.t0 - w.d, T = 4.4;
      if (t < 0) continue; if (t > T) { w.on = 0; continue; }
      let fx, fy, sc2;
      if (t < 1.2) { const u = t / 1.2; fx = lerp(ax, 72, u); fy = y + lerp(86, 90, u); sc2 = 0.95; }
      else if (t < 3.4) { const u = (t - 1.2) / 2.2; fx = lerp(72, 54, u); fy = y + lerp(89, 52, u); sc2 = lerp(0.95, 0.74, u); }
      else { const u = (t - 3.4) / 1.0; fx = lerp(54, 40, u); fy = y + 50; sc2 = 0.74; }
      const a = clamp(Math.min(t / 0.25, (T - t) / 0.45), 0, 1);
      if (t > 3.2) GATEAT[i] = nowClock;
      qFig(paxOf(w.c % PAX.length), fx, fy, -1, (t * 1.6) % 1, a, sc2); continue;
    }
    if (NOBUS) { // vers l'allée, puis sur le tapis roulant
      const N = nbX(rowGeo(i)), ex = N.ok ? N.bx + ((w.c % 3) - 1) * 3 : -12, L = ax - ex, T = L / sp, t = nowClock - w.t0 - w.d;
      if (t < 0) continue; if (t > T) { w.on = 0; if (N.ok) rideAdd(ex, y + 90, w.c); continue; }
      const d = t * sp, fx = ax - d, fy = y + lerp(86, 90, clamp(d / Math.max(1, ax - N.ax), 0, 1)), a = clamp(Math.min(t / 0.25, N.ok ? 1 : (T - t) / 0.4), 0, 1);
      qFig(paxOf(w.c % PAX.length), fx, fy, -1, (t * 1.6) % 1, a, 1); continue;
    }
    const dx = SHEL.x + 8 + (w.c % 4) * 5, L1 = ax - bx, L2 = bx - cx, L3 = cx - dx, T = (L1 + L2 + L3) / sp, t = nowClock - w.t0 - w.d;
    if (t < 0) continue; if (t > T) { w.on = 0; continue; }
    let d = t * sp, fx, fy;
    if (d < L1) { fx = ax - d; fy = y + lerp(86, 90, d / L1); } else if ((d -= L1) < L2) { fx = bx - d; fy = y + 90; } else { d -= L2; fx = cx - d; fy = y + lerp(90, 87, d / Math.max(1, L3)); }
    const a = clamp(Math.min(t / 0.25, (T - t) / 0.4), 0, 1);
    qFig(paxOf(w.c % PAX.length), fx, fy, -1, (t * 1.6) % 1, a, 1);
  }
}
function spc(c, v) { if ('letterSpacing' in c) c.letterSpacing = v; } // lettrage espacé (petites capitales)
// ombre douce (le flou n'est pas transformé par la matrice : on le met à l'échelle des pixels physiques)
function softShadow(c, a, blur, oy) { c.shadowColor = 'rgba(4,12,24,' + a + ')'; c.shadowBlur = blur * DPR; c.shadowOffsetX = 0; c.shadowOffsetY = (oy == null ? 1 : oy) * DPR; }
function bolt(c, x, y, s) { poly(c, [x + 1.2 * s, y - 4.2 * s, x - 2.6 * s, y + 0.6 * s, x - 0.2 * s, y + 0.6 * s, x - 1.2 * s, y + 4.2 * s, x + 2.6 * s, y - 0.8 * s, x + 0.2 * s, y - 0.8 * s]); }
function hintDot(c, x, y, clock) {
  const ph = (clock * 0.9) % 1;
  circ(c, x, y, 4 + ph * 10); c.fillStyle = 'rgba(228,88,11,' + (0.42 * (1 - ph) * (1 - ph)) + ')'; c.fill();
  circ(c, x, y, 4); c.fillStyle = ACC; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.stroke();
}
function hintBox(c, x, y, w, h, str, bg, dir) {
  const o = hintSign(str, dir || 'l'); c.drawImage(o.cv, x - o.p, y - o.p, o.w, o.h);
}
/* ===================== interface dans le monde ===================== */
// achat d'après le mode global (1, 10, 50 ou 'max') : quantité, coût, abordable, progression du palier
function buyInfo(G, b, kind, i, mode) {
  const C = G.CFG, L = kind === 'r' ? b.rl[i] : kind === 's' ? b.sl : b.tl, arr = kind === 'r' ? C.mile : kind === 's' ? C.shMile : C.teMile;
  const maxed = L >= C.maxLevel, isMax = mode === 'max';
  let n = isMax ? Math.max(1, G.maxAfford(kind, b, i)) : Math.max(1, Math.floor(+mode) || 1);
  n = Math.max(1, Math.min(n, C.maxLevel - L));
  const cost = maxed ? Infinity : G.lvlCost(kind, b, i, n), nx = G.nextTier(L, arr);
  return { L, n, cost, isMax, maxed, afford: !maxed && cost <= b.cash, prog: tierProg(G, L, arr), cross: nx != null && L + n >= nx };
}
function coinIcon(c, x, y, r) {
  circ(c, x, y + 0.8, r); c.fillStyle = '#b86e00'; c.fill();
  circ(c, x, y, r); c.fillStyle = lgrad(c, 0, y - r, 0, y + r, '#ffe680', '#f2a900'); c.fill();
  circ(c, x, y, r * 0.62); c.strokeStyle = 'rgba(160,90,0,.55)'; c.lineWidth = 0.9; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.75)'; ell(c, x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.22); c.fill();
}
let heldK = -1; // bouton maintenu (achat en rafale) : il reste enfoncé
const btnCache = new Map();

function tierProg(G, L, arr) {
  const nx = G.nextTier(L, arr); if (nx == null) return 1;
  let pv = 0; for (const m of arr) { if (m <= L) pv = m; else break; }
  return (L - pv) / (nx - pv);
}
function star(c, x, y, R1, R2, rot) {
  c.beginPath(); for (let k = 0; k < 10; k++) { const a = -PI / 2 + k * PI / 5 + rot, r = k % 2 ? R2 : R1; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath();
}
// pastille du nom de la ligne : exactement dans rows[].info (nom, nombre d'appareils, paliers)
const pillCache = new Map();


// poteaux du panneau + ombre portée au sol (dessinés sous le panneau, dans le décor)
function signPosts(c, x, y, w, h, len) {
  const gy = y + h + (len || 9);
  sv(c); c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x + w / 2 + 6, gy + 1.5, w / 2 - 4, 3, 0, 0, PI * 2); c.fill(); rs(c);
  for (const px of [x + 16, x + w - 16]) {
    const g = c.createLinearGradient(px - 2, 0, px + 2, 0); g.addColorStop(0, '#5d646b'); g.addColorStop(0.5, '#c3c9cf'); g.addColorStop(1, '#4a5056');
    c.fillStyle = g; c.fillRect(px - 2, y + h - 3, 4, gy - (y + h - 3));
    c.fillStyle = '#3b4046'; c.fillRect(px - 3.5, gy - 1.5, 7, 2.5);
  }
}
// indication « Touche » : point orange qui pulse sur l'élément + pastille mate au-dessus (centrée)
const BUBC = [0, 0, 0, -10, 0, -20, 0, 8];
function bubble(c, x, y, str, bg, fg, clock, age) {
  hintDot(c, x, y + 4, clock);
  c.font = '600 11px ' + FONT; const w = Math.ceil(c.measureText(str).width) + 16, h = 19;
  const r = lbFit(x - w / 2, y - 8 - h - 1.5, w, h + 6, 'bulle', 1, BUBC); if (!r) return;
  const by = y - 8 - h + r[1] + Math.sin(clock * 2.4) * 1.2; x += r[0];
  const sc = age != null && age < 0.25 ? 0.7 + 0.3 * Math.sin(age / 0.25 * PI * 0.5) : 1;
  sv(c); if (sc !== 1) { c.translate(x, y); c.scale(sc, sc); c.translate(-x, -y); }
  c.fillStyle = 'rgba(14,20,26,.78)'; rr(c, x - w / 2, by, w, h, h / 2); c.fill(); poly(c, [x - 4, by + h - 0.5, x + 4, by + h - 0.5, x, by + h + 4]); c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, x, by + h / 2 + 0.5);
  rs(c);
}
// bulle avec la pointe à gauche : (x, y) = bout de la pointe
// variante : point orange en (x, y), pastille à droite
function bubbleSide(c, x, y, str, bg, fg, clock, age) {
  hintDot(c, x, y, clock);
  c.font = '600 11px ' + FONT; const w = Math.ceil(c.measureText(str).width) + 16, h = 19, bx = x + 10 + Math.sin(clock * 2.4) * 1.2;
  if (!lbFit(x - 4, y - h / 2, w + 16, h, 'bulle', 1)) return;
  const sc = age < 0.25 ? 0.7 + 0.3 * Math.sin(age / 0.25 * PI * 0.5) : 1;
  sv(c); if (sc !== 1) { c.translate(x, y); c.scale(sc, sc); c.translate(-x, -y); }
  c.fillStyle = 'rgba(14,20,26,.78)'; rr(c, bx, y - h / 2, w, h, h / 2); c.fill(); poly(c, [bx + 0.5, y - 4, bx + 0.5, y + 4, bx - 4, y]); c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, bx + w / 2, y + 0.5);
  rs(c);
}
function pill(c, x, y, str, bg, fg, font) {
  c.font = font || ('600 12px ' + FONT); const w = c.measureText(str).width + 14;
  rr(c, x - w / 2, y - 9, w, 18, 9); c.fillStyle = bg; c.fill();
  rr(c, x - w / 2 + 0.5, y - 8.5, w - 1, 17, 8.5); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1; c.stroke();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, x, y + 0.5);
  return w;
}
// petit cadenas au trait
function padlock(c, x, y) { // cadenas de chantier (anse acier, corps laiton)
  c.strokeStyle = '#b9c0c6'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.arc(x, y - 3, 4.2, PI, 0); c.lineTo(x + 4.2, y + 1); c.moveTo(x - 4.2, y + 1); c.lineTo(x - 4.2, y - 3); c.stroke();
  sv(c); softShadow(c, 0.35, 3, 1); rr(c, x - 7, y + 0.5, 14, 10.5, 2); c.fillStyle = '#b8862a'; c.fill(); rs(c);
  rr(c, x - 7, y + 0.5, 14, 10.5, 2); c.fillStyle = vgrad(c, y, y + 11, ['#f0c860', '#c99a35', '#8f6a1c']); c.fill();
  c.fillStyle = '#2a2117'; circ(c, x, y + 4.6, 1.5); c.fill(); c.fillRect(x - 0.6, y + 4.6, 1.2, 3.4);
}

/* ===================== hélicos ===================== */

/* ===================== skin unique de l'hélicoptère =====================
   Un seul modèle paramétrique pour tous les caps : fuselage lofté par sections
   (poutre -> cabine -> nez, proportions propres à chaque modèle), matière définie
   en coordonnées de surface (u longitudinal, y hauteur, θ autour de la section) :
   livrée, vitrages, verrière, capot, filets et équipements vivent sur la surface,
   pas dans une image de profil. Le profil est l'angle 0° de ce même rendu
   (heliSprite rend le modèle à dir = ±1), le demi-tour passe par les mêmes
   facettes : aucune rupture à dir 0,99 -> 1, aucun flanc en miroir.
   Lumière unique fixe dans le monde (soleil haut-gauche-devant) : la normale de
   chaque facette est tournée avec l'appareil, le reflet glisse sur la tôle.
   dir = cos(lacet), sy = sin(lacet) ; écran x = u·dir + v·sy, profondeur
   d = u·sy − v·dir (v < 0 : flanc tribord, visible au profil dir = 1). */
const SKIN_GEO = { // [nez, arrière cabine, haut, bas, demi-largeur] par géométrie HT
  l: [18.5, -11, -11, 8.5, 7.4], m7: [18.5, -11, -11, 8.5, 7.4], eco: [18.5, -11, -11, 8.5, 7.4],
  al: [18.5, -11, -11, 8.5, 7.4], cam: [18.5, -11, -11, 8.5, 7.4], hyd: [18.5, -11, -11, 8.5, 7.4],
  t: [19, -12, -12, 8.6, 8.2], r: [19, -12, -12, 8.6, 8.2], ems: [19, -12, -12, 8.6, 8.2],
  feu: [19, -12, -12, 8.6, 8.2], pol: [19, -12, -12, 8.6, 8.2], coax: [19, -12, -12, 8.6, 8.2],
  o: [20.5, -14, -12, 8.5, 8.8], h19: [20.5, -14, -12, 8.5, 8.8],
  v: [20.5, -12, -11.2, 8, 8.2], pro: [20.5, -12, -11.2, 8, 8.2], vx: [25.5, -17, -12.8, 9.4, 9.2],
  gyro: [13.5, -6.5, -9.5, 6.5, 6.2], pis: [19, -3, -12, 8, 7], grue: [21, -14, -12.5, 3.2, 8.6],
  tan: [25.4, -30, -12.5, 8.5, 9.6] };
const SKIN_WS = { l: 4, m7: 4, eco: -1, al: 4, cam: 4, hyd: 4, t: 5, r: 5, ems: 5, feu: 5, pol: 5, coax: 5,
  o: 9, h19: 9, v: 5, pro: 5, vx: 6, gyro: 4, pis: -1, grue: 13, tan: 16 }; // arrière du pare-brise (en haut)
/* matière : couleur de surface éclairée par la lumière du monde, puis même
   « punch » et même étalonnage nuit que le reste du jeu. gloss : 0 tôle, 1 vitrage. */
const matRgbCache = new Map(), matNightCache = new Map();
function matShade(base, nx, ny, nd, gloss) {
  let rgb = matRgbCache.get(base);
  if (!rgb) { rgb = rgbOf(base); if (matRgbCache.size > 400) matRgbCache.clear(); matRgbCache.set(base, rgb); }
  let [r, g, b] = rgb;
  const dif = Math.max(0, nx * -0.42 + ny * -0.78 + nd * 0.46); // soleil haut-gauche-devant
  const amb = 0.72 - 0.24 * ny;                                   // ciel dessus, sol dessous
  let f = gloss ? 0.74 + 0.38 * dif - 0.1 * ny : amb + 0.42 * dif;
  f = clamp(f, 0.26, 1.34);
  if (f > 1) { const k = (f - 1) * 0.6; r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
  else { r *= f; g *= f; b *= f; }
  const warm = dif * (gloss ? 0.04 : 0.1); // voile doré du soleil
  r += (255 - r) * warm; g += (216 - g) * warm; b += (152 - b) * warm;
  const sp = Math.pow(Math.max(0, nx * -0.247 + ny * -0.459 + nd * 0.859), gloss ? 34 : 16) * (gloss ? 0.6 : 0.2);
  r += (255 - r) * sp; g += (250 - g) * sp; b += (238 - b) * sp;
  r = PUNCH[clamp(Math.round(r), 0, 255)]; g = PUNCH[clamp(Math.round(g), 0, 255)]; b = PUNCH[clamp(Math.round(b), 0, 255)];
  const lum2 = (r * 77 + g * 150 + b * 29) >> 8;
  r = lum2 + (r - lum2) * 1.12; g = lum2 + (g - lum2) * 1.12; b = lum2 + (b - lum2) * 1.12;
  const ek = (typeof TINT !== 'undefined' && TINT && typeof GQ !== 'undefined' && GQ > 0) ? GQ * 2 + LT.eve : -1;
  if (ek >= 0) { // nuit américaine éclairée (projecteurs d'aire), comme tintLit 0,58
    let nf = matNightCache.get(ek);
    if (!nf) {
      const Gr = gradeAt(GQ, LT.eve), nk = sstep((LT.u - 0.4) / 0.45);
      nf = { m: rgbOf(mix(Gr.mid, '#ffffff', 0.58 + 0.42 * 0.12 * (1 - nk))), ds: Gr.ds };
      if (matNightCache.size > 60) matNightCache.clear();
      matNightCache.set(ek, nf);
    }
    r = r * nf.m[0] / 255; g = g * nf.m[1] / 255; b = b * nf.m[2] / 255;
    if (nf.ds > 0.01) { const l3 = (r * 77 + g * 150 + b * 29) >> 8, k = 1 - nf.ds * 0.3; r = l3 + (r - l3) * k; g = l3 + (g - l3) * k; b = l3 + (b - l3) * k; }
  }
  return 'rgb(' + clamp(Math.round(r), 0, 255) + ',' + clamp(Math.round(g), 0, 255) + ',' + clamp(Math.round(b), 0, 255) + ')';
}
function gradCol(stops, y0, y1, y) {
  const t = clamp((y - y0) / (y1 - y0), 0, 1) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t));
  return mix(stops[k], stops[k + 1], t - k);
}
function glassCol(g, y) {
  const nk = (typeof TINT !== 'undefined' && TINT && typeof GQ !== 'undefined' && GQ > 0) ? sstep((LT.u - 0.4) / 0.45) : 0;
  const base = gradCol(g.tint ? ['#7d97ad', '#2c4258', '#101e2e', '#060d16'] : ['#cfe9f7', '#5d8db4', '#1c3554', '#0a1220'], -12, 8, y);
  return nk > 0.03 ? mix(base, '#8a5a30', nk * 0.42) : base; // cabine éclairée la nuit
}
function leftOf(sp) { // flanc bâbord régénéré par le même modèle à 180° (jamais un miroir d'image)
  if (sp.left) return sp.left;
  const pr = sp.prm;
  const o = pr ? heliSprite(pr.col, pr.tier, pr.s, pr.gold, pr.spin, pr.ty, pr.reg, pr.liv, pr.store, true, pr.mission) : sp;
  sp.left = o; return o;
}
function mirOf(sp) { return leftOf(sp).cv; }
/* sections du loft : clés [u, centreY, demi-hauteur, demi-largeur] interpolées en Catmull-Rom */
function skinStations(g, ty) {
  const [N, rear, top, bot, W] = SKIN_GEO[ty] || SKIN_GEO.l;
  const H = (bot - top) / 2, CY = (top + bot) / 2;
  const tail = Math.min(g.boom[2], g.fin[2]) + 1.2;
  const tipY = (g.boom[3] + g.boom[5]) / 2, rootY = (g.boom[1] + g.boom[7]) / 2;
  let keys;
  if (ty === 'tan') keys = [
    [rear + 0.3, CY + 0.7, H * 0.76, W * 0.78], [rear + 3.5, CY, H * 0.97, W * 0.97],
    [rear + 11, CY, H, W], [(rear + N) / 2, CY, H, W], [N - 11, CY + 0.2, H * 0.98, W * 0.98],
    [N - 6.5, CY + 0.7, H * 0.9, W * 0.9], [N - 3.5, CY + 1.4, H * 0.72, W * 0.74],
    [N - 1.2, CY + 2.1, H * 0.48, W * 0.5], [N + 0.4, CY + 2.7, H * 0.24, W * 0.28], [N + 1, CY + 3, 0.7, 0.7]];
  else keys = [
    [tail, tipY, 1.05, 0.85], [tail + 6, lerp(tipY, rootY, 0.35), 1.55, 1.3],
    [(tail + rear) / 2, lerp(tipY, rootY, 0.72), 2.05, 1.75],
    [rear - 2, lerp(rootY, CY, 0.45), H * 0.62, W * 0.68],
    [rear + 2.5, CY, H * 0.97, W * 0.97], [rear + (N - rear) * 0.38, CY, H, W],
    [N - 9.5, CY + 0.15, H * 0.99, W * 0.99], [N - 6, CY + 0.6, H * 0.92, W * 0.92],
    [N - 4, CY + 1.3, H * 0.74, W * 0.75], [N - 1.6, CY + 2, H * 0.5, W * 0.52],
    [N + 0.2, CY + 2.6, H * 0.26, W * 0.3], [N + 0.9, CY + 3, 0.7, 0.7]];
  const st = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[Math.max(0, i - 1)], b = keys[i], cc = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)];
    const n = Math.max(2, Math.round(Math.abs(cc[0] - b[0]) / 1.3));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const cr = j => 0.5 * (2 * b[j] + (-a[j] + cc[j]) * t + (2 * a[j] - 5 * b[j] + 4 * cc[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * cc[j] + d[j]) * t3);
      st.push({ u: lerp(b[0], cc[0], t), cy: cr(1), hh: Math.max(0.55, cr(2)), hw: Math.max(0.55, cr(3)) });
    }
  }
  for (let i = 0; i < st.length; i++) { // pente longitudinale (normale du nez / de l'épaule)
    const a = st[Math.max(0, i - 1)], b = st[Math.min(st.length - 1, i + 1)], du = Math.max(0.001, b.u - a.u);
    st[i].sH = (b.hh - a.hh) / du; st[i].sW = (b.hw - a.hw) / du;
  }
  return { st, N, rear, top, bot, W, H, CY, tail };
}
function stationAt(S, u) {
  const st = S.st;
  if (u <= st[0].u) return st[0];
  for (let i = 1; i < st.length; i++) if (u <= st[i].u) {
    const a = st[i - 1], b = st[i], t = (u - a.u) / Math.max(0.001, b.u - a.u);
    return { u, cy: lerp(a.cy, b.cy, t), hh: lerp(a.hh, b.hh, t), hw: lerp(a.hw, b.hw, t) };
  }
  return st[st.length - 1];
}
const skinTplCache = new Map(), skinMatCache = new Map();
function skinTemplate(g, ty, S) {
  let tpl = skinTplCache.get(ty); if (tpl) return tpl;
  const M = 46, rings = S.st.map(st => {
    const pts = [];
    for (let k = 0; k < M; k++) {
      const th = k / M * TAU, sn = Math.sin(th), cs = Math.cos(th);
      const v = st.hw * Math.sign(cs) * Math.pow(Math.abs(cs), 0.72);
      const yy = st.cy + st.hh * Math.sign(sn) * Math.pow(Math.abs(sn), 0.7);
      let nu = clamp(-st.sH * Math.abs(sn) - st.sW * Math.abs(cs), -0.85, 0.85);
      let ny = sn / Math.max(1.2, st.hh), nv = cs / Math.max(1.2, st.hw);
      const nl = Math.hypot(nu, ny, nv) || 1; nu /= nl; ny /= nl; nv /= nl;
      pts.push({ u: st.u, v, y: yy, sn, cs, nu, ny, nv, fr: (yy - (st.cy - st.hh)) / (2 * st.hh) });
    }
    return pts;
  });
  const quads = [];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < M; k++) {
    const k2 = (k + 1) % M, a = rings[i][k], b = rings[i][k2], cc = rings[i + 1][k2], d = rings[i + 1][k];
    quads.push({
      corners: [[a.u, a.v, a.y], [b.u, b.v, b.y], [cc.u, cc.v, cc.y], [d.u, d.v, d.y]],
      u: (a.u + cc.u) / 2, y: (a.y + cc.y) / 2, sn: (a.sn + b.sn) / 2, cs: (a.cs + b.cs) / 2,
      fr: (a.fr + cc.fr) / 2, nu: (a.nu + cc.nu) / 2, ny: (a.ny + cc.ny) / 2, nv: (a.nv + cc.nv) / 2,
      cu: (a.u + cc.u) / 2, cv: (a.v + cc.v) / 2 });
  }
  tpl = { quads }; skinTplCache.set(ty, tpl); return tpl;
}
/* rendu unique : mode 'disc'  (disque rotor figé, sprite), 'parked' (pales à l'arrêt),
   'none' (corps seul, rotor dynamique par-dessus). x,y en px, dir = cos(lacet). */
function heliSkinDraw(c, sp, x, y, dir, tilt, mode) {
  const s = sp.s, g = sp.g, ty = sp.ty || 'l';
  const cy = clamp(dir, -1, 1), sy = Math.sqrt(Math.max(0, 1 - cy * cy)), fv = Math.abs(cy);
  const sgn = cy >= 0 ? -1 : 1; // flanc proche (v < 0 tribord au profil, v > 0 bâbord à 180°)
  const S = skinStations(g, ty), N = S.N, rear = S.rear, W = S.W;
  const L = sp.liv || null, tier = sp.tier || 0, gt = tier >= 3 || sp.gold;
  const colPaint = L ? L.a : mix(sp.col || '#c8402c', '#7b8187', 0.1);
  const colMain = L ? L.a : ty === 'o' || ty === 'h19' ? '#eef1f3' : ty === 'v' || ty === 'pro' ? shade(colPaint, -0.12) : colPaint;
  const colLow = L ? L.a : ty === 'o' || ty === 'h19' ? colPaint : ty === 'v' || ty === 'pro' ? '#c4c9ce' : g.hv ? '#f1f3f4' : colPaint;
  const trim = g.vipx && L ? L.c : gt ? '#d9c38a' : L && L.pat !== 'solid' && L.c.toLowerCase() === '#ffffff' ? L.b : '#ffffff';
  const finBase = L && L.pat !== 'solid' ? L.b : colPaint;
  const P = (u, v, yy) => [u * cy + v * sy, yy];
  const D = (u, v) => u * sy - v * cy;
  const surfPt = (u, yy, side) => { // point de surface du flanc `side` à hauteur yy
    const st = stationAt(S, u), f = clamp((yy - st.cy) / st.hh, -0.985, 0.985);
    const sn = Math.sign(f) * Math.pow(Math.abs(f), 1 / 0.7), cs = side * Math.sqrt(Math.max(0, 1 - sn * sn));
    return P(u, st.hw * Math.sign(cs) * Math.pow(Math.abs(cs), 0.72), yy);
  };
  sv(c); c.translate(x, y); if (tilt) c.rotate(tilt); c.scale(s, s); c.lineCap = 'round'; c.lineJoin = 'round';
  const poly3 = (pts, col, gloss) => {
    c.beginPath(); pts.forEach((p, k) => { const q = P(p[0], p[1], p[2]); k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
    c.closePath(); c.fillStyle = col; c.fill();
  };
  const box3 = (u0, u1, v0, v1, y0, y1, col, gloss) => { // pavé projeté, faces visibles seulement
    const faces = [
      { pts: [[u0, v0, y0], [u1, v0, y0], [u1, v1, y0], [u0, v1, y0]], n: [0, -1, 0] },
      { pts: [[u0, v0, y1], [u1, v0, y1], [u1, v1, y1], [u0, v1, y1]], n: [0, 1, 0] },
      { pts: [[u0, v0, y0], [u1, v0, y0], [u1, v0, y1], [u0, v0, y1]], n: [0, 0, -1] },
      { pts: [[u0, v1, y0], [u1, v1, y0], [u1, v1, y1], [u0, v1, y1]], n: [0, 0, 1] },
      { pts: [[u1, v0, y0], [u1, v1, y0], [u1, v1, y1], [u1, v0, y1]], n: [1, 0, 0] },
      { pts: [[u0, v0, y0], [u0, v1, y0], [u0, v1, y1], [u0, v0, y1]], n: [-1, 0, 0] }];
    const vis = [];
    for (const f of faces) {
      const nx = f.n[0] * cy + f.n[2] * sy, nd = f.n[0] * sy - f.n[2] * cy;
      if (nd > -0.03) vis.push({ f, nx, nd, d: f.pts.reduce((a, p) => a + D(p[0], p[1]), 0) / 4 });
    }
    vis.sort((a, b) => a.d - b.d);
    for (const v of vis) poly3(v.f.pts, matShade(col, v.nx, v.f.n[1], v.nd, gloss), gloss);
  };
  const capsuleU = (u0, u1, v, yy, r, col, stripe) => { // réservoir / flotteur le long de l'axe
    const near = D((u0 + u1) / 2, v) > 0, a = P(u0, v, yy), b = P(u1, v, yy);
    c.strokeStyle = matShade(col, 0, -0.25, near ? 0.92 : -0.55, 0); c.lineWidth = r * 2;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.38)'; c.lineWidth = r * 0.55;
    c.beginPath(); c.moveTo(a[0], a[1] - r * 0.48); c.lineTo(b[0], b[1] - r * 0.48); c.stroke();
    if (stripe) { c.strokeStyle = stripe; c.lineWidth = r * 0.5; c.beginPath(); c.moveTo(a[0], a[1] + r * 0.25); c.lineTo(b[0], b[1] + r * 0.25); c.stroke(); }
    c.strokeStyle = 'rgba(16,22,28,.28)'; c.lineWidth = 0.45;
    for (let k = 1; k < 4; k++) { const p = P(lerp(u0, u1, k / 4), v, yy); c.beginPath(); c.moveTo(p[0], p[1] - r * 0.92); c.lineTo(p[0], p[1] + r * 0.92); c.stroke(); }
  };
  const sphere3 = (u, v, yy, r, col, lens) => {
    const p = P(u, v, yy), gr = c.createRadialGradient(p[0] - r * 0.38, p[1] - r * 0.42, r * 0.15, p[0], p[1], r * 1.25);
    gr.addColorStop(0, matShade(col, -0.4, -0.6, 0.7, 1)); gr.addColorStop(0.55, matShade(col, 0, 0, 0.85, 0)); gr.addColorStop(1, matShade(col, 0.3, 0.6, 0.4, 0));
    circ(c, p[0], p[1], r); c.fillStyle = gr; c.fill();
    c.strokeStyle = 'rgba(14,20,26,.4)'; c.lineWidth = 0.45; c.stroke();
    if (lens) { const lx = p[0] + cy * r * 0.52, ly = p[1] + r * 0.08;
      ell(c, lx, ly, r * (0.3 + 0.24 * sy), r * 0.42); c.fillStyle = '#101c28'; c.fill();
      c.fillStyle = 'rgba(140,205,255,.9)'; circ(c, lx + r * 0.12, ly - r * 0.14, r * 0.13); c.fill(); }
  };
  const line3 = (a, b, col, w) => { const p = P(a[0], a[1], a[2]), q = P(b[0], b[1], b[2]);
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };

  /* ---- phase lointaine : train, flotteurs, rotor anticouple, hélice propulsive ---- */
  const gearSide = side => {
    const v = side * W * 1.02, near = side === sgn;
    const tube = near ? '#232a30' : 'rgba(24,30,36,.52)';
    if (g.gear === 's') {
      c.strokeStyle = tube; c.lineWidth = near ? 1.15 : 0.95;
      for (const cx of (g.cross || [-5, 9])) {
        const a = P(cx, v * 0.55, S.bot - 1.4), b = P(cx - 1.3, v, 12.9);
        c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo((a[0] + b[0]) / 2, 11.2, b[0], b[1]); c.stroke();
      }
      const p0 = P(rear - 4, v, 13), p1 = P(N - 3.2, v, 13), p2 = P(N - 0.6, v, 9.7);
      c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]);
      c.quadraticCurveTo(p1[0] + (p2[0] - p1[0]) * 0.72, 13, p2[0], p2[1]); c.stroke();
      if (near) { c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = 0.45;
        const q0 = P(rear - 3, v, 12.55), q1 = P(N - 3.6, v, 12.55);
        c.beginPath(); c.moveTo(q0[0], q0[1]); c.lineTo(q1[0], q1[1]); c.stroke();
        c.fillStyle = '#4a535a'; const stp = P((g.cross || [-5])[0] - 1, v, 11.1); c.fillRect(stp[0] - 1.7, stp[1], 3.4, 0.8); }
    } else if (g.gear === 'w' && g.wh) {
      for (const wv of g.wh) {
        const topY = g.sy0 == null ? S.bot - 1.6 : g.sy0;
        line3([wv[0], v * 0.58, topY], [wv[0], v, wv[1]], near ? '#333c43' : 'rgba(30,38,44,.5)', near ? 1.05 : 0.9);
        const p = P(wv[0], v, wv[1]), rx = wv[2] * Math.max(fv, 0.34);
        ell(c, p[0], p[1], rx, wv[2]); c.fillStyle = near ? '#171c20' : 'rgba(18,22,26,.58)'; c.fill();
        ell(c, p[0], p[1], rx * 0.46, wv[2] * 0.46); c.fillStyle = near ? '#9aa3aa' : 'rgba(120,130,138,.6)'; c.fill();
        if (near) { c.fillStyle = '#39424a'; circ(c, p[0], p[1], wv[2] * 0.16); c.fill(); }
      }
    }
  };
  const sideKit = side => { // équipements symétriques, un côté à la fois (lointain puis proche)
    const v = side * W * 0.94;
    if (g.spon) capsuleU(-10, 5, v, 6.1, 2.55, colLow, '#ff6a1a');
    if (g.flt) capsuleU(-14.5, 16.5, side * W * 1.0, 12.3, 2.05, '#eef2f4');
    if (g.ski) { const vv = side * W * 1.02, a = P(-16, vv, 13.5), b = P(18.5, vv, 13.5), d = P(21.5, vv, 10.9);
      c.strokeStyle = side === sgn ? '#dfe5e9' : 'rgba(190,198,204,.65)'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.quadraticCurveTo(b[0] + (d[0] - b[0]) * 0.7, 13.5, d[0], d[1]); c.stroke();
      const tip = P(-14.5, vv, 13.5); c.fillStyle = '#ff6a1a'; c.fillRect(tip[0] - 1.4, tip[1] - 0.5, 2.8, 1); }
  };
  const trSide = () => { // rotor anticouple (plan longitudinal, côté tribord) ou fenestron
    if (g.tr) {
      const ctr = P(g.tr[0], -1.15, g.tr[1]), rx = Math.max(0.4, g.tr[2] * fv), ry = g.tr[2];
      ell(c, ctr[0], ctr[1], rx, ry); c.fillStyle = 'rgba(120,135,150,.13)'; c.fill();
      c.strokeStyle = 'rgba(40,48,56,.42)'; c.lineWidth = 0.45; c.stroke();
      ell(c, ctr[0], ctr[1], rx * 0.62, ry * 0.62); c.strokeStyle = 'rgba(255,255,255,.25)'; c.stroke();
      c.strokeStyle = 'rgba(35,42,48,.55)'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(ctr[0] - rx * 0.5, ctr[1] - ry * 0.86); c.lineTo(ctr[0] + rx * 0.5, ctr[1] + ry * 0.86); c.stroke();
      c.fillStyle = '#333c43'; circ(c, ctr[0], ctr[1], 0.9); c.fill();
    } else if (g.fen) {
      const ctr = P(g.fen[0], 0, g.fen[1]), rx = Math.max(0.55, g.fen[2] * fv), ry = g.fen[2];
      ell(c, ctr[0], ctr[1], rx, ry); c.fillStyle = matShade(colMain, 0, -0.15, sgn * -0.95, 0); c.fill();
      c.strokeStyle = g.vipx ? 'rgba(205,178,122,.85)' : 'rgba(20,28,34,.35)'; c.lineWidth = 0.55; c.stroke();
      ell(c, ctr[0], ctr[1], rx * 0.68, ry * 0.68); c.fillStyle = '#161d23'; c.fill();
      ell(c, ctr[0], ctr[1], rx * 0.56, ry * 0.56); c.fillStyle = g.pro ? 'rgba(120,220,255,.55)' : 'rgba(150,160,170,.42)'; c.fill();
      c.fillStyle = '#6b757d'; circ(c, ctr[0], ctr[1], 0.85); c.fill();
    }
  };
  gearSide(-sgn); sideKit(-sgn);
  if (g.gear === 's') for (const cx of (g.cross || [-5, 9])) line3([cx, -W * 1.02, 12.55], [cx, W * 1.02, 12.55], 'rgba(35,42,48,.75)', 0.95);
  if (g.prop) { // hélice propulsive : plan latéral derrière la cabine
    const p = g.prop, ctr = P(p[0] - 1, 0, p[1]);
    ell(c, ctr[0], ctr[1], Math.max(0.7, p[2] * sy), p[2]);
    c.fillStyle = mode === 'parked' ? 'rgba(60,70,80,.1)' : 'rgba(60,70,80,.26)'; c.fill();
    c.strokeStyle = 'rgba(35,42,48,.5)'; c.lineWidth = 0.5; c.stroke();
    if (mode === 'parked') { c.strokeStyle = '#2b3238'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(ctr[0], ctr[1] - p[2]); c.lineTo(ctr[0], ctr[1] + p[2]); c.stroke(); }
  }
  if (g.truss) { // poutre en treillis : quatre longerons projetés + croisillons
    const b = g.boom, yT = u => lerp(b[1], b[3], (u - b[0]) / (b[2] - b[0])), yB = u => lerp(b[7], b[5], (u - b[0]) / (b[2] - b[0]));
    c.strokeStyle = 'rgba(70,80,88,.9)'; c.lineWidth = 0.65;
    for (const vv of [-1.5, 1.5]) {
      line3([b[0], vv, b[1]], [b[2], vv * 0.6, b[3]], 'rgba(70,80,88,.9)', 0.65);
      line3([b[6], vv, b[7]], [b[4], vv * 0.6, b[5]], 'rgba(70,80,88,.9)', 0.65);
      c.beginPath();
      for (let k = 0; k < 7; k++) { const u0 = lerp(b[0], b[2], k / 7), u1 = lerp(b[0], b[2], (k + 1) / 7);
        const p0 = P(u0, vv, yT(u0)), p1 = P(u1, vv, yB(u1)), p2 = P(u1, vv, yT(u1));
        c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); }
      c.stroke();
    }
  }
  const trFar = g.tr && cy < 0; // à 180°, l'anticouple passe derrière la dérive
  if (trFar) trSide();

  /* ---- dérives + stabilisateur (plans projetés, épaisseur réelle) ---- */
  const finDraw = (pts, base) => {
    const th = 0.42, nearV = sgn * th, farV = -sgn * th;
    poly3(pts.reduce((a, _, k, arr) => k % 2 ? a : a.concat([[arr[k], farV, arr[k + 1]]]), []), matShade(base, 0, -0.1, -0.95, 0), 0);
    poly3(pts.reduce((a, _, k, arr) => k % 2 ? a : a.concat([[arr[k], nearV, arr[k + 1]]]), []), matShade(base, 0, -0.18, 0.95, 0), 0);
    c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = 0.5; // bord d'attaque éclairé
    const a = P(pts[4], nearV, pts[5]), b = P(pts[6], nearV, pts[7]);
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  };
  finDraw(g.fin, finBase); if (g.vfin) finDraw(g.vfin, shade(finBase, -0.12));
  { const su = g.stab[0] + g.stab[2] / 2, span = g.stab[2] / 2 + 2.4, syy = g.stab[1] + g.stab[3] / 2;
    if (g.stab[2] > 1) box3(su - 1.7, su + 1.7, -span, span, syy - 0.55, syy + 0.55, colMain, 0);
    if (g.ep) for (const vv of [-span, span]) box3(su - 0.7, su + 0.7, vv - 0.3, vv + 0.3, syy - 2.3, syy + 2.3, finBase, 0);
  }

  /* ---- fuselage : maillage lofté, matière de surface, peintre lointain -> proche ---- */
  const wsU0 = SKIN_WS[ty] != null ? SKIN_WS[ty] : 5;
  const canBot = g.chin ? 0.9 : -0.5;
  const matAt = (u, yy, sn, cs, fr) => {
    // verrière intégrée à la surface (pare-brise + vitres basses)
    const rearEdge = wsU0 + clamp((yy - (S.top + 1)) / Math.max(1, -S.top), 0, 1) * 5.5;
    if (u > rearEdge && u < N + 0.6 && yy < canBot && yy > S.top + 0.2 && sn < 0.32 &&
        !(Math.abs(cs) < 0.38 && sn < -0.86 && u < N - 8.5)) return [glassCol(g, yy), 1, 1];
    if (g.chin && u > N - 5 && yy > 0.4 && yy < 3.4 && Math.abs(cs) < 0.58) return [glassCol(g, yy), 1, 1];
    if (Math.abs(cs) > 0.52 && g.win && g.win.some(wv => u > wv[0] - 0.15 && u < wv[0] + wv[2] + 0.15 && yy > wv[1] - 0.15 && yy < wv[1] + wv[3] + 0.15))
      return [glassCol(g, yy), 1, 0];
    const cw = g.cowl;
    if (u > cw[0] - 0.4 && u < cw[0] + cw[2] + 0.4 && sn < -0.7)
      return [gradCol(g.vipx ? ['#4a586c', '#232f42', '#101826'] : ['#f4f6f8', '#c2c9cf', '#7d8790'], cw[1], cw[1] + cw[3], yy), 0, 0];
    let base = colMain;
    const yb = ty === 'o' || ty === 'h19' ? 1.2 : 0.8;
    if (L) {
      if (u < rear - 4) { // poutre : même motif, en fraction de section (raccord cabine en règle cabine)
        if (L.pat === 'band') { if (fr > 0.55 && fr < 0.8) base = L.b; else if (fr > 0.505 && fr <= 0.55) base = L.c; }
        else if (L.pat === 'cheat') { if (fr > 0.36 && fr < 0.56) base = L.b; else if (fr >= 0.62 && fr < 0.7) base = L.c; }
        else if (L.pat === 'split' || L.pat === 'swoosh') { if (fr > 0.55) base = L.b; else if (L.pat === 'split' && fr > 0.47) base = L.c; }
        else if (L.pat === 'checker') { if (fr > 0.2 && fr < 0.8) base = ((Math.floor((u - S.tail) / 2.2) + (fr > 0.5 ? 1 : 0)) & 1) ? L.c : L.b; }
        else if (L.pat === 'chevron') { if (fr < 0.22) base = L.b; }
        else if (fr > 0.6) base = L.b;
      } else { // cabine : motif en coordonnées de surface (u, fraction de section)
        if (L.pat === 'band') { if (fr > 0.6 && fr < 0.78) base = L.b; else if (fr > 0.568 && fr <= 0.6) base = L.c; }
        else if (L.pat === 'cheat') { if (fr > 0.47 && fr < 0.56) base = L.b; else if ((fr > 0.58 && fr < 0.65) || (fr > 0.88 && fr < 0.93)) base = L.c; }
        else if (L.pat === 'split') { if (fr > 0.6) base = L.b; else if (fr > 0.545) base = L.c; }
        else if (L.pat === 'swoosh') { const thr = 3 - clamp((24 - u) / 42, 0, 1) * 8.5; if (yy > thr + 0.45) base = L.b; else if (yy > thr - 0.45) base = L.c; }
        else if (L.pat === 'chevron') { const xc = 1 - 0.62 * Math.abs(yy + 1); if (u > xc && u < xc + 5.5) base = L.b; else if (u > xc - 5 && u <= xc) base = L.c; }
        else if (L.pat === 'checker') { if (yy > yb && yy < yb + 4.4) base = ((Math.floor((u + 18) / 2.2) + Math.floor((yy - yb) / 2.2)) & 1) ? L.c : L.b; }
        else { if (fr > 0.9) base = L.b; else if (fr > 0.6 && fr < 0.68) base = L.c; }
        if (tier >= 1 || sp.gold) { if (fr > 0.925 && fr < 0.975) base = gt ? '#ffd84d' : trim; if (tier >= 2 && !g.vipx && yy > -12.2 && yy < -11.6) base = gt ? '#ffd84d' : trim; }
      }
    } else {
      if (colLow !== colMain && fr > (ty === 'v' || ty === 'pro' ? 0.65 : 0.71) && u > rear - 3) base = colLow;
      if (g.hv && fr > 0.65 && fr < 0.74 && u > rear) base = '#c8ef1e';
      if ((ty === 'v' || ty === 'pro') && fr > 0.6 && fr < 0.645 && u > rear) base = '#f6f8fa';
      if (tier >= 1 || sp.gold) { const f1 = ty === 'o' || ty === 'h19' ? 0.64 : 0.68;
        if (fr > f1 && fr < f1 + 0.07 && u > rear - 6) base = trim;
        if ((tier >= 2 || sp.gold) && fr > f1 + 0.1 && fr < f1 + 0.145 && u > rear - 6) base = gt ? '#fff2b0' : shade(colPaint, -0.5); }
      if (g.ems && Math.abs(cs) > 0.45 && u > -11 && u < 18.4 && yy > 3.4 && yy < 5.5)
        base = (Math.floor((u + 11) / 2.1) & 1) ? '#f2d21b' : '#1f8a5b';
    }
    if ((ty === 'o' || ty === 'h19') && Math.abs(cs) > 0.55 && u > -10.5 && u < 5.5 && yy > 1.4 && yy < 8.8) base = colLow;
    if (g.pro && fr > 0.85 && fr < 0.9 && u > -11 && u < 17) base = '#50c8ff';
    if (Math.abs(cs) > 0.55 && u > g.cowl[0] - 8 && u < g.cowl[0] + 1 && Math.abs(yy - (g.cowl[1] + g.cowl[3] + 1.2)) < 1.6) base = mix(base, '#2a2422', 0.3); // suie
    return [base, 0, 0];
  };
  const tpl = skinTemplate(g, ty, S);
  const lightKey = (typeof TINT !== 'undefined' && TINT && typeof GQ !== 'undefined' && GQ > 0) ? GQ * 2 + LT.eve : -1;
  const matKey = ty + '|' + (L ? L.key : '') + '|' + tier + '|' + (sp.gold ? 1 : 0) + '|' + colMain + '|' + colLow + '|' + trim + '|' + lightKey;
  let mats = skinMatCache.get(matKey);
  if (!mats) {
    mats = tpl.quads.map(q2 => matAt(q2.u, q2.y, q2.sn, q2.cs, q2.fr));
    if (skinMatCache.size > 160) skinMatCache.clear();
    skinMatCache.set(matKey, mats);
  }
  const glassPath = typeof Path2D === 'function' ? new Path2D() : null;
  const vis = [];
  for (let i = 0; i < tpl.quads.length; i++) {
    const q2 = tpl.quads[i], nx = q2.nu * cy + q2.nv * sy, nd = q2.nu * sy - q2.nv * cy;
    if (nd < -0.02) continue; // face arrière : jamais visible sur un loft convexe
    const cn = q2.corners, pts = [[cn[0][0] * cy + cn[0][1] * sy, cn[0][2]], [cn[1][0] * cy + cn[1][1] * sy, cn[1][2]],
      [cn[2][0] * cy + cn[2][1] * sy, cn[2][2]], [cn[3][0] * cy + cn[3][1] * sy, cn[3][2]]];
    const gx = (pts[0][0] + pts[2][0]) / 2, gy = (pts[0][1] + pts[2][1]) / 2; // dilatation anti-jours, sans contour
    for (const pt of pts) { pt[0] += Math.sign(pt[0] - gx) * 0.09; pt[1] += Math.sign(pt[1] - gy) * 0.09; }
    const depth = q2.cu * sy - q2.cv * cy;
    vis.push({ pts, d: depth, col: matShade(mats[i][0], nx, q2.ny, nd, mats[i][1]) });
    if (mats[i][2] && glassPath && depth > -3) {
      glassPath.moveTo(pts[0][0], pts[0][1]); glassPath.lineTo(pts[1][0], pts[1][1]);
      glassPath.lineTo(pts[2][0], pts[2][1]); glassPath.lineTo(pts[3][0], pts[3][1]); glassPath.closePath();
    }
  }
  vis.sort((a, b) => a.d - b.d);
  let runCol = null, runPath = null; // plages de facettes de même couleur, ordre de profondeur conservé
  const flush = () => { if (runPath) { c.fillStyle = runCol; c.fill(runPath); } };
  for (const q2 of vis) {
    if (q2.col !== runCol) { flush(); runCol = q2.col; runPath = new Path2D(); }
    const pt = q2.pts;
    runPath.moveTo(pt[0][0], pt[0][1]); runPath.lineTo(pt[1][0], pt[1][1]);
    runPath.lineTo(pt[2][0], pt[2][1]); runPath.lineTo(pt[3][0], pt[3][1]); runPath.closePath();
  }
  flush();
  gearSide(sgn); sideKit(sgn);
  if (!trFar) trSide();

  /* ---- capot moteur en volume, entrées d'air, tuyères ---- */
  { const cw = g.cowl, vw = W * 0.47, cowlCol = g.vipx ? '#2c3a50' : '#b7c0c8';
    if (g.eng) { box3(-9.8, -2, -W * 0.5, W * 0.5, -7.6, 1.2, '#3c4349', 0);
      for (let k = 0; k < 4; k++) box3(-9.2, -2.6, sgn * W * 0.5 - 0.25, sgn * W * 0.5 + 0.25, -6.8 + k * 2, -5.9 + k * 2, '#8b949b', 0);
      line3([-3, sgn * W * 0.52, 0.6], [-8.6, sgn * W * 0.52, 1.6], '#b06a3a', 0.7); }
    else if (!g.prop) {
      box3(cw[0], cw[0] + cw[2], -vw, vw, cw[1], cw[1] + cw[3], cowlCol, 0);
      // grille d'entrée d'air sur le flanc proche + ouïes
      const ip = P(cw[0] + cw[2] - 2.4, sgn * vw, cw[1] + 1.7);
      c.fillStyle = '#232a30'; rr(c, ip[0] - 1.1 * Math.max(fv, 0.3), ip[1] - 0.75, 2.2 * Math.max(fv, 0.3), 1.5, 0.45); c.fill();
      c.fillStyle = 'rgba(70,80,88,.55)';
      for (let k = 0; k < 3; k++) { const lp = P(cw[0] + 1.8 + k * 1.5, sgn * vw, cw[1] + cw[3] / 2); c.fillRect(lp[0] - 0.26, lp[1] - cw[3] * 0.3, 0.52, cw[3] * 0.6); }
      if (g.vipx) { const a = P(cw[0] + 1, sgn * vw, cw[1] + cw[3] - 0.4), b = P(cw[0] + cw[2] - 1, sgn * vw, cw[1] + cw[3] - 0.4);
        c.strokeStyle = 'rgba(205,178,122,.85)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    }
    for (const side of [-1, 1]) { // tuyère sur le flanc arrière du capot, visible selon le cap
      if (D(cw[0] + 1.4, side * vw) < -2.5) continue;
      const ep = P(cw[0] + 1.4, side * vw, cw[1] + cw[3] * 0.58);
      ell(c, ep[0], ep[1], 1.35 * Math.max(fv, 0.35), 1.05); c.fillStyle = '#4a423c'; c.fill();
      ell(c, ep[0] - cy * 0.3, ep[1], 0.8 * Math.max(fv, 0.35), 0.68); c.fillStyle = '#0e0d0c'; c.fill();
    }
    poly3([[g.boom[0] - 4.5, 0, g.boom[1] + 0.1], [g.boom[0] - 3.4, 0, g.boom[1] - 1.7], [g.boom[0] - 2.6, 0, g.boom[1] + 0.1]], '#2b3238', 0); // antenne lame
    poly3([[-1.8, 0, S.bot - 0.1], [-0.9, 0, S.bot + 1.5], [-0.2, 0, S.bot - 0.1]], '#2b3238', 0);
  }

  /* ---- pilote intégré au cockpit (deux sièges, casque et visière), derrière la verrière ---- */
  { const pl = (typeof PILOT !== 'undefined' && (PILOT[ty] || PILOT.l)) || [10, -6];
    if (glassPath) { sv(c); c.clip(glassPath); c.fillStyle = 'rgba(9,15,21,.52)';
      c.fillRect(-46, S.top - 2, 92, canBot - S.top + 8); rs(c); } // intérieur du cockpit
    const seat = side => {
      const near = side === sgn, v = side * W * 0.34, u = pl[0] - (near ? 0.8 : 3.1), k = near ? 1 : 0.9;
      const sh = P(u, v, pl[1] + 4.35), hd = P(u, v, pl[1] + 0.35);
      ell(c, sh[0], sh[1], 3.55 * k * (0.52 + 0.48 * sy), 2.6 * k); c.fillStyle = near ? '#232e39' : '#19212a'; c.fill();
      c.strokeStyle = 'rgba(205,218,232,.2)'; c.lineWidth = 0.42; // harnais
      c.beginPath(); c.moveTo(sh[0] - 1.5 * k, sh[1] - 1.9 * k); c.lineTo(sh[0] + 0.5 * k, sh[1] + 1.7 * k);
      c.moveTo(sh[0] + 1.5 * k, sh[1] - 1.9 * k); c.lineTo(sh[0] - 0.5 * k, sh[1] + 1.7 * k); c.stroke();
      c.fillStyle = near ? '#c99a76' : '#a37d5e'; c.fillRect(hd[0] - 0.62 * k, hd[1] + 1.2 * k, 1.24 * k, 1.5 * k); // cou
      circ(c, hd[0], hd[1], 1.92 * k); c.fill(); // visage
      c.beginPath(); c.ellipse(hd[0], hd[1] - 0.12 * k, 2.04 * k, 1.98 * k, 0, PI * 0.92, PI * 2.08); // casque
      c.lineTo(hd[0] + 1.82 * k, hd[1] + 0.95 * k); c.lineTo(hd[0] - 1.82 * k, hd[1] + 0.95 * k); c.closePath();
      c.fillStyle = near ? '#8498ab' : '#66798c'; c.fill();
      c.strokeStyle = 'rgba(20,28,36,.4)'; c.lineWidth = 0.38; c.stroke();
      sv(c); circ(c, hd[0], hd[1], 1.96 * k); c.clip(); // visière teintée en bandeau
      ell(c, hd[0] + cy * 0.3 * k, hd[1] - 0.02 * k, (1.3 + 0.65 * sy) * k, 0.92 * k); c.fillStyle = '#101a24'; c.fill();
      c.fillStyle = 'rgba(170,215,245,.42)'; c.fillRect(hd[0] - 1.6 * k, hd[1] - 0.72 * k, 1.8 * k, 0.36 * k);
      rs(c);
      c.strokeStyle = 'rgba(24,32,40,.8)'; c.lineWidth = 0.36; // micro-casque
      c.beginPath(); c.moveTo(hd[0] - cy * 1.8 * k, hd[1] + 0.55 * k);
      c.quadraticCurveTo(hd[0] - cy * 0.5 * k, hd[1] + 1.65 * k, hd[0] + cy * 1.15 * k, hd[1] + 1.3 * k); c.stroke();
      c.fillStyle = '#20282f'; circ(c, hd[0] - cy * 1.85 * k, hd[1] + 0.55 * k, 0.6 * k); c.fill(); // écouteur
    };
    seat(-sgn); seat(sgn);
    { // planche de bord au bas de la verrière, devant les pilotes
      const a = P(N - 5.5, -W * 0.58, canBot - 0.4), b = P(N - 5.5, W * 0.58, canBot - 0.4);
      const d = P(N - 1.5, W * 0.34, canBot + 1.15), e = P(N - 1.5, -W * 0.34, canBot + 1.15);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath();
      c.fillStyle = 'rgba(13,19,26,.88)'; c.fill();
      if (sy > 0.25) { c.fillStyle = 'rgba(120,220,190,.7)';
        for (let k = -1; k <= 1; k++) { const p = P(N - 3.6, k * W * 0.3, canBot + 0.25); c.fillRect(p[0] - 0.5, p[1] - 0.36, 1, 0.72); } }
    }
    if (glassPath) { // reflet du ciel et de l'horizon sur la verrière, par-dessus le pilote
      sv(c); c.clip(glassPath);
      const gr = c.createLinearGradient(0, S.top, 0, canBot + 3);
      gr.addColorStop(0, 'rgba(190,225,250,.22)'); gr.addColorStop(0.55, 'rgba(120,170,210,.08)');
      gr.addColorStop(0.78, 'rgba(255,232,200,.2)'); gr.addColorStop(1, 'rgba(24,36,44,.18)');
      c.fillStyle = gr; c.fillRect(-46, S.top - 2, 92, canBot - S.top + 8);
      c.fillStyle = 'rgba(255,255,255,.26)';
      const wx = P(N - 7, sgn * W * 0.4, 0)[0];
      poly(c, [wx - 6 * cy, S.top - 2, wx - 3.4 * cy, S.top - 2, wx + 3.5 * cy, canBot + 2, wx + 0.9 * cy, canBot + 2]); c.fill();
      rs(c);
    }
    // montants de verrière : central, latéraux, traverse haute
    c.strokeStyle = 'rgba(16,23,30,.68)'; c.lineWidth = 0.6;
    c.globalAlpha = 0.3 + 0.7 * sy; c.beginPath();
    for (let k = 0; k <= 8; k++) { const t = k / 8, p = P(lerp(wsU0 + 2.6, N + 0.1, Math.pow(t, 0.85)), 0, lerp(S.top + 0.9, canBot, Math.pow(t, 1.55)));
      k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
    c.stroke(); c.globalAlpha = 1;
    if (fv > 0.14) { c.beginPath();
      for (let k = 0; k <= 8; k++) { const yy = lerp(S.top + 1, canBot, k / 8);
        const p = surfPt(wsU0 + clamp((yy - (S.top + 1)) / Math.max(1, -S.top), 0, 1) * 5.5 + 0.25, yy, sgn);
        k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
      c.stroke(); }
  }

  /* ---- flanc proche : hublots et passagers, porte, panneaux, immatriculation ---- */
  const parts = window.HT_PARTS | 0, LV = window.HT_LVL || {}, lvOf = id => Math.max(1, LV[id] | 0);
  if (fv > 0.15) {
    const flankPath = (u0, y0, u1, y1, rad) => { // rectangle arrondi (u,y) projeté sur la surface du flanc
      const pts = [], r = Math.min(rad, (u1 - u0) / 2, (y1 - y0) / 2);
      const corner = (cu, cv, a0) => { for (let k = 0; k <= 4; k++) { const a = a0 + k / 4 * PI / 2;
        pts.push(surfPt(cu + r * Math.cos(a), cv + r * Math.sin(a), sgn)); } };
      corner(u1 - r, y0 + r, -PI / 2); corner(u1 - r, y1 - r, 0);
      corner(u0 + r, y1 - r, PI / 2); corner(u0 + r, y0 + r, PI);
      c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
    };
    (g.win || []).forEach((wv, wi) => {
      flankPath(wv[0], wv[1], wv[0] + wv[2], wv[1] + wv[3], Math.min(wv[4], wv[2] / 2.4));
      const gr = c.createLinearGradient(0, wv[1], 0, wv[1] + wv[3]);
      gr.addColorStop(0, matShade(glassCol(g, wv[1]), -0.3, -0.55, 0.8, 1));
      gr.addColorStop(1, matShade(glassCol(g, wv[1] + wv[3]), 0.1, 0.35, 0.85, 1));
      c.fillStyle = gr; c.fill();
      if (wv[2] > 2.6 && wv[3] > 2.6) { // passager assis, tête et épaules
        const pv = PAX[(wi * 5 + 3) % PAX.length], ctr = surfPt(wv[0] + wv[2] / 2, wv[1] + wv[3] * 0.54, sgn);
        const r = Math.min(wv[2], wv[3]) * 0.24;
        sv(c); flankPath(wv[0], wv[1], wv[0] + wv[2], wv[1] + wv[3], Math.min(wv[4], wv[2] / 2.4)); c.clip();
        if (parts & 4096) { const sf = 0.7 + 0.09 * prestStep(lvOf('seat')), sw2 = wv[2] * 0.62 * sf;
          c.fillStyle = '#6e3f22'; rr(c, ctr[0] - sw2 / 2, wv[1] + wv[3] * 0.3, sw2, wv[3] * 0.78, 1.1); c.fill(); // dossier cuir
          c.fillStyle = '#8a542e'; rr(c, ctr[0] - sw2 * 0.34, wv[1] + wv[3] * 0.14, sw2 * 0.68, wv[3] * 0.3, 0.9); c.fill(); // appuie-tête
          c.strokeStyle = prestCol(lvOf('seat')); c.lineWidth = 0.5;
          c.beginPath(); c.moveTo(ctr[0] - sw2 / 2, wv[1] + wv[3] * 0.62); c.lineTo(ctr[0] + sw2 / 2, wv[1] + wv[3] * 0.62); c.stroke(); }
        c.fillStyle = pv.tc || '#556677'; ell(c, ctr[0], wv[1] + wv[3] + r * 0.3, r * 1.55 * Math.max(fv, 0.5), r * 1.1); c.fill();
        c.fillStyle = pv.sk; ell(c, ctr[0], ctr[1], r * Math.max(fv, 0.55), r); c.fill();
        c.fillStyle = pv.hr || '#3a2a20'; c.beginPath(); c.ellipse(ctr[0], ctr[1] - r * 0.28, r * Math.max(fv, 0.55), r * 0.8, 0, PI, TAU); c.fill();
        if (wi % 2 === 0) { c.strokeStyle = '#1d2228'; c.lineWidth = Math.max(0.3, r * 0.3);
          c.beginPath(); c.ellipse(ctr[0], ctr[1], r * 1.06 * Math.max(fv, 0.55), r * 1.06, 0, PI * 1.05, PI * 1.95); c.stroke(); }
        c.fillStyle = 'rgba(190,225,250,.2)'; c.fillRect(wv[0] - 14, wv[1], 44, wv[3]);
        rs(c);
      }
      flankPath(wv[0], wv[1], wv[0] + wv[2], wv[1] + wv[3], Math.min(wv[4], wv[2] / 2.4));
      c.strokeStyle = (parts & 4096) ? prestCol(lvOf('seat')) : 'rgba(14,20,26,.62)';
      c.lineWidth = (parts & 4096) ? 1.15 + 0.12 * prestStep(lvOf('seat')) : 0.5; c.stroke();
      const hp = surfPt(wv[0] + 0.7, wv[1] + wv[3] / 2, sgn);
      c.fillStyle = 'rgba(255,255,255,.42)'; c.fillRect(hp[0] - 0.4, wv[1] + 0.55, 0.8, wv[3] - 1.1);
    });
    if ((parts & 4096) || (parts & 4)) { // liseré le long du flanc (cuir / doré VIP), épaisseur selon niveau
      const id2 = (parts & 4) ? 'vip' : 'seat', lf = 0.7 + 0.09 * prestStep(lvOf(id2));
      c.strokeStyle = (parts & 4) ? '#d4af37' : prestCol(lvOf('seat')); c.lineWidth = 0.9 * lf + 0.5; c.beginPath();
      for (let k = 0; k <= 10; k++) { const pp = surfPt(lerp(rear + 1.5, N - 6, k / 10), 5.6, sgn); k ? c.lineTo(pp[0], pp[1]) : c.moveTo(pp[0], pp[1]); }
      c.stroke(); }
    // porte + poignée + lignes de panneaux
    const dr = g.door;
    if (dr && dr[2] > 1) { flankPath(dr[0], dr[1], dr[0] + dr[2], dr[1] + dr[3], 1.1);
      c.strokeStyle = 'rgba(18,25,32,.4)'; c.lineWidth = 0.45; c.stroke();
      const hp = surfPt(dr[0] + dr[2] - 1.5, dr[1] + dr[3] * 0.52, sgn);
      c.strokeStyle = 'rgba(18,25,32,.65)'; c.lineWidth = 0.55;
      c.beginPath(); c.moveTo(hp[0] - 0.9 * fv, hp[1]); c.lineTo(hp[0] + 0.9 * fv, hp[1]); c.stroke(); }
    c.strokeStyle = 'rgba(18,25,32,.3)'; c.lineWidth = 0.4;
    for (const sx of (g.seams || [])) { c.beginPath();
      for (let k = 0; k <= 6; k++) { const p = surfPt(sx + k * 0.1, lerp(S.top + 1.2, S.bot - 0.6, k / 6), sgn);
        k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
      c.stroke(); }
    if (g.ems) { const p = surfPt(-7.8, -4.2, sgn); // étoile de vie sur le flanc
      c.fillStyle = L ? L.b : '#1f5fb8';
      for (let k = 0; k < 3; k++) { sv(c); c.translate(p[0], p[1]); c.scale(Math.max(fv, 0.4), 1); c.rotate(k * PI / 3); c.fillRect(-0.55, -2, 1.1, 4); rs(c); } }
    if (g.vipx) { const p = P(-37.6, sgn * 0.5, -12.4); // blason champagne sur la dérive
      sv(c); c.translate(p[0], p[1]); c.scale(Math.max(fv, 0.35), 1); c.rotate(PI / 4);
      c.strokeStyle = '#cdb27a'; c.lineWidth = 0.55; c.strokeRect(-1.7, -1.7, 3.4, 3.4);
      c.fillStyle = '#cdb27a'; c.fillRect(-0.55, -0.55, 1.1, 1.1); rs(c);
      line3([24.6, 0, 1.8], [27.4, 0, 1.2], '#8d97a3', 0.5); } // pitot
  }
  { // immatriculation + surnom : lisibles des deux côtés, jamais en miroir
    const reg = (sp.reg || '').split('\n')[0], nick = (sp.reg || '').split('\n')[1];
    const alpha = clamp((fv - 0.16) / 0.3, 0, 1);
    if (alpha > 0) {
      c.globalAlpha = alpha; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (reg && g.rx != null) {
        const p = surfPt(g.rx + 2.2, g.ry - (tier >= 1 || sp.gold ? 0.95 : 0), sgn);
        sv(c); c.translate(p[0], p[1]); c.scale(clamp(fv, 0.34, 1), 1);
        c.font = '600 2.55px Arial, sans-serif';
        c.fillStyle = (L ? lum(L.a) > 0.6 : ty === 'o' || ty === 'h19') ? 'rgba(28,35,42,.85)' : 'rgba(255,255,255,.9)';
        c.fillText(reg, 0, 0); rs(c);
      }
      if (nick && g.win && g.win.length) {
        const wv = g.win[0], p = surfPt(wv[0] + wv[2] / 2 - 1, wv[1] + wv[3] + 2.15, sgn);
        sv(c); c.translate(p[0], p[1]); c.scale(clamp(fv, 0.34, 1), 1);
        c.font = 'italic 600 2.4px Georgia, serif';
        c.fillStyle = (L ? lum(L.a) > 0.6 : lum(colMain) > 0.6) ? 'rgba(28,35,42,.85)' : 'rgba(255,250,236,.92)';
        c.fillText(nick, 0, 0, 22); rs(c);
      }
      c.globalAlpha = 1;
    }
  }

  /* ---- équipements du modèle + pièces de boutique, en primitives projetées ---- */
  const pips = (u, yy, id) => { if (fv < 0.2) return; const p = surfPt(u, yy, sgn);
    sv(c); c.translate(p[0], p[1]); c.scale(fv, 1); lvlPips(c, 0, 0, lvOf(id)); rs(c); };
  if (g.winch) { // treuil tribord au-dessus de la porte
    box3(-4.5, 4.5, -W * 1.04, -W * 0.52, -13.6, -11.3, '#4a535a', 0);
    box3(-4.5, 4.5, -W * 1.05, -W * 1.0, -12.9, -12.3, '#c8ef1e', 0);
    line3([3.6, -W * 1.0, -11.3], [3.6, -W * 1.0, -9.5], '#2b3238', 0.5);
    const hp = P(3.6, -W * 1.0, -9.3); c.fillStyle = '#ffb300'; c.fillRect(hp[0] - 0.6, hp[1] - 0.5, 1.2, 1);
    sphere3(12.5, -W * 0.55, 9.2, 1.25, '#e8e2cc', false);
  }
  if (g.flir) sphere3(14.6, 0, 8.9, 1.75, '#e9ecee', true);
  if (g.spot) { box3(6, 9.4, -1.7, 1.7, 8.2, 10, '#4a535a', 0); sphere3(9.7, 0, 9.1, 0.95, '#fff3c4', false); }
  if (g.cam) { line3([14.4, 0, 6.6], [15.3, 0, 8.4], '#3a4248', 0.8); sphere3(15.7, 0, 10.1, 2.5, '#eef1f3', true); }
  if (g.tank) { capsuleU(-9, 12, 0, 10.3, 1.95, '#c93a30', '#f2c230');
    line3([-2, 0, 12.1], [-3, 0, 13.8], '#2b3238', 0.7); }
  if (g.hook) { line3([-1, 0, -4.5], [-1, 0, 6.4], '#3a4248', 0.5);
    box3(-2.7, 0.7, -1.5, 1.5, 6.2, 8.9, '#f2c230', 0);
    const hp = P(-1, 0, 9.9); c.strokeStyle = '#2b3238'; c.lineWidth = 0.65;
    c.beginPath(); c.arc(hp[0], hp[1], 1, 0, PI); c.stroke(); }
  if (g.gear === 'r') for (const u of [-6.5, 11.5]) capsuleU(u - 4.4, u + 4.4, 0, S.bot + 0.5, 1.15, '#1d2c46', '#cdb27a');
  /* -63 : équipement dimensionné par niveau — la taille dit le niveau (niv.1→2→3→5→10
     nettement croissante), la couleur dit le prestige (cycle de 10). Primitives projetées
     ancrées à la cellule : même skin à tous les angles, rien de détaché. */
  const pk = id => { const t = prestStep(lvOf(id)); return { t, f: 0.7 + 0.09 * t, col: prestCol(lvOf(id)) }; };
  if (parts & 1) { const { t, f, col } = pk('rev'); // turbine : échappements + admission
    for (const side of [-1, 1]) { const vv = side * W * 0.74;
      box3(-13.5 - 2.2 * f, -6.5, vv - 1.5 * f, vv + 1.5 * f, -8.4 - 0.9 * f, -4.8, '#2e3339', 0); // tuyère
      box3(-13.5 - 2.2 * f, -12.6 - 2.2 * f, vv - 1.1 * f, vv + 1.1 * f, -8 - 0.9 * f, -5.2, '#15181c', 0);
      box3(-7.5, -1.5, vv - 1.3 * f, vv + 1.3 * f, -14.6 - 1.4 * f, -11.6, '#454e57', 0); } // admission sur capot
    if (fv > 0.18) { c.fillStyle = 'rgba(10,14,18,.85)';
      for (let k = 0; k < 2 + Math.ceil(t / 2); k++) { const pp = surfPt(-6.8 + k * 1.5, -13.1 - 0.7 * f, sgn); c.fillRect(pp[0] - 0.5 * fv, pp[1] - 1.5 * f, 1 * fv, 3 * f); } }
    const fp = P(-14.6 - 2.2 * f, sgn * W * 0.82, -6); c.fillStyle = 'rgba(255,140,40,.95)';
    ell(c, fp[0], fp[1], (0.8 + 0.55 * f) * Math.max(fv, 0.4), 0.65 + 0.5 * f); c.fill();
    c.fillStyle = col; circ(c, fp[0], fp[1], 0.4 + 0.3 * f); c.fill(); }
  if ((parts & 2) && !g.tank) { const { t, f, col } = pk('off'); // réservoir ventral + jauge
    const u0 = -8 - 2.5 * f, u1 = 8 + 3.5 * f, yy = 10.6 + 0.8 * f, r = 1.9 * f + 0.5;
    for (const uu of [-4, 3.5]) line3([uu, 0, S.bot - 0.6], [uu, 0, yy - r * 0.4], '#2b3238', 0.9 + 0.5 * f); // sangles
    capsuleU(u0, u1, 0, yy, r, '#565d64', col);
    const gp = P(u1 - 3.2, sgn * r * 0.55, yy); circ(c, gp[0], gp[1], 1.05 * f + 0.35); // jauge
    c.fillStyle = '#f4f1ea'; c.fill(); c.strokeStyle = '#232a30'; c.lineWidth = 0.5; c.stroke();
    c.strokeStyle = '#c0392b'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(gp[0], gp[1]);
    c.lineTo(gp[0] + Math.cos(-0.6 - t * 0.16) * (0.8 * f + 0.2) * Math.max(fv, 0.4), gp[1] + Math.sin(-0.6 - t * 0.16) * (0.8 * f + 0.2)); c.stroke();
    const cp = P(u0 + 3, 0, yy - r - 0.5); c.fillStyle = col; circ(c, cp[0], cp[1], 0.75 * f + 0.25); c.fill(); } // bouchon
  if (parts & 4) { const { t, f, col } = pk('vip'); // projecteur + accueil VIP
    box3(6.5, 10.5 + 2.4 * f, -2 * f, 2 * f, 8.6, 10.4 + 1.6 * f, '#2e3339', 0);
    sphere3(11 + 2.4 * f, 0, 9.6 + 0.8 * f, 1.15 * f + 0.45, '#fff3c4', false);
    const night = typeof TINT !== 'undefined' && TINT && typeof GQ !== 'undefined' && GQ > 0.25;
    if (night || t >= 5) { const a = P(11.8 + 2.4 * f, 0, 9.8 + 0.8 * f), b2 = P(30 + 7 * f, 0, 15.5);
      const gr = c.createLinearGradient(a[0], a[1], b2[0], b2[1]);
      gr.addColorStop(0, 'rgba(255,240,190,' + (night ? 0.5 : 0.16) + ')'); gr.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(a[0], a[1]);
      c.lineTo(b2[0], b2[1] - (3 + 2.6 * f)); c.lineTo(b2[0], b2[1] + (3 + 2.6 * f)); c.closePath(); c.fill(); } }
  if (parts & 8) { const { t, f, col } = pk('radio'); // coordination radio : antenne + ondes
    line3([-13, 0, 1.5], [-15 - 1.6 * f, 0, 4.5 + 2.6 * f], '#22262b', 0.7 + 0.4 * f);
    line3([-13.8, 0, 3.2], [-16.4 - 1.6 * f, 0, 3.2], '#22262b', 0.55);
    const ap = P(-15 - 1.6 * f, 0, 5 + 2.6 * f); c.fillStyle = '#d64545'; circ(c, ap[0], ap[1], 0.6 + 0.35 * f); c.fill();
    c.strokeStyle = col; c.lineWidth = 0.55 + 0.3 * f;
    for (let k = 0; k < Math.min(5, 1 + Math.ceil(t / 2)); k++) { c.beginPath(); c.arc(ap[0], ap[1], 2 + k * 2.1, -0.7, 0.9); c.stroke(); } }
  if (parts & 32) { const { t, f, col } = pk('bst'); // pilote automatique : dôme, antennes, écran
    const p = P(-2.5, 0, -13.4 - 0.8 * f); ell(c, p[0], p[1], (3.4 * f + 1) * (0.45 + 0.55 * fv), 2 * f + 0.6);
    c.fillStyle = matShade('#2b3542', -0.3, -0.7, 0.6, 1); c.fill();
    c.strokeStyle = col; c.lineWidth = 0.7 + 0.4 * f; c.stroke();
    c.fillStyle = '#7fd1ff'; circ(c, p[0], p[1] - 0.4, 0.7 * f + 0.3); c.fill();
    for (let k = 0; k < Math.min(4, 1 + Math.ceil(t / 3)); k++)
      line3([-6.5 + k * 2.6, 0, -12.6], [-7.3 + k * 2.6, 0, -15.4 - 1.8 * f], '#22262b', 0.55 + 0.25 * f);
    if (fv > 0.2) { const ep = surfPt(N - 6.2, -3.4, sgn); // écran cockpit lumineux
      c.fillStyle = 'rgba(90,220,190,.92)'; rr(c, ep[0] - (1.6 * f + 0.6) * fv, ep[1] - 1.1 * f, (3.2 * f + 1.2) * fv, 2.2 * f, 0.5); c.fill();
      c.strokeStyle = col; c.lineWidth = 0.55; c.stroke(); } }
  if (parts & 64) { const { t, f, col } = pk('hq'); // carénage transmission + ailettes
    box3(-9.5 - 1.5 * f, 2.5 + 2.5 * f, -W * (0.5 + 0.16 * f), W * (0.5 + 0.16 * f), -14.6 - 1.3 * f, -10.2, '#454e57', 0);
    box3(-9.5 - 1.5 * f, 2.5 + 2.5 * f, sgn * W * (0.5 + 0.16 * f) - 0.35, sgn * W * (0.5 + 0.16 * f) + 0.35, -11.8, -10.9, col, 0);
    if (fv > 0.18) { c.fillStyle = 'rgba(16,22,28,.55)';
      for (let k = 0; k < 3 + Math.ceil(t / 2); k++) { const pp = surfPt(-8 + k * 2.2, -13.2 - 0.65 * f, sgn); c.fillRect(pp[0] - 0.45 * fv, pp[1] - 1.4 * f, 0.9 * fv, 2.8 * f); } } }
  if (parts & 128) { const { t, f, col } = pk('winch'); // treuil : bras, tambour, câble, crochet
    const vv = -W * (0.98 + 0.34 * f), u1 = 2.5 + 2.6 * f;
    box3(-5.5, u1, vv, -W * 0.45, -14.4 - 1.1 * f, -11.4, '#4a535a', 0); // bras + carter
    box3(-5.5, u1, vv - 0.4, vv + 0.4, -12.6, -11.7, col, 0);
    line3([-4.5, -W * 0.5, -8.5], [u1 - 0.6, vv + 0.6, -13.6 - 1.1 * f], '#2b3238', 0.8 + 0.45 * f); // hauban
    const dp = P(u1 - 1.6, vv + 1.2, -12.9 - 0.55 * f); ell(c, dp[0], dp[1], (1.7 * f + 0.6) * Math.max(fv, 0.45), 1.7 * f + 0.6);
    c.fillStyle = '#232a30'; c.fill(); c.strokeStyle = col; c.lineWidth = 0.7; c.stroke(); // tambour
    const cable = 3.4 + 3.4 * f;
    line3([u1 - 0.4, vv + 0.8, -11.4], [u1 - 0.4, vv + 0.8, -11.4 + cable], '#1d2228', 0.55 + 0.35 * f);
    const hp = P(u1 - 0.4, vv + 0.8, -10.9 + cable);
    c.fillStyle = '#ffb300'; rr(c, hp[0] - (0.9 * f + 0.4), hp[1] - (0.8 * f + 0.3), 1.8 * f + 0.8, 1.6 * f + 0.6, 0.4); c.fill();
    c.strokeStyle = '#2b3238'; c.lineWidth = 0.7 + 0.4 * f;
    c.beginPath(); c.arc(hp[0], hp[1] + 1.5 * f + 0.7, 1.05 * f + 0.4, 0.3, 5.6); c.stroke(); }
  if (parts & 256) { const { t, f, col } = pk('hook'); // crochet ventral cargo
    box3(-3 * f - 0.8, 3 * f + 0.8, -2 * f - 0.5, 2 * f + 0.5, S.bot - 0.8, S.bot + 1.1 * f + 0.6, '#39424a', 0); // platine
    const drop = 2.2 + 2.8 * f;
    line3([0, 0, S.bot + 0.8], [0, 0, S.bot + 0.8 + drop], '#2b3238', 0.65 + 0.4 * f);
    box3(-1.9 * f - 0.5, 1.9 * f + 0.5, -1.6 * f - 0.4, 1.6 * f + 0.4, S.bot + 0.8 + drop, S.bot + 0.8 + drop + 2.3 * f + 0.7, col, 0);
    const hp = P(0, 0, S.bot + 2.2 + drop + 2.3 * f);
    c.strokeStyle = '#232a30'; c.lineWidth = 0.8 + 0.5 * f;
    c.beginPath(); c.arc(hp[0], hp[1], 1.25 * f + 0.45, 0.25, 5.7); c.stroke(); }
  if (parts & 512) { const { t, f, col } = pk('float'); // flotteurs + jambes
    for (const side of [-1, 1]) { const vv = side * W * (0.98 + 0.22 * f), yy = 12.4 + 0.7 * f, r = 2.15 * f + 0.55;
      for (const uu of [-6, 8]) line3([uu, side * W * 0.55, S.bot - 1.2], [uu, vv, yy - r * 0.5], '#39424a', 0.85 + 0.5 * f);
      capsuleU(-13 - 3.6 * f, 14 + 4.4 * f, vv, yy, r, '#eef2f4', col); } }
  if (parts & 1024) { const pkS = pk('ski'), { t, col } = pkS, f = pkS.f * 0.84; // -64 panier un peu moins dominant, toujours dimensionné par niveau
    for (const side of [-1, 1]) { const vv = side * W * (1.0 + 0.2 * f);
      const a = P(-15 - 2 * f, vv, 13.8 + 0.5 * f), b2 = P(17 + 3 * f, vv, 13.8 + 0.5 * f), d = P(20.5 + 3.4 * f, vv, 10.8);
      c.strokeStyle = col; c.lineWidth = 1.5 + 1.1 * f;
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b2[0], b2[1]); c.quadraticCurveTo(b2[0] + (d[0] - b2[0]) * 0.7, 13.8 + 0.5 * f, d[0], d[1]); c.stroke(); }
    if (fv > 0.16) { const vv = sgn * W * (0.98 + 0.2 * f); // panier sur le flanc proche
      box3(-10.5, 3.5 + 2 * f, Math.min(vv, sgn * W * 0.72), Math.max(vv, sgn * W * 0.72), 3.8, 8.6 + 1.2 * f, '#39424a', 0);
      const SC = ['#ffd23f', '#3fa7ff', '#ff4f6d', '#ffffff', '#2fbf71'];
      for (let k = 0; k < Math.min(6, 2 + Math.ceil(t / 2)); k++) { // skis debout dans le panier
        const uu = -9 + k * 2.5, p0 = P(uu, vv, 8.2 + 1.2 * f), p1 = P(uu + 1.6, vv, 0.2 - 1.4 * f);
        c.strokeStyle = SC[k % 5]; c.lineWidth = 0.95 + 0.55 * f;
        c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); } } }
  if (parts & 2048) { const { t, f, col } = pk('cam'); // boule optique sous le nez
    line3([13.6, 0, 5.6], [15, 0, 8.2], '#2b3238', 1 + 0.7 * f);
    sphere3(15.6, 0, 10 + 0.9 * f, 2.15 * f + 0.75, '#eef1f3', true);
    const rp = P(15.6, sgn * (2.15 * f + 0.75) * 0.8, 10 + 0.9 * f);
    c.strokeStyle = col; c.lineWidth = 0.65 + 0.4 * f; c.beginPath(); c.arc(rp[0], rp[1], 1.15 * f + 0.4, 0, TAU); c.stroke(); }
  /* seat : sièges cuir aux hublots + liseré (dessinés avec le flanc) */
  if (parts & 8192) { const { t, f, col } = pk('radar'); // dôme radar météo
    box3(-16.5 - 1.6 * f, -10.5 + 1.2 * f, -2.6 * f - 0.7, 2.6 * f + 0.7, -11.6, -9.8, '#39424a', 0); // embase
    const p = P(-13.5 - 0.2 * f, 0, -12.2 - 1.1 * f);
    ell(c, p[0], p[1], (3.3 * f + 1.1) * (0.45 + 0.55 * fv), 2.5 * f + 0.8);
    c.fillStyle = matShade('#e9edf0', -0.3, -0.7, 0.6, 1); c.fill();
    c.strokeStyle = col; c.lineWidth = 0.75 + 0.45 * f; c.stroke();
    c.fillStyle = col; circ(c, p[0], p[1] - 0.5, 0.75 * f + 0.35); c.fill();
    c.strokeStyle = col; c.lineWidth = 0.55 + 0.3 * f;
    for (let k = 0; k < Math.min(4, 1 + Math.ceil(t / 3)); k++) { c.beginPath(); c.arc(p[0], p[1] - 0.5, 2.6 * f + 1.4 + k * 2.2, -2.4, -1.2); c.stroke(); } }
  if (parts & 16384) { const pkF = pk('filter'), { t, col } = pkF, f = pkF.f * 0.85; // -64 filtre un peu moins massif, toujours dimensionné par niveau
    for (const side of [-1, 1]) { const vv = side * W * (0.68 + 0.2 * f);
      box3(-15.5 - 1.8 * f, -9 + 1.2 * f, vv - 1.5 * f, vv + 1.5 * f, -3.8 - 0.9 * f, 2.2 + 0.8 * f, '#3c4349', 0);
      box3(-15.5 - 1.8 * f, -9 + 1.2 * f, vv + side * 1.5 * f - 0.35, vv + side * 1.5 * f + 0.35, -3.8 - 0.9 * f, -2.9 - 0.9 * f, col, 0); }
    if (fv > 0.16) { c.fillStyle = 'rgba(220,232,240,.75)';
      const nSlat = 3 + Math.ceil(t / 1.6);
      for (let k = 0; k < nSlat; k++) { const pp = surfPt(-14.6 - 1.2 * f + k * (6.4 + 2.6 * f) / Math.max(1, nSlat - 1), -1 - 0.1 * f, sgn);
        c.fillRect(pp[0] - 0.42 * fv, pp[1] - (2.6 + 0.8 * f), 0.85 * fv, 5.2 + 1.6 * f); } } }
  // feux de position : vert tribord, rouge bâbord, blanc en queue
  for (const [v, col] of [[-W * 0.96, '#7dff8a'], [W * 0.96, '#ff5a4e']]) {
    if (D(g.gx, v) < -3) continue;
    const p = P(g.gx, v, g.gy); c.fillStyle = col; circ(c, p[0], p[1], 0.58); c.fill();
  }
  { const p = P(g.sx, 0, g.sy + 0.8); c.fillStyle = '#ffffff'; circ(c, p[0], p[1], 0.48); c.fill(); }

  /* ---- mât, plateau cyclique, tête et pales / disque selon le mode ---- */
  const ROT = g.rot || [[g.hx, g.hy, g.R, g.cowl[1]]];
  const spdK = (parts & 16) ? pk('spd') : null; // -63 pales carbone dimensionnées
  for (let ri = ROT.length - 1; ri >= 0; ri--) {
    const hx = ROT[ri][0], hy = ROT[ri][1], R = ROT[ri][2], mb = ROT[ri][3] != null ? ROT[ri][3] : g.cowl[1];
    const hp = P(hx, 0, hy);
    c.fillStyle = '#333c43'; c.fillRect(hp[0] - 0.9, hy, 1.8, mb - hy + 0.6); // mât
    ell(c, hp[0], mb - 0.9, 2.35, 0.62); c.fillStyle = '#5c666e'; c.fill(); // plateau cyclique
    ell(c, hp[0], mb - 1.5, 1.8, 0.5); c.fillStyle = '#454f57'; c.fill();
    for (const dv of [-1.6, 1.6]) line3([hx, dv, mb - 1.2], [hx + dv * 0.4, dv * 0.5, hy + 0.7], '#2c3338', 0.42); // biellettes
    if (mode === 'disc') {
      ell(c, hp[0], hy, R, R * 0.105); c.fillStyle = 'rgba(36,44,52,.15)'; c.fill();
      ell(c, hp[0], hy, R * 0.985, R * 0.098); c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = 0.5; c.stroke();
      ell(c, hp[0], hy + 0.35, R * 0.96, R * 0.09); c.strokeStyle = 'rgba(20,26,32,.18)'; c.stroke();
      c.strokeStyle = spdK ? 'rgba(16,20,24,.78)' : 'rgba(28,34,40,.5)'; c.lineWidth = spdK ? 1.7 + 1.9 * spdK.f : 1.35; c.beginPath();
      for (const off of [0.6, 0.6 + PI / 2]) {
        const du = R * Math.cos(off) * (off > 1 ? 0.62 : 1), dv = R * Math.sin(off) * (off > 1 ? 0.62 : 1);
        const ex = du * cy + dv * sy, ey = dv * 0.105;
        c.moveTo(hp[0] - ex, hy - ey); c.lineTo(hp[0] + ex, hy + ey);
      }
      c.stroke();
      if (spdK) { c.fillStyle = spdK.col; // embouts rayés dans le disque
        for (const off of [0.6, 0.6 + PI, 0.6 + PI / 2, 0.6 + 3 * PI / 2]) {
          const kk = off > 2 ? 0.62 : 1, du = R * 0.93 * kk * Math.cos(off), dv = R * 0.93 * kk * Math.sin(off);
          circ(c, hp[0] + du * cy + dv * sy, hy + dv * 0.105, 0.9 + 0.85 * spdK.f); c.fill(); } }
    } else if (mode === 'parked') {
      const blade = (du, dv, droop) => {
        const tip = P(hx + du, dv, hy + droop), mid = P(hx + du * 0.55, dv * 0.55, hy + droop * 0.45);
        const bw = spdK ? 0.55 + 1.05 * spdK.f : 0.55; // corde de pale croissante
        c.fillStyle = spdK ? '#14181d' : '#272d32'; c.beginPath();
        c.moveTo(hp[0], hy - bw); c.quadraticCurveTo(mid[0], mid[1] - bw * 1.15, tip[0], tip[1] - bw * 0.8);
        c.lineTo(tip[0], tip[1] + bw * 0.9); c.quadraticCurveTo(mid[0], mid[1] + bw * 1.3, hp[0], hy + bw * 1.1); c.closePath(); c.fill();
        if (spdK) { // embout rayé : bandes prestige + blanc, nombre selon niveau
          const nb = 2 + Math.ceil(spdK.t / 3);
          for (let k = 0; k < nb; k++) { const fr2 = 0.99 - k * 0.045, tp = P(hx + du * fr2, dv * fr2, hy + droop * fr2);
            c.fillStyle = k % 2 ? '#f4f1ea' : spdK.col;
            c.fillRect(tp[0] - (0.75 + 0.5 * spdK.f), tp[1] - bw * 0.85, 1.5 + spdK.f, bw * 1.7); } }
        else { c.fillStyle = 'rgba(255,255,255,.8)';
          const tp = P(hx + du * 0.94, dv * 0.94, hy + droop * 0.94);
          c.fillRect(tp[0] - 0.7, tp[1] - 0.35, 1.4, 0.7); }
      };
      if (sy > 0.22) { c.globalAlpha = sy; blade(0, -R * 0.97, 1.1); blade(0, R * 0.97, 1.1); c.globalAlpha = 1; }
      blade(-R * 0.97, 0, 1.5); blade(R * 0.97, 0, 1.5);
    }
    const hubW = (spdK ? 3.4 + 2.6 * spdK.f : 2.8) * (0.62 + 0.38 * fv), hubH = spdK ? 1.5 + 1.5 * spdK.f : 1.9;
    c.fillStyle = gt ? '#d8a920' : spdK ? '#1b2127' : '#2c3338';
    rr(c, hp[0] - hubW, hy - hubH / 2, hubW * 2, hubH, hubH * 0.42); c.fill(); // tête / carénage rotor
    if (spdK) { c.fillStyle = spdK.col; c.fillRect(hp[0] - hubW, hy + hubH * 0.22, hubW * 2, 0.55 + 0.4 * spdK.f); }
    c.fillStyle = gt ? '#ffe680' : '#59636b'; circ(c, hp[0], hy - hubH / 2 - 0.35, spdK ? 0.8 + 0.65 * spdK.f : 1); c.fill();
  }
  rs(c);
}
function drawHeliTurnRaw(c, sp, x, y, dir, tilt, spin, clock, seed, bank, bodyOnly) {
  heliSkinDraw(c, sp, x, y, dir, tilt * clamp(dir, -1, 1) + (bank || 0), bodyOnly ? (spin ? 'none' : 'parked') : (spin ? 'disc' : 'parked'));
}
function turnOverlayAt(c, sp, x, y, dir, tilt, spin, clock, seed, bank) {
  sv(c); c.translate(x, y); turnOverlay(c, sp, dir, tilt, spin, clock, seed, bank); rs(c);
}
function turnOverlay(c, sp, dir, tilt, spin, clock, seed, bank) {
  const s = sp.s, g = sp.g;
  const cy = clamp(dir, -1, 1), sy = Math.sqrt(Math.max(0, 1 - cy * cy));
  const rot = tilt * cy + (bank || 0), W = (SKIN_GEO[sp.ty || 'l'] || SKIN_GEO.l)[4];
  const P = (u, v, yy) => [u * cy + v * sy, yy];
  sv(c); if (rot) c.rotate(rot); c.scale(s, s); c.lineCap = 'round'; c.lineJoin = 'round';
  if (!spin || !g) { rs(c); return; }
  const ROT = g.rot || [[g.hx, g.hy, g.R]];
  for (let ri = ROT.length - 1; ri >= 0; ri--) {
    const hx = ROT[ri][0] * cy, hy = ROT[ri][1], R = ROT[ri][2], ry = R * 0.105;
    ell(c, hx, hy, R, ry); c.fillStyle = 'rgba(32,40,48,.14)'; c.fill();
    ell(c, hx, hy, R * 0.985, ry * 0.92); c.strokeStyle = 'rgba(255,255,255,.32)'; c.lineWidth = 0.5; c.stroke();
    const a = (ROTOV !== null ? ROTOV : clock * 38 + seed) + ri * 0.8, slow = RPMV < 0.62;
    for (let q = slow ? 0 : 2; q >= 0; q--) {
      const b = a - q * 0.16;
      c.strokeStyle = q ? 'rgba(28,34,40,' + (0.16 / q).toFixed(3) + ')' : slow ? 'rgba(28,34,40,.8)' : 'rgba(28,34,40,.55)';
      const spdL = (window.HT_PARTS & 16) ? Math.max(1, (window.HT_LVL || {}).spd | 0) : 0, spdF = spdL ? 0.7 + 0.09 * prestStep(spdL) : 0;
      c.lineWidth = (q ? 1.55 : slow ? 1.3 : 1.05) + (spdL ? 1.9 * spdF : 0);
      c.beginPath();
      for (const off of [0, PI / 2]) {
        const du = R * Math.cos(b + off) * (off ? 0.62 : 1), dv = R * Math.sin(b + off) * (off ? 0.62 : 1);
        const ex = du * cy + dv * sy, ey = dv * 0.105;
        c.moveTo(hx - ex, hy - ey); c.lineTo(hx + ex, hy + ey);
      }
      c.stroke();
      if (!q && (window.HT_PARTS & 16)) { // embouts rayés des pales carbone
        const L2 = Math.max(1, (window.HT_LVL || {}).spd | 0), f2 = 0.7 + 0.09 * prestStep(L2);
        for (const off of [0, PI]) for (let k = 0; k < 3; k++) {
          const fr2 = 0.97 - k * 0.05, du = R * fr2 * Math.cos(b + off), dv = R * fr2 * Math.sin(b + off);
          c.fillStyle = k % 2 ? '#f4f1ea' : prestCol(L2);
          circ(c, hx + du * cy + dv * sy, hy + dv * 0.105, 0.95 + 0.8 * f2); c.fill();
        }
      }
    }
    const spdL2 = (window.HT_PARTS & 16) ? Math.max(1, (window.HT_LVL || {}).spd | 0) : 0, hubF = spdL2 ? 0.7 + 0.09 * prestStep(spdL2) : 0;
    c.fillStyle = sp.gold ? '#d8a920' : spdL2 ? '#1b2127' : '#2c3338';
    rr(c, hx - (2.3 + 2.2 * hubF), hy - (0.85 + 0.75 * hubF), 4.6 + 4.4 * hubF, 1.7 + 1.5 * hubF, 0.75); c.fill();
    if (spdL2) { c.fillStyle = prestCol(spdL2); c.fillRect(hx - (2.3 + 2.2 * hubF), hy + 0.3 + 0.4 * hubF, 4.6 + 4.4 * hubF, 0.5 + 0.4 * hubF); }
    c.fillStyle = sp.gold ? '#ffe680' : '#59636b'; circ(c, hx, hy - 1, 1); c.fill();
  }
  if (!REDUCED && tilt !== 0) { // échappement derrière la tuyère projetée
    const ep = P(g.ex, -W * 0.4, g.ey);
    c.fillStyle = 'rgba(120,118,115,.5)';
    for (let q = 0; q < 2; q++) {
      const ph = (clock * 1.9 + q * 0.5 + seed * 0.37) % 1;
      c.globalAlpha = 0.3 * (1 - ph);
      ell(c, ep[0] - cy * ph * 8, ep[1] - 0.5 - ph * 2.6, 1.1 + ph * 2.6, 0.9 + ph * 1.6); c.fill();
    }
    c.globalAlpha = 1;
  }
  const bp = (clock * 1.25 + seed * 0.29) % 1;
  if (bp < 0.14) {
    const L = lampSpr(false), k = (1 - bp / 0.14) * 9 * Math.max(0.7, s) / s;
    const p1 = P(g.bx, 0, g.by), p2 = P(g.b2x, 0, g.b2y);
    c.drawImage(L.cv, p1[0] - k / 2, p1[1] - k / 2, k, k);
    c.drawImage(L.cv, p2[0] - k / 2, p2[1] - k / 2, k, k);
  }
  const fp = (clock * 0.8 + seed * 0.53) % 1;
  if (fp < 0.05 || (fp > 0.1 && fp < 0.15)) {
    const L = lampSpr(true), k = 11 * Math.max(0.7, s) / s, p = P(g.sx, 0, g.sy);
    c.drawImage(L.cv, p[0] - k / 2, p[1] - k / 2, k, k);
  }
  rs(c);
}
/* Corps en cache par lacet quantifié (pas de 4,5°, profil 0° et 180° inclus) et par
   skin, dans un cache LRU global borné ; rotor, échappement et feux restent dynamiques. */
const skinTurnCache = new Map();
function drawHeliTurn(c, sp, x, y, dir, tilt, spin, clock, seed, bank) {
  const yaw = Math.acos(clamp(dir, -1, 1)), step = Math.round(yaw / (PI / 40));
  const q = Math.cos(step * PI / 40);
  const effParts = sp.parts != null ? sp.parts : partsForMission(window.HT_PARTS | 0, sp.mission);
  const key = (sp.skinKey || sp.ty + sp.s) + '|' + step + '|' + (spin ? 1 : 0) + '|' +
    (typeof GQ !== 'undefined' && TINT ? GQ * 2 + LT.eve : 0) + '|' + DPR + '|' + effParts + '|' + (window.HT_LVLSIG || '');
  let o = skinTurnCache.get(key);
  if (o) { skinTurnCache.delete(key); skinTurnCache.set(key, o); }
  else {
    const s = sp.s, g = sp.g, ty = sp.ty || 'l', geo = SKIN_GEO[ty] || SKIN_GEO.l;
    const sy = Math.sin(step * PI / 40);
    const tail = Math.min(g.boom[2], g.fin[2]) - 2, nose = geo[0] + 3;
    const rotR = spin ? 3 : (g.rot ? Math.max(...g.rot.map(r => Math.abs(r[0]) + r[2])) : Math.abs(g.hx) + g.R);
    const xMin = Math.min(tail * q, nose * q, -geo[4] * sy, spin ? -3 : -rotR * Math.abs(q) - geo[4] * sy) - 3;
    const xMax = Math.max(tail * q, nose * q, geo[4] * sy, spin ? 3 : rotR * Math.abs(q) + geo[4] * sy) + 3;
    const yMin = Math.min(g.fin[3], g.hy - 3, g.by - 2) - 5, yMax = 21; // -63 équipement
    o = mk((xMax - xMin) * s, (yMax - yMin) * s);
    o.ox = -xMin * s; o.oy = -yMin * s;
    const oldParts = window.HT_PARTS; window.HT_PARTS = effParts;
    try { heliSkinDraw(o.c, sp, o.ox, o.oy, q, 0, spin ? 'none' : 'parked'); }
    finally { window.HT_PARTS = oldParts; }
    o.c = null;
    if (skinTurnCache.size > 260) skinTurnCache.delete(skinTurnCache.keys().next().value);
    skinTurnCache.set(key, o);
  }
  const rot = tilt * clamp(dir, -1, 1) + (bank || 0);
  if (rot) { sv(c); c.translate(x, y); c.rotate(rot); c.drawImage(o.cv, -o.ox, -o.oy, o.w, o.h); rs(c); }
  else c.drawImage(o.cv, x - o.ox, y - o.oy, o.w, o.h);
  if (spin) turnOverlayAt(c, sp, x, y, dir, tilt, spin, clock, seed, bank);
}
function drawHeli(c, sp, x, y, dir, tilt, spin, clock, seed, bank) {
  // tous les caps, profil compris, passent par le même modèle et le même cache
  drawHeliTurn(c, sp, x, y, dir, tilt, spin, clock, seed, bank || 0);
}
// souffle du rotor (k : 0..1) : embruns et ronds sur l'eau, neige soulevée, sable ou poussière
function dust(c, x, y, k, clock, seed, mode, col) {
  if (k <= 0.02) return;
  if (mode === 'spray') {
    c.lineWidth = 1; c.strokeStyle = '#ffffff';
    for (let q = 0; q < 3; q++) { const ph = (clock * 1.1 + q / 3 + seed * 0.13) % 1; c.globalAlpha = k * 0.6 * (1 - ph); ell(c, x, y + 1, 8 + ph * 28, 2 + ph * 5); c.stroke(); }
    c.fillStyle = '#f4fbff';
    for (let q = 0; q < 6; q++) {
      const ph = (clock * 1.7 + q / 6 + seed * 0.17) % 1, side = q % 2 ? 1 : -1;
      c.globalAlpha = k * 0.45 * (1 - ph); ell(c, x + side * (10 + ph * 26), y - 1 - ph * 8 + (q % 3), 2.5 + ph * 6, 1.4 + ph * 3); c.fill();
    }
  } else {
    const n = mode === 'snow' ? 7 : 5, big = mode === 'snow' ? 1.3 : 1;
    c.fillStyle = mode === 'snow' ? '#ffffff' : mode === 'sand' ? '#ead6aa' : col;
    for (let q = 0; q < n; q++) {
      const ph = (clock * 1.6 + q / n + seed * 0.13) % 1, side = q % 2 ? 1 : -1;
      c.globalAlpha = k * (mode === 'snow' ? 0.65 : 0.5) * (1 - ph);
      ell(c, x + side * (10 + ph * 24), y - ph * (mode === 'snow' ? 7 : 4) - (q % 3) * 0.8, (3 + ph * 5.5) * big, (1.6 + ph * 2.4) * big); c.fill();
    }
  }
  c.globalAlpha = 1;
}
// camion avitailleur (citerne, cabine, gyrophare)
function fuelTruck(c, x, by) {
  ell(c, x + 21, by + 0.8, 24, 2.6); c.fillStyle = 'rgba(0,0,0,.26)'; c.fill();
  c.fillStyle = '#2a3036'; c.fillRect(x + 1, by - 5, 37, 2.5);
  rr(c, x, by - 14, 27, 10, 3.5); c.fillStyle = vgrad(c, by - 14, by - 4, ['#ffffff', '#e2e6e9', '#a7b0b7']); c.fill();
  texture(c, 0.15, () => rr(c, x, by - 14, 27, 10, 3.5), x, by - 14, 27, 10);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x + 2, by - 12.8, 23, 0.9);
  c.fillStyle = '#c62828'; c.fillRect(x, by - 8.4, 27, 1.5);
  c.strokeStyle = 'rgba(40,50,60,.3)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x + 9, by - 14); c.lineTo(x + 9, by - 4); c.moveTo(x + 18, by - 14); c.lineTo(x + 18, by - 4); c.stroke();
  c.fillStyle = '#2a3036'; c.font = '700 3.3px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('JET A-1', x + 13.5, by - 11);
  c.beginPath(); c.moveTo(x + 28.5, by - 3); c.lineTo(x + 28.5, by - 12); c.lineTo(x + 34, by - 12); c.lineTo(x + 38, by - 7); c.lineTo(x + 38.5, by - 3); c.closePath(); c.fillStyle = vgrad(c, by - 12, by - 3, ['#ffe066', '#f2b705', '#b88400']); c.fill();
  poly(c, [x + 30, by - 11, x + 33.6, by - 11, x + 36.8, by - 7.4, x + 30, by - 7.4]); c.fillStyle = vgrad(c, by - 11, by - 7.4, ['#b8d8ea', '#2a4658']); c.fill();
  c.fillStyle = '#ff9f1c'; rr(c, x + 30.5, by - 13.4, 2.6, 1.4, 0.6); c.fill();
  c.fillStyle = '#3a4248'; circ(c, x + 24, by - 4.4, 1.6); c.fill(); c.strokeStyle = '#1b1f23'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x + 24, by - 3); c.quadraticCurveTo(x + 30, by + 1, x + 41, by - 1); c.stroke();
  for (const wx of [x + 6, x + 12.5, x + 33.5]) { c.fillStyle = '#1b1f23'; circ(c, wx, by - 1.8, 2.6); c.fill(); c.fillStyle = '#9aa3aa'; circ(c, wx, by - 1.8, 1); c.fill(); }
}

/* ===================== trafic d'une ligne : une seule machine à la fois sur chaque hélisurface =====================
   Le moteur fait avancer b.rt (0..1) une fois par rotation et chaque tour complet rapporte le gain (posé à la base).
   On en tire un planning plausible : m appareils visibles (4 au plus), décalés d'un créneau (une rotation), chacun
   bouclant en m créneaux. Chaque aire ne reçoit donc qu'un appareil par créneau ; les autres attendent en stationnaire
   à l'écart, à leur altitude, puis approchent quand l'aire est libérée (le précédent a décollé).
   Phases : 0 sol base · 1 décollage · 2 croisière aller · 3 attente destination · 4 approche · 5 sol destination ·
   6 décollage + demi-tour · 7 croisière retour · 8 attente base · 9 approche + mise face au vent (et au signaleur). */
const LCYC = new Float64Array(10), LRT = new Float32Array(10).fill(-1), LLAND = new Float32Array(10).fill(NEVER), LRR = new Uint8Array(10);
// durées en créneaux : au sol, décollage, approche finale ; la croisière prend le reste (≤ 0,6), le surplus devient de l'attente
// Correction trajectoire : à rotation totale inchangée, on prend un peu d'escale/croisière pour donner du temps
// au décollage et surtout à l'approche (avant : l'approche d'un appareil seul durait 0,07 créneau et traversait
// l'écran en trombe vers le terminal). Revenus et durée totale de rotation inchangés.
const SCHED = [null, { gr: 0.12, dp: 0.09, ap: 0.11 }, { gr: 0.26, dp: 0.15, ap: 0.19 }, { gr: 0.4, dp: 0.21, ap: 0.28 }, { gr: 0.44, dp: 0.23, ap: 0.31 }];
/* Profil de vol à accélération douce : la vitesse (en fraction de la vitesse de pointe) monte en smoothstep
   sur aa, tient un palier, redescend en smoothstep sur ad, de v0 à v1. Position = intégrale exacte, donc
   accélération nulle aux deux bouts et aux raccords : aucun départ ni arrêt brutal, et les phases se
   raccordent à vitesse comparable (transition -> croisière -> freinage -> stationnaire). Le freinage est
   plus long que la mise en vitesse (ad > aa) : on ralentit tôt et progressivement avant l'aire. */
const sInt = x => { x = clamp(x, 0, 1); return x * x * x * (1 - x / 2); }; // intégrale de sstep
function vol(u, aa, ad, v0, v1) {
  u = clamp(u, 0, 1);
  const tot = aa * (1 + v0) / 2 + (1 - aa - ad) + ad * (1 + v1) / 2;
  let d;
  if (u < aa) { const x = u / aa; d = aa * (v0 * x + (1 - v0) * sInt(x)); }
  else if (u > 1 - ad) { const w = (u - 1 + ad) / ad; d = aa * (1 + v0) / 2 + (1 - aa - ad) + ad * (v1 * w + (1 - v1) * (0.5 - sInt(1 - w))); }
  else d = aa * (1 + v0) / 2 + (u - aa);
  return d / tot;
}
const glide = u => vol(u, 0.34, 0.34, 0, 0); // aller simple doux (montée, descente, pédale) : vitesse et accélération nulles aux bouts
const seg = (u, a, b) => clamp((u - a) / (b - a), 0, 1);
const schedC = [];
function schedOf(m) {
  let A = schedC[m]; if (A) return A;
  const s = SCHED[m], free = m / 2 - s.gr - s.dp - s.ap, cr = Math.min(free, 0.6), ho = free - cr;
  const d = [s.gr, s.dp, cr, ho, s.ap, s.gr, s.dp, cr, ho, s.ap];
  A = new Float32Array(11); for (let k = 0; k < 10; k++) A[k + 1] = A[k] + d[k];
  A[10] = m; schedC[m] = A; return A;
}
const HP = { ph: 0, u: 0, x: 0, y: 0, dir: 1, tilt: 0, bank: 0, air: 0 };
const PILOT = { l: [10.2, -5.6], t: [11.2, -7], o: [13.8, -7.4], v: [11.6, -6], vx: [15.2, -6.4], r: [11.2, -7], gyro: [7, -6], pis: [9, -6], grue: [16, -7], tan: [20, -7], eco: [8.4, -5.4], h19: [14.4, -7.4] };
/* Virage en volume : le cap pivote de a (±1) vers -a en passant par la face (dir = cos du cap, sans
   plancher). Le taux de virage suit un smoothstep : mise en inclinaison progressive, taux maximal à
   mi-virage, sortie en douceur, accélération de cap nulle aux bouts. bank = inclinaison signée à l'écran
   (négative : virage à droite, nez vers la gauche en passant de face ; positive : virage à gauche). */
function turnS(u) { return sstep(u); }
function yaw(a, s) { return Math.cos(PI * sstep(s)) * a; }
const bump = (u, a, b) => { const t = (u - a) / (b - a); return t <= 0 || t >= 1 ? 0 : Math.sin(PI * t); };
const bump2 = (u, a, b) => { const t = bump(u, a, b); return t * t; }; // enveloppe à dérivée nulle aux bouts (assiette, arc)
// géométrie (coins du circuit) : hx,hy aire base ; dx,dy aire destination ; d1 attente destination ; h1 attente base
// edge : bord droit du terminal vertical (colonne x 2..82, étages-portes) ; sc/ty : échelle et modèle de la ligne
const GEO = { hx: 0, hy: 0, dx: 0, dy: 0, d1x: 0, d1y: 0, h1x: 0, h1y: 0, top: 0, edge: 58.5, sc: 1, ty: 'l' };
/* Borne dure anti-terminal : demi-envergure gauche réelle de l'appareil selon son cap — queue en profil
   nez à droite, nez en profil nez à gauche, largeur de fuselage de face, et toujours le disque rotor
   (ellipse pleine largeur dans le rendu du demi-tour). Le centre ne peut donc jamais approcher le
   terminal à moins de cette envergure : ni le nez, ni la queue, ni le rotor ne rentrent dedans,
   quel que soit le modèle, la ligne, le vent ou l'évitement (qui ne déplace qu'en y). */
const TAIL = { l: 30.5, m7: 30.6, al: 30.5, cam: 30.5, hyd: 30.5, eco: 30.5, t: 31.6, r: 31.6, ems: 31.4, feu: 31.6, pol: 31.6, coax: 28, o: 32.6, h19: 32.6, v: 31, pro: 31, vx: 42, gyro: 27.6, pis: 30.5, grue: 31, tan: 30.4 };
function leftExt(ty, sc, dir) {
  const g = HT[ty] || HT.l, ad = Math.abs(clamp(dir, -1, 1));
  const lon = (dir >= 0 ? TAIL[ty] || 32 : (SKIN_GEO[ty] || SKIN_GEO.l)[0]) * ad;
  const face = (SKIN_GEO[ty] || SKIN_GEO.l)[4] * Math.sqrt(Math.max(0, 1 - ad * ad)) + 2;
  return Math.max(g.R || 23, lon, face) * (sc || 1);
}
function pose(tau, A, Q, clock, seed) {
  let k = 0; while (k < 9 && tau >= A[k + 1]) k++;
  const len = A[k + 1] - A[k], u = len > 1e-6 ? clamp((tau - A[k]) / len, 0, 1) : 1;
  HP.ph = k; HP.u = u; HP.air = 1; HP.tilt = 0; HP.bank = 0;
  const drift = (env) => { const w = clock * 0.7 + seed; HP.x += 2.2 * Math.sin(w) * env; HP.y += 1.2 * Math.sin(clock * 1.9 + seed) * env; HP.tilt = 0.03 * Math.cos(w) * env * HP.dir; HP.bank = 0.04 * Math.sin(w) * env; };
  switch (k) {
    case 0: HP.x = Q.hx; HP.y = Q.hy; HP.dir = 1; HP.air = 0; break;
    case 1: { // décollage : montée verticale douce, stationnaire bref, transition nez bas en accélérant progressivement
      const lift = glide(seg(u, 0, 0.3));
      if (WS < 0) { // vent de gauche : pédale face au vent en stationnaire (sans reculer vers le terminal),
        // puis demi-tour en transition vers la destination, vitesse qui monte sans à-coup
        const sA = seg(u, 0.24, 0.5), sB = seg(u, 0.48, 0.94), tr = vol(seg(u, 0.4, 1), 0.5, 0.5, 0, 0.45);
        HP.x = Q.hx - 4 * glide(sA) + 34 * tr;
        HP.y = Q.hy - 13 * lift - 23 * glide(seg(u, 0.4, 1)) + 4 * bump2(u, 0.24, 0.94);
        HP.dir = u < 0.48 ? yaw(1, sA) : -yaw(1, sB);
        HP.bank = -0.16 * Math.sin(PI * sstep(sA)) + 0.2 * Math.sin(PI * sstep(sB));
        HP.tilt = 0.0005 + 0.13 * sstep(seg(u, 0.5, 0.78)) * (1 - 0.35 * sstep(seg(u, 0.82, 1)));
      } else { // vent de droite : stationnaire face au signaleur, puis transition vers la droite
        const tr = vol(seg(u, 0.3, 1), 0.48, 0.42, 0, 0.75);
        HP.x = Q.hx + 30 * tr + (u > 0.3 && u < 0.46 ? 0.5 * Math.sin(clock * 1.7 + seed) : 0);
        HP.y = Q.hy - 13 * lift - 23 * glide(seg(u, 0.34, 1));
        HP.dir = 1;
        HP.tilt = 0.0005 + 0.14 * sstep(seg(u, 0.34, 0.62)) * (1 - 0.35 * sstep(seg(u, 0.8, 1)));
      } break; }
    case 2: { // croisière aller : accélération en sortie de transition, palier, freinage long avant l'attente destination
      const ex = Q.hx + 30, ey = Q.hy - 36, arc = Math.max(0, Math.min(8, (ey + Q.d1y) / 2 - (Q.top || 0) - 14));
      const e = vol(u, 0.3, 0.42, 0.38, 0);
      HP.x = lerp(ex, Q.d1x, e);
      HP.y = lerp(ey, Q.d1y, glide(u)) - arc * Math.sin(PI * e) * Math.sin(PI * e);
      HP.dir = 1;
      HP.tilt = 0.0005 + 0.1 * (1 - sstep(seg(u, 0, 0.3))) + 0.09 * sstep(seg(u, 0.1, 0.34)) * (1 - sstep(seg(u, 0.62, 0.88))) - 0.07 * bump2(u, 0.78, 1);
      break; }
    case 3: HP.x = Q.d1x; HP.y = Q.d1y; HP.dir = 1; drift(glide(seg(u, 0, 0.25)) * (1 - glide(seg(u, 0.75, 1)))); HP.tilt += 0.0005; break;
    case 4: { // approche destination alignée sur l'aire : freinage progressif, stationnaire court, posé doux
      const e = vol(seg(u, 0, 0.76), 0.24, 0.52, 0, 0);
      HP.x = lerp(Q.d1x, Q.dx, e);
      HP.y = lerp(Q.d1y, Q.dy - 13, glide(seg(u, 0, 0.76))) + 13 * glide(seg(u, 0.8, 1));
      HP.dir = 1; HP.bank = 0.04 * bump2(u, 0.05, 0.6);
      HP.tilt = 0.0005 + 0.05 * bump2(u, 0, 0.34) - 0.09 * bump2(u, 0.34, 0.72); break; }
    case 5: HP.x = Q.dx; HP.y = Q.dy; HP.dir = 1; HP.air = 0; break;
    case 6: case 7: { /* départ destination : montée, grand virage à droite en arc vers le couloir retour.
       Le cap pivote sur une seule horloge (fin du décollage + début de croisière) : taux de virage
       continu, vitesse qui monte en sortie de virage puis freine longuement avant l'attente base. */
      const dp = Math.max(0.01, A[7] - A[6]), cr = Math.max(0.01, A[8] - A[7]);
      const tt = 0.82 * dp + 0.42 * cr; // durée totale du demi-tour, en créneaux
      if (k === 6) {
        const s = sstep(clamp((u - 0.18) * dp / tt, 0, 1));
        const tr = vol(seg(u, 0.16, 1), 0.5, 0.5, 0, 0.8);
        HP.x = Q.dx - 30 * tr;
        HP.y = Q.dy - 34 * glide(seg(u, 0, 0.72)) + 5 * Math.sin(PI * s);
        HP.dir = Math.cos(PI * s);
        HP.bank = -0.34 * Math.sin(PI * s);
        HP.tilt = 0.0005 - 0.04 * Math.sin(PI * s) + 0.06 * sstep(seg(u, 0.55, 1));
      } else {
        const s = sstep(clamp((0.82 * dp + u * cr) / tt, 0, 1));
        const e = vol(u, 0.28, 0.44, 0.35, 0);
        HP.x = lerp(Q.dx - 30, Q.h1x, e);
        HP.y = lerp(Q.dy - 34, Q.h1y, glide(u)) - 5 * Math.sin(PI * e) * Math.sin(PI * e) + 5 * Math.sin(PI * s);
        HP.dir = Math.cos(PI * s);
        HP.bank = -0.34 * Math.sin(PI * s);
        HP.tilt = 0.0005 - 0.04 * Math.sin(PI * s) + 0.09 * sstep(seg(u, 0.16, 0.42)) * (1 - sstep(seg(u, 0.62, 0.88))) - 0.07 * bump2(u, 0.78, 1);
      } break; }
    case 8: HP.x = Q.h1x; HP.y = Q.h1y; HP.dir = -1; drift(glide(seg(u, 0, 0.25)) * (1 - glide(seg(u, 0.75, 1)))); HP.tilt -= 0.0005; break;
    default: { /* approche base alignée sur l'aire, devant la porte de la ligne : freinage net mais
       progressif depuis l'attente, demi-tour en pédale pendant que la vitesse tombe (jamais de bulbe
       vers le terminal), stationnaire court au-dessus de l'aire, posé doux à la verticale. */
      const e = vol(seg(u, 0, 0.76), 0.22, 0.54, 0, 0);
      const s = seg(u, WS < 0 ? 0.3 : 0.16, 0.76);
      HP.x = lerp(Q.h1x, Q.hx, e);
      HP.y = lerp(Q.h1y, Q.hy - 13, glide(seg(u, 0, 0.76))) + 4 * bump2(u, 0.16, 0.8) + 13 * glide(seg(u, 0.8, 1));
      HP.dir = yaw(-1, s);
      HP.bank = (WS < 0 ? 0.22 : 0.3) * Math.sin(PI * sstep(s));
      HP.tilt = 0.0005 + 0.05 * bump2(u, 0, 0.3) - 0.08 * bump2(u, 0.3, 0.72) - 0.02 * Math.sin(PI * sstep(s));
    }
  }
  if (HP.air) HP.x = Math.max(HP.x, (Q.edge == null ? 58.5 : Q.edge) + leftExt(Q.ty, Q.sc, HP.dir)); // borne dure anti-terminal
  return HP;
}
// personnages différés (dessinés devant les appareils et le groupe)
const FQ = []; for (let k = 0; k < 64; k++) FQ.push({ P: null, x: 0, y: 0, dir: 1, t: 0, a: 1, sc: 1, fl: 0, m: 'walk' });
let fqN = 0;
function qFig(P, x, y, dir, t, a, sc, fl, m) { if (!QLT.pers && !(P && (P.cid || String(P.id || '').indexOf('chef') === 0))) return; if (fqN >= FQ.length || a <= 0.02) return; const f = FQ[fqN++]; f.P = P; f.x = x; f.y = y; f.dir = dir; f.t = t; f.a = a; f.sc = sc; f.fl = fl || 0; f.m = m || 'walk'; }
// fl : 1 tête baissée sous le disque rotor (buste penché, genoux fléchis), 2 skis sur l'épaule, 4 valise cabine, 8 caisse portée
function drawFigs(c) {
  for (let k = 0; k < fqN; k++) { const f = FQ[k]; if (f.a < 1) c.globalAlpha = f.a; const s = f.sc || 1, d = f.dir < 0 ? -1 : 1;
    if (f.fl & 1) { sv(c); c.translate(f.x, f.y); c.transform(1, 0, 0.2 * d, 0.86, 0, 0); drawFig(c, f.P, f.m, f.t, 10, 0, 0, PH, f.dir, s); rs(c); }
    else drawFig(c, f.P, f.m, f.t, 10, f.x, f.y, PH, f.dir, s);
    if (f.P.cid && f.a > 0.5) crewSeen(f.P, f.x, f.y, s);
    if (f.fl & 2) { const hy = f.y - PH * s * (f.fl & 1 ? 0.78 : 0.9); c.strokeStyle = SKIC[k % 4]; c.lineWidth = 1.1 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(f.x - d * 7 * s, hy + 5 * s); c.lineTo(f.x + d * 6 * s, hy - 7 * s); c.stroke(); c.strokeStyle = '#2b2f33'; c.lineWidth = 0.5 * s; c.beginPath(); c.moveTo(f.x - d * 5.6 * s, hy + 5.4 * s); c.lineTo(f.x + d * 7 * s, hy - 6.2 * s); c.stroke(); }
    if (f.fl & 8) { const hy = f.y - PH * s * 0.5; rr(c, f.x + d * 1.5 * s - 3.4 * s, hy - 3 * s, 6.8 * s, 4.6 * s, 0.6); c.fillStyle = '#1c1f24'; c.fill(); c.fillStyle = '#d9b75a'; c.fillRect(f.x + d * 1.5 * s - 3.4 * s, hy - 1 * s, 6.8 * s, 0.6 * s); }
    c.globalAlpha = 1; }
  fqN = 0;
}
const SKIC = ['#ffd23f', '#3fa7ff', '#ff4f6d', '#f4f6f8'];
const fade = s => s <= 0 || s >= 1 ? 0 : Math.min(1, s / 0.16, (1 - s) / 0.16);
// débarquement puis embarquement pendant l'escale (u : 0..1 du temps au sol) ; base : vers le groupe, puis depuis le quai navette
// v7.1 (B13) : passagers propres à la mission (touristes à valises, skieurs, équipes offshore en orange, VIP) ; tête baissée sous le disque rotor
const OFFP = [{ id: 'off1', sk: SKN[1], hr: HCOL.dbr, hs: 'short', hat: 'cap', hatc: '#f4f6f8', top: 'coverall', tc: '#ff6a1a', bot: '#ff6a1a', refl: 1, shoe: '#1a1a1a', hold: 'duffel', bagc: '#2d3a4a' },
  { id: 'off2', f: 1, sk: SKN[3], hr: HCOL.blk, hs: 'pony', hat: 'cap', hatc: '#f4f6f8', top: 'coverall', tc: '#f25c12', bot: '#f25c12', refl: 1, shoe: '#1a1a1a', hold: 'duffel', bagc: '#3a4a2a' },
  { id: 'off3', sk: SKN[5], hr: HCOL.blk, hs: 'buzz', beard: 'full', hat: 'cap', hatc: '#ffd23f', top: 'coverall', tc: '#ff6a1a', bot: '#ff6a1a', refl: 1, shoe: '#1a1a1a', hold: 'duffel', bagc: '#2d3a4a' }];
const MEDP = { doc: { id: 'doc', f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'bun', top: 'coat', tc: '#f4f6f8', sh: '#9fd0e8', bs: 'tr', bot: '#3a6f8f', shoe: '#e9e6e1', hold: 0 },
  para: { id: 'para', sk: SKN[0], hr: HCOL.brn, hs: 'short', top: 'coverall', tc: '#1f8a5b', bot: '#1f8a5b', refl: 1, shoe: '#1a1a1a', hold: 0 } };
const KIND_PAX = { tour: [2, 3, 4, 1, 7, 9, 5], ski: [8, 2, 3, 10, 5], mount: [8, 10, 2], sci: [8, 9, 10, 4], vip: [6, 11, 1, 0, 12], med: [9, 7, 3] };
function paxFor(kind, k) {
  if (kind === 'off') return OFFP[k % 3];
  const L = KIND_PAX[kind]; return L ? (kind === 'ski' || kind === 'mount' || kind === 'sci' ? coldOf(PAX[L[k % L.length]]) : paxOf(L[k % L.length])) : paxOf(k);
}
function coldOf(P) { const o = PAX_COLD[P.id] || { top: 'puffer', tc: P.tc, bs: 'jeans', bot: '#2f3d55', hat: 'beanie', hatc: '#c0392b' }, key = P.id + '~c'; let Q = PAX_COLD[key]; if (!Q) Q = PAX_COLD[key] = Object.assign({}, P, o, { id: key }); return Q; }
let GK = 'tour', GR = 22; // mission et rayon du disque (px) de la ligne en cours de dessin
let GOJ = 0; // v7.6 : appareil (i*4+j) dont on dessine l'escale
function groundOps(u, Q, y, i, base, nP, j, clock, pad) {
  const kind = GK; if (kind === 'cargo' || kind === 'fire' || kind === 'sar') return; // pas de passagers : fret, eau, treuil
  if (kind === 'med' && base) return; // à la base : brancard et équipe médicale (voir padDress)
  const fl0 = kind === 'ski' ? 2 : 0, A6 = ACCM && kind !== 'med', D6 = A6 && !base ? dlOf(i) : null, cat6 = D6 ? dCat((LMK[curTh] || LMK.sea)[i]) : '';
  if (D6) nP = 2;
  if (A6 && base) { const R6 = WR[i], hid = GOJ & 3, pu = R6.lastB[hid]; if (u >= 0.52 && (pu < 0 || pu < 0.52)) boardEvent(i, nP); R6.lastB[hid] = u; }
  for (let k = 0; k < nP; k++) { // débarquement : du flanc de l'appareil vers le groupe / le bord de l'aire
    const s = (u - 0.12 - k * 0.12) / 0.36; if (base && s > 0.82 && s < 1.8 && rowPaxK[i] < 6) xwSpawn(i, j, k);
    if (s <= 0 || s >= 1) continue;
    const pv = D6 ? destPax(cat6, kind, D6.as + k) : paxFor(kind, i * 5 + j * 3 + k * 7 + 2), t = (clock * 1.5 + k * 0.37) % 1;
    if (base) { const x = lerp(Q.hx - 4, Q.hx - 30, s); qFig(pv, x, y + 85 + k * 1.5, -1, t, s < 0.82 ? fade(s) : clamp((0.98 - s) / 0.16, 0, 1), 1, fl0 | (Math.abs(x - Q.hx) < GR ? 1 : 0)); }
    else { const x = lerp(Q.dx - 2, pad.x - pad.r - 6 - k * 5, s); qFig(pv, x, y + pad.y + 1.5, -1, t, D6 ? Math.min(1, s / 0.16) : fade(s), 0.82, fl0 | (Math.abs(x - Q.dx) < GR * 0.8 ? 1 : 0)); }
  }
  if (D6) D6.bwait = 0;
  for (let k = 0; k < nP; k++) { // embarquement : les suivants montent à bord
    const s = (u - 0.52 - k * 0.12) / 0.3; if (D6 && s <= 0) D6.bwait++; if (s <= 0 || s >= 1) continue;
    const pv = D6 ? destPax(cat6, kind, D6.bs + k) : A6 && base ? paxFor(kind, WR[i].bs + k) : paxFor(kind, i * 7 + j * 5 + k * 3 + 9), t = (clock * 1.5 + k * 0.41 + 0.2) % 1;
    if (base) { const x = lerp(Q.hx - 30, Q.hx - 6, s); qFig(pv, x, y + 89 - k * 2, 1, t, fade(s), 1, fl0 | (Math.abs(x - Q.hx) < GR ? 1 : 0)); }
    else { const x = lerp(pad.x - pad.r - 6 - (D6 ? k * 5 : 0), Q.dx - 3, s); qFig(pv, x, y + pad.y + 1.5, 1, t, D6 ? Math.min(1, (1 - s) / 0.16) : fade(s), 0.82, fl0 | (Math.abs(x - Q.dx) < GR * 0.8 ? 1 : 0)); }
  }
}
// ---------- v7.1 (B13) : escale vivante sur l'aire de la base ----------
const MSC = [];
function kindNorm(s) {
  s = String(s || '').toLowerCase(); if (!s) return '';
  if (/feu|fire|bomb|bucket|incend/.test(s)) return 'fire'; if (/fret|cargo|sling|elingu|levage|grue|ravit/.test(s)) return 'cargo';
  if (/sar|treuil|winch|rescue|sauvet|secours/.test(s)) return 'sar'; if (/med|ems|sani|hosp|ambu|evasan|smur/.test(s)) return 'med';
  if (/ski|neige/.test(s)) return 'ski'; if (/off|plat|rig|releve|relève/.test(s)) return 'off'; if (/vip|lux|gala|affaire|prestige/.test(s)) return 'vip';
  if (/tour|pax|bapt|panor|navette|passag/.test(s)) return 'tour'; return '';
}
const LK_KIND = { refuge: 'cargo', camp: 'cargo', observatory: 'cargo', polar: 'cargo', cliff: 'sar', gorge: 'sar', peak: 'ski', glacier: 'ski', horn: 'ski', spires: 'sar', flagpeak: 'ski' };
function missionKind(G, S, b, i, RM) {
  let m = MSC[i]; if (m && m.bk === b.k && m.th === curTh && m.id === RM.id && FRN - m.f < 60 && FRN >= m.f) { GSL = m.sl; GHO = m.ho; return m.k; }
  if (!m) m = MSC[i] = {}; m.bk = b.k; m.th = curTh; m.f = FRN; m.id = RM.id;
  const r = gcall(G, 'missionFor', S, b.k, i), ld = r && typeof r === 'object' && r.load && typeof r.load === 'object' ? r.load : null;
  const ty0 = r && typeof r === 'object' ? String(r.type || r.kind || r.k || '') : typeof r === 'string' ? r : '';
  let k = ty0 === 'mount' ? 'mount' : ty0 === 'sci' ? 'sci' : kindNorm(ty0);
  m.sl = ''; m.ho = 0;
  if (ld) { const sl = String(ld.sling || ''); m.sl = sl === 'seau' ? 'bucket' : sl ? 'crate' : ''; m.ho = ld.hoist ? 1 : 0; }
  if (!k) { const id = RM.id, ty = RM.ty, lk = (LMK[curTh] || LMK.sea)[i];
    k = ty === 'ems' ? 'med' : ty === 'feu' ? 'fire' : ty === 'grue' || ty === 'tan' ? 'cargo' : id === 'garde' ? 'sar' : ty === 'h19' || ty === 'o' ? 'off' : ty === 'v' || ty === 'pro' ? 'vip' : LK_KIND[lk] || (SNOWY[lk] ? 'ski' : 'tour'); }
  if (!ld) { m.sl = k === 'fire' ? 'bucket' : k === 'cargo' || k === 'sci' ? 'crate' : ''; m.ho = k === 'sar' ? 1 : 0; }
  if (k === 'fire') k = 'cargo';
  m.k = k; GSL = m.sl; GHO = m.ho; return k;
}
// -64 type de mission sans effets de bord (mini-base, suivi) : même normalisation que missionKind
function missionTypeOf(G, S, b, i) {
  const r = gcall(G, 'missionFor', S, b.k, i);
  const ty0 = r && typeof r === 'object' ? String(r.type || r.kind || r.k || '') : typeof r === 'string' ? r : '';
  let k = ty0 === 'mount' ? 'mount' : ty0 === 'sci' ? 'sci' : kindNorm(ty0);
  if (k === 'fire') k = 'cargo';
  return k || 'tour';
}
let GSL = '', GHO = 0; // élingue ('crate' | 'bucket' | '') et treuil de la ligne en cours de dessin
function bagAtXY(c, x, y, col, s) { rr(c, x - 2.2 * s, y - 3 * s, 4.4 * s, 3.4 * s, 0.8 * s); c.fillStyle = col; c.fill(); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x - 0.8 * s, y - 3.8 * s, 1.6 * s, 0.8 * s); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x - 2 * s, y - 2.6 * s, 4 * s, 0.5 * s); }
const BAGC = ['#c0392b', '#2f6db0', '#e2a52a', '#1d8585', '#6d5a8f'];
// u : avancement de l'escale (0..1) ; gs : durée de l'escale en secondes (niveau de détail) ; cyc : n° de rotation (variété)
function padDress(c, x, yC, sp, sc, Q, row, i, kind, u, gs, clock, cyc) {
  const g = sp.g, fy = row.padY + 5.6, det = gs >= 2.2 ? 2 : gs >= 1.1 ? 1 : 0, night = NK > 0.3;
  // porte de cabine ouverte (glissée vers l'arrière), refermée avant la mise en route
  const df = sstep((u - 0.04) / 0.07) * (1 - sstep((u - 0.86) / 0.08));
  if (g.door && g.door[2] > 2 && df > 0.02 && kind !== 'cargo' && kind !== 'fire') {
    const dx = x + g.door[0] * sc, dy = yC + (g.door[1] + 1.6) * sc, dw = g.door[2] * sc * 0.8, dh = g.door[3] * sc * 0.6;
    rr(c, dx + 0.6, dy, dw * df, dh, 1); c.fillStyle = night ? '#5a3e26' : '#3a4654'; c.fill(); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(dx + 0.6, dy, dw * df, dh * 0.3);
    if (night) { c.fillStyle = 'rgba(255,196,120,.55)'; c.fillRect(dx + 0.6, dy + 0.6, dw * df - 0.6, dh * 0.5); }
    c.fillStyle = 'rgba(70,80,92,.9)'; rr(c, dx + dw * df * 0.35, dy + dh * 0.25, Math.max(1, dw * df * 0.3), dh * 0.4, 0.6); c.fill(); // dossier de siège
    rr(c, dx - dw * df * 0.85, dy - 0.2, dw * 0.9, dh + 0.4, 1); c.fillStyle = 'rgba(255,255,255,.16)'; c.fill(); c.strokeStyle = 'rgba(20,25,30,.45)'; c.lineWidth = 0.5; c.stroke(); // vantail glissé
  }
  if (!det) return;
  // agent de piste : vient au-devant, tête baissée sous le disque, guide les passagers, repart avant la mise en route
  const ag = NOTERM ? STAFF.ramp : CW.pad[i] || CW.padAny || STAFF.ramp, ax0 = Q.hx - 40, ax1 = Q.hx - 13 * sc;
  if (u < 0.1) { const v = u / 0.1, xx = lerp(ax0, ax1, sstep(v)); qFig(ag, xx, fy + 2.5, 1, (clock * 1.5) % 1, fade(v * 0.5 + 0.2), 1, Math.abs(xx - Q.hx) < GR ? 1 : 0); }
  else if (u < 0.9) qFig(ag, ax1 - 2, fy + 3, 1, (clock / 4 + i * 0.3) % 1, 1, 1, 0, 'idle');
  else { const v = (u - 0.9) / 0.1, xx = lerp(ax1, ax0, sstep(v)); qFig(ag, xx, fy + 2.5, -1, (clock * 1.5) % 1, 1 - sstep((v - 0.6) / 0.4), 1, Math.abs(xx - Q.hx) < GR ? 1 : 0); }
  // soute à bagages (arrière de cabine) : déchargée puis chargée par la bagagiste
  if (kind !== 'cargo' && kind !== 'fire' && kind !== 'sar' && g.boom && !g.truss) {
    const hx = x + (g.boom[0] + 1.5) * sc, hy = yC + (g.boom[7] - 0.6) * sc, ho = sstep((u - 0.1) / 0.06) * (1 - sstep((u - 0.82) / 0.06));
    if (ho > 0.02) { c.fillStyle = '#10161d'; rr(c, hx - 2.6 * sc, hy, 5.2 * sc, 3.6 * sc * ho, 0.6); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(hx - 2.6 * sc, hy + 3.6 * sc * ho, 5.2 * sc, 0.5); }
    const cx = Q.hx - 34, bh = STAFF.ramp2, nb = kind === 'vip' ? 2 : 3;
    for (let k = 0; k < nb; k++) {
      const s1 = (u - 0.14 - k * 0.09) / 0.16, s2 = (u - 0.5 - k * 0.09) / 0.16; let s0 = -1, out = 0;
      if (s1 > 0 && s1 < 1) { s0 = s1; out = 1; } else if (s2 > 0 && s2 < 1) s0 = s2;
      const col = kind === 'vip' ? '#1c1f24' : kind === 'off' ? '#2d3a4a' : BAGC[(i + k + cyc) % 5];
      if (s0 >= 0) { const v = out ? s0 : 1 - s0, bx = lerp(hx, cx, v), by = lerp(hy + 3 * sc, fy - 6, Math.min(1, v * 3)); bagAtXY(c, bx, by, col, 0.9);
        if (k === 0 || s0 > 0.1) qFig(bh, bx + (out ? 3 : -3), fy + 4, out ? -1 : 1, (clock * 1.6 + k * 0.3) % 1, 1, 0.96, Math.abs(bx - Q.hx) < GR ? 1 : 0); }
    }
  }
  // brancard et équipe médicale (évacuation sanitaire) : du flanc de l'appareil à l'ambulance
  if (kind === 'med') {
    const ax = Q.hx + 50; car(c, ax, fy + 9, '#f4f6f8', -1, 'amb');
    const v = clamp((u - 0.12) / 0.5, 0, 1); if (v > 0 && v < 1) { const lx = lerp(Q.hx + 4, ax - 14, sstep(v)), dk = Math.abs(lx - Q.hx) < GR ? 1 : 0, ty = fy + 4 - PH * 0.42;
      litter(c, lx, ty); qFig(MEDP.para, lx + 9, fy + 4, 1, (clock * 1.4) % 1, 1, 0.98, dk); qFig(MEDP.doc, lx - 9, fy + 4, 1, (clock * 1.4 + 0.5) % 1, 1, 0.98, dk); }
    else if (v >= 1 && u < 0.86) qFig(MEDP.doc, Q.hx - 22, fy + 3, 1, (clock * 1.4) % 1, clamp((0.86 - u) / 0.08, 0, 1), 0.98, 0, 'idle');
  }
  // élingue : le fret attend sur l'aire, l'agent l'accroche sous l'appareil
  if (GSL) {
    const lx = Q.hx + 4, ly = fy - 1;
    slingLoad(c, lx, ly, 0, GSL);
    qFig(STAFF.ramp2, lx - 8, fy + 3, 1, (clock * 1.4) % 1, sstep(u / 0.2) * (1 - sstep((u - 0.8) / 0.15)), 1, 1, 'idle');
  }
  if (det < 2 || REDUCED) return;
  // avitaillement (une rotation sur deux) : regard de carburant au bord de l'aire, flexible jusqu'au bouchon
  const fu = sstep((u - 0.2) / 0.08) * (1 - sstep((u - 0.72) / 0.08));
  if (cyc % 2 === 0 && fu > 0.02) {
    const px = Q.hx + 26 * sc, py = fy + 1.5, cx2 = x + (g.cowl[0] - 1) * sc, cy2 = yC + (g.cowl[1] + 6) * sc;
    c.fillStyle = '#2a3036'; rr(c, px - 3, py - 1.4, 6, 2.8, 0.8); c.fill(); c.fillStyle = '#e0a800'; c.fillRect(px - 3, py - 1.4, 6, 0.7);
    c.strokeStyle = '#1b1f23'; c.lineWidth = 1; c.globalAlpha = fu; c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(lerp(px, cx2, 0.5), py + 4, cx2, cy2); c.stroke(); c.globalAlpha = 1;
    qFig(STAFF.fuel, px + 5, fy + 3.5, -1, (clock / 4) % 1, fu, 1, 0, 'idle');
  }
  // tour du mécanicien (l'autre rotation) : de la queue au nez, à la lampe la nuit
  if (cyc % 2 === 1) { const v = (u - 0.3) / 0.45; if (v > 0 && v < 1) { const mx = lerp(x - 32 * sc, x + 22 * sc, v); qFig(NOTERM ? STAFF0.mech : CW.mech[i] || CW.mechAny || crewOrStaff('mech', 0), mx, fy + 1.5, 1, (clock * 1.2) % 1, fade(v), 0.95, Math.abs(mx - Q.hx) < GR ? 1 : 0);
    if (NK > 0.05) lqAdd(2, mx + 3, fy - 8, 1, 1, null, 0, 0, x, yC + 4 * sc, fade(v)); } }
}
// charge sous élingue : caisse cerclée, filet, ou seau d'eau (bambi) ; (x, y) : bas de la charge
function slingLoad(c, x, y, ang, kind) {
  if (kind === 'bucket') { poly(c, [x - 3.4, y - 7, x + 3.4, y - 7, x + 2.2, y, x - 2.2, y]); c.fillStyle = '#e8792b'; c.fill(); c.fillStyle = '#c4581a'; c.fillRect(x - 3.4, y - 7, 6.8, 1.2); c.strokeStyle = '#2b3238'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(x - 3.4, y - 7); c.lineTo(x, y - 11); c.lineTo(x + 3.4, y - 7); c.stroke(); return; }
  rr(c, x - 4, y - 6, 8, 6, 0.6); c.fillStyle = '#a8743f'; c.fill(); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x - 4, y - 3.4, 8, 0.6); c.fillRect(x - 0.4, y - 6, 0.8, 6);
  c.strokeStyle = '#2b3238'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(x - 4, y - 6); c.lineTo(x, y - 10); c.lineTo(x + 4, y - 6); c.stroke();
}
// en vol : élingue sous le crochet ventral, balancement pendulaire (retard sur l'assiette) ; la charge pleine à l'aller, crochet vide ou seau au retour
function slingFly(c, V, sc, kind, clock, seed, gy) {
  const out = V.ph >= 1 && V.ph <= 4, hx = V.x, hy = V.y + 9 * sc, L = (out || kind === 'fire' ? 17 : 7) * sc;
  const ang = -V.tilt * 2.2 * V.dir - (V.bank || 0) * 0.55 + 0.12 * Math.sin(clock * 2.1 + seed);
  let lx = hx + Math.sin(ang) * L, ly = hy + Math.cos(ang) * L;
  if (V.ph === 1 && gy) ly = Math.min(ly, gy); // au décollage, la charge quitte le sol en dernier
  c.strokeStyle = 'rgba(40,46,52,.9)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(hx, hy); c.lineTo(lx, ly - (out || kind === 'fire' ? 10 * 0.9 : 0)); c.stroke();
  if (out || kind === 'fire') { sv(c); c.translate(lx, ly); c.rotate(ang * 0.6); c.scale(0.9 * sc / 0.95, 0.9 * sc / 0.95); slingLoad(c, 0, 0, 0, kind === 'fire' ? 'bucket' : 'crate'); rs(c);
    if (kind === 'fire' && V.ph >= 6) { c.fillStyle = 'rgba(160,200,235,.6)'; for (let k = 0; k < 3; k++) { const f = (clock * 2 + k / 3) % 1; c.fillRect(lx - 1.4 + k * 1.2, ly + f * 6, 0.6, 1.6); } } }
  else { c.fillStyle = '#f2c230'; rr(c, lx - 1.2, ly - 1.2, 2.4, 2.2, 0.5); c.fill(); }
}
// treuillage à destination (secours) : câble, sauveteur qui descend puis remonte avec la civière
function winchDraw(c, V, sc, u, gy) {
  const hk = sarHook(sc, V.x, V.y, V.dir), top = hk[1], d = sstep(u / 0.3) * (1 - sstep((u - 0.62) / 0.32)), fy = lerp(top + 6, gy, d);
  c.strokeStyle = 'rgba(30,34,38,.9)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(hk[0], top); c.lineTo(hk[0], fy - 16); c.stroke();
  rescuer(c, hk[0], fy, d < 0.97, Math.sin(nowClock * 3) * 0.6);
  if (u > 0.5) litter(c, hk[0] + 1, fy - 3);
}
const VIS = [], FPK = [];
/* séparation du trafic : positions de tous les appareils dessinés cette frame (monde), sans allocation.
   Le VIP (écran) et le SAR s'y réfèrent pour choisir un couloir libre ; les lignes sont bornées dans leur
   bande, donc deux lignes voisines gardent toujours ≥ 64 px d'écart vertical entre couloirs. */
const TRAF = []; for (let k = 0; k < 64; k++) TRAF.push({ x: 0, y: 0, hw: 30, hh: 17 });
let TRAFN = 0;
function trafAdd(x, y, hw, hh) { if (TRAFN >= TRAF.length) return; const t = TRAF[TRAFN++]; t.x = x; t.y = y; t.hw = hw; t.hh = hh; }
function pushV(V, d, yMin, yMax) { if (!V.air) return 0; const y0 = V.y; V.y = clamp(V.y + d, yMin, yMax); return V.y - y0; }
let ROWT = 3.5;
for (let k = 0; k < 4; k++) VIS.push({ ph: 0, u: 0, x: 0, y: 0, dir: 1, tilt: 0, bank: 0, air: 0, j: 0, wu: -1, gs: 0, cyc: 0 });
function traffic(c, row, b, i, n, P, sc, sp, spS, shP, shF, cyOff, padMode, dstMode, dustCol, clock, hold) {
  const y = row.y, W = lastW, pd = rowPad[i] || { x: W - 46, y: LY, r: 13 };
  const Q = GEO; Q.hx = row.padX; Q.hy = row.padY - cyOff; Q.dx = pd.x; Q.dy = y + pd.y - cyOff;
  Q.d1x = Q.dx - clamp((W - 320) * 0.4 + 26, 26, 56); Q.d1y = y + 26; Q.h1x = Q.hx + 52; Q.h1y = y + 50; Q.top = y; Q.sc = sc; Q.ty = sp.ty || 'l'; Q.edge = 58.5; // attentes à l'écart des aires ; borne anti-terminal selon le modèle de la ligne
  const managed = !!b.mr[i], runR = !!b.rr[i], rt = b.rt[i]; // runR, jamais « rr » : rr() est le rectangle arrondi global (badge pilote plus bas)
  // tours complets (bouclage de b.rt) : phase continue d'une rotation à l'autre
  if (LRT[i] >= 0 && rt < LRT[i] - 0.3) LCYC[i] = (LCYC[i] + 1) % 840;
  LRT[i] = rt;
  if (LRR[i] && !runR && !managed) LLAND[i] = clock; // vol manuel terminé : posé
  LRR[i] = runR ? 1 : 0;
  if (hold === 2) return 0; // visite en cours sur l'aire : l'appareil y est en atelier, pas de trafic
  let nv = 0, homeDust = 0, dstDust = 0, wave = 0, spin = true;
  const T = ROWT; // durée visuelle d'une rotation (route().T, déjà ralentie par le moteur), pour doser le nombre de passagers visibles
  if (ACCM) { for (let q = 0; q < 4; q++) V5[i * 4 + q] = 0; }
  if (hold) { // front météo : appareil au sol, rotor arrêté, en attente
    const V = VIS[nv++]; V.j = 0; V.ph = 0; V.x = Q.hx; V.y = Q.hy; V.dir = 1; V.tilt = 0; V.bank = 0; V.air = 0; V.u = 1; V.wu = -1; V.gs = 0; V.cyc = 0; V.rpm = 0; V.lb = ''; spin = false;
  } else if (managed) {
    const m = Math.min(n, 4), A = schedOf(m), ph = LCYC[i] + rt, nP = 1; // -51 : un passager visible par embarquement
    for (let j = 0; j < m; j++) {
      const tau = ((ph - j) % m + m) % m, H = pose(tau, A, Q, clock, i * 3 + j), V = VIS[nv++];
      V.ph = H.ph; V.u = H.u; V.x = H.x; V.y = H.y; V.dir = H.dir; V.tilt = H.tilt; V.bank = H.bank; V.air = H.air; V.j = j; V.wu = -1; V.gs = (A[1] - A[0]) * ROWT; V.cyc = j + LCYC[i];
      V.rpm = H.ph === 0 || H.ph === 5 ? rpmGround(H.u) : 1; V.lb = phLabel(H.ph, H.u, 1, 0);
      if (GHO && H.ph === 5) { V.air = 1; V.y = Q.dy - 20 * sc; V.tilt = 0.0005; V.wu = H.u; }
      GOJ = j; V5[i * 4 + j] = H.ph === 5 ? 1 : 0;
      if (H.ph === 0) groundOps(H.u, Q, y, i, 1, nP, j + LCYC[i], clock, pd);
      else if (H.ph === 5) groundOps(H.u, Q, y, i, 0, nP, j + LCYC[i] + 1, clock, pd);
    }
  } else {
    const A = schedOf(1), V = VIS[nv++]; V.j = 0;
    if (runR) { // vol manuel : embarquement express puis la rotation complète, posé au retour
      const H = pose(rt, A, Q, clock, i * 3);
      V.ph = H.ph; V.u = H.u; V.x = H.x; V.y = H.y; V.dir = H.dir; V.tilt = H.tilt; V.bank = H.bank; V.air = H.air; V.wu = -1; V.gs = A[1] * ROWT; V.cyc = LCYC[i];
      V.rpm = H.ph === 0 ? 0.06 + 0.94 * sstep(H.u * 1.08) : H.ph === 5 ? rpmGround(H.u) : 1; V.lb = H.ph === 0 ? (H.u < 0.45 ? 'start' : 'spool') : phLabel(H.ph, H.u, 0, 1);
      if (GHO && H.ph === 5) { V.air = 1; V.y = Q.dy - 20 * sc; V.tilt = 0.0005; V.wu = H.u; }
      GOJ = 0; V5[i * 4] = H.ph === 5 ? 1 : 0;
      if (H.ph === 0) { V.u = 0.5 + 0.5 * H.u; groundOps(V.u, Q, y, i, 1, 1, LCYC[i], clock, pd); }
      else if (H.ph === 5) groundOps(H.u, Q, y, i, 0, 1, LCYC[i] + 1, clock, pd);
    } else { // garé : débarquement après le posé, rotor qui ralentit puis s'arrête
      const ts = since(LLAND[i]);
      V.ph = 0; V.x = Q.hx; V.y = Q.hy; V.dir = 1; V.tilt = 0; V.bank = 0; V.air = 0; V.u = clamp(ts / 3.2, 0, 0.5); V.wu = -1; V.gs = 1.4; V.cyc = LCYC[i];
      if (ts < 2) groundOps(V.u, Q, y, i, 1, 2, LCYC[i] + 1, clock, pd);
      spin = ts < 5.5; V.u = ts < 2.6 ? V.u : 1; V.rpm = spin ? Math.pow(1 - ts / 5.5, 1.3) : 0; V.lb = spin && ts < 5 ? 'shutdown' : ''; // v7.5 : rotor qui ralentit jusqu'à l'arrêt
    }
  }
  if (ACCM) life76(c, row, b, i, nv, Q, pd, clock);
  // séparation des appareils en vol : écart vertical net (≥ hauteur du sprite) dès que les fuselages se recouvrent
  // horizontalement, pondéré en douceur pour éviter tout saut ; les appareils au sol ne bougent pas
  { // couloirs : aller haut (y+17), retour bas (y+43..54), bornés à [y+14, y+78] — jamais dans la ligne voisine
    const sw = 62 * sc, shh = 34 * sc, yMin = y + 22, yMax = y + 76;
    for (let it = 0; it < 4; it++) {
      for (let a = 0; a < nv; a++) for (let q = a + 1; q < nv; q++) {
        const A = VIS[a], B = VIS[q]; if (!A.air && !B.air) continue;
        const dx = Math.abs(A.x - B.x), w = clamp((sw - dx) / (sw * 0.55), 0, 1); if (w <= 0) continue;
        const dy = B.y - A.y, need = (shh - Math.abs(dy)) * w; if (need <= 0) continue;
        const sg = dy > 0 || (dy === 0 && q > a) ? 1 : -1;
        if (A.air && B.air) { const ma = pushV(A, -sg * need / 2, yMin, yMax), mb = pushV(B, sg * need + ma, yMin, yMax), gain = sg * (mb - ma); if (gain < need) pushV(A, -sg * (need - gain), yMin, yMax); }
        else if (B.air) pushV(B, sg * need, yMin, yMax); else pushV(A, -sg * need, yMin, yMax);
      }
      // l'appareil de secours en mission (position de la frame précédente) est un obstacle fixe : on le contourne
      if (SARV.aon) for (let a = 0; a < nv; a++) {
        const A = VIS[a]; if (!A.air) continue;
        const dx = Math.abs(A.x - SARV.ax), w = clamp((sw + 14 - dx) / (sw * 0.55), 0, 1); if (w <= 0) continue;
        const dy = A.y - SARV.ay, need = (shh + 6 - Math.abs(dy)) * w; if (need <= 0) continue;
        pushV(A, (dy >= 0 ? 1 : -1) * need, yMin, yMax);
      }
    }
    for (let k = 0; k < nv; k++) trafAdd(VIS[k].x, VIS[k].y, 30 * sc, 17 * sc);
  }
  // v7.5 : angle des pales intégré selon le régime (accélération au démarrage, ralenti au sol, arrêt)
  { const dtR = RCL[i] < 0 ? 0 : clamp(clock - RCL[i], 0, 0.1); RCL[i] = clock; for (let k = 0; k < nv; k++) { const V = VIS[k], id = i * 4 + (V.j & 3); if (!spin) V.rpm = 0; ROTA[id] = (ROTA[id] + dtR * rotW(V.rpm)) % (TAU * 1000); } }
  let hI = 0, dI = 0;
  // ombres au sol et souffle rotor
  const gH = row.padY + 6, gD = y + pd.y + 2;
  for (let k = 0; k < nv; k++) {
    const V = VIS[k];
    if (!V.air) {
      if (V.ph === 0) { c.globalAlpha = 0.55; c.drawImage(shP.cv, Q.hx + 6 - shP.ox * 1.2, row.padY + 1.5 - shP.oy, shP.w * 1.2, shP.h); c.globalAlpha = 1;
        if (spin) { const kd = Math.pow(V.rpm, 1.5); if (kd > homeDust) { homeDust = kd; hI = k; } } }
      else { c.globalAlpha = 0.5; c.drawImage(shP.cv, Q.dx + 2 - shP.ox * 0.9, gD - 1 - shP.oy * 0.9, shP.w * 0.9, shP.h * 0.9); c.globalAlpha = 1; if (spin) { const kd = V.rpm * V.rpm * 0.8; if (kd > dstDust) { dstDust = kd; dI = k; } } }
      continue;
    }
    const gx = V.x, gy = gx <= Q.hx ? gH : gx >= Q.dx ? gD : lerp(gH, gD, (gx - Q.hx) / (Q.dx - Q.hx));
    const alt = Math.max(0, gy - (V.y + cyOff)), f = clamp(1 - alt / 80, 0.25, 1), ks = 0.55 + 0.45 * f;
    c.globalAlpha = 0.55 * f; const sx = gx + 5 + alt * 0.55, kx = ks * (0.5 + 0.7 * Math.abs(V.dir)), ky = ks * (0.8 + 0.4 * Math.sqrt(Math.max(0, 1 - V.dir * V.dir)));
    if (V.dir > 0) c.drawImage(shF.cv, sx - shF.ox * kx, gy - shF.oy * ky, shF.w * kx, shF.h * ky);
    else { if (!shF.mir) { const m = document.createElement('canvas'); m.width = shF.cv.width; m.height = shF.cv.height; const q = m.getContext('2d'); q.translate(m.width, 0); q.scale(-1, 1); q.drawImage(shF.cv, 0, 0); shF.mir = m; }
      c.drawImage(shF.mir, sx - (shF.w - shF.ox) * kx, gy - shF.oy * ky, shF.w * kx, shF.h * ky); }
    c.globalAlpha = 1;
    const near = Math.pow(clamp(1 - alt / 40, 0, 1), 0.7);
    if (Math.abs(gx - Q.hx) < 20 && near > homeDust) { homeDust = near; hI = k; }
    if (Math.abs(gx - Q.dx) < 20 && near > dstDust) { dstDust = near; dI = k; }
    if ((V.ph === 9 && V.u > 0.3) || (V.ph === 1 && V.u < 0.6)) wave = 1;
  }
  if (VIS[0].ph === 0 && !VIS[0].air && (managed || runR) && VIS[0].u < 0.12) wave = 1;
  { const Rr = Math.max(8, GR - 2), g0 = spS.g || sp.g; // v7.5 (n°51/52) : ombre des pales tournante + souffle selon le terrain
    if (homeDust > 0.02) { const V = VIS[hI], hx = V.x + (g0 ? g0.hx * spS.s * V.dir : 0), alt = Math.max(0, gH - (V.y + cyOff)); downwash(c, hx, row.padY + 4, homeDust, V.air ? 1 : V.rpm, Rr, ROTA[i * 4 + (V.j & 3)], clock, i, padMode, dustCol, 4 + alt * 0.55); }
    if (dstDust > 0.02) { const V = VIS[dI], hx = V.x + (g0 ? g0.hx * spS.s * V.dir : 0), alt = Math.max(0, gD - (V.y + cyOff)); downwash(c, hx, gD + 1, dstDust, V.air ? 1 : V.rpm, Rr * 0.9, ROTA[i * 4 + (V.j & 3)], clock, i + 1, dstMode, dustCol, 3 + alt * 0.5); } }
  // appareils : au sol d'abord, puis en vol du plus haut (derrière) au plus bas (devant) — profondeur cohérente
  const ORD = traffic.ord || (traffic.ord = [0, 1, 2, 3]);
  for (let k = 0; k < nv; k++) ORD[k] = k;
  for (let a = 1; a < nv; a++) for (let q = a; q > 0 && VIS[ORD[q]].y < VIS[ORD[q - 1]].y; q--) { const t = ORD[q]; ORD[q] = ORD[q - 1]; ORD[q - 1] = t; }
  for (let pass = 0; pass < 2; pass++) for (let kk = 0; kk < nv; kk++) {
    const k = ORD[kk], V = VIS[k]; if (V.air !== pass) continue;
    const bob = V.air ? Math.sin(clock * 3.1 + V.j * 1.7 + i) * 0.9 : 0;
    ROTOV = spin ? ROTA[i * 4 + (V.j & 3)] + i * 3 + V.j : null; RPMV = V.air ? 1 : V.rpm;
    drawHeli(c, spin ? spS : sp, V.x, V.y + bob, V.dir, V.tilt, spin, clock, i * 3 + V.j, V.bank); ROTOV = null; RPMV = 1;
    if (CW.cabin[i] && CW.cabin[i][k]) { const pf = CW.cabin[i][k], px = V.x + V.dir * 11 * sc, py = V.y + bob - 3.5 * sc; // pilote réel dans le cockpit + badge prénom
      c.fillStyle = pf.sk || '#e8b48c'; circ(c, px, py, 2.6 * sc); c.fill();
      c.fillStyle = pf.hr || '#3a2a20'; c.beginPath(); c.arc(px, py - 0.6 * sc, 2.7 * sc, PI, TAU); c.fill();
      if (k === 0 && pf.cn && !V.air) { c.font = '600 5.5px ' + FONT; const tw = c.measureText(pf.cn).width + 6, byy = Math.max(y + 2, V.y + bob - 22 * sc); rr(c, V.x - tw / 2, byy, tw, 7.5, 3); c.fillStyle = 'rgba(14,24,36,.62)'; c.fill();
        c.fillStyle = 'rgba(255,255,255,.94)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(pf.cn, V.x, byy + 3.9); } } // -51 : prénom du pilote au sol seulement, jamais dans la ligne voisine
    if (!V.air && V.ph === 0 && V.u < 1) padDress(c, V.x, V.y, sp, sc, Q, row, i, GK, V.u, V.gs, clock, V.cyc);
    else if (V.air && GSL && V.wu < 0) slingFly(c, V, sc, GSL === 'bucket' ? 'fire' : 'cargo', clock, i * 3 + V.j, row.padY + 4);
    if (V.wu >= 0) winchDraw(c, V, sc, V.wu, y + pd.y + 1);
    { const P0 = V.air ? (FLK[i] || (FLK[i] = { kind: 'flying', id: '', i, bk: 0 })) : (FPK[i] || (FPK[i] = { kind: 'fleet', id: '', i, bk: 0 })); P0.bk = b.k; P0.i = i; pkAdd(V.x - 24 * sc, V.y + bob - 17 * sc, 46 * sc, 32 * sc, P0); }
    if (NK > 0.05 && (V.air || spin)) lqAdd(0, V.x, V.y + bob, V.dir, sp.s, sp.g, V.air && (V.ph === 1 || V.ph === 4 || V.ph === 6 || V.ph === 9) ? 1 : 0, i * 3 + V.j);
  }
  // v7.5 (n°36) : sons des phases de vol, une fois par phase, seulement si la ligne est à l'écran
  if (!SNAP && row.y + RH > lastSY && row.y < lastSY + lastH) for (let k = 0; k < nv; k++) {
    const V = VIS[k], id = i * 4 + (V.j & 3), lb = V.lb || '', air = V.air ? 1 : 0;
    if (PAIR[id] && !air && V.ph !== undefined) phaseSnd('land');
    else if (lb && lb !== PLB[id]) phaseSnd(lb);
    PLB[id] = lb; PAIR[id] = air;
  }
  return wave;
}
const FLK = [];
// étiquette de phase (son) : décollage = stationnaire puis transition ; approche = stationnaire avant le posé ; au sol = montée en régime
function phLabel(ph, u, managed, manual) {
  if (ph === 1) return u < 0.34 ? 'hover' : 'transition';
  if (ph === 9 || ph === 4) return u > 0.7 ? 'hover' : '';
  if ((ph === 0 || ph === 5) && u > 0.7) return 'spool';
  return '';
}

// front météo sur la ligne : pales amarrées (chaussette et sangle rouge jusqu'à la queue), cales jaunes sous les patins,
// manche à air tendue à l'horizontale qui claque au vent (vent fort) ; tout reste lisible sans texte
function holdDress(c, x, y, s, clock, i, fx, ry) {
  const windy = fx === 'gust' || fx === 'gale' || fx === 'willi';
  c.lineCap = 'round';
  // sangle d'amarrage : du saumon de pale arrière au bout de la poutre de queue
  const bx = x - 21 * s, by = y - 15 * s, tx = x - 27 * s, ty = y - 3 * s;
  c.strokeStyle = '#b01e23'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx - 4 * s, (by + ty) / 2, tx, ty); c.stroke();
  c.fillStyle = '#d3262e'; rr(c, bx - 2.6 * s, by - 1.2 * s, 5 * s, 2.6 * s, 0.8); c.fill(); // chaussette de pale
  c.fillStyle = '#ffffff'; c.fillRect(bx - 0.6 * s, by - 1.2 * s, 1 * s, 2.6 * s);
  // cales
  c.fillStyle = '#f2c230'; for (const ox of [-7, 11]) { poly(c, [x + ox * s - 2.4, y + 13 * s + 1.2, x + ox * s + 2.4, y + 13 * s + 1.2, x + ox * s, y + 13 * s - 1.6]); c.fill(); }
  if (!windy) return;
  // manche à air sur mât, à gauche de l'aire
  const mx0 = x - 38, my0 = ry + 52, flap = Math.sin(clock * 11 + i) * 1.2;
  c.strokeStyle = '#8a96a0'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(mx0, ry + 74); c.lineTo(mx0, my0); c.stroke();
  for (let k = 0; k < 5; k++) { const x0 = mx0 + 1 + k * 3.4, h0 = 3.4 - k * 0.42, h1 = 3.4 - (k + 1) * 0.42, d = flap * (k / 5); c.fillStyle = k % 2 ? '#ffffff' : '#ff6a1a'; poly(c, [x0, my0 - h0 + d * 0.6, x0 + 3.5, my0 - h1 + d, x0 + 3.5, my0 + h1 + d, x0, my0 + h0 + d * 0.6]); c.fill(); }
}
// emplacements du groupe de voyageurs (pieds), du fond vers l'avant ; QORD : ordre d'arrivée -> emplacement
const MARSH = [STAFF.marsh, STAFF.marsh2, STAFF.marsh3];
let paxK = 0, paxNb = 0;
const PH = 16.5, QSLOT = [[13, 83.5], [21, 84], [29, 83.6], [10, 88.5], [19, 89.5], [27, 90.5]], QINV = [4, 2, 3, 0, 1, 5];
// v7.1 (B12) : appareil de la ligne : exception affectée (rareFor) > modèle de flotte (fleetFor) > type v6 de la destination ; immatriculation et surnom peints
const RMC = [];
function gcall(G, fn, a, b2, c2, d2) { const f = G && G[fn]; if (typeof f !== 'function') return undefined; try { return f(a, b2, c2, d2); } catch (_) { return undefined; } }
function rowModel(G, S, b, i) {
  let m = RMC[i]; if (m && m.bk === b.k && m.th === curTh && FRN - m.f < 40 && FRN >= m.f) return m;
  if (!m) m = RMC[i] = {}; m.bk = b.k; m.th = curTh; m.f = FRN;
  let id = '', ty = '', k = 1, liv = null;
  const rare = gcall(G, 'rareFor', S, b.k, i);
  if (rare && typeof rare === 'object') { const sh = String(rare.shape || ''); ty = geoOf(sh) || geoOf(rare.id) || (HT[rare.ty] ? rare.ty : ''); k = RSCALE[sh] || RSCALE[rare.id] || 1; liv = rare.livObj && typeof rare.livObj === 'object' ? rare.livObj : null; id = String(rare.id || sh); }
  if (!ty) { const f = gcall(G, 'fleetFor', S, b.k, i); id = f && typeof f === 'object' ? String(f.id || f.model || '') : typeof f === 'string' ? f : ''; ty = (f && typeof f === 'object' && geoOf(f.model)) || geoOf(id); if (ty) k = MODEL[id] ? MODEL[id].k : RSCALE[id] || 1; }
  if (!ty) { ty = heliType(curTh, i); id = TY2MODEL[ty] || 'mono5'; k = 1; }
  const rg = gcall(G, 'regFor', S, b.k, i), nk = gcall(G, 'nickFor', S, b.k, i);
  m.id = id; m.ty = ty; m.k = k; m.liv = liv; m.rare = !!(rare && typeof rare === 'object');
  m.reg = (typeof rg === 'string' && rg ? rg.slice(0, 8) : regOf(curTh, i)) + (typeof nk === 'string' && nk ? '\n' + nk.slice(0, 18) : '');
  return m;
}

/* ===================== v7.7 tranche C2 « vie » : plus de monde animé, hélisurface VIP =====================
   Personnes ajoutées (toutes animées ou assises, sprites en cache via drawFig/seatedFig, nombre réduit
   sur petit écran) : voyageurs qui traversent le hall de chaque étage-porte, visiteurs sur la terrasse,
   agent de piste qui fait sa ronde sur l'aire, enfant/visiteur qui regarde les appareils.
   (Build -46 : l'aire de réserve garée sous les lignes a été retirée à la demande de Julien ;
   c'était purement décoratif, aucun bonus ni donnée de sauvegarde.) */
const PP = [0, 1, 0]; // aller-retour avec pauses : [position 0..1, sens, en marche ?]
function pingPong(clock, period, phase) {
  if (REDUCED) { PP[0] = 0.5; PP[1] = 1; PP[2] = 0; return PP; }
  const u = (((clock / period + phase) % 1) + 1) % 1;
  if (u < 0.38) { PP[0] = sstep(u / 0.38); PP[1] = 1; PP[2] = 1; }
  else if (u < 0.5) { PP[0] = 1; PP[1] = 1; PP[2] = 0; }
  else if (u < 0.88) { PP[0] = 1 - sstep((u - 0.5) / 0.38); PP[1] = -1; PP[2] = 1; }
  else { PP[0] = 0; PP[1] = -1; PP[2] = 0; }
  return PP;
}
// vie sur l'aire : agent de piste en ronde (guidage, pauses face aux appareils) + visiteur qui regarde
function apronLife(c, row, i, clock, W) {
  const y = row.y, pp = pingPong(clock, 13, i * 0.31 + 0.12), ax = lerp(172, 202, pp[0]);
  if (pp[2]) drawFig(c, STAFF.ramp, 'walk', (clock * 1.45 + i * 0.27) % 1, 8, ax, y + 94, PH, pp[1], 0.96);
  else drawFig(c, MARSH[(i + 1) % 3], 'rest', (clock / 3.8 + i * 0.19) % 1, 8, ax, y + 94, PH, pp[0] > 0.5 ? -1 : 1, 0.96);
  if (W < 360 || i % 2 === 1) return; // -51 : visiteur une ligne sur deux seulement
  drawFig(c, paxOf(5), 'marsh', (clock * 0.9 + i * 0.4) % 1, 8, 114, y + 95, PH, 1, 0.95); // enfant qui fait signe aux appareils
}
function drawRow(c, o, row, G, S, b, P, now, clock, tw) {
  const i = row.i, y = row.y, W = o.W;
  const L = b.rl[i], R = G.route(S, b, i, now);
  const n = R.helis, tier = L >= 400 ? 3 : L >= 100 ? 2 : L >= 25 ? 1 : 0, sc0 = Math.round((0.79 + i * 0.028) * (W < 360 ? 0.9 : 1) * 100) / 100; // -51 : appareils un peu plus petits, zéro débordement entre lignes
  const RM = rowModel(G, S, b, i), ty = RM.ty, reg = RM.reg, sc = Math.round(sc0 * RM.k * 100) / 100;
  const lv = RM.liv || livForRow(G, S, b, i);
  GK = missionKind(G, S, b, i, RM); GKR[i] = GK; GR = (HT[ty].R || 23) * sc + 2; ROWT = R.T > 0.3 ? +R.T : 3.5; RU[i].kind = GK;
  const sp = heliSprite(HELI_COL[i], tier, sc, false, false, ty, reg, lv, null, false, GK), spS = heliSprite(HELI_COL[i], tier, sc, false, true, ty, reg, lv, null, false, GK);
  const shP = heliShadow(ty, sc, false), shF = heliShadow(ty, sc, true);
  const running = !!(b.rr[i] || b.mr[i]);
  const padX = row.padX, padY = row.padY, dX = row.destX, dY = y + LY;
  const cyOff = 12.5 * sc, dustCol = shade(P.ground, 0.35), lk = (LMK[curTh] || LMK.sea)[i];
  const padMode = NOTERM ? mbMode(curTh) : P.kind === 'ocean' ? 'spray' : P.kind === 'desert' || P.kind === 'coast' ? 'sand' : 'dust';
  const dstMode = SNOWY[lk] ? 'snow' : WATERY[lk] ? (NOTERM ? 'water' : 'spray') : curTh === 'north' ? 'spray' : padMode;
  // passagers en file d'attente (vers le quai navette) + bagages qui s'empilent
  const st = b.rs[i];
  if (st > 0) {
    const ratio = st / Math.max(R.trip, 1e-9), k = Math.min(3, 1 + Math.floor(Math.log2(1 + ratio)));
    paxK = k; paxNb = Math.min(3, Math.floor(Math.log2(1 + ratio / 2))); // -51 : file d'attente courte
  } else paxK = paxNb = 0;
  if (NOBUS) paxK = paxNb = 0; // sans minibus : personne n'attend au bord de la ligne, tout le monde monte à l'accueil
  // carnet technique : appareil en visite (sur l'aire si la ligne n'a qu'un appareil, sinon à l'atelier voisin)
  const mxOn = MX.on[i], mxDn = since(MX.done[i]), onPad = n <= 1;
  let hold = WX.hold[i] || (P2.pause && P2.pause[i]) ? 1 : 0;
  if (mxOn && onPad) hold = 2;
  if (ACCM) { // ligne arrêtée (météo, grève, panne/AOG, visite) : on le voit, les passagers rentrent au terminal
    if (hold && !STOPF[i]) { STOPF[i] = 1; STOPAT[i] = clock; const R2 = WR[i]; R2.q = 0; R2.wk.length = 0; R2.n = Math.min(6, R2.n + 3); }
    else if (!hold) STOPF[i] = 0;
  }
  if ((mxOn || mxDn < 1.6) && !onPad) {
    const SP = mxSpot(row, W), msp = heliSprite(HELI_COL[i], tier, SP.s, false, false, ty, reg, lv, null, false, GK), mh = heliShadow(ty, SP.s, false), al = mxOn ? 1 : clamp((1.6 - mxDn) / 0.5, 0, 1);
    c.globalAlpha = 0.55 * al; c.drawImage(mh.cv, SP.x - mh.w / 2 - 1, SP.gy - mh.oy - 0.5, mh.w, mh.h); c.globalAlpha = 1;
    if (mxOn) { mxScene(c, msp, SP.x, SP.gy, -1, MX.kind[i], clock, i * 7, 1); const P0 = MPK[i] || (MPK[i] = { kind: 'mx', id: '', i, bk: 0 }); P0.bk = b.k; pkAdd(SP.x - 30 * SP.s, SP.gy - 34 * SP.s, 60 * SP.s, 36 * SP.s, P0); }
    else { drawHeli(c, msp, SP.x, SP.gy - 12.5 * SP.s, -1, 0, false, clock, i); mxSweep(c, msp, SP.x, SP.gy - 12.5 * SP.s, -1, mxDn / 1.1, al); mxDoneText(i, SP.x, row.y + 63, 4); }
  }
  { const Wd = windRead(G, S, b, now); if (NOTERM) sock2(c, padX - 38, y + 74, 21, Wd.side, WX.hold[i] && (WX.fx === 'gust' || WX.fx === 'gale' || WX.fx === 'willi') ? 1 : Wd.tense, Wd.fore, Wd.gust, clock, i * 1.7, dh('manche') ? ['#2f8f9d', '#f2c230', '#d1495b', '#ffffff'] : ['#ff6a1a', '#ffffff']); }
  const crewWave = traffic(c, row, b, i, mxOn && !onPad && R.helisEff ? R.helisEff : n, P, sc, sp, spS, shP, shF, cyOff, padMode, dstMode, dustCol, clock, hold);
  if (ACCM) apronLife(c, row, i, clock, W); // C2 : ronde de piste
  if (hold === 1) holdDress(c, padX, padY - cyOff, sc, clock, i, WX.fx, y);
  if (ACCM && hold) { // descente de l'appareil arrêté (rotor au sol) et retour par la passerelle : 3 passagers + pilote
    for (let k = 0; k < 4; k++) { const t = clock - STOPAT[i] - k * 0.75, T = 4.6; if (t < 0 || t > T) continue;
      let fx, fy, sc2;
      if (t < 1.3) { const u = t / 1.3; fx = lerp(padX - 10 - k * 3, 102, u); fy = y + lerp(88, 90, u); sc2 = 0.95; }
      else if (t < 3.6) { const u = (t - 1.3) / 2.3; fx = lerp(102, 78, u); fy = y + lerp(89, 52, u); sc2 = lerp(0.95, 0.74, u); }
      else { const u = (t - 3.6) / 1.0; fx = lerp(78, 56, u); fy = y + 50; sc2 = 0.74; }
      const a = clamp(Math.min(t / 0.2, (T - t) / 0.45), 0, 1);
      qFig(k === 3 ? STAFF.pilot : paxOf((i * 9 + k * 4 + 2) % PAX.length), fx, fy, -1, (t * 1.6) % 1, a, sc2); } }
  if (!NOTERM && !running && hold !== 2 && CW.cabin[i] && CW.cabin[i][0]) { const PP = CW.cabin[i][0]; drawFig(c, PP, 'idle', (clock / 3.8 + i * 0.3) % 1, 8, padX + 25, y + 90, PH, -1); crewSeen(PP, padX + 25, y + 90, 1); } // pilote de la ligne, près de son appareil
  if (hold === 2) { mxScene(c, sp, padX, padY, 1, MX.kind[i], clock, i * 7, 1); const P0 = MPK[i] || (MPK[i] = { kind: 'mx', id: '', i, bk: 0 }); P0.bk = b.k; pkAdd(padX - 30 * sc, padY - 34 * sc, 60 * sc, 36 * sc, P0); }
  else if (onPad && mxDn < 1.2) { mxSweep(c, sp, padX, padY - cyOff, 1, mxDn / 1.1, 1); mxDoneText(i, padX + 24, row.y + 63, 4); }
  // voyageurs qui attendent leur vol (devant les appareils garés) et chariot à bagages
  if (paxNb > 0) { const cs = tintOf(cartSpr(paxNb, i % 4)), k = 0.56; c.drawImage(cs.cv, 19 - cs.ox * k, y + 97.6 - cs.oy * k, cs.w * k, cs.h * k); } // chariot à bagages sur le trottoir, devant l'abri
  rowPaxK[i] = paxK; const nbB = BOARD.i === i ? Math.min(3, paxK) : 0;
  for (let si = 0; si < QSLOT.length; si++) { // rang du fond d'abord (profondeur), chacun avec son bagage et sa respiration
    const q = QINV[si]; if (q >= paxK || (q < nbB && boardS(q) > 0)) continue;
    const sl = QSLOT[si], pv = paxOf((q * 5 + i * 3) % PAX.length);
    drawFig(c, pv, 'idle', (clock / 3.6 + q * 0.37 + i * 0.21) % 1, 8, sl[0], y + sl[1], PH, 1);
  }
  // signaleur face au nez des appareils : bâtons lumineux, signaux de guidage à l'approche, au posé et au décollage
  const mz = MARSH[i % 3];
  if (crewWave) drawFig(c, mz, 'marsh', (clock * 1.3 + i * 0.27) % 1, 8, padX + 40, y + 86, PH, 1);
  else drawFig(c, mz, 'rest', (clock / 4 + i * 0.31) % 1, 8, padX + 40, y + 86, PH, 1);
  xwDraw(c, row, padX);
  if (NOTERM) ntRowAnim(c, row, clock); else if (NOBUS) nbRowAnim(c, row, clock);
  drawFigs(c);
  // chef de ligne, debout devant sa cabine (à la radio pendant le boost)
  if (b.mr[i]) chefDraw(c, row.mgr, 'r', i, 1, (b.bo['r' + i] || 0) > now, clock, -1);
  const U = RU[i]; U.n = n; U.L = L; U.tier = tier; U.sp = sp.base || sp;
}
// interface d'une ligne (au-dessus de la météo et du voile de nuit) : stock, pastille du nom, badge de visite, bouton, chef
const MPK = [];
const RU = []; for (let k = 0; k < 10; k++) RU.push({ n: 1, L: 0, tier: 0, sp: null });
// v7.7 : vrai bouton « Détails » de la ligne (icône + mot) — seul accès à la fiche depuis le monde,
// le nom peint, la plage et tout le décor ne font plus que le toucher normal de la ligne.
const detCache = new Map();
function detBtn(c, row, clock) {
  const d = row.det; if (!d) return;
  const tq = since(infoT[row.i]), press = tq < 0.16 ? 1.5 : 0, x = d.x, y = d.y + press, w = d.w, h = d.h - press;
  // -50 : bouton « Détails » en sprite caché (ombre floue + dégradé + texte cuits une fois)
  const dk = Math.round(w) + 'x' + Math.round(h) + '|' + DPR + '|' + (NK > 0.5 ? 1 : 0);
  let ds = detCache.get(dk);
  if (!ds) { if (detCache.size > 24) detCache.clear();
    ds = mk(w + 10, h + 10); const q = ds.c; q.translate(5, 5);
    detPaint(q, 0, 0, w, h); detCache.set(dk, ds); }
  c.drawImage(ds.cv, x - 5, y - 5, w + 10, h + 10);
}
function detPaint(c, x, y, w, h) {
  const nt = NK > 0.5; // -51 : plaque verre discrète, le décor reste visible au travers
  sv(c); softShadow(c, 0.14, 2, 1); rr(c, x, y, w, h, 8);
  c.fillStyle = vgrad(c, y, y + h, nt ? ['rgba(22,30,40,.5)', 'rgba(16,22,32,.42)'] : ['rgba(255,253,246,.4)', 'rgba(241,230,210,.32)']); c.fill(); rs(c);
  rr(c, x + 0.5, y + 0.5, w - 1, h - 1, 7.5);
  c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1; c.stroke();
  const ink = nt ? 'rgba(242,238,228,.92)' : 'rgba(29,39,51,.88)', wide = w >= 66;
  // icône « i » cerclée
  const ix = wide ? x + 15 : x + w / 2, iy = wide ? y + h / 2 : y + 11;
  circ(c, ix, iy, 5.6); c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
  circ(c, ix, iy - 3.4, 1.35); c.fillStyle = ink; c.fill();
  c.fillRect(ix - 1.1, iy - 0.6, 2.2, 5.2);
  c.fillStyle = ink; c.textBaseline = 'middle';
  if (wide) { c.font = '600 11.5px ' + FONT; c.textAlign = 'left'; c.fillText('Détails', x + 26, y + h / 2 + 0.5); }
  else { c.font = '700 9px ' + FONT; c.textAlign = 'center'; c.fillText('Détails', x + w / 2, y + h - 7.5); }
}
function drawRowUI(c, o, row, G, S, b, P, now, clock, tw) {
  const i = row.i, y = row.y, W = o.W, U = RU[i]; // boutons toujours dessinés, même si drawRow n'a pas rempli RU (erreur/scène sautée)
  const L = U.sp ? U.L : ((b.rl && b.rl[i]) || 1), padX = row.padX, st = b.rs[i];
  // afficheur de l'abri : montant qui attend le minibus sur cette ligne
  if (!NOBUS && (st > 0 || !b.mr[i])) bivDisplay(c, y, st, !(st > 0));
  // étiquette de visite sur le potelet (ou étiquette verte du bonus)
  if (row.mx && (MX.on[i] || MX.due[i] || since(MX.done[i]) <= 1.2)) mxBadge(c, row.mx, i, clock);
  else if (MX.bon[i] && since(MX.done[i]) > 1.2) mxCheck(c, row.mx, clock);
  // v7.1 (A6) : compteur d'heures discret de l'appareil du pad (ambre à l'approche de la visite, orange quand elle est due)
  if (MX.h[i] && !MX.on[i] && (MX.st[i] === 'soon' || MX.st[i] === 'due')) { // -51 : compteur d'heures seulement à l'approche de la visite
    const sx = MX.st[i], f = '600 8px ' + FONT, str = MX.h[i]; c.font = f; const w = Math.ceil(c.measureText(str).width) + 13, h = 11, x0 = padX + 20, y0 = row.padY + 3;
    const r = lbFit(x0, y0, w, h, 'heures', 2, [0, 0, 0, 8, -6, -7, -30, -12, -78, -36, 6, -40], [2, lastW - 2, hudClear + 2, lastH - 2]);
    if (r) { const bx = x0 + r[0], by = y0 + r[1], bg = sx === 'due' ? ACC : sx === 'soon' ? '#b7791f' : 'rgba(14,20,26,.62)';
      rr(c, bx, by, w, h, 3); c.fillStyle = bg; c.fill(); circ(c, bx + 5.5, by + h / 2, 2.6); c.strokeStyle = '#ffffff'; c.lineWidth = 0.8; c.stroke();
      c.beginPath(); c.moveTo(bx + 5.5, by + h / 2); c.lineTo(bx + 5.5, by + h / 2 - 1.8); c.moveTo(bx + 5.5, by + h / 2); c.lineTo(bx + 6.8, by + h / 2); c.stroke();
      c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(str, bx + 10, by + h / 2 + 0.5);
      const P0 = MPK[i] || (MPK[i] = { kind: 'mx', id: '', i, bk: 0 }); P0.bk = b.k; pkAdd(bx - 2, by - 2, w + 4, h + 4, P0); }
  }
  // cabine : gyrophare (boost), enseigne = amélioration ; chef : indicateurs
  const key = 'r' + i, boostOn = (b.bo[key] || 0) > now;
  kioskLights(c, row.btn, boostOn, clock);
  if (SARV.on && SARV.row === i) { // ligne en mission de secours : gyrophare rouge sur la cabine
    const bx = row.btn.x + 6, by = row.btn.y - 2.5, f = 0.5 + 0.5 * Math.sin(clock * 10);
    glowAt(c, '#ff3b30', bx, by, 9, 0.35 + 0.45 * f); c.fillStyle = f > 0.5 ? '#ff6a5c' : '#c41e1e'; circ(c, bx, by, 1.8); c.fill();
  }
  if (HALO && haloFor('line', row)) haloRect(c, row.btn.x, row.btn.y, row.btn.w, row.btn.h, 8, clock); // v7.5 (n°80) : meilleur achat
  upBtn(c, row.btn, buyInfo(G, b, 'r', i, o.buyMode), clock, i, G.tiers(L, G.CFG.mile));
  if (HALO && haloFor('mgr', row)) haloCirc(c, row.mgr.cx, row.mgr.cy, row.mgr.r, clock);
  chefUI(c, row.mgr, 'r', i, b.mr[i], G, S, b, key, clock, i, now);
  detBtn(c, row, clock);
  // « Touche » : sur l'hélisurface tant que la ligne n'est ni automatisée ni en vol
  if (!b.mr[i] && !b.rr[i]) {
    if (idleT[i] === NEVER) idleT[i] = nowClock;
    const ti = since(idleT[i]) - 1.1;
    if (ti > 0 && tipK === i) bubble(c, padX + 2, y + 60, 'Touche', null, '#ffffff', clock + i * 0.3, ti);
  } else idleT[i] = NEVER;
  // éclat de la ligne au passage d'un palier
  const tf = since(tierT[i]);
  if (tf < 0.5) { c.fillStyle = 'rgba(255,255,255,' + (0.22 * (1 - tf / 0.5)) + ')'; c.fillRect(0, y, W, RH); }
}
const TOUCHE_Y = RH * 0.62 - 60; // bulle centrée à y + 60 : 6 px sous la pastille du nom, 6 px au-dessus du bouton

function lockPattern(W) { return null; }
function lockedScene(row, W) { // décor réel de la ligne, désaturé, sous un voile marine (en cache)
  const cv = rowCache[row.i]; if (!cv) return null;
  if (cv.gray) return cv.gray;
  const o = mk(W, RH), q = o.c;
  q.drawImage(cv.far.cv, 0, Math.round(PM * DPR), cv.far.cv.width, Math.round(RH * DPR), 0, 0, W, RH);
  q.drawImage(cv.cv, 0, 0, W, RH);
  q.globalCompositeOperation = 'saturation'; q.fillStyle = '#7f7f7f'; q.fillRect(0, 0, W, RH);
  q.globalCompositeOperation = 'source-over';
  q.fillStyle = 'rgba(15,35,56,.6)'; q.fillRect(0, 0, W, RH);
  q.strokeStyle = 'rgba(255,255,255,.28)'; q.lineWidth = 1; q.setLineDash([5, 5]);
  q.beginPath(); q.moveTo(0, 0.5); q.lineTo(W, 0.5); q.moveTo(0, RH - 0.5); q.lineTo(W, RH - 0.5); q.stroke(); q.setLineDash([]);
  cv.gray = o; return o;
}
function drawLocked(c, o, row, G, b, tw, clock) {
  const y = row.y, W = o.W, g = lockedScene(row, W);
  if (g) c.drawImage(g.cv, 0, y, W, RH);
  if (NK > 0.03) { c.fillStyle = 'rgba(10,16,34,' + (0.72 * NK).toFixed(3) + ')'; c.fillRect(0, y, W, RH); } // -51 : ligne verrouillée assombrie comme le reste la nuit
  const bt = row.open, cost = G.routeOpenCost(b, row.i), ok = cost <= b.cash, tq = since(pressT[12]);
  // marquage au sol au pochoir
  sv(c); c.translate(W / 2, y + 114); c.scale(1, 0.78); c.font = '700 10px ' + FONT; spc(c, '2.2px'); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = 'rgba(244,240,228,.6)'; c.fillText('NOUVELLE LIGNE ' + (row.i + 1), 0, 0); spc(c, '0px'); rs(c);
  // barrière de chantier : lisse rouge et blanche sur deux pieds ; plaque « Ouvrir » accrochée dessus
  const lx0 = bt.x - 18, lx1 = bt.x + bt.w + 18, ly = bt.y + bt.h + 5;
  c.fillStyle = 'rgba(0,0,0,.25)'; ell(c, W / 2 + 4, ly + 13, (lx1 - lx0) / 2, 2.5); c.fill();
  for (const fx of [lx0 + 6, lx1 - 6]) { c.fillStyle = '#3b4046'; c.fillRect(fx - 1, ly, 2, 12); c.fillRect(fx - 6, ly + 11, 12, 2); }
  sv(c); rr(c, lx0, ly - 2, lx1 - lx0, 5, 1.2); c.clip(); c.fillStyle = '#f4f5f6'; c.fillRect(lx0, ly - 2, lx1 - lx0, 5);
  c.fillStyle = '#d3262e'; for (let xx = lx0 - 8; xx < lx1; xx += 12) { poly(c, [xx, ly + 3, xx + 6, ly + 3, xx + 11, ly - 2, xx + 5, ly - 2]); c.fill(); } rs(c);
  padlock(c, lx0 + 6, ly - 10);
  let s = 1; if (tq < 0.3 && lastOpenRow === row.i) s = 1 - 0.03 * Math.sin(tq / 0.3 * PI);
  sv(c); c.translate(bt.x + bt.w / 2, bt.y + bt.h / 2); c.scale(s, s); c.translate(-(bt.x + bt.w / 2), -(bt.y + bt.h / 2));
  const name = tw.routes[row.i], cs = fmt(cost) + NB + '€', press = tq < 0.12 && lastOpenRow === row.i ? 1 : 0;
  // plaque : fond sombre mat, nom à gauche, prix sur un pavé (orange seulement si l'ouverture est possible)
  c.fillStyle = '#4a545c'; for (const hx of [bt.x + 14, bt.x + bt.w - 14]) c.fillRect(hx - 0.7, bt.y + bt.h, 1.4, ly - bt.y - bt.h - 1);
  sv(c); softShadow(c, 0.35, 4, 1.5); rr(c, bt.x, bt.y, bt.w, bt.h, 4); c.fillStyle = 'rgba(18,24,30,.92)'; c.fill(); rs(c);
  const pw = Math.min(70, Math.round(bt.w * 0.42)), px = bt.x + bt.w - pw - 4, py = bt.y + 4 + press, ph = bt.h - 8;
  rr(c, px, py, pw, ph - press, 3); c.fillStyle = ok ? (NK > 0.5 ? '#b85c22' : ACC) : 'rgba(255,255,255,.1)'; c.fill();
  if (ok) { const pu = 0.5 + 0.5 * Math.sin(clock * 3.2); c.fillStyle = 'rgba(255,200,150,' + (0.12 * pu) + ')'; c.fill(); }
  c.textAlign = 'left'; c.textBaseline = 'middle'; const lw = px - bt.x - 14;
  c.font = '600 8px ' + FONT; spc(c, '1px'); c.fillStyle = 'rgba(244,196,48,.85)'; c.fillText('OUVRIR', bt.x + 10, bt.y + 12); spc(c, '0px');
  fitF(c, name, '600', 12.5, 7, lw); c.fillStyle = '#ffffff'; c.fillText(name, bt.x + 10, bt.y + 25);
  c.textAlign = 'center'; fitF(c, cs, '700', 12, 7, pw - 8);
  c.fillStyle = ok ? '#ffffff' : 'rgba(255,255,255,.6)'; c.fillText(cs, px + pw / 2, py + (ph - press) / 2 + 0.5);
  rs(c);
}

function drawRowAnim(c, A, y, clock, i, W) {
  for (let k = 0; k < A.length; k += 4) {
    const t = A[k], x = A[k + 1], yy = y + A[k + 2], r = A[k + 3];
    if (t === 1) { // reflets sur l'eau
      c.fillStyle = 'rgba(255,255,255,.6)';
      const g = rowGeo(i), kx1 = g.bt.x + g.bt.w + 8, ky0 = g.bt.y + g.bt.h - 18, ax1 = g.inf.x + g.inf.w + 14;
      for (let q = 0; q < 3; q++) { const ph = (clock * 0.35 + q * 0.33 + x * 0.01) % 1, rx = x - r + ((q * 37) % (2 * r)), ry = A[k + 2] + q * 5 - 5, rw = 10 * (0.6 + ph * 0.4);
        if (rx < kx1 && rx + rw > RD1 && (ry > ky0 || (rx < ax1 && ry > 64)) || (rx + rw > g.bt.x - 4 && rx < kx1 && ry > g.bt.y - 4)) continue;
        c.globalAlpha = Math.sin(ph * PI) * 0.8; c.fillRect(rx, yy + q * 5 - 5, rw, 1.5); }
      c.globalAlpha = 1;
    } else if (t === 2) { // torchère
      const f = 4 + Math.sin(clock * 13) * 1.5 + Math.sin(clock * 7.3);
      c.fillStyle = 'rgba(255,160,40,.25)'; circ(c, x, yy - f / 2, f + 2); c.fill();
      c.fillStyle = '#ff9f1c'; ell(c, x, yy - f / 2, 2.6, f); c.fill(); c.fillStyle = '#ffe066'; ell(c, x, yy - f / 3, 1.3, f * 0.5); c.fill();
    } else if (t === 3) { // feu clignotant
      if (Math.sin(clock * (r ? 4 : 2.5)) > 0) { c.fillStyle = r ? 'rgba(255,60,60,.95)' : 'rgba(255,240,150,.9)'; circ(c, x, yy, r ? 2 : 4); c.fill(); c.fillStyle = r ? 'rgba(255,60,60,.25)' : 'rgba(255,240,150,.3)'; circ(c, x, yy, r ? 5 : 9); c.fill(); }
    } else if (t === 4) { // éolienne
      const a0 = clock * 2.2 + x;
      c.strokeStyle = GQ > 0 ? mix('#ffffff', '#3a4670', LT.u * 0.65) : '#ffffff'; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath();
      for (let q = 0; q < 3; q++) { const a = a0 + q * TAU / 3; c.moveTo(x, yy); c.lineTo(x + Math.cos(a) * r, yy + Math.sin(a) * r); } c.stroke();
      c.fillStyle = '#cfd8df'; circ(c, x, yy, 2.4); c.fill();
    } else if (t === 5) { // drapeau
      const wv = Math.sin(clock * 6) * 1.5;
      c.fillStyle = '#ef4f4f'; c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + 6, yy - 1 + wv, x + 12, yy + 1); c.lineTo(x + 12, yy + 6); c.quadraticCurveTo(x + 6, yy + 5 + wv, x, yy + 6); c.closePath(); c.fill();
    }
  }
  // un oiseau (ou un couple) traverse le ciel de temps en temps
  const per = 14 + (i % 3) * 3, ph = ((clock + i * 5.3) % per) / per;
  if (ph < 0.55) {
    const u = ph / 0.55, bx = (i % 2 ? W + 20 - u * (W + 40) : -20 + u * (W + 40)), by = y + 22 + (i * 7) % 14 + Math.sin(clock * 1.5 + i) * 3;
    birds(c, bx, by, 2, clock + i, i % 2 ? -1 : 1);
  }
}
function birds(c, x, y, n, clock, dir) {
  c.strokeStyle = 'rgba(35,45,65,.65)'; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath();
  for (let k = 0; k < n; k++) {
    const bx = x - dir * k * 9, by = y + k * 4, f = Math.sin(clock * 9 + k * 2) * 3;
    c.moveTo(bx - 5, by - f); c.quadraticCurveTo(bx - 2, by - 1, bx, by); c.quadraticCurveTo(bx + 2, by - 1, bx + 5, by - f);
  }
  c.stroke();
}
// météo d'ambiance, en coordonnées écran (sy = défilement) : neige, sable, rafales
const WEX = [0, 0, 0, 0]; // rectangle protégé des flocons (afficheur « À encaisser »)
function weather(c, wx, W, H, sy, clock) {
  if (REDUCED || !wx || wx === 'gull') return;
  if (wx === 'snow' || wx === 'snow2') {
    const n = wx === 'snow' ? 34 : 22; c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath();
    for (let k = 0; k < n; k++) {
      const s1 = (k * 0.6180339) % 1, s2 = (k * 0.414213 + 0.3) % 1, sp = 14 + s2 * 22, r = 0.9 + s1 * 1.6;
      const yy = (s2 * (H + 20) + clock * sp) % (H + 20) - 10, xx = (s1 * W + Math.sin(clock * 0.8 + k) * 10 + clock * 6) % W;
      const wy = sy + yy; if (xx > WEX[0] - 2 && xx < WEX[0] + WEX[2] + 2 && wy > WEX[1] - 2 && wy < WEX[1] + WEX[3] + 2) continue; // jamais sur l'afficheur
      c.moveTo(xx + r, wy); c.arc(xx, wy, r, 0, TAU);
    }
    c.fill();
  } else if (wx === 'sand') {
    c.fillStyle = 'rgba(255,236,190,.55)';
    for (let k = 0; k < 26; k++) {
      const s1 = (k * 0.6180339) % 1, s2 = (k * 0.414213 + 0.3) % 1;
      const xx = (s1 * (W + 40) + clock * (40 + s2 * 50)) % (W + 40) - 20, yy = s2 * H + Math.sin(clock * 2 + k) * 6;
      c.fillRect(xx, sy + yy, 2 + s1 * 2, 1);
    }
  } else if (wx === 'wind') {
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath();
    for (let k = 0; k < 7; k++) {
      const s1 = (k * 0.6180339) % 1, s2 = (k * 0.414213 + 0.3) % 1, per = 3 + s2 * 2, ph = ((clock + k * 1.7) % per) / per;
      if (ph > 0.5) continue;
      const u = ph / 0.5, xx = -60 + u * (W + 120), yy = sy + s1 * H, len = 26 + s2 * 30;
      c.moveTo(xx, yy); c.quadraticCurveTo(xx + len * 0.5, yy - 3, xx + len, yy + Math.sin(u * 6) * 2);
    }
    c.stroke();
  }
}

/* ===================== en-tête : terminal, tour, navette ===================== */
function drawSky(c, o, clock) {
  const W = o.W;
  // nuages qui dérivent (les plus petits, plus lointains, vont moins vite)
  const cs = tintOf(cloudSprite());
  for (let k = 0; k < 5; k++) {
    const sc = 0.5 + (k % 3) * 0.28, sp = 3 + sc * 9, span = W + 140;
    const x = ((k * 137 + clock * sp) % span) - 110, y = 14 + ((k * 53) % 64);
    c.globalAlpha = 0.6 + sc * 0.3; c.drawImage(cs.cv, x, y, 90 * sc, 36 * sc);
  }
  c.globalAlpha = 1;
  // oiseaux
  for (let k = 0; k < 2; k++) {
    const x = ((clock * (16 + k * 5) + k * 160) % (W + 80)) - 40, y = 60 + k * 12 + Math.sin(clock * 1.3 + k) * 4;
    birds(c, x, y, 2 + k, clock + k * 3, 1);
  }
}
// v7.1 (A1) : étalonnage « éclairé » des sujets mobiles (hélicos, personnages, minibus) : de nuit, la livrée reste colorée et lisible
// (projecteurs d'aire et lune) au lieu d'être multipliée comme le décor ; lit : part de lumière d'appoint (0..1) ; win : vitrages éclairés
function tintLit(o, lit, win) {
  if (!o || GQ <= 0 || !TINT) return o;
  const ek = GQ * 2 + LT.eve, n = o.ltv; if (n && n.nq === ek) return n;
  const Gr = gradeAt(GQ, LT.eve), u = LT.u, nk = sstep((u - 0.4) / 0.45), v = mk(o.w, o.h), c = v.c; c.drawImage(o.cv, 0, 0, o.w, o.h);
  const ds = Gr.ds * 0.3; if (ds > 0.01) { c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,' + ds.toFixed(3) + ')'; c.fillRect(0, 0, o.w, o.h); }
  c.globalCompositeOperation = 'multiply'; c.fillStyle = mix(Gr.mid, '#ffffff', lit + (1 - lit) * 0.12 * (1 - nk)); c.fillRect(0, 0, o.w, o.h);
  if (nk > 0.02) { // lumière d'appoint : reflet froid de la lune sur le dos, nappe chaude des projecteurs d'aire par en dessous
    c.globalCompositeOperation = 'screen';
    c.fillStyle = vgrad(c, 0, o.h, ['rgba(120,150,230,' + (0.2 * nk).toFixed(3) + ')', 'rgba(120,150,230,0)', 'rgba(255,196,130,' + (0.06 * nk).toFixed(3) + ')', 'rgba(255,190,120,' + (0.2 * nk).toFixed(3) + ')']);
    c.fillRect(0, 0, o.w, o.h);
  }
  if (Gr.lift > 0.01) { c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(46,62,130,' + (Gr.lift * 0.6).toFixed(3) + ')'; c.fillRect(0, 0, o.w, o.h); }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(o.cv, 0, 0, o.w, o.h); c.globalCompositeOperation = 'source-over';
  if (win && o.g && nk > 0.05) { // cabine éclairée : hublots chauds, planche de bord ambrée derrière la verrière
    const g = o.g; sv(c); c.translate(o.ox, o.oy); c.scale(o.s, o.s); c.globalCompositeOperation = 'lighter';
    for (const wv of g.win) { rr(c, wv[0] + 0.3, wv[1] + 0.3, wv[2] - 0.6, wv[3] - 0.6, wv[4]); c.fillStyle = 'rgba(240,150,70,' + (0.34 * nk).toFixed(3) + ')'; c.fill(); }
    if (g.ws) { g.ws(c); c.fillStyle = 'rgba(255,150,80,' + (0.22 * nk).toFixed(3) + ')'; c.fill(); }
    rs(c); c.globalCompositeOperation = 'source-over';
  }
  for (const kk in o) if (!(kk in v) && kk !== 'ntv' && kk !== 'ltv' && kk !== 'mir' && kk !== 'left' && kk !== 'rot' && kk !== 'turn' && kk !== 'mxc' && kk !== 'c') v[kk] = o[kk];
  v.nq = ek; v.base = o; o.ltv = v; return v;
}
// vie du panorama (bateaux, voitures, télécabine) dessinée entre le décor lointain et le premier plan
function drawHeadAmb(c, W, th, P, dy, clock) {
  sv(c); c.translate(0, dy);
  const lim = W * 0.42;
  if (th === 'sea' || th === 'north') {
    const per = th === 'sea' ? 46 : 60;
    for (let k = 0; k < 2; k++) {
      const u = ((clock + k * per * 0.5) % per) / per, x = -40 + u * (lim + 80), y = 170 + k * 14, bob = Math.sin(clock * 2 + k) * 0.8;
      if (th === 'sea') {
        ell(c, x, y + 2, 10, 1.4); c.fillStyle = 'rgba(255,255,255,.5)'; c.fill();
        c.fillStyle = '#ffffff'; poly(c, [x - 8, y + bob - 1, x + 9, y + bob - 1, x + 6, y + bob + 2.5, x - 6, y + bob + 2.5]); c.fill();
        c.fillStyle = k ? '#ef5350' : '#ffffff'; poly(c, [x + 1, y + bob - 2, x + 1, y + bob - 16, x + 9, y + bob - 2]); c.fill();
        c.fillStyle = 'rgba(0,0,0,.12)'; poly(c, [x - 0.5, y + bob - 2, x - 0.5, y + bob - 12, x - 6, y + bob - 2]); c.fill();
        c.fillStyle = '#ffffff'; poly(c, [x - 0.5, y + bob - 2, x - 0.5, y + bob - 12, x - 6, y + bob - 2]); c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1;
      } else {
        c.fillStyle = 'rgba(255,255,255,.4)'; ell(c, x - 16, y + 2, 8, 1.2); c.fill();
        c.fillStyle = k ? '#b33a2e' : '#2f4858'; poly(c, [x - 16, y + bob - 3, x + 16, y + bob - 3, x + 13, y + bob + 2, x - 14, y + bob + 2]); c.fill();
        c.fillStyle = '#eef2f5'; c.fillRect(x + 6, y + bob - 9, 7, 6);
        c.fillStyle = ['#f2b705', '#3d7fd6', '#ef5350'][k]; c.fillRect(x - 12, y + bob - 6, 6, 3); c.fillStyle = '#2bb39a'; c.fillRect(x - 5, y + bob - 6, 6, 3);
      }
    }
  } else if (th === 'city') {
    for (let k = 0; k < 4; k++) {
      const dir = k % 2 ? -1 : 1, u = ((clock * (0.05 + k * 0.012) + k * 0.27) % 1), x = dir > 0 ? -20 + u * (W + 40) : W + 20 - u * (W + 40), y = 190.5 + (dir > 0 ? 2.5 : -0.5);
      c.fillStyle = ['#ef5350', '#ffffff', '#3d7fd6', '#ffd43b'][k]; rr(c, x - 5, y - 2.5, 10, 3.5, 1.5); c.fill(); rr(c, x - 2.5 - dir, y - 4.5, 5, 2.5, 1); c.fill();
      c.fillStyle = '#26323c'; circ(c, x - 3, y + 1.2, 1); c.fill(); circ(c, x + 3, y + 1.2, 1); c.fill();
    }
  } else if (P.kind === 'land') {
    // télécabine
    const x0 = -10, y0 = 100, x1 = lim + 10, y1 = 150;
    c.strokeStyle = 'rgba(50,60,70,.55)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 8, x1, y1); c.stroke();
    for (let k = 0; k < 2; k++) {
      const u = ((clock * 0.035 + k * 0.5) % 1), mt = 1 - u, x = mt * mt * x0 + 2 * mt * u * (x0 + x1) / 2 + u * u * x1, y = mt * mt * y0 + 2 * mt * u * ((y0 + y1) / 2 + 8) + u * u * y1;
      c.strokeStyle = 'rgba(50,60,70,.7)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 4); c.stroke();
      c.fillStyle = k ? '#ef5350' : '#ffd43b'; rr(c, x - 3.5, y + 4, 7, 6, 1.5); c.fill(); c.fillStyle = 'rgba(190,230,255,.9)'; c.fillRect(x - 2.5, y + 5, 5, 2);
    }
  }
  rs(c);
}
// petit tracteur à bagages sur le tarmac (va et vient à droite du bouton de la navette)
function drawTug(c, Lo, clock) {
  const x0 = NOBUS ? nbHead(Lo).tugX0 : Lo.shuttle.btn.x + Lo.shuttle.btn.w + 14, x1 = (Lo.W || lastW) - 24; if (x1 - x0 < 30) return;
  const per = 16, ph = (clock % per) / per, u = ph < 0.5 ? sstep(ph * 2) : sstep(2 - ph * 2), dir = ph < 0.5 ? 1 : -1;
  const x = x0 + (x1 - x0) * u, y = Lo.head - 24;
  sv(c); c.translate(x, y); c.scale(dir, 1);
  c.fillStyle = 'rgba(0,0,0,.22)'; ell(c, -6, 5, 18, 2.4); c.fill();
  for (let k = 0; k < 2; k++) { const bx = -16 - k * 12; c.fillStyle = '#9aa7b2'; c.fillRect(bx - 5, -1, 10, 3); c.fillStyle = PEOPLE[k * 3 + 1]; rr(c, bx - 4, -5, 4, 4, 1); c.fill(); c.fillStyle = PEOPLE[k * 3 + 2]; rr(c, bx, -4, 4, 3, 1); c.fill(); c.fillStyle = '#26323c'; circ(c, bx - 3, 3, 1.4); c.fill(); circ(c, bx + 3, 3, 1.4); c.fill(); }
  c.fillStyle = '#ffc21a'; rr(c, -4, -4, 11, 6, 2); c.fill(); c.fillStyle = '#e09b00'; c.fillRect(-4, 0, 11, 2);
  c.fillStyle = 'rgba(190,230,255,.9)'; c.fillRect(1, -7, 4, 3); c.fillStyle = '#26323c'; c.fillRect(0, -8, 6, 1.2);
  c.fillStyle = '#26323c'; circ(c, -1.5, 3, 1.8); c.fill(); circ(c, 4.5, 3, 1.8); c.fill();
  if (Math.sin(clock * 8) > 0) { c.fillStyle = '#ff8c1a'; circ(c, 3, -9, 1.3); c.fill(); }
  rs(c);
}
let tsDisp = -1;
function drawHead(c, o, G, S, b, P, Lo, now, clock, dt) {
  const W = o.W, HG = headGeo(Lo), T = HG.T, tp = HG.tp;
  // balise de la tour
  if (Math.sin(clock * 3) > 0.2) { c.fillStyle = '#ff4d4d'; circ(c, HG.beacon.x, HG.beacon.y, 2.6); c.fill(); }
  // terminal : enseigne + panneau
  c.textAlign = 'center'; c.textBaseline = 'middle';
  // enseigne du toit, seulement si elle n'est pas sous le HUD (sinon on n'en verrait qu'un bout)
  if (T.y + 2 >= termClear) { const sa = clamp((since(cashFlash) - 0.9) / 0.4, 0.15, 1); c.globalAlpha = sa; spc(c, T.w >= 200 ? '1.6px' : '1.1px'); fitF(c, 'ACCUEIL PASSAGERS', '700', tp.k ? 8.5 : 9.5, 6, T.w + 4); const sgx = T.x + T.w / 2 + 1, sgy = T.y + tp.roofH / 2 + (curTh === 'mount' || curTh === 'peak' ? 2.5 : 0.5);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText('ACCUEIL PASSAGERS', sgx + 0.7, sgy + 0.9); c.fillStyle = '#b8862a'; c.fillText('ACCUEIL PASSAGERS', sgx + 0.3, sgy + 0.4);
    c.shadowColor = NQ > 0 ? 'rgba(255,214,140,.9)' : 'rgba(255,232,190,.5)'; c.shadowBlur = (NQ > 0 ? 5 : 2.5) * DPR; c.fillStyle = '#fff8e8'; c.fillText('ACCUEIL PASSAGERS', sgx, sgy); c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)'; spc(c, '0px'); c.globalAlpha = 1; }
  const tcf = since(cashFlash), fl = tcf < 0.35 ? 1 - tcf / 0.35 : 0, pn = tp.pn;
  if (fl > 0) { rr(c, pn.x + 2, pn.y + 2, pn.w - 4, pn.h - 4, 1.5); c.fillStyle = 'rgba(244,196,48,' + (0.22 * fl) + ')'; c.fill(); }
  // l'afficheur roule vers 0 à l'encaissement (vase communicant avec le HUD), monte d'un coup quand les passagers arrivent
  const ts0 = +b.ts || 0; if (!(tsDisp >= 0) || ts0 >= tsDisp || REDUCED) tsDisp = ts0; else { tsDisp = ts0 + (tsDisp - ts0) * Math.exp(-dt * 7); if (tsDisp - ts0 < Math.max(1, ts0 * 1e-3)) tsDisp = ts0; }
  const amt = eur(tsDisp), amtCol = b.ts > 0 ? SIGN_Y : 'rgba(244,196,48,.42)', lab = 'rgba(244,196,48,.7)';
  c.textAlign = 'left'; c.textBaseline = 'middle';
  c.font = '600 7px ' + FONT; spc(c, '0.9px'); c.fillStyle = lab; const lw = c.measureText('\u00c0 ENCAISSER').width;
  c.fillText('\u00c0 ENCAISSER', pn.x + 5, pn.y + pn.h / 2 + 0.5); spc(c, '0px');
  fitF(c, amt, '700', tp.k ? 10.5 : 11.5, 6.5, Math.max(20, pn.w - 14 - lw)); c.fillStyle = amtCol; c.textAlign = 'right';
  if (b.ts > 0) { c.shadowColor = 'rgba(244,196,48,.45)'; c.shadowBlur = 3 * DPR; } c.fillText(amt, pn.x + pn.w - 5, pn.y + pn.h / 2 + 0.7); c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)';
  // agents aux comptoirs
  const te = G.terminal(S, b, now), na = te.agents, slots = 6, cx0 = T.x + 36 + tp.lw, cw = T.x + T.w - 8 - cx0, x0 = cx0 + 3, sw = (cw - 6) / slots;
  const working = b.trun || b.mt;
  // agents aux comptoirs : bustes en uniforme (veste, foulard ou cravate), coupés par le comptoir
  const cty = T.y + tp.ctY, agH = Math.min(20.5, sw * 0.9, (cty - tp.pn.y - tp.pn.h - 2) * 36 / 29), agS = agH / 36;
  for (let k = 0; k < Math.min(na, slots); k++) {
    const ax = x0 + sw * (k + 0.5), f = working ? Math.floor(((b.tt * 2 + k * 0.17) % 1) * 6) : Math.floor(((clock / 5 + k * 0.29) % 1) * 6);
    const o = agentSpr(k, f, working, agH); c.drawImage(o.cv, ax - o.ox, cty - 15 * agS - o.oy, o.w, o.h);
  }
  // banques d'accueil / d'embarquement (par-dessus les agents), séparées par des cloisons basses
  rr(c, cx0, cty, cw, tp.ctH, 3); c.fillStyle = '#ffffff'; c.fill();
  c.fillStyle = P.accent; c.fillRect(cx0, cty + tp.ctH - 3, cw, 3);
  c.fillStyle = '#c3ccd3'; for (let k = 1; k < slots; k++) c.fillRect(x0 + sw * k - 0.5, cty - 3, 1, tp.ctH);
  // salon d'attente : rangée de sièges en acier, voyageurs assis
  { const lx0 = T.x + 37, lw = tp.lw - 3, fl = T.y + T.h - 2, ns = tp.lw >= 40 ? 3 : 2, ssw = lw / ns, hp = tp.k ? 13 : 14.5;
    for (let k = 0; k < ns; k++) { const sx = lx0 + ssw * (k + 0.5); rr(c, sx - ssw * 0.4, fl - 12.5, ssw * 0.8, 7, 1.6); c.fillStyle = '#2b3d55'; c.fill(); }
    for (let k = 0; k < ns; k++) {
      if (k === 1 && ns === 3) { rr(c, lx0 + ssw * 1.5 - 2.5, fl - 9, 5, 4, 1); c.fillStyle = '#7a2531'; c.fill(); continue; } // sac posé sur le siège
      const sx = lx0 + ssw * (k + 0.5), f = Math.floor(((clock / 7 + k * 0.41 + b.k * 0.13) % 1) * 6), so = seatSpr((k * 4 + b.k * 3 + 1) % PAX.length, f, hp);
      c.drawImage(so.cv, sx - so.ox, fl - 9.5 - so.oy, so.w, so.h);
    }
    c.fillStyle = '#3b4f69'; rr(c, lx0, fl - 5.6, lw, 2.6, 1); c.fill(); c.fillStyle = '#8d99a3'; c.fillRect(lx0 + 1, fl - 3, lw - 2, 1); c.fillRect(lx0 + 2, fl - 3, 1, 3); c.fillRect(lx0 + lw - 3, fl - 3, 1, 3);
  }
  for (let k = 0; k < slots; k++) { const ax = x0 + sw * (k + 0.5) + sw * 0.3; c.fillStyle = k < na ? '#2b3a46' : '#c9d3db'; c.fillRect(ax - 3, cty - 4, 6, 4.5); c.fillStyle = '#7d8790'; c.fillRect(ax - 0.6, cty + 0.5, 1.2, 0.8); if (k < na && working) { c.fillStyle = '#7ee08f'; c.fillRect(ax - 2.2, cty - 3.2, 4.4, 2.8); } }
  // progression du cycle
  const pbx = cx0, pbw = cw, pby = T.y + tp.pgY, pbh = tp.pgH;
  rr(c, pbx, pby, pbw, pbh, pbh / 2); c.fillStyle = 'rgba(0,0,0,.18)'; c.fill();
  if (working && b.tt > 0) { rr(c, pbx, pby, Math.max(4, pbw * b.tt), pbh, pbh / 2); c.fillStyle = ACC; c.fill(); }
  // passagers qui marchent vers le terminal
  walkNear = 0;
  if (!NOBUS) for (let k = 0; k < WMAX; k++) {
    if (walkers[k].on && walkers[k].t < 0) walkNear = 1;
    const w = walkers[k]; if (!w.on) continue;
    w.t += dt; if (w.t < 0) continue;
    const u = w.t / 2.6; if (u >= 1) { w.on = 0; continue; }
    const wa = Lo.colX + 22, wb = Lo.shPad.y - 6, wx = wa + (T.x + 20 - wa) * u, wy = wb + (HG.base + 2 - wb) * u; // de la porte du minibus à celle de l'accueil
    if (u < 0.4) walkNear = 1;
    drawFig(c, paxOf(w.c * 3 + 1), 'walk', (w.t * 2.2 + k * 0.37) % 1, 10, wx, wy, PH, 1, 1 - 0.16 * u); // rapetisse en s'éloignant
  }
  if (b.ms && !NOBUS) chefDraw(c, Lo.shuttle.mgr, 's', 0, 1, ((b.bo && b.bo.s) || 0) > now, clock, -1);
  if (b.mt) chefDraw(c, Lo.term.mgr, 't', 0, 1, ((b.bo && b.bo.t) || 0) > now, clock, 1);
  // agent d'avitaillement près du camion-citerne, et agent de piste qui va et vient entre l'accueil et la dépose minibus
  drawFig(c, STAFF.fuel, 'idle', (clock / 4.2) % 1, 8, 32, HG.base + 27, PH, 1);
  const pa = [T.x - 2, HG.base + 8], pb = [86, HG.base + 30];
  if (pa[0] - pb[0] > 26) {
    const per = 16, ph = (clock + 3) % per, wk = 5.2, pv = (b.k % 2) ? STAFF.ramp2 : STAFF.ramp;
    if (ph < wk || (ph >= per / 2 && ph < per / 2 + wk)) {
      const back = ph >= per / 2, u = sstep((back ? ph - per / 2 : ph) / wk), from = back ? pb : pa, to = back ? pa : pb;
      drawFig(c, pv, 'walk', (ph * 1.35) % 1, 10, lerp(from[0], to[0], u), lerp(from[1], to[1], u), PH, back ? 1 : -1);
    } else drawFig(c, pv, 'idle', (clock / 3.4) % 1, 8, ph < per / 2 ? pb[0] : pa[0], ph < per / 2 ? pb[1] : pa[1], PH, 1);
  }
}

// embarquement en cours à un arrêt : p = 0..0.5 à l'approche (le groupe gagne le passage piéton), 0.5..1 portes ouvertes
const BOARD = { i: -1, p: 0 }, rowPaxK = new Uint8Array(10);
const BMC = { bk: -1, t: -9, id: 'van9' };
function busModel(G, S, b) {
  if (BMC.bk === b.k && FRN - BMC.t < 40 && FRN >= BMC.t) return BMC.id;
  BMC.bk = b.k; BMC.t = FRN; const f = gcall(G, 'busFor', S, b.k);
  const id = f && typeof f === 'object' ? String(f.id || f.model || '') : typeof f === 'string' ? f : '';
  BMC.id = BUSM[id] ? id : 'van9'; return BMC.id;
}
function busBoarding(G, S, b, now) {
  const sh = b.sh; BOARD.i = -1; BOARD.p = 0;
  if (sh.st !== 'down' && sh.st !== 'load') return;
  const ld = G.CFG.shLoad / Math.max(1e-6, G.shuttle(S, b, now).speed);
  if (!(ld > 0.12)) return;
  if (sh.st === 'down') { const d = sh.stop - sh.pos; if (d > 0.45 || d < 0) return; BOARD.p = 0.5 * (1 - d / 0.45); }
  else BOARD.p = 0.5 + 0.5 * clamp((sh.t || 0) / ld, 0, 1);
  BOARD.i = sh.stop;
}
const boardS = k => (BOARD.p - k * 0.14) / 0.66;
const BPK = { kind: 'bus', id: '', i: -1, bk: 0 };
const BUSV = { k: -1, view: 0, prev: 0, flipAt: -9, x: null, t: -1, gy: null, v: 0 };
function drawShuttle(c, o, G, S, b, Lo, now, clock) {
  const sh = b.sh, P = TH[curTh] || TH.sea;
  const gy = Lo.shY(sh.pos) + BUS_G, park = clamp(-sh.pos, 0, 1);
  const unl = sh.st === 'idle' && since(unloadT) < 1.5; // déchargement à l'accueil, vu de l'arrière
  const view = sh.st === 'up' || unl ? 1 : 0;
  if (BUSV.k !== b.k) { BUSV.k = b.k; BUSV.view = view; BUSV.flipAt = -9; BUSV.x = null; }
  if (view !== BUSV.view) { BUSV.prev = BUSV.view; BUSV.view = view; BUSV.flipAt = clock; }
  const dt = BUSV.t < 0 ? 0 : clamp(clock - BUSV.t, 0, 0.1); BUSV.t = clock;
  const tx = lerp(view ? LANE_U : LANE_D, Lo.colX, park);
  BUSV.x = BUSV.x == null ? tx : BUSV.x + (tx - BUSV.x) * Math.min(1, dt * 7);
  const x = BUSV.x, moving = sh.st === 'down' || sh.st === 'up';
  // demi-tour (au dernier arrêt, à l'accueil) : la caisse pivote
  const fu = (clock - BUSV.flipAt) / 0.34; let v = view, sx = 1;
  if (fu < 1) { sx = Math.max(0.14, Math.abs(1 - 2 * fu)); if (fu < 0.5) v = BUSV.prev; }
  const door = sh.st === 'load' || unl;
  const L = livForRow(G, S, b, -1), col = L ? (lum(L.a) > 0.72 ? L.b : L.a) : P.accent;
  const bm = busModel(G, S, b), BM = BUSM[bm] || BUSM.van9, bk = BM.k;
  const mir = v === 0, sp = tintLit(busSprite(v, door, col, mir, bm), 0.45, 0);
  const bob = moving ? Math.sin(clock * 13.5) * 0.35 + Math.sin(clock * 5.1) * 0.2 : sh.st === 'load' ? -0.3 * clamp(1 - (sh.t || 0) * 6, 0, 1) : 0;
  sv(c); c.translate(x, gy); c.scale((mir ? -sx : sx) * bk, bk);
  // ombre portée au sol
  c.fillStyle = 'rgba(8,14,20,.3)'; poly(c, [-11, 1.6, 12, 1.6, 23.5, -24, 0.5, -24]); c.fill();
  // roues du flanc (rotation calée sur la distance parcourue)
  sv(c); c.transform(BUS_KX, -BUS_KY, 0, -1, 10, 0); if (v) { c.translate(BUS_L, 0); c.scale(-1, 1); }
  const a = gy * 0.55 * (v ? -1 : 1);
  if (BM.wheel === 'track') { // chenilles : bande crantée qui défile, galets
    rr(c, 2, -0.4, BUS_L - 4, 7.6, 3.6); c.fillStyle = '#1a1d20'; c.fill();
    c.fillStyle = '#3a4046'; const off = ((a * 1.6) % 3 + 3) % 3; for (let d = 3 + off; d < BUS_L - 3; d += 3) c.fillRect(d, -0.4, 1, 1.2);
    for (let d = 7; d < BUS_L - 4; d += 9) { circ(c, d, 3.4, 2.2); c.fillStyle = '#7a848c'; c.fill(); }
  } else for (const d of BUS_WH) {
    if (BM.wheel === 'big') { circ(c, d, 3.4, 4.4); c.fillStyle = '#121416'; c.fill(); c.strokeStyle = '#2c3034'; c.lineWidth = 0.8; c.stroke(); }
    circ(c, d, 3.4, 3.4); c.fillStyle = '#16191c'; c.fill();
    circ(c, d, 3.4, 1.9); c.fillStyle = '#8d979f'; c.fill();
    c.strokeStyle = '#3d454c'; c.lineWidth = 0.6; c.beginPath();
    for (let q = 0; q < 3; q++) { const aa = a + q * TAU / 3; c.moveTo(d, 3.4); c.lineTo(d + Math.cos(aa) * 1.8, 3.4 + Math.sin(aa) * 1.8); }
    c.stroke();
  }
  rs(c);
  c.drawImage(sp.cv, -sp.ox, -sp.oy + bob, sp.w, sp.h);
  // feux : phares (avant), feux arrière plus vifs au freinage, warnings aux arrêts, gyrophare en mouvement
  const yb = bob;
  if (v === 0) {
    const Lw = lampSpr(true), k = moving ? 7 : 5; c.globalAlpha = moving ? 0.95 : 0.6;
    c.drawImage(Lw.cv, -7.4 - k / 2, -8.4 + yb - k / 2, k, k); c.drawImage(Lw.cv, 7.4 - k / 2, -8.4 + yb - k / 2, k, k); c.globalAlpha = 1;
  } else {
    const brake = sh.st === 'up' && sh.pos < -0.2 || unl, Lr = lampSpr(false), k = brake ? 8 : 5; c.globalAlpha = brake ? 0.95 : 0.55;
    c.drawImage(Lr.cv, -8.6 - k / 2, -9.9 + yb - k / 2, k, k); c.drawImage(Lr.cv, 8.6 - k / 2, -9.9 + yb - k / 2, k, k); c.globalAlpha = 1;
  }
  if (door && (clock * 1.6) % 1 < 0.5) { c.fillStyle = 'rgba(255,170,40,.9)'; for (const sg of [-1, 1]) { circ(c, sg * 9, v ? -13.2 + yb : -8.4 + yb, 1.5); c.fill(); } }
  if (moving || door) {
    const bd = v ? BUS_L - 6 : 6, bx = BUS_KX * bd, by = -BUS_H - BUS_KY * bd - 2 + yb, f = 0.5 + 0.5 * Math.sin(clock * 9);
    c.globalAlpha = 0.35 + 0.6 * f; c.fillStyle = 'rgba(255,190,60,.55)'; circ(c, bx, by, 2 + 2.2 * f); c.fill(); c.globalAlpha = 1;
  }
  rs(c);
  BUSV.gy = gy; BUSV.v = v;
  BPK.bk = b.k; pkAdd(x - 13 * bk, gy - 52 * bk, 34 * bk, 54 * bk, BPK);
  if (NK > 0.05) lqAdd(1, x, gy, 1, 1, null, v, 0, 0, 0, moving ? 1 : 0.55);
  // visite du minibus : garé au poste, capot ouvert, mécanicien
  if (MX.on[10]) { const pk = park > 0.9 && !moving; busMx(c, pk ? x : Lo.colX, pk ? gy : Lo.shY(-1) + BUS_G, pk, clock); }
  else { const dn = since(MX.done[10]); if (dn < 1.2) mxDoneText(10, x, gy - 52); }
  // voyageurs qui traversent le passage piéton et montent à bord
  if (BOARD.i >= 0 && Lo.rows[BOARD.i]) {
    const y = Lo.rows[BOARD.i].y, nb = Math.min(3, rowPaxK[BOARD.i]), dx = x - 10 - BUS_KX * 15; // porte : flanc gauche à l'écran, face à l'abri
    for (let k = nb - 1; k >= 0; k--) {
      const s = boardS(k); if (s <= 0 || s >= 1) continue;
      let si = 0; while (QINV[si] !== k) si++;
      const sl = QSLOT[si], pv = paxOf((k * 5 + BOARD.i * 3) % PAX.length), t = (clock * 1.8 + k * 0.37) % 1;
      let fx, fy, al = 1;
      if (s < 0.55) { const u = sstep(s / 0.55); fx = lerp(sl[0], dx - 3, u); fy = y + lerp(sl[1], 82, u); }
      else { const u = (s - 0.55) / 0.45; fx = lerp(dx - 3, dx + 1, u); fy = y + lerp(82, 74, u); al = 1 - sstep(u); }
      if (al > 0.03) { c.globalAlpha = al; drawFig(c, pv, 'walk', t, 10, fx, fy, PH, 1); c.globalAlpha = 1; }
    }
  }
}
const BUSC = [0, 0, 0, -10, 0, -20, 22, -6, -22, -6, 30, 6, -30, 6, 0, -32, 44, 0, -44, 0, 0, 14, 0, 28];
function drawShuttleUI(c, b, clock, Lo) {
  const sh = b.sh, x = BUSV.x, gy = BUSV.gy; if (x == null || gy == null) return;
  const smx = Lo && ((Lo.shuttle && Lo.shuttle.mx) || Lo.shMx), bdg = smx && (MX.on[10] || MX.due[10] || since(MX.done[10]) <= 1.2) ? smx : null;
  if (sh.load > 0) { // étiquette de charge : afficheur de girouette au-dessus du toit, placée dans la grille de collision
    const str = eur(sh.load), f = '700 10px ' + FONT; c.font = f; const pw = Math.ceil(c.measureText(str).width) + 9, ph = 15, py = gy - BUS_G - 46;
    const px = Math.max(4 + pw / 2, x);
    const r = lbFit(px - pw / 2, py - ph / 2, pw, ph, 'minibus', 2, BUSC, [2, lastW - 2, (SARV.top || hudClear) + 2, (SARV.bot || lastH) - 2]);
    if (r) chip(c, px + r[0], py + r[1], str, f, 'rgba(14,20,26,.78)', '#ffd36a', ph);
  }
  if (tipK === 10 && !bdg) bubble(c, x + 1, gy - 47, 'Touche', null, '#ffffff', clock + 0.5);
}

/* ===================== effets ===================== */
function stepFx(c, dt) {
  // particules (monde)
  for (let k = 0; k < pn; k++) {
    pl[k] -= dt;
    if (pl[k] <= 0) { pn--; px[k] = px[pn]; py[k] = py[pn]; pvx[k] = pvx[pn]; pvy[k] = pvy[pn]; pl[k] = pl[pn]; pm[k] = pm[pn]; pk[k] = pk[pn]; pc[k] = pc[pn]; psz[k] = psz[pn]; k--; continue; }
    const kd = pk[k];
    pvy[k] += (kd === 3 ? -20 : kd >= 2 ? 0 : 420) * dt; if (kd === 1) { pvx[k] *= 0.985; pvy[k] = Math.min(pvy[k], 140); }
    px[k] += pvx[k] * dt; py[k] += pvy[k] * dt;
  }
  for (let k = 0; k < pn; k++) {
    const a = pl[k] / pm[k], kd = pk[k], s = psz[k];
    c.globalAlpha = a < 0.3 ? a / 0.3 : 1;
    if (kd === 0) { const w = Math.abs(Math.cos(pl[k] * 9 + k)) * s + 0.6; c.fillStyle = '#c47a06'; ell(c, px[k], py[k] + 0.8, w, s); c.fill(); c.fillStyle = '#ffc21a'; ell(c, px[k], py[k], w, s); c.fill(); c.fillStyle = '#fff1a6'; ell(c, px[k] - w * 0.3, py[k] - s * 0.3, w * 0.4, s * 0.4); c.fill(); }
    else if (kd === 1) { c.fillStyle = CONF[pc[k]]; const w = Math.abs(Math.cos(pl[k] * 7 + k)) * s + 0.5; c.fillRect(px[k] - w / 2, py[k] - s * 0.35, w, s * 0.7); }
    else if (kd === 2) { glowAt(c, '#ffe2a0', px[k], py[k], s * (0.6 + a * 0.7), 0.85 * a); } // éclats ambre doux (plus d'étoiles en croix)
    else if (kd === 4) { const u = 1 - a, e = 1 - (1 - u) * (1 - u); c.globalAlpha = a * 0.4; c.strokeStyle = pc[k] ? '#fff6dc' : '#ffffff'; c.lineWidth = 0.8 + 1.4 * a; ell(c, px[k], py[k], 6 + s * e, (6 + s * e) * 0.34); c.stroke(); } // onde de souffle discrète au sol
    else { const r = s * (1.9 - a * 0.9); glowAt(c, puffCol, px[k], py[k], r * 1.3, a * 0.25); } // poussière du souffle : couleur du sol, 25 % max
  }
  c.globalAlpha = 1;
  stepBeacons(c, dt);
  // textes flottants : chiffres ambre « afficheur » pour les gains, placés dans la grille de collision
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const vTop = (SARV.top || hudClear) + 4, vBot = (SARV.bot || lastH) - 4;
  for (let k = 0; k < TMAX; k++) {
    const t = texts[k]; if (!t.on) continue;
    t.t += dt; const life = t.big ? 1.6 : 1.2; if (t.t >= life) { t.on = 0; continue; }
    if (!t.w) { // première image : taille, puis place libre sur tout le trajet de montée (sinon le texte n'est pas montré)
      t.fs = t.big ? 16 : 14; c.font = '700 ' + t.fs + 'px ' + FONT; t.w = c.measureText(t.s).width;
      const av = lastW - 12 - t.minX; if (t.minX > 0 && t.w > av) { t.fs = Math.max(11, Math.floor(t.fs * av / t.w * 2) / 2); c.font = '700 ' + t.fs + 'px ' + FONT; t.w = c.measureText(t.s).width; }
      const hh = t.fs + 4, ww = t.w + 6;
      let x0 = clamp(t.x, Math.min(Math.max(6, t.minX) + ww / 2, lastW - 6 - ww / 2), lastW - 6 - ww / 2), yA = t.y;
      if (t.keep) { const sY = yA - lastSY; if (sY - t.rise - hh < vTop) yA += vTop - (sY - t.rise - hh); else if (sY + hh > vBot) yA -= sY + hh - vBot; }
      const top = yA - t.rise - hh / 2, ph = t.rise + hh;
      let ok = false;
      for (let q = 0; q < TXC.length && !ok; q += 2) {
        const xx = x0 + TXC[q], yy = top + TXC[q + 1];
        if (xx - ww / 2 < 4 || xx + ww / 2 > lastW - 4) continue;
        const sT = yy - lastSY; if (sT < vTop || sT + ph > vBot) { if (sT + ph < -40 || sT > lastH + 40) { ok = true; t.off = 1; } continue; }
        if (lbHit(xx - ww / 2, yy, ww, ph, 4)) continue;
        let clash = false; for (let j = 0; j < TMAX; j++) { const o2 = texts[j]; if (o2 === t || !o2.on || !o2.pw) continue; if (xx - ww / 2 < o2.px + o2.pw / 2 + 4 && xx + ww / 2 > o2.px - o2.pw / 2 - 4 && yy < o2.py + o2.ph + 4 && yy + ph > o2.py - 4) { clash = true; break; } }
        if (clash) continue;
        ok = true; t.x = xx; t.y = yA + TXC[q + 1]; t.px = xx; t.py = yy; t.pw = ww; t.ph = ph; t.hh = hh;
      }
      if (!ok) { t.on = 0; continue; }
    }
    if (t.off) continue;
    const u = t.t / life, yy = t.y - t.rise * (1 - (1 - u) * (1 - u)), tp = t.t / 0.22;
    const sc = tp < 1 ? 0.85 + 0.15 * Math.sin(tp * PI * 0.5) : 1; // apparaît en douceur
    const tx = t.x, bw = t.w + 6, bh = t.hh;
    if (lbHit(tx - bw / 2, yy - bh / 2, bw, bh, 2)) continue; // une étiquette mobile (minibus) passe : on ne la recouvre pas
    lbAdd(tx - bw / 2, yy - bh / 2, bw, bh, 'texte', 2);
    c.globalAlpha = u > 0.72 ? (1 - u) / 0.28 : 1;
    c.font = '700 ' + t.fs + 'px ' + FONT;
    if (sc !== 1) { sv(c); c.translate(tx, yy); c.scale(sc, sc); c.translate(-tx, -yy); }
    c.shadowColor = 'rgba(4,12,24,.8)'; c.shadowBlur = 4 * DPR; c.shadowOffsetY = 1 * DPR;
    c.strokeStyle = 'rgba(28,20,8,.55)'; c.lineWidth = 2.6; c.strokeText(t.s, tx, yy);
    c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0; c.shadowOffsetY = 0;
    c.fillStyle = t.c; c.fillText(t.s, tx, yy);
    if (sc !== 1) rs(c);
  }
  c.globalAlpha = 1;
}
const TXC = [0, 0, 0, -12, 0, 12, -24, 0, 24, 0, -24, -12, 24, -12, -48, 0, 48, 0, 0, -26, -48, -14, 48, -14, 0, 24];
function bz(u, A, B, C) { const e = u * u, m = 1 - e; return m * m * A + 2 * m * e * B + e * e * C; }
function stepFly(c, dt) {
  for (let k = 0; k < FMAX; k++) {
    const f = fly[k]; if (!f.on) continue;
    f.t += dt; if (f.t < 0) continue;
    const u = f.t / f.d; if (u >= 1) { f.on = 0; hudPulse = Math.min(f.sm ? 0.8 : 1.4, hudPulse + (f.sm ? 0.22 : 0.45)); continue; }
    const ex = hudX, ey = hudY; // accélère vers le HUD
    const x = bz(u, f.sx, f.cx, ex), y = bz(u, f.sy, f.cy, ey), u2 = Math.max(0, u - 0.09);
    c.strokeStyle = f.sm ? 'rgba(255,236,160,.28)' : 'rgba(255,230,120,.55)'; c.lineWidth = (f.sm ? 1.6 : 3) * (1 - u * 0.5); c.lineCap = 'round'; c.beginPath(); c.moveTo(bz(u2, f.sx, f.cx, ex), bz(u2, f.sy, f.cy, ey)); c.lineTo(x, y); c.stroke();
    const s = (f.sm ? 4.2 : 6) * (1 - u * 0.4), w = Math.abs(Math.cos(f.t * 12 + k)) * s + 1; if (f.sm) c.globalAlpha = u < 0.15 ? u / 0.15 : 0.9;
    c.fillStyle = '#b86e00'; ell(c, x, y + 1.2, w, s); c.fill();
    c.fillStyle = '#ffc21a'; ell(c, x, y, w, s); c.fill();
    if (w > s * 0.5) { c.strokeStyle = 'rgba(184,110,0,.6)'; c.lineWidth = 0.9; ell(c, x, y, w * 0.62, s * 0.62); c.stroke(); }
    c.fillStyle = '#fff6c4'; ell(c, x - w * 0.3, y - s * 0.32, w * 0.35, s * 0.3); c.fill(); c.globalAlpha = 1;
  }
}
// halo derrière le montant du HUD + petite pulsation du montant quand les pièces arrivent
function stepHud(c, dt) {
  if (hudPulse <= 0) return;
  const a = Math.min(1, hudPulse);
  const g = c.createRadialGradient(hudX, hudY, 2, hudX, hudY, 46 + 10 * a); g.addColorStop(0, 'rgba(255,224,102,' + (0.75 * a) + ')'); g.addColorStop(1, 'rgba(255,224,102,0)');
  c.fillStyle = g; c.fillRect(hudX - 60, hudY - 60, 120, 120);
  hudPulse = Math.max(0, hudPulse - dt * 3.2);
  const sc = 1 + 0.12 * Math.min(1, hudPulse);
  if (mnyEl && Math.abs(sc - mnyScale) > 0.004) {
    mnyScale = hudPulse > 0 ? sc : 1;
    try { mnyEl.style.transformOrigin = 'left center'; mnyEl.style.transform = mnyScale === 1 ? '' : 'scale(' + mnyScale.toFixed(3) + ')'; mnyEl.style.color = hudPulse > 0.5 ? '#ffe066' : ''; } catch (_) { /* rien */ }
  }
}
/* client VIP attrapable : biturbine d'affaires crème nacré / bleu nuit, filet champagne fin, vitres teintées,
   train rentrant — même échelle et même trait que le reste du jeu. Il vole dans un couloir libre : parmi des
   écarts verticaux candidats autour de sa ligne de base, on garde celui qui laisse un écart net avec tout le
   trafic dessiné cette frame (lignes + secours), anticipé horizontalement, rejoint en douceur (ressort).
   L'écart courant est relu par l'UI (vipDy) pour déplacer le centre de toucher avec l'appareil. */
const VIPLIV = { id: 'vip', a: '#f0e7d3', b: '#16233a', c: '#cdb27a', pat: 'split', key: '|VIP2' }, vipTmp = { o: null },
  vipView = { cv: null, w: 0, h: 0, ox: 0, oy: 0, s: 1, g: null, mir: null, rot: null },
  VIPAV = { dy: 0, vel: 0, at: -1, x: 0 }, VIPCAND = [-78, -60, -46, -34, 0, 34, 46, 60, 78];
function vipAvoid(g, clock) {
  const baseY = g.y0 != null ? g.y0 : g.y;
  if (VIPAV.at < 0 || clock - VIPAV.at > 0.5 || Math.abs(g.x - VIPAV.x) > 90) { VIPAV.dy = 0; VIPAV.vel = 0; }
  const dt = VIPAV.at < 0 ? 0.016 : clamp(clock - VIPAV.at, 0, 0.05);
  VIPAV.at = clock; VIPAV.x = g.x;
  let best = 0, bestScore = 1e18;
  for (let ci = 0; ci < VIPCAND.length; ci++) {
    const cand = VIPCAND[ci], cy = baseY + cand;
    let score = Math.abs(cand) * 0.35 + (cand ? 6 : 0) + Math.abs(cand - VIPAV.dy) * 0.12;
    if (cy < 94) score += (94 - cy) * 3;
    if (cy > lastH - 116) score += (cy - (lastH - 116)) * 3;
    for (let k = 0; k < TRAFN; k++) {
      const t = TRAF[k], dx = Math.abs(t.x - g.x), zone = 47 + t.hw;
      if (dx > zone + 120) continue;
      const wgt = dx < zone ? 1 : 1 - (dx - zone) / 120, ty = t.y - lastSY;
      const need = (cy < ty ? 20 : 28) + t.hh; // écart net entre centres : ventre/rotor du VIP + demi-hauteur du trafic + marge
      const sep = Math.abs(cy - ty);
      if (sep < need) score += (need - sep) * (need - sep) * 0.7 * wgt;
    }
    if (score < bestScore) { bestScore = score; best = cand; }
  }
  VIPAV.vel = clamp(VIPAV.vel + ((best - VIPAV.dy) * 26 - VIPAV.vel * 9) * dt, -150, 150);
  VIPAV.dy = clamp(VIPAV.dy + VIPAV.vel * dt, -86, 86);
  return VIPAV.dy;
}
function drawGold(c, g, clock) {
  // C2 : posé réel sur l'hélisurface du toit quand la trajectoire le prévoit (g.land, calculée par l'UI) ;
  // l'évitement du trafic ne s'applique qu'en approche/sortie (g.avoidK), jamais une fois sur la dalle.
  const landK = g.land ? clamp(g.landK || 0, 0, 1) : 0;
  const dy = vipAvoid(g, clock) * (g.land ? clamp(g.avoidK || 0, 0, 1) : 1), baseY = g.y0 != null ? g.y0 : g.y;
  const sp = heliSprite('#f0e7d3', 2, 1.12, false, true, 'vx', 'F-HVIP', VIPLIV, null, false, 'vip'), dir = g.dir < 0 ? -1 : 1, x = g.x;
  let y = baseY + dy + Math.sin(clock * 2.2) * 1.4 * (1 - landK);
  if (!g.land && x < 300) y = Math.min(y, 54 + 176 * sstep((x - 180) / 110)); // borne dure : survol du toit, jamais dans le terminal
  // halo champagne très discret (signal « à attraper ») + ombre douce : il passe devant, proprement
  const L = lampSpr(true), ha = 0.13 + 0.04 * Math.sin(clock * 2.6);
  c.globalAlpha = ha; c.drawImage(L.cv, x - 62, y - 27, 124, 54); c.globalAlpha = 1;
  if (g.land && g.deckY != null) { c.globalAlpha = 0.28 * landK + 0.08; c.fillStyle = '#06101c'; ell(c, x + 4, g.deckY + 2.4, 30, 3.2); c.fill(); c.globalAlpha = 1; } // ombre sur la dalle du toit
  else { c.globalAlpha = 0.15; c.fillStyle = '#06101c'; ell(c, x + 7, y + 27, 34, 4); c.fill(); c.globalAlpha = 1; }
  // reflet : une ligne claire qui balaie la carrosserie (composée sur une copie du sprite, en cache)
  let o = vipTmp.o; if (!o || o.w !== sp.w || o.h !== sp.h) o = vipTmp.o = mk(sp.w, sp.h);
  const q = o.c; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, o.cv.width, o.cv.height); q.drawImage(sp.cv, 0, 0);
  const u = ((clock * 0.45) % 1.6) - 0.3; q.globalCompositeOperation = 'source-atop';
  const gx = u * o.cv.width, gr = q.createLinearGradient(gx - 14 * DPR, 0, gx + 14 * DPR, o.cv.height);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.38)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  q.fillStyle = gr; q.fillRect(0, 0, o.cv.width, o.cv.height); q.globalCompositeOperation = 'source-over';
  vipView.cv = o.cv; vipView.w = sp.w; vipView.h = sp.h; vipView.ox = sp.ox; vipView.oy = sp.oy; vipView.s = sp.s; vipView.g = sp.g;
  vipView.ty = sp.ty; vipView.col = sp.col; vipView.liv = sp.liv; vipView.tier = sp.tier; vipView.gold = sp.gold; vipView.prm = sp.prm; vipView.base = sp.base || sp;
  vipView.parts = sp.parts; vipView.mission = sp.mission; vipView.skinKey = sp.skinKey;
  if (dir < 0) { // reflet miroir recomposé dans un canvas réutilisé (fondu profil du virage)
    let mo = vipTmp.mir; if (!mo || mo.w !== sp.w || mo.h !== sp.h) mo = vipTmp.mir = mk(sp.w, sp.h);
    const mq = mo.c; mq.setTransform(1, 0, 0, 1, 0, 0); mq.clearRect(0, 0, mo.cv.width, mo.cv.height);
    mq.translate(mo.cv.width, 0); mq.scale(-1, 1); mq.drawImage(o.cv, 0, 0); vipView.mir = mo.cv;
  } else vipView.mir = null;
  const vYaw = Math.min(0.24, Math.abs(VIPAV.vel) * 0.0016) * (1 - landK), vBank = dir * clamp(VIPAV.vel * 0.0016, -0.22, 0.22) * (1 - landK);
  RPMV = g.land ? clamp(g.rpm == null ? 1 : g.rpm, 0.2, 1) : 1; // régime réduit au sol pendant la descente du passager
  drawHeli(c, vipView, x, y, dir * Math.cos(vYaw), (g.land ? (g.tilt || 0) : 0.05 + clamp(VIPAV.vel * 0.0011, -0.055, 0.055)), true, clock, 7, vBank); RPMV = 1;
  if (g.land && g.deckY != null && g.agent) // signaleur de la dalle : guide l'approche et le départ, bâtons baissés au sol
    drawFig(c, STAFF.marsh2, landK > 0.85 ? 'rest' : 'marsh', (clock * (landK > 0.85 ? 0.3 : 1.1)) % 1, 8, g.deckX + 33, g.deckY + 4, PH, -1, 0.82);
  if (g.land && g.deckY != null && g.pax > 0 && g.pax < 1) { // passager VIP : descend de l'appareil, tapis rouge, entre dans le terminal
    const p = g.pax, doorX = x - dir * 10, feet = g.deckY + 4; let px2, py2, pm = 'walk', pa = 1;
    if (p < 0.25) { const u = p / 0.25; px2 = doorX - dir * 3 * u; py2 = lerp(y + 9, feet, sstep(u)); pm = u < 0.7 ? 'idle' : 'walk'; }
    else { const u = (p - 0.25) / 0.75; px2 = lerp(doorX - dir * 3, g.deckX - 58, sstep(Math.min(1, u / 0.85))); py2 = feet; pa = u > 0.85 ? clamp(1 - (u - 0.85) / 0.15, 0, 1) : 1; }
    if (pa > 0.02) { c.globalAlpha = pa; drawFig(c, paxOf(6), pm, (clock * 1.5) % 1, 8, px2, py2, PH, pm === 'walk' ? -1 : dir, 0.8); c.globalAlpha = 1; } }
  // plaque discrète « VIP » (émail bleu nuit, lettres champagne) sous l'appareil
  if (landK > 0.7) return; // posé : pas de plaque sous l'appareil, la dalle et le passager restent lisibles
  const ly = y + 24; c.font = '700 8px ' + FONT; spc(c, '1.6px'); const tw = c.measureText('VIP').width + 12; spc(c, '0px');
  if (lbFit(x - tw / 2, ly - 6 + lastSY, tw, 12, 'vip', 2)) {
    c.fillStyle = 'rgba(18,30,52,.9)'; rr(c, x - tw / 2, ly - 6, tw, 12, 2.5); c.fill();
    c.strokeStyle = 'rgba(205,178,122,.75)'; c.lineWidth = 0.8; rr(c, x - tw / 2 + 0.5, ly - 5.5, tw - 1, 11, 2); c.stroke();
    c.fillStyle = '#e3cf9f'; c.textAlign = 'center'; c.textBaseline = 'middle'; spc(c, '1.6px'); c.fillText('VIP', x + 0.8, ly + 0.5); spc(c, '0px');
  }
}

/* ===================== dessin principal ===================== */
/* ===================== alertes secours : hélico de sauvetage (rendu seul, état lu via G.sarState) =====================
   alert : balise de détresse + victime qui fait signe ; out : vol depuis l'hélisurface de la navette ;
   hoist : stationnaire, treuil, secouriste et civière ; back : treuillage fini puis retour. Flèche en bord d'écran si hors champ. */
const SARV = { row: -1, id: null, st: '', at: 0, rise: 0, riseAt: 0, hold: 0, holdT: -1e9, x: 0, y: 0, on: 0, k: -1, pY: 0, edgeAt: -1e9, top: 0, bot: 0 };
const SAR_DEF = { id: 'sar-std', pat: 'band', pal: { a: '#f4f5f6', b: '#d3262e', c: '#c8ef1e' } };
function sarCur(G, S) {
  if (!G || typeof G.sarState !== 'function') return null;
  let s; try { s = G.sarState(S); } catch (_) { return null; }
  if (!s || typeof s !== 'object') return null;
  const cur = !s.st && s.cur && typeof s.cur === 'object' ? s.cur : s;
  return cur && typeof cur.st === 'string' && cur.st ? cur : null;
}
// secondes restantes dans l'état courant (plusieurs noms acceptés), sinon null
function sarRem(cur, now) {
  for (const k of ['rem', 'left', 'remain', 'sec', 'secs', 'r']) { const v = cur[k]; if (typeof v === 'number' && v === v) return Math.max(0, v); }
  if (typeof cur.exp === 'number' && cur.exp > 1e11) return Math.max(0, (cur.exp - now) / 1000);
  return null;
}
function sarLiv(G, S, b) {
  try {
    const eq = S && S.liv && S.liv.eq; if (eq) {
      const keys = ['b' + b.k].concat(Object.keys(eq));
      for (const k of keys) { const l = livById(eq[k]); if (l && l.set === 'secours') return l; }
    }
  } catch (_) { /* rien */ }
  return SAR_DEF;
}
// secouriste (combinaison orange, casque blanc) : pieds en (x, fy) ; hang : suspendu au câble (bras levés)
function rescuer(c, x, fy, hang, sw) {
  const o = hang ? 1.2 : 0;
  c.lineCap = 'round'; c.strokeStyle = '#2a3a4c'; c.lineWidth = 2.1;
  c.beginPath(); c.moveTo(x - 0.6, fy - 7); c.lineTo(x - 1.6 - o, fy - (hang ? 0.8 : 0)); c.moveTo(x + 0.6, fy - 7); c.lineTo(x + 1.4 + o * 1.4, fy - (hang ? 1.4 : 0)); c.stroke();
  c.fillStyle = '#e4580b'; rr(c, x - 2.4, fy - 14, 4.8, 7.8, 1.8); c.fill();
  c.fillStyle = '#c8ef1e'; c.fillRect(x - 2.4, fy - 10.4, 4.8, 0.9);
  c.strokeStyle = '#e4580b'; c.lineWidth = 1.5; c.beginPath();
  if (hang) { c.moveTo(x - 1.6, fy - 13); c.lineTo(x - 0.6, fy - 17.4); c.moveTo(x + 1.6, fy - 13); c.lineTo(x + 0.6, fy - 17.4); }
  else { c.moveTo(x - 2, fy - 13); c.lineTo(x - 3.2 + sw, fy - 8.6); c.moveTo(x + 2, fy - 13); c.lineTo(x + 3.6, fy - 9); }
  c.stroke();
  c.fillStyle = '#e9b994'; circ(c, x + 0.3, fy - 15.6, 1.9); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + 0.1, fy - 16, 2.3, PI * 0.95, PI * 2.05); c.fill();
  c.fillStyle = '#1d2a36'; c.fillRect(x + 0.8, fy - 16.2, 1.6, 0.9);
}
// civière-panier avec la victime (couverture de survie) ; (x, y) : centre
function litter(c, x, y) {
  c.fillStyle = '#ff7a1a'; rr(c, x - 8, y - 1.6, 16, 3.4, 1.4); c.fill();
  c.strokeStyle = '#7a2e05'; c.lineWidth = 0.6; c.stroke();
  c.fillStyle = '#d9a441'; rr(c, x - 4.6, y - 2.6, 10, 2.2, 1); c.fill(); // couverture de survie dorée
  c.fillStyle = '#e9b994'; circ(c, x - 5.8, y - 1.9, 1.5); c.fill();
}
function sarHook(sc, x, y, dir) { return [x + dir * 4.4 * sc, y - 9 * sc]; }
function drawSar(c, o, G, S, b, Lo, now, clock, dt) {
  SARV.on = 0; SARV.aon = 0;
  const cur = sarCur(G, S);
  if (!cur || (cur.bk != null && +cur.bk !== b.k)) { SARV.id = null; SARV.st = ''; return; }
  const row = Lo.rows[cur.i]; if (!row || row.locked) return;
  const key = String(cur.id != null ? cur.id : cur.i) + '|' + cur.st;
  if (key !== SARV.id) {
    if (cur.st === 'back') { SARV.rise0 = SARV.rise; }
    if (cur.st === 'hoist') SARV.rise = 0;
    SARV.id = key; SARV.st = cur.st; SARV.at = clock;
  }
  const C = (G.CFG && G.CFG.sar) || {}, W = o.W, st = cur.st, el = clock - SARV.at, rem = sarRem(cur, now);
  const pd = rowPad[cur.i] || { x: W - 46, y: LY, r: 13 };
  const gy = row.y + pd.y + 7, vx = clamp(pd.x - 46, W * 0.5, W - 74), hx = vx - 6, hy = row.y + 16;
  const sx0 = W + 52, sy0 = 64, sc = W < 360 ? 1.18 : 1.3; // secours : entrée/sortie par la droite, en altitude — jamais à travers le terminal vertical
  const P = TH[curTh] || TH.sea, lk = (LMK[curTh] || LMK.sea)[cur.i], mode = SNOWY[lk] ? 'snow' : WATERY[lk] ? 'spray' : P.kind === 'desert' ? 'sand' : 'dust';
  const prog = dur => clamp(rem != null ? 1 - rem / dur : el / dur, 0, 1);
  const sw = Math.sin(clock * 0.9) * 2.4, swy = Math.sin(clock * 1.3 + 1) * 1.4;
  let x = hx, y = hy, dir = 1, tilt = 0, bank = 0, show = true, alpha = 1, cable = 0, rise = 0, victimUp = false;
  if (st === 'alert') show = false;
  else if (st === 'out') { // arrivée de la droite : palier, freinage long, demi-tour en pédale vers le treuil, stationnaire
    const u = prog(C.out || 10), e = vol(u, 0.24, 0.46, 0.35, 0), s = seg(u, 0.7, 0.97);
    x = lerp(sx0, hx, e) + sw * glide(seg(u, 0.85, 1));
    y = lerp(sy0, hy, vol(u, 0.3, 0.42, 0.2, 0)) - 10 * Math.sin(PI * e) * Math.sin(PI * e) + swy * glide(seg(u, 0.85, 1));
    dir = yaw(-1, s); bank = 0.3 * Math.sin(PI * sstep(s));
    tilt = 0.1 * bump2(u, 0.05, 0.8) - 0.06 * bump2(u, 0.7, 1);
    alpha = clamp(u / 0.06, 0, 1);
  } else if (st === 'hoist') {
    x = hx + sw; y = hy + swy; tilt = Math.sin(clock * 0.9 + 0.6) * 0.02;
    cable = clamp(el / 1.6, 0, 1);
    let hp = 0; if (clock - SARV.holdT < 0.25) hp = SARV.hold;
    if (typeof cur.hb === 'number' && cur.hb > 1e11) hp = Math.max(hp, clamp((now - cur.hb) / (C.holdMs || 1600), 0, 1));
    SARV.rise = cable >= 1 ? Math.max(hp > 0 ? SARV.rise : SARV.rise * Math.exp(-dt * 5), hp) : 0; rise = SARV.rise; victimUp = cable >= 1;
  } else if (st === 'back') {
    const r0 = SARV.rise0 || 0, reel = clamp(el / 1.1, 0, 1);
    rise = lerp(r0, 1, sstep(reel)); victimUp = true; cable = 1;
    const u = reel < 1 ? 0 : clamp(rem != null ? (prog(C.back || 10) - 0.11) / 0.89 : (el - 1.1) / ((C.back || 10) - 1.1), 0, 1);
    const e = vol(u, 0.46, 0.22, 0, 0.5); // départ en douceur du stationnaire, accélération progressive vers la droite
    x = lerp(hx, sx0, e) + sw * (1 - e);
    y = lerp(hy, sy0, vol(u, 0.42, 0.3, 0, 0.3)) - 12 * Math.sin(PI * e) * Math.sin(PI * e) + swy * (1 - e);
    dir = 1; bank = reel < 1 ? 0 : -0.12 * bump2(u, 0, 0.6);
    tilt = reel < 1 ? 0 : 0.12 * bump2(u, 0, 0.75);
    if (reel >= 1) cable = 0;
    alpha = clamp((1 - u) / 0.05, 0, 1);
  } else return;
  SARV.row = cur.i; SARV.on = st === 'back' ? 0 : 1; SARV.x = vx; SARV.y = (hy + gy) / 2; // cible : le lieu de la mission (pas l'appareil en route)
  // balise de détresse : anneaux au sol (alerte et approche)
  if (st === 'alert' || st === 'out' || (st === 'hoist' && cable < 1)) {
    const pu = (clock * 0.8) % 1;
    for (let q = 0; q < 2; q++) { const u = (pu + q * 0.5) % 1; c.globalAlpha = 0.85 * (1 - u); c.strokeStyle = '#ff4b2b'; c.lineWidth = 2 - u; ell(c, vx, gy, 6 + 22 * u, (6 + 22 * u) * 0.36); c.stroke(); }
    c.globalAlpha = 1;
    // fumigène orange au sol : panache épais qui dérive avec le vent (repère visible de loin)
    c.fillStyle = '#2a2f36'; c.fillRect(vx + 7.4, gy - 2.6, 3.2, 2.6); c.fillStyle = '#ff7a1a'; c.fillRect(vx + 7.4, gy - 3.4, 3.2, 1);
    for (let q = 0; q < 7; q++) { const u = (clock * 0.4 + q / 7) % 1; glowAt(c, q & 1 ? '#ff8a2a' : '#ff6a1a', vx + 9 + u * 26 + Math.sin(u * 5 + q) * 3, gy - 4 - u * 30, 4 + u * 11, 0.55 * (1 - u)); }
    c.globalAlpha = 1;
  }
  // souffle rotor sous le stationnaire
  if (show) {
    const alt = gy - y, near = clamp(1 - (alt - 40) / 60, 0, 1) * alpha;
    if (near > 0.05) dust(c, x + 2, gy, near, clock, 7, mode, shade(P.ground, 0.35));
    if (near > 0.05 && !REDUCED) { // cercle d'écume (ou de poussière) fouetté par le rotor sous le stationnaire
      const fc = mode === 'spray' || mode === 'snow' ? '255,255,255' : '235,220,190';
      for (let q = 0; q < 3; q++) { const u = (clock * 0.9 + q / 3) % 1, r = 14 + u * 30; c.globalAlpha = near * 0.55 * (1 - u); c.strokeStyle = 'rgba(' + fc + ',1)'; c.lineWidth = 1.6 - u; ell(c, x + 2, gy + 1, r, r * 0.3); c.stroke(); }
      c.globalAlpha = 1;
    }
    const sh = heliShadow('r', sc, true); c.globalAlpha = 0.35 * alpha * clamp(1 - alt / 140, 0.3, 1);
    c.drawImage(sh.cv, x + alt * 0.25 - sh.ox, gy - sh.oy, sh.w, sh.h); c.globalAlpha = 1;
  }
  // victime : fait signe jusqu'à l'arrivée du secouriste
  const pv = paxOf((cur.i * 7 + 3) % PAX.length);
  if (!victimUp) drawFig(c, pv, 'marsh', (clock * 1.6) % 1, 8, vx, gy, PH, 1);
  // treuil : câble, secouriste et civière
  let hk = null;
  if (show) {
    hk = sarHook(sc, x, y, dir);
    if (cable > 0) {
      const lowY = lerp(hk[1] + 4, gy, cable), fyy = lerp(lowY, hk[1] + 22, rise), swing = Math.sin(clock * 1.7) * 1.6 * (cable < 1 || rise > 0 ? 1 : 0.3);
      const fx = hk[0] + swing + (rise > 0 || cable < 1 ? 0 : 0), atGround = cable >= 1 && rise < 0.02;
      c.globalAlpha = alpha; c.lineCap = 'round';
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(hk[0], hk[1]); c.lineTo(fx, fyy - 14); c.stroke(); // câble contrasté (liseré clair)
      c.strokeStyle = '#1a1f24'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(hk[0], hk[1]); c.lineTo(fx, fyy - 14); c.stroke();
      sv(c); c.translate(fx, fyy); c.scale(1.3, 1.3); c.translate(-fx, -fyy);
      if (victimUp) {
        if (atGround) litter(c, fx + 10, gy - 1.8);
        else { const ly = fyy - 6; c.strokeStyle = 'rgba(30,34,38,.7)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(fx, fyy - 14); c.lineTo(fx + 3, ly); c.moveTo(fx, fyy - 14); c.lineTo(fx + 16, ly); c.stroke(); litter(c, fx + 9.5, ly + 1); }
      }
      rescuer(c, fx, fyy, !atGround, Math.sin(clock * 3) * 0.8);
      rs(c); c.globalAlpha = 1;
    }
    // projecteur vers le sol pendant le treuillage
    if (st === 'hoist' || (st === 'back' && cable > 0)) {
      const bx = x + dir * 12 * sc, by = y + 9 * sc;
      const lg2 = c.createLinearGradient(0, by, 0, gy); lg2.addColorStop(0, 'rgba(255,248,214,.32)'); lg2.addColorStop(1, 'rgba(255,248,214,0)');
      c.fillStyle = lg2; poly(c, [bx - 1.5, by, bx + 1.5, by, hk[0] + 14, gy, hk[0] - 10, gy]); c.fill();
    }
    if (NK > 0.05) { // de nuit : projecteur de recherche vers le lieu de la mission, feux de l'appareil
      const sp0 = heliSprite('#d3262e', 1, sc, false, true, 'r', 'F-HSAR', sarLiv(G, S, b), null, false, 'sar');
      lqAdd(3, x + dir * 12 * sc, y + 9 * sc, dir, 1, null, 0, 41, st === 'hoist' || cable > 0 ? hk[0] + 2 : vx, gy, alpha);
      lqAdd(0, x, y, dir, sc, sp0.g, 0, 41);
    }
    c.globalAlpha = alpha;
    const sp = heliSprite('#d3262e', 1, sc, false, true, 'r', 'F-HSAR', sarLiv(G, S, b), null, false, 'sar');
    SARV.ax = x; SARV.ay = y; SARV.aon = 1; trafAdd(x, y, 34 * sc, 19 * sc);
    drawHeli(c, sp, x, y, dir, tilt, true, clock, 41, bank);
    // stroboscopes blancs (double flash) + gyrophare
    const ph = (clock * 1.1) % 1;
    if (ph < 0.05 || (ph > 0.1 && ph < 0.15)) { const L = lampSpr(true), k = 13; c.drawImage(L.cv, x - dir * 30 * sc - k / 2, y - 4 * sc - k / 2, k, k); c.drawImage(L.cv, x + dir * 16 * sc - k / 2, y + 2 * sc - k / 2, k, k); }
    c.globalAlpha = 1;
  }
}
// flèche en bord d'écran vers la mission (coordonnées écran) ; mesure les bandeaux du HUD une fois par seconde
function sarEdges(H) {
  const t = performance.now(); if (t - SARV.edgeAt < 1000) return; SARV.edgeAt = t;
  let top = hudClear, bot = H;
  try {
    for (const id of ['top', 'sar', 'ctStrip']) { const e = document.getElementById(id); if (!e) continue; const r = e.getBoundingClientRect(); if (r.height > 0 && r.bottom < H * 0.4 && getComputedStyle(e).display !== 'none') top = Math.max(top, r.bottom); }
    for (const id of ['nav', 'hint']) { const e = document.getElementById(id); if (!e) continue; const r = e.getBoundingClientRect(); if (r.height > 0 && r.top > H * 0.5) bot = Math.min(bot, r.top); }
  } catch (_) { /* rien */ }
  SARV.top = Math.max(top, SAFE.top); SARV.bot = Math.min(bot, H - SAFE.bottom);
}
function sarArrow(c, W, H, sy, clock) {
  if (!SARV.on) return;
  sarEdges(H);
  const yS = SARV.y - sy, top = SARV.top + 26, bot = SARV.bot - 26;
  if (yS >= top - 10 && yS <= bot + 10) return;
  const up = yS < top, ay0 = up ? top : bot, pul = 0.5 + 0.5 * Math.sin(clock * 6);
  // pastille posée contre la voie du minibus (jamais sur une cabine) : place libre cherchée dans la grille de collision
  const cx0 = NOTERM ? 42 : NOBUS && lastLo ? nbHead(lastLo).bx : (lastLo && lastLo.colX) || 62, xs = [cx0, clamp(SARV.x, 24, W - 24), 24, W - 24, W / 2];
  let ax = -1, ay = ay0;
  for (let q = 0; q < xs.length * 3 && ax < 0; q++) { const xx = xs[q % xs.length], yy = ay0 + (up ? 1 : -1) * 22 * Math.floor(q / xs.length);
    if (!lbHit(xx - 17, yy - 17 + LBOY, 34, 34, 3)) { ax = xx; ay = yy; } }
  if (ax < 0) return;
  lbAdd(ax - 17, ay - 17 + LBOY, 34, 34, 'secours', 2);
  c.globalAlpha = 0.3 * pul; c.fillStyle = '#ff4b2b'; circ(c, ax, ay, 17); c.fill(); c.globalAlpha = 1;
  softShadow(c, 0.35, 6, 1); c.fillStyle = '#d3262e'; circ(c, ax, ay, 14); c.fill(); c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0; c.shadowOffsetY = 0;
  c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = '#ffffff'; const d = up ? -1 : 1; poly(c, [ax, ay + d * 7, ax - 6, ay - d * 1, ax - 2.2, ay - d * 1, ax - 2.2, ay - d * 7, ax + 2.2, ay - d * 7, ax + 2.2, ay - d * 1, ax + 6, ay - d * 1]); c.fill();
}

/* ===================== aperçu du hangar (livrées) =====================
   HTR.heliPreview(canvas, livId, type, t) : grande vue de profil (rotor lent, reflet qui balaie la carrosserie).
   livId : id de CFG.liv (ou objet livrée) ; type : l | t | o | r | v ; t : temps en secondes. Dessine en pixels du canvas. */
const prevSpr = new Map(), prevTmp = { cv: null };
function livById(id) {
  if (id && typeof id === 'object') return id;
  const G = window.HTG, C = G && G.CFG, L = C && C.liv; if (!L || id == null) return null;
  if (Array.isArray(L)) { for (let k = 0; k < L.length; k++) if (L[k] && L[k].id === id) return L[k]; return null; }
  return L[id] ? Object.assign({ id }, L[id]) : null;
}
// v7.1 (B12) : aperçu d'un modèle de bus de piste pour le sélecteur (canvas, id de busFor/busModels, couleur de liseré facultative)
function busPreview(cv, id, col) {
  if (!cv || !cv.getContext) return false; const c = cv.getContext('2d'); if (!c) return false;
  const W = cv.width, H = cv.height; if (W < 4 || H < 4) return false; const d0 = DPR, dp0 = depth;
  try {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    c.fillStyle = vgrad(c, 0, H, ['#1a2f45', '#132538', '#0f2338']); c.fillRect(0, 0, W, H);
    const s = Math.min(W / 46, H / 62); DPR = 1;
    const M = BUSM[id] ? id : 'van9', o = busSprite(0, false, col || '#e0694a', false, M), k = BUSM[M].k, sc = s * k * 0.95, x = W * 0.42, gy = H * 0.9;
    c.fillStyle = 'rgba(4,10,18,.45)'; ell(c, x + 6 * sc, gy, 20 * sc, 2.4 * sc); c.fill();
    sv(c); c.translate(x, gy); c.scale(sc, sc);
    sv(c); c.transform(BUS_KX, -BUS_KY, 0, -1, 10, 0);
    if (BUSM[M].wheel === 'track') { rr(c, 2, -0.4, BUS_L - 4, 7.6, 3.6); c.fillStyle = '#1a1d20'; c.fill(); }
    else for (const d of BUS_WH) { circ(c, d, 3.4, BUSM[M].wheel === 'big' ? 4.4 : 3.4); c.fillStyle = '#16191c'; c.fill(); circ(c, d, 3.4, 1.9); c.fillStyle = '#8d979f'; c.fill(); }
    rs(c); c.drawImage(o.cv, -o.ox, -o.oy, o.w, o.h); rs(c);
  } catch (e) { errOnce('HTR.busPreview', e); }
  DPR = d0; while (depth > dp0) { try { c.restore(); } catch (_) { /* rien */ } depth--; }
  return true;
}
function heliPreview(cv, livId, type, t) {
  if (!cv || !cv.getContext) return;
  const c = cv.getContext('2d'); if (!c) return;
  const W = cv.width, H = cv.height; if (W < 4 || H < 4) return;
  const d0 = DPR; depth = 0;
  try {
    const ty = geoOf(type) || 'l', L = livOf(livById(livId)), tt = +t || 0;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    // fond : hangar sombre, sol béton, halo de projecteur
    c.fillStyle = vgrad(c, 0, H, ['#1a2f45', '#132538', '#0f2338']); c.fillRect(0, 0, W, H);
    const fy = H * 0.8;
    c.fillStyle = vgrad(c, fy, H, ['#2a3f55', '#1b2d40']); c.fillRect(0, fy, W, H - fy);
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, fy, W, Math.max(1, H * 0.006));
    const sg = c.createRadialGradient(W / 2, fy * 0.55, 0, W / 2, fy * 0.55, Math.max(W, H) * 0.6); sg.addColorStop(0, 'rgba(255,240,215,.16)'); sg.addColorStop(1, 'rgba(255,240,215,0)');
    c.fillStyle = sg; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(228,88,11,.55)'; c.lineWidth = Math.max(1, H * 0.012); c.setLineDash([W * 0.04, W * 0.03]); c.beginPath(); c.moveTo(W * 0.08, fy + H * 0.08); c.lineTo(W * 0.92, fy + H * 0.08); c.stroke(); c.setLineDash([]);
    // appareil : sprite dédié, pixels du canvas (DPR 1)
    const s = Math.max(0.5, Math.min(W / 74, (H * 0.86) / 40)), x = W / 2 + 4 * s, y = fy - 13 * s;
    DPR = 1;
    if (prevSpr.size > 48) prevSpr.clear();
    const reg = 'F-H' + (L ? (L.id.replace(/[^a-z]/gi, '').toUpperCase() + 'LIV').slice(0, 3) : 'STD');
    const sp = heliSprite(HELI_COL[3], 0, Math.round(s * 100) / 100, false, true, ty, reg, L ? livById(livId) : null, prevSpr);
    // ombre de contact
    c.fillStyle = 'rgba(4,10,18,.45)'; ell(c, x + 2 * s, fy + 0.5 * s, 20 * s, 2.4 * s); c.fill();
    // corps + reflet balayant (calque temporaire : le reflet ne touche que l'appareil)
    let tc = prevTmp.cv; if (!tc || tc.width !== W || tc.height !== H) { tc = prevTmp.cv = document.createElement('canvas'); tc.width = W; tc.height = H; }
    const q = tc.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, W, H);
    q.drawImage(sp.cv, x - sp.ox, y - sp.oy, sp.w, sp.h);
    const u = ((tt * 0.22) % 1.6) - 0.3, bx = lerp(x - 40 * s, x + 40 * s, u), bw = 9 * s;
    if (u > -0.2 && u < 1.2) {
      q.globalCompositeOperation = 'source-atop';
      const lgr = q.createLinearGradient(bx - bw, 0, bx + bw, 0); lgr.addColorStop(0, 'rgba(255,255,255,0)'); lgr.addColorStop(0.5, 'rgba(255,255,255,.42)'); lgr.addColorStop(1, 'rgba(255,255,255,0)');
      q.setTransform(1, 0, -0.45, 1, 0, 0); q.fillStyle = lgr; q.fillRect(bx - bw + fy * 0.45 - 40 * s, 0, 2 * bw + 80 * s, H); q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalCompositeOperation = 'source-over';
    }
    c.drawImage(tc, 0, 0);
    // rotor lent : pales visibles (vue de côté) + feux
    for (const rt of (sp.g.rot || [[sp.g.hx, sp.g.hy, sp.g.R]])) { const a = tt * 1.6 + rt[0] * 0.05, R = rt[2] * s, HX = x + rt[0] * s, HY = y + rt[1] * s, l1 = R * Math.cos(a), l2 = R * Math.cos(a + PI / 2);
      c.strokeStyle = 'rgba(28,34,40,.85)'; c.lineCap = 'round'; c.lineWidth = 1.2 * s; c.beginPath();
      c.moveTo(HX - l1, HY); c.lineTo(HX + l1, HY); c.moveTo(HX - l2 * 0.6, HY + 0.3 * s); c.lineTo(HX + l2 * 0.6, HY + 0.3 * s); c.stroke();
      c.fillStyle = '#2c3338'; rr(c, HX - 2.8 * s, HY - 0.9 * s, 5.6 * s, 1.9 * s, 0.8 * s); c.fill(); }
    const L1 = lampSpr(false); if ((tt * 0.9) % 1 < 0.12) { const k = 9 * s; c.drawImage(L1.cv, x + sp.g.bx * s - k / 2, y + sp.g.by * s - k / 2, k, k); }
    c.globalAlpha = 1;
  } catch (e) { errOnce('HTR.heliPreview', e); }
  DPR = d0; while (depth > 0) { try { c.restore(); } catch (_) { /* rien */ } depth--; }
}

/* ===================== cycle 5 : carnet technique · météo vivante · jour / nuit =====================
   État lu à chaque image (détection des fonctions du moteur) : G.mxState, G.wxState, G.nightK.
   Ordre de dessin : décor + trafic -> météo (lignes touchées, en-tête) -> voile de nuit (multiplication, en cache par
   ligne et par pas de 0,1) -> passe de lumières (additive) -> interface (pastilles, boutons, chefs, badges) intacte. */
const MXN = 11;
const MX = { h: [], st: [], on: new Uint8Array(MXN), due: new Uint8Array(MXN), bon: new Uint8Array(MXN), prog: new Float32Array(MXN), left: new Float32Array(MXN),
  tot: new Float32Array(MXN), kind: [], done: new Float32Array(MXN).fill(NEVER), told: new Uint8Array(MXN).fill(1), bk: -1, vis: 0, ok: 0 };
for (let k = 0; k < MXN; k++) MX.kind.push('');
function mxEntry(r, k) {
  if (!r || typeof r !== 'object') return null;
  let e = Array.isArray(r) ? r[k] : (r[k] != null ? r[k] : r.lines && r.lines[k]);
  if (e == null && k === 10 && !Array.isArray(r)) e = r.sh || r.shuttle || null;
  return e && typeof e === 'object' ? e : null;
}
function kindId(v) { return v && typeof v === 'object' ? String(v.id || '') : typeof v === 'string' ? v : ''; }
function kindDur(G, id) {
  const ks = G.CFG && G.CFG.mx && G.CFG.mx.kinds;
  if (Array.isArray(ks)) for (let q = 0; q < ks.length; q++) if (ks[q] && ks[q].id === id) return +ks[q].dur || 20;
  return id === 'gv' ? 180 : id === 'v500' ? 60 : 20;
}
function mxRead(G, S, b, now, clock) {
  let r = null;
  if (typeof G.mxState === 'function') { try { r = G.mxState(S, b); } catch (_) { r = null; } }
  MX.ok = r ? 1 : 0;
  if (MX.bk !== b.k) { MX.bk = b.k; MX.on.fill(0); MX.done.fill(NEVER); MX.tot.fill(0); MX.told.fill(1); }
  for (let k = 0; k < MXN; k++) {
    const e = mxEntry(r, k), was = MX.on[k];
    let on = 0, left = 0, kid = '', due = 0, bon = 0;
    if (e) {
      kid = kindId(e.kind) || kindId(e.inProgress);
      const tEnd = b.mxT ? +b.mxT[k] : 0;
      if (tEnd > 1e11) left = Math.max(0, (tEnd - now) / 1000);
      else if (typeof e.left === 'number' && e.left === e.left) { const d = kindDur(G, kid); left = Math.max(0, e.left > d * 2.5 + 1 ? e.left / 1000 : e.left); }
      on = e.inProgress != null ? (e.inProgress ? 1 : 0) : (tEnd > now ? 1 : 0);
      due = !on && e.due ? 1 : 0;
      bon = !on && !e.due && +e.bonus > 1 ? 1 : 0;
    }
    if (e && on && typeof e.dur === 'number' && e.dur > 0) MX.tot[k] = e.dur;
    else if (on && !was) MX.tot[k] = Math.max(left, kindDur(G, kid));
    if (on && left > MX.tot[k]) MX.tot[k] = left;
    if (!on && was) { MX.done[k] = clock; MX.told[k] = 0; }
    if (on) MX.kind[k] = kid;
    MX.on[k] = on; MX.due[k] = due; MX.bon[k] = bon; MX.left[k] = left; MX.h[k] = e && typeof e.hTxt === 'string' ? e.hTxt.slice(0, 10) : ''; MX.st[k] = e && typeof e.st === 'string' ? e.st : '';
    MX.prog[k] = on ? (e && typeof e.f === 'number' && e.f === e.f ? clamp(e.f, 0, 1) : clamp(1 - left / Math.max(1e-3, MX.tot[k]), 0, 1)) : 0;
  }
}
// ---- météo
const WX = { fx: 'fog', ph: 'none', lines: new Uint8Array(10), a: new Float32Array(11), r: new Float32Array(11), bk: -1, hold: new Uint8Array(10), init: 0 };
const WX_DEF = { sea: 'gust', mount: 'fog', city: 'sand', north: 'gale', south: 'willi', peak: 'rain' };
function wxKind(kind, th) {
  let s = String(kind || '').toLowerCase(); try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (_) { /* rien */ }
  if (/brouill|fog|brume/.test(s)) return 'fog';
  if (/mousson|pluie|rain|monsoon|orage/.test(s)) return 'rain';
  if (/sable|sand|dust/.test(s)) return 'sand';
  if (/williwaw/.test(s)) return 'willi';
  if (/coup de vent|gale|tempete|storm/.test(s)) return 'gale';
  if (/mistral|vent|wind|gust/.test(s)) return 'gust';
  return WX_DEF[th] || 'fog';
}
function wxRead(G, S, b, now, dt, th) {
  let s = null;
  if (typeof G.wxState === 'function') { try { s = G.wxState(S, b); } catch (_) { s = null; } }
  const first = WX.bk !== b.k || !WX.init; WX.bk = b.k; WX.init = 1;
  WX.lines.fill(0); let ph = 'none';
  if (s && typeof s === 'object') {
    ph = s.phase === 'front' || s.phase === 'window' ? s.phase : 'none';
    if (ph !== 'none') {
      WX.fx = wxKind(s.id || s.kind, th); const L = s.lines;
      if (L && typeof L.length === 'number') for (let q = 0; q < L.length; q++) { const i = L[q] | 0; if (i >= 0 && i < 10) WX.lines[i] = 1; }
    }
  }
  WX.ph = ph;
  const kf = first ? 1 : Math.min(1, dt * 1.6), kr = first ? 1 : Math.min(1, dt * 1.2);
  for (let i = 0; i < 11; i++) {
    const on = i === 10 ? ph !== 'none' : WX.lines[i] === 1;
    const ta = on && ph === 'front' ? 1 : 0, tr = on && ph === 'window' ? 1 : 0;
    WX.a[i] += (ta - WX.a[i]) * kf; WX.r[i] += (tr - WX.r[i]) * kr;
    if (!ta && WX.a[i] < 0.004) WX.a[i] = 0; if (!tr && WX.r[i] < 0.004) WX.r[i] = 0;
    if (i < 10) WX.hold[i] = on && ph === 'front' ? 1 : 0;
  }
}
// ---- nuit
let NK = 0, NQ = 0, GQ = 0;
/* ===================== v7 « la nuit au niveau du jour » =====================
   L'heure locale de la base donne une phase de lumière u (0 plein jour … 0,22 heure dorée … 0,44 coucher/lever … 0,6 crépuscule … 0,76 heure bleue … 1 nuit).
   GQ (0..20) : pas d'étalonnage des calques en cache (recomposés seulement quand il change) ;
   NK (0..1) : intensité des lumières artificielles (lampadaires, balisage, fenêtres, phares) ; NQ = NK en dixièmes (compatibilité).
   Étalonnage « nuit américaine » cuit par le GPU (saturation, multiplication, voile bleu), jamais par image ; le ciel de nuit est peint
   (dégradé, étoiles, lune) derrière le panorama ; les lumières sont additives (« lighter ») et cuites par pas de GQ. */
const LT = { u: 0, eve: 1, ovr: null, star: 0, h: 12 };
let NSKY = 0; // construction « ciel transparent, sans soleil » (variantes de nuit des calques)
function phaseU(h, N) {
  const d0 = N.dusk[0], d1 = N.dusk[1], a0 = N.dawn[0], a1 = N.dawn[1];
  if (h >= d0 - 1.6) return [clamp((h - (d0 - 1.6)) / (d1 - d0 + 1.6), 0, 1), 1];
  if (h < a0) return [1, 0];
  return [clamp((a1 + 1.2 - h) / (a1 + 1.2 - a0), 0, 1), 0];
}
function nightRead(G, S, b, now) {
  const N = G.CFG && G.CFG.night && G.CFG.night.dusk && G.CFG.night.dawn ? G.CFG.night : { dusk: [18.5, 20.5], dawn: [5.5, 7.5] };
  let h = LT.ovr, u = 0;
  if (h == null && typeof G.localHour === 'function') { try { h = +G.localHour(b.k, now); } catch (_) { h = null; } }
  if (h != null && h === h) { h = ((h % 24) + 24) % 24; const r = phaseU(h, N); u = r[0]; LT.eve = r[1]; LT.h = h; }
  else { let k = 0; if (typeof G.nightK === 'function') { try { k = clamp(+G.nightK(S, b.k, now) || 0, 0, 1); } catch (_) { k = 0; } } u = k > 0 ? 0.44 + 0.56 * k : 0; LT.eve = 1; }
  LT.u = u; GQ = Math.round(u * 20); NK = GQ ? sstep((u - 0.42) / 0.3) : 0; NQ = Math.round(NK * 10); LT.star = sstep((u - 0.58) / 0.3);
}
// images clés de l'étalonnage : u, multiplicateurs (haut du ciel, horizon, sol), désaturation, voile bleu, lueur de l'horizon
const GKF = [
  [0, '#ffffff', '#ffffff', '#ffffff', 0, 0, 0],
  [0.22, '#fff1de', '#ffd9aa', '#ffe8c9', 0, 0, 0.3],
  [0.44, '#d6aacb', '#ff9c6c', '#e7a689', 0.04, 0, 0.62],
  [0.6, '#8a7fb8', '#e8907e', '#9f88a8', 0.16, 0.04, 0.34],
  [0.76, '#5262a6', '#8086c4', '#535f92', 0.32, 0.06, 0.1],
  [1, '#2f3c74', '#44528f', '#2b365e', 0.5, 0.06, 0]];
const gradeMemo = new Map();
function gradeAt(q, eve) {
  const key = q * 2 + (eve ? 1 : 0); let r = gradeMemo.get(key); if (r) return r;
  const u = q / 20; let j = 0; while (j < GKF.length - 2 && u > GKF[j + 1][0]) j++;
  const A = GKF[j], B = GKF[j + 1], t = clamp((u - A[0]) / (B[0] - A[0]), 0, 1);
  r = { u, top: mix(A[1], B[1], t), hz: mix(A[2], B[2], t), gr: mix(A[3], B[3], t), ds: lerp(A[4], B[4], t), lift: lerp(A[5], B[5], t), glow: lerp(A[6], B[6], t), gc: eve ? '#ff8a4c' : '#ff9c8c' };
  r.mid = mix(r.hz, r.gr, 0.5); gradeMemo.set(key, r); return r;
}
// étalonne src (calque {cv,w,h}) dans dst : y0 haut du ciel, yHz horizon, yGr sol ; sx : abscisse de la lueur (soleil couché à gauche)
function gradeInto(dst, src, w, h, Gr, y0, yHz, yGr, sx) {
  const c = clearCv(dst); c.drawImage(src.cv, 0, 0, w, h);
  if (Gr.ds > 0.01) { c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,' + Gr.ds.toFixed(3) + ')'; c.fillRect(0, 0, w, h); }
  c.globalCompositeOperation = 'multiply';
  const g = c.createLinearGradient(0, y0, 0, yGr); g.addColorStop(0, Gr.top); g.addColorStop(clamp((yHz - y0) / (yGr - y0), 0.02, 0.98), Gr.hz); g.addColorStop(1, Gr.gr);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (Gr.glow > 0.01) { c.globalCompositeOperation = 'screen'; c.fillStyle = rg(c, sx, yHz, w * 0.95, [hexA(Gr.gc, 0.42 * Gr.glow), hexA(Gr.gc, 0.12 * Gr.glow), hexA(Gr.gc, 0)]); c.fillRect(0, 0, w, h); }
  if (Gr.lift > 0.01) { c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(46,62,130,' + Gr.lift.toFixed(3) + ')'; c.fillRect(0, 0, w, h); }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(src.cv, 0, 0, w, h);
  c.globalCompositeOperation = 'source-over'; return dst;
}
// ciel de nuit peint : dégradé (crépuscule résiduel côté couchant), voie lactée, étoiles, lune gibbeuse
function moonSpr() {
  let o = spr.get('moon7'); if (o) return o;
  o = mk(40, 40); const c = o.c, r = 9;
  c.fillStyle = rg(c, 20, 20, 20, ['rgba(220,232,255,.34)', 'rgba(200,215,255,.1)', 'rgba(200,215,255,0)']); c.fillRect(0, 0, 40, 40);
  circ(c, 20, 20, r); c.fillStyle = rg(c, 17, 17, r * 1.2, ['#fffdf2', '#f1ead2', '#d9d0b4']); c.fill();
  sv(c); circ(c, 20, 20, r); c.clip();
  c.fillStyle = 'rgba(150,140,118,.32)'; for (const [x, y, a, b] of [[16, 17, 3, 2.4], [22, 22, 2.4, 2], [18, 24, 1.6, 1.3], [23, 15, 1.4, 1.2], [14, 22, 1.1, 0.9]]) { ell(c, x, y, a, b); c.fill(); }
  c.fillStyle = 'rgba(16,22,52,.82)'; ell(c, 27.5, 20, 7.5, 10.5); c.fill(); // terminateur (lune gibbeuse)
  rs(c); spr.set('moon7', o); return o;
}
function skyNight(c, W, y0, y1, yHz, u, seed, moon, nStar) {
  const s = clamp((u - 0.58) / 0.42, 0, 1), st = LT.star;
  const top = mix('#34477f', '#081028', s), mid = mix('#6c70ac', '#16214a', s), hz = mix(LT.eve ? '#ec9f86' : '#f2aba6', '#2c3a6c', s);
  const g = c.createLinearGradient(0, y0, 0, yHz); g.addColorStop(0, top); g.addColorStop(0.6, mid); g.addColorStop(1, hz); c.fillStyle = g; c.fillRect(0, y0, W, y1 - y0);
  c.fillStyle = rg(c, W * (LT.eve ? 0.1 : 0.9), yHz, W * 0.9, [hexA(LT.eve ? '#ffb48c' : '#ffc4b0', 0.38 * (1 - s) + 0.06), hexA('#ff9a7a', 0.08 * (1 - s)), hexA('#ff9a7a', 0)]); c.fillRect(0, y0, W, y1 - y0);
  if (st <= 0) return;
  const R = rng(seed), H = Math.max(8, yHz - y0 - 4);
  sv(c); c.globalCompositeOperation = 'lighter';
  if (nStar > 40) { // voie lactée : bande diagonale de poussière d'étoiles
    for (let k = 0; k < nStar * 2.2; k++) { const t = R(), x = t * W, yb = y0 + H * (0.15 + 0.55 * t), y = yb + (R() + R() + R() - 1.5) * H * 0.16; if (y < y0 || y > yHz - 4) continue; c.fillStyle = 'rgba(200,210,255,' + (0.1 + R() * 0.2) * st + ')'; c.fillRect(x, y, 0.6, 0.6); }
    for (let k = 0; k < 5; k++) { const t = 0.1 + k * 0.2, x = t * W, y = y0 + H * (0.15 + 0.55 * t); sv(c); c.translate(x, y); c.rotate(0.5); c.scale(1, 0.32); c.fillStyle = rg(c, 0, 0, W * 0.22, ['rgba(150,165,230,' + 0.05 * st + ')', 'rgba(150,165,230,0)']); c.fillRect(-W * 0.22, -W * 0.22, W * 0.44, W * 0.44); rs(c); }
  }
  for (let k = 0; k < nStar; k++) {
    const x = R() * W, y = y0 + Math.pow(R(), 1.25) * H, f = 1 - 0.65 * (y - y0) / H, a = st * f * (0.3 + R() * 0.7), big = R() < 0.07, cl = R();
    c.fillStyle = cl < 0.18 ? 'rgba(255,226,190,' + a + ')' : cl < 0.4 ? 'rgba(200,220,255,' + a + ')' : 'rgba(255,255,255,' + a + ')';
    if (big) { c.fillRect(x - 0.4, y - 0.4, 1.4, 1.4); c.fillStyle = 'rgba(220,232,255,' + a * 0.45 + ')'; c.fillRect(x - 2.2, y + 0.1, 5, 0.45); c.fillRect(x + 0.1, y - 2.2, 0.45, 5); }
    else { const z = 0.55 + R() * 0.55; c.fillRect(x, y, z, z); }
  }
  rs(c);
  if (moon) { const m = moonSpr(); c.globalAlpha = clamp(st * 1.2, 0, 1); c.drawImage(m.cv, moon[0] - 20, moon[1] - 20, 40, 40); c.globalAlpha = 1; }
}
// reflets d'une lumière sur l'eau : traits horizontaux fragmentés qui s'élargissent vers nous
function waterStreak(c, x, y0, y1, col, a, w, R) {
  if (a <= 0.01) return;
  for (let k = 0; k < 14; k++) { const t = R(), yy = y0 + t * (y1 - y0), sp = (w || 3) * (0.5 + t), ww = 1.5 + R() * 4 * (0.5 + t); c.fillStyle = hexA(col, a * (1 - t * 0.7) * (0.5 + R() * 0.5)); c.fillRect(x + (R() - 0.5) * 2 * sp - ww / 2, yy, ww, 0.7 + t * 0.4); }
}
function glowSpr(col) {
  const key = 'gl' + col; let o = spr.get(key); if (o) return o;
  o = mk(32, 32); const c = o.c; c.fillStyle = rg(c, 16, 16, 16, [hexA(col, 1), hexA(col, 0.45), hexA(col, 0.12), hexA(col, 0)]); c.fillRect(0, 0, 32, 32);
  spr.set(key, o); return o;
}
function glowAt(c, col, x, y, r, a) { const o = glowSpr(col); if (a < 1) c.globalAlpha = a; c.drawImage(o.cv, x - r, y - r, r * 2, r * 2); if (a < 1) c.globalAlpha = 1; }
function drawCone(c, x, y, ang, len, wid, a, warm) { // faisceau (trapèze en dégradé le long de l'axe) ; ang = 0 : vers le bas
  if (a <= 0.01) return;
  const dx = -Math.sin(ang), dy = Math.cos(ang), px = dy, py = -dx, ex = x + dx * len, ey = y + dy * len, h0 = 2, h1 = wid / 2, cl = warm ? '255,214,150,' : '255,244,214,';
  const g = c.createLinearGradient(x, y, ex, ey); g.addColorStop(0, 'rgba(' + cl + (0.7 * a).toFixed(3) + ')'); g.addColorStop(0.45, 'rgba(' + cl + (0.24 * a).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + cl + '0)');
  c.fillStyle = g; poly(c, [x + px * h0, y + py * h0, ex + px * h1, ey + py * h1, ex - px * h1, ey - py * h1, x - px * h0, y - py * h0]); c.fill();
}
// flaque de lumière au sol (ellipse aplatie, additive)
function pool(c, x, y, rx, ry, col, a) { if (a <= 0.01) return; sv(c); c.translate(x, y); c.scale(1, ry / rx); c.fillStyle = rg(c, 0, 0, rx, [hexA(col, a), hexA(col, a * 0.45), hexA(col, 0)]); c.fillRect(-rx, -rx, rx * 2, rx * 2); rs(c); }
function nDot(c, x, y, col, r, a) { c.fillStyle = rg(c, x, y, r, [hexA(col, a), hexA(col, a * 0.35), hexA(col, 0)]); c.fillRect(x - r, y - r, r * 2, r * 2); }
function ringLights(c, x, y, r, n, col, core, gr, a, off) {
  const ry = r * 0.32;
  for (let k = 0; k < n; k++) { const t = k / n * TAU + (off || 0), lx = x + Math.cos(t) * r, ly = y + Math.sin(t) * ry, f = 0.75 + 0.25 * Math.sin(t); nDot(c, lx, ly, col, gr * f, a); c.fillStyle = hexA(core, Math.min(1, a * 1.6)); circ(c, lx, ly, 0.75); c.fill(); }
}
function clearCv(o) { const c = o.c; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, o.cv.width, o.cv.height); c.setTransform(DPR, 0, 0, DPR, 0, 0); return c; }
// lampadaire (décor de jour comme de nuit) : sur l'accotement gauche de la voie de service
function lampPost(c, x, by) {
  c.fillStyle = 'rgba(10,16,22,.22)'; ell(c, x + 2, by + 0.6, 4, 1.2); c.fill();
  c.fillStyle = '#3c454d'; c.fillRect(x - 0.9, by - 30, 1.8, 30); c.fillRect(x - 1.8, by - 2.4, 3.6, 2.4);
  c.strokeStyle = '#3c454d'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, by - 29.5); c.quadraticCurveTo(x + 2, by - 33.5, x + 12, by - 32.5); c.stroke();
  c.fillStyle = '#2b3238'; rr(c, x + 9.5, by - 33.8, 6, 2.2, 1); c.fill(); c.fillStyle = '#f4efd8'; c.fillRect(x + 10.5, by - 31.8, 4, 0.9);
}
// ---- lignes : calques étalonnés + lumières (en cache par pas GQ)
function rowLit(i, W, th, P, q) {
  const rc = rowCache[i]; if (!rc) return null;
  let n = rc.nt; const ek = q * 2 + LT.eve; if (n && n.q === ek) return n;
  if (!n) n = rc.nt = { q: -1, far: mk(W, RH + 2 * PM), row: mk(W, RH), lit: mk(W, RH) };
  n.q = ek; const Gr = gradeAt(q, LT.eve), sea = P.kind === 'coast' || P.kind === 'ocean', hz = sea ? 64 : GY, k = NK;
  if (q >= 12) { // nuit : ciel peint (étoiles) derrière le lointain étalonné (ciel transparent, sans soleil)
    if (!rc.farN) { NSKY = 1; try { rc.farN = buildFar(W, th, P, i, rng(THK.indexOf(th) * 97 + i * 13 + 7)); punch(rc.farN.cv, 0.92, 1); } finally { NSKY = 0; } }
    const tmp = rc.farT || (rc.farT = mk(W, RH + 2 * PM)); gradeInto(tmp, rc.farN, W, RH + 2 * PM, Gr, 0, hz + PM, GY + 14 + PM, W * 0.1);
    const c = clearCv(n.far); skyNight(c, W, 0, RH + 2 * PM, hz + PM, Gr.u, THK.indexOf(th) * 41 + i * 7 + 3, null, 16);
    if (NOTERM && i === 0) { const nh = ntNightHz(Gr.u); c.fillStyle = vgrad(c, 0, PM + 40, [nh, hexA(nh, 0.5), hexA(nh, 0)]); c.fillRect(0, 0, W, PM + 40); }
    c.drawImage(tmp.cv, 0, 0, W, RH + 2 * PM);
  } else gradeInto(n.far, rc.far, W, RH + 2 * PM, Gr, 0, hz + PM, GY + 14 + PM, W * 0.1);
  gradeInto(n.row, rc, W, RH, Gr, -PM, hz, GY + 18, W * 0.1);
  const c = clearCv(n.lit); if (k <= 0.01) return n;
  const g = rowGeo(i), px = g.px, py = g.py, pd = rowPad[i] || { x: W - 46, y: LY, r: 13 }, lk = LMK[th][i] || 'island', R = rng(i * 53 + 11);
  // projecteurs d'aire : nappe blanche chaude sur l'hélisurface et sur l'aire de destination
  pool(c, px + 4, py + 2, 54, 18, '#ffeccc', 0.3 * k); pool(c, pd.x, pd.y + 2, 30, 10, '#ffeccc', 0.22 * k);
  // feux de bord de FATO (verts), balisage de TLOF (jaune), aire de destination (verts)
  ringLights(c, px, py, 24 * 0.99, 12, '#3dff78', '#e6ffe9', 4.6, 0.62 * k, 0.3);
  ringLights(c, px, py, 24 * 0.6, 8, '#ffd84a', '#fff8d0', 3, 0.42 * k, 0.2);
  ringLights(c, pd.x, pd.y, pd.r * 1.02, 8, '#3dff78', '#e6ffe9', 3.6, 0.6 * k, 0.1);
  if (NOTERM) { // sentier : lanterne basse au bord du chemin (une ligne sur deux), feux de pont en mer du Nord
    if (curTh === 'north') { const de = Math.round(g.inf.x + 4) - 16; for (let yy = GY + 4; yy < RH - 4; yy += 18) nDot(c, de + 3, yy, '#ffb347', 3.4, 0.7 * k); }
    else if (i % 2 === 0) { const lx = Math.round(g.inf.x + 4) - 24, ly = 85; nDot(c, lx, ly, '#ffd27a', 8, 0.75 * k); pool(c, lx + 2, 100, 18, 5, '#ffc77a', 0.32 * k); }
  } else if (NOBUS) { // allée : bornes lumineuses, tapis éclairé, lampadaire du jardin
    const N = nbX(g);
    if (N.ok) { const ph2 = (((292 + i * RH) % 32) + 32) % 32; for (let yy = -ph2 + 16; yy < RH - 2; yy += 32) if (yy > 2) for (const bx of [N.wk0 + 2.4, N.wk1 - 2.4]) { nDot(c, bx, yy, '#ffd9a0', 3.6, 0.5 * k); pool(c, bx, yy + 1, 5, 2.4, '#ffcf8a', 0.25 * k); }
      c.fillStyle = 'rgba(140,200,255,' + (0.1 * k) + ')'; c.fillRect(N.b0, 0, N.b1 - N.b0, RH);
      if (i % 4 === 1 && N.gw >= 20) { const lx = N.gw - 5, ly = 121 - 18.5; nDot(c, lx, ly, '#ffd27a', 10, 0.8 * k); pool(c, lx, 122, 16, 5, '#ffc77a', 0.35 * k); } }
  } else {
  // feux bleus de voie de circulation le long de l'aire
  for (let yy = 20; yy < RH - 4; yy += 22) { nDot(c, RD1 + 5, yy, '#4f9dff', 4.2, 0.62 * k); c.fillStyle = 'rgba(210,230,255,' + 0.9 * k + ')'; c.fillRect(RD1 + 4.5, yy - 0.5, 1, 1); }
  // lampadaire de la voie de service : tête, cône, flaque
  const lx = RD0 - 2.5 + 12.5, ly = 98 - 31.4;
  drawCone(c, lx, ly + 0.8, 0, 30, 28, 0.5 * k, 1); pool(c, lx + 1, 97, 24, 7, '#ffc77a', 0.4 * k);
  nDot(c, lx, ly + 0.5, '#ffd27a', 10, 0.8 * k); c.fillStyle = 'rgba(255,248,224,' + k + ')'; circ(c, lx, ly, 1.1); c.fill();
  // abri : caisson lumineux et plafonnier ; flaque froide sur le trottoir
  nDot(c, SHEL.x + 3.7, (SHEL.top + SHEL.gy) / 2, '#e8f2ff', 9, 0.55 * k); pool(c, SHEL.x + 16, SHEL.gy + 1, 18, 5, '#dfe9ff', 0.32 * k); nDot(c, SHEL.x + 18, SHEL.top + 6, '#fff1d0', 8, 0.4 * k);
  }
  // -51 : lanterne basse sur le nom tracé dans le sable, lisible la nuit
  { const nx = Math.max(84, Math.min(132, W * 0.34)); pool(c, nx + 34, RH - 13, 58, 14, '#ffe2b0', 0.68 * k); nDot(c, nx + 4, RH - 24, '#ffd27a', 8, 0.8 * k); }
  // cabine : guichet chaud, porte, flaque devant
  const bt = g.bt; c.fillStyle = 'rgba(255,190,110,' + (0.5 * k) + ')'; c.fillRect(bt.x + 20, bt.y + KSIGN + 6, bt.w - 25, 6.4);
  c.fillStyle = 'rgba(255,196,120,' + (0.32 * k) + ')'; c.fillRect(bt.x + 5.4, bt.y + bt.h - 17.6, 8.4, 6.4);
  nDot(c, bt.x + 20 + (bt.w - 25) / 2, bt.y + KSIGN + 10, '#ffcf8a', 15, 0.32 * k); pool(c, bt.x + bt.w * 0.45, bt.y + bt.h + 3, bt.w * 0.62, 6, '#ffbf72', 0.34 * k);
  // eau : chemin de lune, reflets des feux de l'aire de destination et du large
  if (sea) {
    c.fillStyle = 'rgba(196,210,255,' + (0.3 * LT.star) + ')'; for (let s = 0; s < 22; s++) { const t = R(), yy = hz + 2 + t * (RH - hz - 4), sp = 5 + t * 20; c.fillRect(W * 0.74 + (R() - 0.5) * 2 * sp, yy, 2 + R() * 7 * (0.4 + t), 0.7); }
    if (WATERY[lk]) { waterStreak(c, pd.x - pd.r * 0.7, pd.y + 6, Math.min(RH - 2, pd.y + 46), '#5cff8c', 0.35 * k, 2, R); waterStreak(c, pd.x + pd.r * 0.7, pd.y + 6, Math.min(RH - 2, pd.y + 46), '#5cff8c', 0.3 * k, 2, R); waterStreak(c, pd.x, pd.y + 8, Math.min(RH - 2, pd.y + 50), '#ffe2a8', 0.3 * k, 4, R); }
  }
  return n;
}
// ---- en-tête : arrière-plan (ciel peint + panorama étalonné), premier plan étalonné (accueil éclairé), lumières
function nightHeadV(W, Lo, q, th, P) {
  if (!headCache) return null;
  let v = headCache.nv; const ek = q * 2 + LT.eve; if (v && v.q === ek) return v;
  const H = Lo.head, HG = headGeo(Lo), dy = HG.dy, T = HG.T, tp = HG.tp, Gr = gradeAt(q, LT.eve), k = NK, sea = P.kind === 'coast' || P.kind === 'ocean', hz = (sea ? 159 : 182) + dy;
  if (!v) v = headCache.nv = { q: -1, bg: mk(W, H + 30), fg: mk(W, H), t: mk(W, H + 30) };
  v.q = ek;
  let c;
  const mx = 24, my = 112 + dy;
  if (q >= 12) {
    if (!headCache.ns) { NSKY = 1; try { headCache.ns = buildHead(W, th, P, Lo); } finally { NSKY = 0; } }
    gradeInto(v.t, headCache.ns, W, H + 30, Gr, 0, hz, HG.base + 6, W * 0.12);
    c = clearCv(v.bg); skyNight(c, W, 0, H + 30, hz, Gr.u, THK.indexOf(th) * 19 + 5, [mx, my], 110); c.drawImage(v.t.cv, 0, 0, W, H + 30);
  } else c = gradeInto(v.bg, headCache, W, H + 30, Gr, 0, hz, HG.base + 6, W * 0.12).c;
  if (k > 0.01) { // lumières lointaines : fenêtres des tours, villages, chemin de lune
    const R = rng(THK.indexOf(th) * 23 + 9); sv(c); c.globalCompositeOperation = 'lighter';
    const tw = headCache.towers;
    if (tw && tw.length) {
      for (let t = 0; t < tw.length; t++) { const [bx, by, bw, bh] = tw[t]; for (let yy = by + 4; yy < by + bh - 3; yy += 4.5) for (let xx = bx + 2; xx < bx + bw - 2; xx += 3.2) if (R() < 0.4) { c.fillStyle = R() < 0.7 ? 'rgba(255,206,120,' + (0.8 * k) + ')' : 'rgba(200,230,255,' + (0.6 * k) + ')'; c.fillRect(xx, yy, 1.3, 1.6); } }
      if (headCache.needle) { const nd = headCache.needle; nDot(c, nd[0], nd[1], '#ff3b30', 6, 0.9 * k); for (let yy = nd[1] + 30; yy < 180 + dy; yy += 9) { c.fillStyle = 'rgba(255,230,180,' + 0.7 * k + ')'; c.fillRect(nd[0] - 1.6 + (yy % 2), yy, 1, 1); } }
    } else {
      const vl = headCache.vl;
      if (vl && vl.length) for (let s = 0; s < vl.length; s += 2) { nDot(c, vl[s], vl[s + 1], s % 6 ? '#ffc870' : '#fff0c8', 2.6, 0.85 * k); c.fillStyle = 'rgba(255,236,190,' + (0.9 * k) + ')'; c.fillRect(vl[s] - 0.5, vl[s + 1] - 0.5, 1, 1);
        if (sea && vl[s + 1] < hz && R() < 0.5) waterStreak(c, vl[s], hz + 1, hz + 6 + R() * 6, '#ffc870', 0.35 * k, 1.2, R); }
      else { const yb = (P.kind === 'land' ? 186 : 160) + dy; for (let s = 0; s < 16; s++) { const xx = R() * W, yy = yb - 1 - R() * 6; nDot(c, xx, yy, '#ffd27a', 2.6, 0.75 * k); } }
    }
    if (sea && LT.star > 0) { c.fillStyle = 'rgba(214,226,255,' + (0.5 * LT.star) + ')'; for (let s = 0; s < 44; s++) { const t = R(), yy = hz + 1 + t * 30, sp = 3 + t * 22; c.fillRect(mx + (R() - 0.5) * 2 * sp, yy, 1.5 + R() * 6 * (0.4 + t), 0.8); } }
    rs(c);
  }
  // premier plan : étalonné ; l'accueil reste éclairé de l'intérieur (enseigne et afficheur lisibles)
  c = gradeInto(v.fg, headCache.fg, W, H, Gr, 0, HG.base - 40, HG.base + 24, W * 0.12).c;
  if (k > 0.01) {
    sv(c); rr(c, T.x - 6, T.y - 6, T.w + 12, T.h + 6, 3); c.clip(); c.globalAlpha = k; c.drawImage(headCache.fg.cv, 0, 0, W, H); c.globalAlpha = 1;
    c.globalCompositeOperation = 'multiply'; c.fillStyle = mix('#ffffff', '#f0d6bc', k); c.fillRect(T.x - 6, T.y - 6, T.w + 12, T.h + 6); rs(c);
    sv(c); c.globalCompositeOperation = 'lighter';
    const gx = T.x + 7, gw = T.w - 14, gt = T.y + tp.glassY, gh = T.h - tp.glassY - 2;
    c.fillStyle = vgrad(c, gt, gt + gh, ['rgba(255,190,110,0)', 'rgba(255,190,110,' + 0.22 * k + ')']); c.fillRect(gx, gt, gw, gh); // salle chaude
    pool(c, T.x + T.w / 2, T.y + T.h + 9, T.w * 0.7, 17, '#ffc27a', 0.42 * k); // lumière de la salle sur le parvis
    pool(c, T.x + 14, T.y + T.h + 3, 26, 6, '#ffe2b0', 0.3 * k); // porte
    for (const lx of [T.x - 6, T.x + 12]) drawCone(c, lx, T.y + tp.doorY - 3, 0, T.h - tp.doorY + 6, 16, 0.35 * k, 1); // spots de l'auvent
    // tour : vigie éclairée (vert d'ambiance des écrans)
    { const tx = HG.tx, ty = dy; c.fillStyle = 'rgba(160,255,214,' + 0.26 * k + ')'; poly(c, [102 + tx, 110 + ty, 135 + tx, 110 + ty, 130 + tx, 126 + ty, 107 + tx, 126 + ty]); c.fill(); nDot(c, 118 + tx, 118 + ty, '#b8ffe0', 16, 0.22 * k); }
    // feux bleus de voie de circulation, axe vert, flaques des lampadaires du tarmac
    for (let xx = 96; xx < W; xx += 22) { nDot(c, xx + 6, H - 4, '#4f9dff', 5, 0.75 * k); c.fillStyle = 'rgba(220,236,255,' + k + ')'; c.fillRect(xx + 5.5, H - 4.5, 1, 1); }
    for (let xx = (NOBUS ? nbHead(Lo).tugX0 : RD1 + 16); xx < W; xx += 30) { c.fillStyle = 'rgba(120,255,150,' + 0.75 * k + ')'; c.fillRect(xx, H - 15.4, 1.6, 1); }
    pool(c, HG.beacon.x + 6, HG.base + 22, 46, 12, '#ffd59a', 0.22 * k);
    for (const fx of [0.32, 0.78]) { pool(c, W * fx, H - 26, 40, 11, '#ffcf8a', 0.26 * k); }
    if (NOBUS) { const N = nbHead(Lo); if (N.ok) { c.fillStyle = 'rgba(140,200,255,' + (0.1 * k) + ')'; c.fillRect(N.b0, N.yL - 3, N.b1 - N.b0, H - N.yL + 3); pool(c, N.wk1 + 10, N.yL, 34, 10, '#ffe6b8', 0.3 * k); } }
    else pool(c, Lo.colX + 6, Lo.shPad.y + 6, 36, 11, '#ffe6b8', 0.3 * k);
    rs(c);
  }
  return v;
}
// variante étalonnée (nuit, crépuscule) d'un sprite en cache : un seul pas gardé par sprite
let TINT = 0;
function tintOf(o) {
  if (!o || GQ <= 0 || !TINT) return o;
  const ek = GQ * 2 + LT.eve, n = o.ntv; if (n && n.nq === ek) return n;
  const Gr = gradeAt(GQ, LT.eve), v = mk(o.w, o.h), c = v.c; c.drawImage(o.cv, 0, 0, o.w, o.h);
  if (Gr.ds > 0.01) { c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,' + Gr.ds.toFixed(3) + ')'; c.fillRect(0, 0, o.w, o.h); }
  c.globalCompositeOperation = 'multiply'; c.fillStyle = mix(Gr.mid, '#ffffff', 0.12); c.fillRect(0, 0, o.w, o.h);
  if (Gr.lift > 0.01) { c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(46,62,130,' + Gr.lift.toFixed(3) + ')'; c.fillRect(0, 0, o.w, o.h); }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(o.cv, 0, 0, o.w, o.h); c.globalCompositeOperation = 'source-over';
  for (const kk in o) if (!(kk in v) && kk !== 'ntv' && kk !== 'mir' && kk !== 'left' && kk !== 'rot' && kk !== 'mxc' && kk !== 'c') v[kk] = o[kk];
  v.nq = ek; v.base = o; o.ntv = v; return v;
}
// vie du panorama (bateaux, voitures, télécabine) : sur une bande hors écran, assombrie comme le décor
let ambO = null;
function headAmbGraded(c, W, th, P, dy, clock) {
  const y0 = 86 + dy, h = 124;
  if (!ambO || ambO.w !== W) ambO = mk(W, h);
  const q = clearCv(ambO); q.translate(0, -y0); drawHeadAmb(q, W, th, P, dy, clock);
  const Gr = gradeAt(GQ, LT.eve); q.setTransform(DPR, 0, 0, DPR, 0, 0);
  q.globalCompositeOperation = 'source-atop'; q.fillStyle = hexA(Gr.mid, 0.25 + 0.6 * LT.u); q.fillRect(0, 0, W, h); q.globalCompositeOperation = 'source-over';
  c.drawImage(ambO.cv, 0, y0, W, h);
}
// ---- météo : sprites en cache (bancs de brume / voile de sable, rayons de la fenêtre météo)
function fogSpr(W, h, col, seed, wash) {
  const key = 'fog' + W + '|' + h + col + seed + wash; let o = spr.get(key); if (o) return o;
  o = mk(W, h); const c = o.c, R = rng(seed * 17 + h);
  if (wash) { c.fillStyle = h > RH ? vgrad(c, 0, h, [wash, wash, 'rgba(0,0,0,0)']) : wash; c.fillRect(0, 0, W, h); }
  const n = Math.round(9 * h / RH) + 3;
  for (let q = 0; q < n; q++) {
    const x = R() * W, y = h * (0.12 + R() * 0.82), r = 34 + R() * 46, a = 0.35 + R() * 0.35;
    for (const dx of [-W, 0, W]) { sv(c); c.translate(x + dx, y); c.scale(1, 0.32); c.fillStyle = rg(c, 0, 0, r, [hexA(col, a), hexA(col, a * 0.5), hexA(col, 0)]); c.fillRect(-r, -r, r * 2, r * 2); rs(c); }
  }
  spr.set(key, o); return o;
}
function rainSpr(W, h, fx) {
  const key = 'rain' + W + '|' + h + fx; let o = spr.get(key); if (o) return o;
  o = mk(W, h); const c = o.c, R = rng(h + fx.length * 7), n = Math.round((fx === 'rain' ? 44 : fx === 'gale' ? 34 : 24) * Math.min(1.6, h / RH) * W / 390);
  const dx = fx === 'rain' ? -2.5 : -7, len = fx === 'rain' ? 11 : 9;
  c.strokeStyle = 'rgba(206,222,242,.55)'; c.lineWidth = 1; c.beginPath();
  for (let q = 0; q < n; q++) { const xx = R() * (W + 10), yy = R() * h; for (const oy of [-h, 0, h]) { c.moveTo(xx, yy + oy); c.lineTo(xx + dx, yy + oy + len); } }
  c.stroke(); spr.set(key, o); return o;
}
const WASH = { fog: 'rgba(196,205,214,.42)', rain: 'rgba(26,36,56,.34)', sand: 'rgba(178,112,46,.32)', gust: 'rgba(52,78,104,.2)', gale: 'rgba(28,42,60,.32)', willi: 'rgba(38,52,70,.28)' };
const frac = v => v - Math.floor(v);
// effet météo dans le rectangle (0, y0, W, h) ; a : intensité 0..1 ; gY : hauteur du sol dans le rectangle
function wxFx(c, fx, a, y0, W, h, clock, seed, water) {
  if (a <= 0.01) return;
  const dens = Math.min(1.5, h / RH), big = h > RH;
  if (fx === 'fog' || fx === 'sand') { // voile + bancs en un seul calque qui dérive (deux moitiés jointives)
    const nf = NQ / 10, sp = fogSpr(W, h, nf ? mix(fx === 'fog' ? '#eef2f5' : '#dca868', '#26304f', 0.62 * nf) : fx === 'fog' ? '#eef2f5' : '#dca868', 1, nf > 0.3 ? (fx === 'fog' ? 'rgba(52,64,92,.42)' : 'rgba(84,62,48,.38)') : WASH[fx]);
    const o1 = Math.round(((clock * (fx === 'sand' ? 46 : 8) + seed * 53) % W) * DPR) / DPR;
    c.globalAlpha = a; if (o1 > 0) c.drawImage(sp.cv, (W - o1) * DPR, 0, o1 * DPR, h * DPR, 0, y0, o1, h); c.drawImage(sp.cv, 0, 0, (W - o1) * DPR, h * DPR, o1, y0, W - o1, h);
  } else { c.globalAlpha = a; c.fillStyle = big ? vgrad(c, y0, y0 + h, [WASH[fx], WASH[fx], 'rgba(0,0,0,0)']) : WASH[fx] || WASH.fog; c.fillRect(0, y0, W, h); }
  if (REDUCED) { c.globalAlpha = 1; return; }
  if (fx === 'sand') { // grains chassés par le vent
    c.globalAlpha = a; c.fillStyle = 'rgba(246,214,160,.75)'; const n = Math.round(34 * dens);
    for (let q = 0; q < n; q++) { const s1 = frac(q * 0.618 + seed * 0.13), s2 = frac(q * 0.414 + 0.3), xx = frac(s1 + clock * (0.5 + s2 * 0.6)) * (W + 30) - 15, yy = y0 + 4 + s2 * (h - 8) + Math.sin(clock * 3 + q) * 2; c.fillRect(xx, yy, 5 + s1 * 9, 1); }
  }
  if (fx === 'rain' || fx === 'gale' || fx === 'willi') { // pluie (oblique par vent fort) : texture de gouttes en cache qui défile
    const rs0 = rainSpr(W, h, fx), oy = Math.round(((clock * (fx === 'rain' ? 1.6 : 2.1) * RH) % h) * DPR) / DPR;
    c.globalAlpha = a; if (oy > 0) c.drawImage(rs0.cv, 0, (h - oy) * DPR, W * DPR, oy * DPR, 0, y0, W, oy); c.drawImage(rs0.cv, 0, 0, W * DPR, (h - oy) * DPR, 0, y0 + oy, W, h - oy);
    c.fillStyle = 'rgba(220,232,248,.55)'; // éclaboussures au sol
    for (let q = 0; q < Math.round(6 * dens); q++) { const s1 = frac(q * 0.73 + seed * 0.21), ph = frac(clock * 2.2 + q * 0.37), xx = s1 * W, yy = y0 + h * (0.66 + frac(q * 0.29) * 0.3); if (ph < 0.5) { const r = 1 + ph * 6; c.fillRect(xx - r, yy, r * 2, 0.8); c.fillRect(xx - 0.4, yy - 2 - ph * 3, 0.8, 1.6); } }
  }
  if (fx === 'gust' || fx === 'gale' || fx === 'willi') { // rafales
    const n = Math.round((fx === 'willi' ? 7 : fx === 'gust' ? 8 : 5) * dens) + 1;
    c.globalAlpha = a; c.strokeStyle = 'rgba(255,255,255,.72)'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath();
    for (let q = 0; q < n; q++) {
      const s1 = frac(q * 0.618 + seed * 0.29), s2 = frac(q * 0.414 + 0.3), per = 1.6 + s2 * 1.2, ph = frac((clock + q * 0.9 + seed) / per);
      if (ph > 0.7) continue;
      const u = ph / 0.7, xx = -70 + u * (W + 140), yy = y0 + 8 + s1 * (h - 16), L = 30 + s2 * 34;
      c.moveTo(xx, yy); c.quadraticCurveTo(xx + L * 0.5, yy - 4, xx + L, yy + Math.sin(u * 7) * 2);
      if (fx === 'willi' && q % 2 === 0) { c.moveTo(xx + L + 6, yy - 4); c.arc(xx + L, yy - 4, 6, 0, PI * 1.5, false); }
    }
    c.stroke();
    if (water || fx !== 'gust') { // embruns soulevés
      c.fillStyle = 'rgba(246,250,255,.7)';
      for (let q = 0; q < Math.round(9 * dens); q++) { const s1 = frac(q * 0.57 + seed * 0.19), ph = frac(clock * 0.9 + q * 0.23), xx = frac(s1 + ph * 0.4) * W, yy = y0 + h * (0.62 + frac(q * 0.37) * 0.3) - ph * 14; c.globalAlpha = a * 0.7 * (1 - ph); ell(c, xx, yy, 2 + ph * 6, 1 + ph * 2); c.fill(); }
    }
  }
  c.globalAlpha = 1;
}
function wxRays(c, r, y0, W, h, clock, ch) { // ch : hauteur du ciel à éclairer (les rayons ne touchent ni le sol, ni la route, ni la cabine) // fenêtre météo : faisceaux de lumière (aplats, seuls les faisceaux sont peints)
  if (r <= 0.01) return;
  const sx = W * 0.12, sy = y0 - h * 0.25, L = Math.hypot(W, h) * 0.95, a = r * (0.75 + 0.25 * Math.sin(clock * 1.3)) * (1 - 0.5 * NK);
  sv(c); c.beginPath(); c.rect(0, y0, W, ch || h); c.clip();
  for (let p = 0; p < 1; p++) {
    const L0 = 0, L1 = L * 0.8; c.fillStyle = 'rgba(255,242,200,.32)'; c.globalAlpha = a; c.beginPath();
    for (let q = 0; q < 5; q++) { const a0 = 0.25 + q * 0.2, w = 0.05 + (q % 3) * 0.025, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a0 + w), s1 = Math.sin(a0 + w);
      c.moveTo(sx + c0 * L0, sy + s0 * L0); c.lineTo(sx + c0 * L1, sy + s0 * L1); c.lineTo(sx + c1 * L1, sy + s1 * L1); c.lineTo(sx + c1 * L0, sy + s1 * L0); c.closePath(); }
    c.fill();
  }
  rs(c); c.globalAlpha = 1;
}
// ---- file des lumières dynamiques (remplie pendant le dessin du décor, vidée par la passe de lumières)
const LQ = []; let lqN = 0;
for (let k = 0; k < 64; k++) LQ.push({ t: 0, x: 0, y: 0, dir: 1, s: 1, g: null, land: 0, seed: 0, x2: 0, y2: 0, a: 1 });
function lqAdd(t, x, y, dir, s, g, land, seed, x2, y2, a) {
  if (lqN >= LQ.length) return; const L = LQ[lqN++];
  L.t = t; L.x = x; L.y = y; L.dir = dir; L.s = s; L.g = g; L.land = land; L.seed = seed; L.x2 = x2 || 0; L.y2 = y2 || 0; L.a = a == null ? 1 : a;
}
let LIGHT_OP = 'lighter';
function lightPass(c, clock) {
  const k = NK; if (k <= 0.02) { lqN = 0; return; }
  c.globalCompositeOperation = LIGHT_OP;
  for (let q = 0; q < lqN; q++) {
    const L = LQ[q], d = L.dir < 0 ? -1 : 1;
    if (L.t === 0) { // hélicoptère : feux de position (vert tribord visible quand il va à droite, rouge bâbord sinon), feu de queue, anticollision, flashs, phare
      const g = L.g, s = L.s, fd = clamp(L.dir, -1, 1); if (!g) continue; // fd = cos du cap : les feux suivent le virage en volume
      // feux de position réglementaires : rouge à gauche (bâbord), vert à droite (tribord) ; le feu du côté visible brille, celui du flanc opposé pointe à peine au bout de l'autre empennage
      glowAt(c, d > 0 ? '#3dff7a' : '#ff4a3a', L.x + fd * g.gx * s, L.y + g.gy * s, 6 * s, 0.95 * k);
      glowAt(c, d > 0 ? '#ff4a3a' : '#3dff7a', L.x + fd * (g.gx + 1.6) * s, L.y + (g.gy - 1.4) * s, 3.4 * s, 0.45 * k);
      if (g.win && g.win.length) { const wv = g.win[0]; glowAt(c, '#ffc27a', L.x + fd * (wv[0] + wv[2] / 2) * s, L.y + (wv[1] + wv[3] / 2) * s, 7 * s, 0.32 * k); } // cabine éclairée (halo)
      glowAt(c, '#ffffff', L.x + fd * g.sx * s, L.y + (g.sy + 0.8) * s, 3.6 * s, 0.7 * k);
      const bp = (clock * 1.25 + L.seed * 0.29) % 1; if (bp < 0.16) { const f = 1 - bp / 0.16; glowAt(c, '#ff3b30', L.x + fd * g.bx * s, L.y + g.by * s, 13 * s, k * f); glowAt(c, '#ff3b30', L.x + fd * g.b2x * s, L.y + g.b2y * s, 10 * s, k * f); }
      const fp = (clock * 0.8 + L.seed * 0.53) % 1; if (fp < 0.05 || (fp > 0.1 && fp < 0.15)) glowAt(c, '#ffffff', L.x + fd * g.sx * s, L.y + g.sy * s, 14 * s, k);
      if (L.land) { const nx = L.x + fd * 15 * s, ny = L.y + 5 * s, la = 0.35 + 0.65 * Math.abs(fd); glowAt(c, '#fff6dc', nx, ny, 7 * s, k); drawCone(c, nx, ny, -0.5 * d, 56 * s, 34 * s, 0.5 * k * la); pool(c, nx + fd * 22 * s, ny + 40 * s, 22 * s, 6 * s, '#fff2d0', 0.22 * k * la); }
    } else if (L.t === 1) { // minibus : phares (vers le bas) ou feux arrière + faisceau vers le haut
      if (L.land === 0) { glowAt(c, '#fff4d6', L.x - 7.4, L.y - 8.4, 6.5, k); glowAt(c, '#fff4d6', L.x + 7.4, L.y - 8.4, 6.5, k); drawCone(c, L.x, L.y - 7, 0, 64, 44, 0.42 * k * L.a); pool(c, L.x, L.y + 30, 22, 9, '#fff2d6', 0.2 * k * L.a); }
      else { glowAt(c, '#ff3b30', L.x - 8.6, L.y - 9.9, 7, 0.9 * k); glowAt(c, '#ff3b30', L.x + 8.6, L.y - 9.9, 7, 0.9 * k); drawCone(c, L.x + 16, L.y - 34, PI, 50, 34, 0.32 * k * L.a); }
    } else if (L.t === 2) { // lampe torche / baladeuse du mécanicien
      const ang = Math.atan2(L.x2 - L.x, L.y2 - L.y); drawCone(c, L.x, L.y, -ang, Math.hypot(L.x2 - L.x, L.y2 - L.y) + 6, 14, 0.7 * k * L.a);
      glowAt(c, '#fff0c8', L.x2, L.y2, 10, 0.6 * k * L.a);
    } else if (L.t === 3) { // projecteur du secours vers le sol
      const ang = Math.atan2(L.x2 - L.x, L.y2 - L.y), len = Math.hypot(L.x2 - L.x, L.y2 - L.y);
      drawCone(c, L.x, L.y, -ang, len + 10, 46, 0.6 * k * L.a); sv(c); c.translate(L.x2, L.y2); c.scale(1, 0.34); glowAt(c, '#fff6dc', 0, 0, 30, 0.6 * k * L.a); rs(c);
    }
  }
  lqN = 0; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}
// ---- carnet technique : scène d'atelier (rotor arrêté, chaussettes de pales, capot ouvert, mécanicien sur passerelle)
function shelter(c, x, gy, s, dir, front) {
  const x0 = x + dir * -36 * s, x1 = x + dir * 26 * s, top = gy - 34 * s, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
  if (!front) {
    c.fillStyle = 'rgba(236,240,244,.55)'; c.beginPath(); c.moveTo(lo - 2, gy - 18 * s); c.quadraticCurveTo(lo, top, (lo + hi) / 2, top); c.quadraticCurveTo(hi, top, hi + 2, gy - 18 * s); c.lineTo(hi + 2, gy - 22 * s); c.lineTo(lo - 2, gy - 22 * s); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(70,80,90,.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(lo + 3, gy - 3); c.lineTo(lo + 3, gy - 18 * s); c.quadraticCurveTo(lo + 4, top - 3, (lo + hi) / 2, top - 3); c.quadraticCurveTo(hi - 4, top - 3, hi - 3, gy - 18 * s); c.lineTo(hi - 3, gy - 3); c.stroke();
  } else {
    c.strokeStyle = '#8b96a0'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(lo - 2, gy + 1); c.lineTo(lo - 2, gy - 18 * s); c.quadraticCurveTo(lo, top, (lo + hi) / 2, top); c.quadraticCurveTo(hi, top, hi + 2, gy - 18 * s); c.lineTo(hi + 2, gy + 1); c.stroke();
    c.strokeStyle = 'rgba(139,150,160,.6)'; c.lineWidth = 0.8; c.beginPath(); for (let q = 1; q < 4; q++) { const xx = lerp(lo, hi, q / 4); c.moveTo(xx, top + 1 + Math.abs(q - 2) * 2.5 * s); c.lineTo(xx, top - 2); } c.stroke();
    c.fillStyle = '#e4580b'; c.fillRect(lo - 3, gy - 1, 3, 2); c.fillRect(hi + 1, gy - 1, 3, 2);
  }
}
function mxStatic(c, sp, x, gy, dir, kid) {
  const s = sp.s, g = sp.g, y = gy - 12.5 * s, gv = kid === 'gv';
  if (gv) shelter(c, x, gy, s, dir, false);
  // amarrage des pales : sangles jusqu'aux piquets
  const hx = g.hx, hy = g.hy + 1.2, R = g.R * 0.97;
  c.strokeStyle = 'rgba(242,194,48,.95)'; c.lineWidth = 0.8; c.beginPath();
  for (const sg of [-1, 1]) { const tx = x + dir * (hx + sg * R) * s, ty = y + hy * s; c.moveTo(tx, ty + 0.5); c.lineTo(tx + dir * sg * 2.5, gy + 1); }
  c.stroke();
  drawHeli(c, sp, x, y, dir, 0, false, 0, 0);
  sv(c); c.translate(x, y); c.scale(dir * s, s);
  // chaussettes de pales (rouges, bande blanche)
  for (const sg of [-1, 1]) { const tx = hx + sg * R, x0 = sg > 0 ? tx - 7 : tx; c.fillStyle = '#d3262e'; rr(c, x0, hy - 1.4, 7, 2.8, 1.2); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(x0 + (sg > 0 ? 1.2 : 4.6), hy - 1.4, 1.2, 2.8); }
  c.fillStyle = '#2b3238'; for (const sg of [-1, 1]) { const tx = hx + sg * R; c.fillRect(tx + sg * 2.5 - 1, 12.2, 2, 1.4); }
  // capot moteur ouvert : baie sombre + panneau relevé
  const cw = g.cowl;
  c.fillStyle = '#20262b'; rr(c, cw[0] + 0.8, cw[1] + 0.3, cw[2] - 1.6, cw[3] - 0.4, 1); c.fill();
  c.fillStyle = '#9aa4ac'; for (let q = 0; q < 3; q++) c.fillRect(cw[0] + 2.4 + q * (cw[2] - 4) / 3, cw[1] + 0.9, 1.6, cw[3] - 1.5);
  c.fillStyle = '#c8823a'; c.fillRect(cw[0] + 2, cw[1] + cw[3] - 1.6, cw[2] - 4, 0.8);
  poly(c, [cw[0] + 0.6, cw[1] + 0.2, cw[0] + cw[2] - 0.6, cw[1] + 0.2, cw[0] + cw[2] - 2.4, cw[1] - cw[3] * 1.55, cw[0] + 2.2, cw[1] - cw[3] * 1.7]);
  c.fillStyle = vgrad(c, cw[1] - cw[3] * 1.7, cw[1], ['#f2f4f6', '#b8c1c8']); c.fill(); c.strokeStyle = 'rgba(30,40,50,.5)'; c.lineWidth = 0.5; c.stroke();
  c.strokeStyle = '#59636b'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(cw[0] + cw[2] * 0.5, cw[1] + 0.4); c.lineTo(cw[0] + cw[2] * 0.55, cw[1] - cw[3] * 1.3); c.stroke();
  // cales jaunes
  c.fillStyle = '#f2c230';
  if (g.gear === 's') { poly(c, [-12.5, 12.6, -9.5, 12.6, -9.5, 10.4]); c.fill(); poly(c, [17.5, 12.6, 14.5, 12.6, 14.5, 10.4]); c.fill(); }
  else for (const w of g.wh) { poly(c, [w[0] - w[2] - 2.6, w[1] + w[2] + 0.2, w[0] - w[2] + 0.2, w[1] + w[2] + 0.2, w[0] - w[2] + 0.2, w[1] + w[2] - 2]); c.fill(); }
  rs(c);
  // passerelle de travail + mécanicien (lampe torche vers la baie moteur) + caisse à outils
  const cx = x + dir * (cw[0] - 1.5) * s, pY = y + (cw[1] + cw[3] + 2.6) * s, fs = Math.max(0.74, s * 1.02);
  c.strokeStyle = '#5b6670'; c.lineWidth = 1.1; c.beginPath();
  c.moveTo(cx - 4.5, pY); c.lineTo(cx - 5.5, gy + 1); c.moveTo(cx + 4.5, pY); c.lineTo(cx + 5.5, gy + 1); c.moveTo(cx - 5, (pY + gy) / 2); c.lineTo(cx + 5, (pY + gy) / 2);
  const lx = cx - dir * 7.5; c.moveTo(cx - dir * 4.5, pY); c.lineTo(lx, gy + 1); for (let q = 1; q < 3; q++) { const u = q / 3; c.moveTo(lerp(cx - dir * 4.5, lx, u) - 0.5, lerp(pY, gy + 1, u)); c.lineTo(lerp(cx - dir * 4.5, lx, u) + dir * 3.2, lerp(pY, gy + 1, u)); } c.stroke();
  c.fillStyle = '#e4580b'; c.fillRect(cx - 6, pY - 1.4, 12, 1.8); c.fillStyle = '#f2c230'; c.fillRect(cx - 6, pY - 3.6, 0.9, 2.4); c.fillRect(cx + 5.1, pY - 3.6, 0.9, 2.4);
  const tbx = x - dir * (g.gear === 's' ? 22 : 20) * s; // caisse à outils rouge au pied de la queue
  c.fillStyle = 'rgba(10,16,22,.25)'; ell(c, tbx + 1, gy + 1, 5, 1.2); c.fill();
  c.fillStyle = '#c62828'; rr(c, tbx - 3.5, gy - 3.6, 7, 3.8, 0.8); c.fill(); c.fillStyle = '#8e1b1b'; c.fillRect(tbx - 3.5, gy - 2.2, 7, 0.7);
  c.strokeStyle = '#2b3238'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(tbx - 1.8, gy - 3.6); c.lineTo(tbx - 1.8, gy - 4.8); c.lineTo(tbx + 1.8, gy - 4.8); c.lineTo(tbx + 1.8, gy - 3.6); c.stroke();
  if (gv) shelter(c, x, gy, s, dir, true);
}
function mxScene(c, sp, x, gy, dir, kid, clock, seed, alpha) {
  const s = sp.s, g = sp.g, y = gy - 12.5 * s, cw = g.cowl, key = kid + '|' + dir + '|' + DPR;
  if (!sp.mxc) sp.mxc = new Map();
  let o = sp.mxc.get(key);
  if (!o) { o = mk(110, 70); o.ox = 55; o.oy = 56; const q = o.c; sv(q); mxStatic(q, sp, o.ox, o.oy, dir, kid); rs(q); o.c = null; sp.mxc.set(key, o); }
  if (alpha < 1) c.globalAlpha = alpha;
  c.drawImage(o.cv, x - o.ox, gy - o.oy, o.w, o.h);
  // mécanicien sur la passerelle, lampe torche vers la baie moteur
  const cx = x + dir * (cw[0] - 1.5) * s, pY = y + (cw[1] + cw[3] + 2.6) * s, fs = Math.max(0.74, s * 1.02);
  const mf = NOTERM ? (CW.hangarF && seed === CW.hangarI * 7 ? CW.hangarF : STAFF0.mech) : STAFF.mech; // v7.5 : la mécanicienne affectée (poste 'hangar') travaille sur l'appareil de sa ligne
  drawFig(c, mf, 'idle', (clock / 2.6 + seed * 0.13) % 1, 8, cx, pY - 1.4, PH, dir, fs);
  if (mf !== STAFF0.mech && mf.cid) { crewSeen(mf, cx, pY - 1.4, fs); CW.hangarAt = FRN; nameQ(mf, cx, pY - 1.4, 2, lastW - 2); }
  const hx2 = cx + dir * 4 * fs, hy2 = pY - 9 * fs, bx = x + dir * (cw[0] + cw[2] * 0.55) * s, by = y + (cw[1] + cw[3] * 0.5) * s, fl = 0.8 + 0.2 * Math.sin(clock * 23 + seed);
  c.fillStyle = 'rgba(255,246,206,' + (0.5 * fl) + ')'; poly(c, [hx2, hy2 - 0.7, hx2, hy2 + 0.7, bx + dir * 2.4, by + 2.8, bx - dir * 2.4, by - 2.8]); c.fill(); c.fillStyle = '#fff6d0'; circ(c, hx2, hy2, 1); c.fill();
  if (NK > 0.05) lqAdd(2, hx2, hy2, dir, 1, null, 0, seed, bx, by, alpha);
  c.globalAlpha = 1;
}
// reflet qui balaie l'appareil remis en service (u : 0..1)
const swTmp = { o: null };
function mxSweep(c, sp, x, y, dir, u, a) {
  if (u <= 0 || u >= 1 || a <= 0.01) return;
  let o = swTmp.o; if (!o || o.cv.width < sp.cv.width || o.cv.height < sp.cv.height) { o = swTmp.o = { cv: document.createElement('canvas') }; o.cv.width = sp.cv.width + 8; o.cv.height = sp.cv.height + 8; o.c = o.cv.getContext('2d'); }
  const q = o.c, Wd = sp.cv.width, Hd = sp.cv.height; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, o.cv.width, o.cv.height);
  q.drawImage(sp.cv, 0, 0); q.globalCompositeOperation = 'source-atop';
  const bx = lerp(-Wd * 0.3, Wd * 1.3, u), bw = Wd * 0.16, g = q.createLinearGradient(bx - bw, 0, bx + bw, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  q.setTransform(1, 0, -0.5, 1, Hd * 0.25, 0); q.fillStyle = g; q.fillRect(bx - bw, 0, bw * 2, Hd); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over';
  sv(c); c.globalAlpha = a; c.translate(x, y); if (dir < 0) c.scale(-1, 1);
  c.drawImage(o.cv, 0, 0, Wd, Hd, -sp.ox, -sp.oy, sp.w, sp.h); rs(c); c.globalAlpha = 1;
}
// emplacement d'atelier à droite de l'hélisurface (l'aire reste libre pour les autres appareils)
function mxSpot(row, W) {
  const s = W >= 360 ? 0.7 : 0.6;
  return { x: row.padX + 66, gy: row.y + 77, s };
}
// badge clé (zone de toucher fournie par le moteur) : orange quand la visite est due, anneau de progression pendant la visite
function wrench(c, cx, cy, s, bg) {
  sv(c); c.translate(cx, cy); c.rotate(-PI / 4); c.scale(s, s);
  c.fillStyle = '#ffffff'; rr(c, -1.5, -1.5, 3, 9.5, 1.4); c.fill(); circ(c, 0, -4.4, 3.6); c.fill();
  c.fillStyle = bg; c.fillRect(-1.25, -8.6, 2.5, 3.4); rs(c);
}
function mxBadge(c, r, k, clock) { // étiquette de maintenance (carton à œillet) accrochée au crochet du potelet : orange = visite à lancer
  if (!r || !(r.w > 0)) return;
  const on = MX.on[k], due = MX.due[k], dn = since(MX.done[k]); if (!on && !due && dn > 1.2) return;
  const bus = k >= 10, hx = bus ? r.x + r.w / 2 : r.x + r.w / 2, hy = bus ? r.y + 3 : r.y + 6.8;
  const tw = 15, tl = 20, sw = Math.sin(clock * 1.7 + k) * 0.06, bg = on ? '#2b3036' : dn <= 1.2 ? '#2f9e57' : ACC;
  if (bus) { c.fillStyle = '#4a545c'; c.fillRect(hx - 0.6, r.y, 1.2, 4); } // suspente sous le support du minibus
  if (due) { const p = (clock * 0.9) % 1; circ(c, hx, hy + 13, 9 + p * 8); c.strokeStyle = 'rgba(228,88,11,' + (0.55 * (1 - p)) + ')'; c.lineWidth = 1.4; c.stroke(); }
  sv(c); c.translate(hx, hy); c.rotate(sw);
  c.strokeStyle = 'rgba(235,228,210,.95)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 3); c.stroke(); // ficelle
  const tag = () => { c.beginPath(); c.moveTo(-tw / 2 + 4, 3); c.lineTo(tw / 2 - 4, 3); c.lineTo(tw / 2, 7); c.lineTo(tw / 2, 3 + tl - 1.5); c.quadraticCurveTo(tw / 2, 3 + tl, tw / 2 - 1.5, 3 + tl); c.lineTo(-tw / 2 + 1.5, 3 + tl); c.quadraticCurveTo(-tw / 2, 3 + tl, -tw / 2, 3 + tl - 1.5); c.lineTo(-tw / 2, 7); c.closePath(); };
  sv(c); softShadow(c, 0.35, 2.5, 1.2); tag(); c.fillStyle = bg; c.fill(); rs(c);
  tag(); c.fillStyle = vgrad(c, 3, 3 + tl, ['rgba(255,255,255,.16)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.14)']); c.fill();
  c.strokeStyle = on ? 'rgba(195,201,207,.8)' : 'rgba(0,0,0,.3)'; c.lineWidth = 0.8; c.stroke();
  circ(c, 0, 6.4, 1.8); c.fillStyle = '#c3c9cf'; c.fill(); circ(c, 0, 6.4, 0.9); c.fillStyle = '#16181b'; c.fill();
  const my = 14.5;
  if (on) { wrench(c, 0, my - 1, 0.62, bg); rr(c, -5.5, 3 + tl - 4.5, 11, 2.4, 0.8); c.fillStyle = 'rgba(0,0,0,.6)'; c.fill(); c.fillStyle = SIGN_Y; c.fillRect(-5.1, 3 + tl - 4.1, 10.2 * Math.max(0.04, MX.prog[k]), 1.6); }
  else if (dn <= 1.2) { c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-3.4, my + 0.3); c.lineTo(-1, my + 2.6); c.lineTo(3.6, my - 2.6); c.stroke(); }
  else wrench(c, 0, my, 0.72, bg);
  rs(c);
}
// coche verte sur la pastille du nom tant que le bonus de visite est actif
function mxCheck(c, r, clock) { // bonus de visite actif : petite étiquette verte « en état de vol » sur le potelet
  if (!r) return;
  const cx = r.x + r.w / 2 - 4 + 4, y0 = r.y + 6;
  c.strokeStyle = 'rgba(235,228,210,.9)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(cx, y0 - 0.5); c.lineTo(cx + 0.6, y0 + 2); c.stroke();
  rr(c, cx - 4, y0 + 2, 9, 11, 1.5); c.fillStyle = '#2f9e57'; c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.8; c.stroke();
  c.strokeStyle = '#ffffff'; c.lineWidth = 1.3; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(cx - 2, y0 + 7.6); c.lineTo(cx - 0.3, y0 + 9.3); c.lineTo(cx + 2.6, y0 + 5.6); c.stroke();
}
function mxDoneText(k, x, y, rise) { if (MX.told[k]) return; MX.told[k] = 1; text(x, y, 'Remis en service', '#a8f0b4', false, rise == null ? 14 : rise); burst(x, y + 10, 'sparkle'); }
// minibus en visite : garé au poste, capot avant ouvert, mécanicien, cônes
function busMx(c, x, gy, parked, clock) {
  if (parked) {
    c.fillStyle = '#20262b'; rr(c, x - 7.5, gy - 11.5, 15, 4.2, 1); c.fill();
    poly(c, [x - 8.2, gy - 11.4, x + 8.2, gy - 11.4, x + 7, gy - 19.6, x - 7, gy - 19]); c.fillStyle = vgrad(c, gy - 20, gy - 11, ['#ffffff', '#c9d1d7']); c.fill(); c.strokeStyle = 'rgba(30,40,50,.45)'; c.lineWidth = 0.5; c.stroke();
    c.strokeStyle = '#59636b'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x + 5, gy - 11.4); c.lineTo(x + 5.6, gy - 18.6); c.stroke();
  }
  const mxx = x - 15, fy = gy + 2;
  c.fillStyle = '#e4580b'; for (const cx of [x - 26, x + 15]) { poly(c, [cx - 2.6, fy + 1, cx + 2.6, fy + 1, cx + 0.8, fy - 6, cx - 0.8, fy - 6]); c.fill(); }
  c.fillStyle = '#ffffff'; for (const cx of [x - 26, x + 15]) c.fillRect(cx - 1.4, fy - 3.4, 2.8, 1.1);
  c.fillStyle = '#c62828'; rr(c, mxx - 9, fy - 3.8, 7, 3.8, 0.8); c.fill(); c.fillStyle = '#8e1b1b'; c.fillRect(mxx - 9, fy - 2.4, 7, 0.7);
  drawFig(c, STAFF.mech, 'idle', (clock / 2.6) % 1, 8, mxx, fy, PH, 1, 0.92);
}
function footUI(c, G, b, fy, W) {
  const nO = G.openRoutes(b), mx = G.maxRoutes(b);
  if (!(nO >= mx && mx < 10)) return;
  // palissade de chantier (planches crème, poteaux, bande rouge et blanche) : message peint au pochoir, contrasté
  const a = nO >= 10 ? 'TOUTES LES LIGNES SONT OUVERTES' : 'AGRANDIS LA BASE', s2 = nO >= 10 ? '' : 'pour débloquer la ligne ' + (mx + 1);
  const x0 = 10, x1 = W - 132, y0 = fy + 90, h = s2 ? 36 : 24, w = x1 - x0; if (w < 120) return;
  if (!lbFit(x0, y0, w, h + 8, 'palissade', 1)) return;
  c.fillStyle = 'rgba(10,16,22,.22)'; ell(c, x0 + w / 2 + 4, y0 + h + 7, w / 2 + 4, 3); c.fill();
  c.fillStyle = '#4a4f55'; for (const px of [x0 + 6, x1 - 8]) c.fillRect(px, y0 + h - 2, 2.4, 9);
  rr(c, x0, y0, w, h, 2); c.fillStyle = vgrad(c, y0, y0 + h, ['#f3ecdc', '#e2d7bf']); c.fill();
  c.fillStyle = 'rgba(120,96,60,.16)'; for (let xx = x0 + 14; xx < x1 - 2; xx += 14) c.fillRect(xx, y0 + 1, 0.8, h - 2);
  sv(c); rr(c, x0, y0, w, 3.2, 1.5); c.clip(); c.fillStyle = '#f4f5f6'; c.fillRect(x0, y0, w, 3.2);
  c.fillStyle = '#d3262e'; for (let xx = x0 - 6; xx < x1; xx += 10) { poly(c, [xx, y0 + 3.2, xx + 5, y0 + 3.2, xx + 8, y0, xx + 3, y0]); c.fill(); } rs(c);
  c.textAlign = 'left'; c.textBaseline = 'middle'; spc(c, '1.2px');
  fitF(c, a, '800', 11, 7, w - 16); c.fillStyle = '#26303a'; c.fillText(a, x0 + 8, y0 + 13); spc(c, '0px');
  if (s2) { fitF(c, s2, '600', 10.5, 7, w - 16); c.fillStyle = '#4a5560'; c.fillText(s2, x0 + 8, y0 + 26.5); }
}
/* banderole de record tirée par un hélico léger au-dessus de la base (6 s, une voie libre est choisie au départ) */
const REC = { on: 0, t: 0, s: '', lane: 0, w: 0 };
function recordBanner(str) { REC.on = 1; REC.t = 0; REC.s = String(str); REC.lane = -1; REC.w = 0; }
function drawRecord(c, W, H, dt) {
  if (!REC.on) return; REC.t += dt; const D = 6.5; if (REC.t > D) { REC.on = 0; return; }
  if (!REC.w) { c.font = '700 9px ' + FONT; spc(c, '1px'); REC.w = Math.ceil(c.measureText(REC.s).width) + 18; spc(c, '0px'); }
  const bh = 15, top = (SARV.top || hudClear) + 8;
  if (REC.lane < 0) { // voie : bande horizontale libre de toute étiquette fixe
    REC.lane = top + 12;
    for (let yy = top + 12; yy < Math.min(H * 0.6, top + 220); yy += 6) if (!lbHit(0, yy + 12 + LBOY, W, bh + 6, 3)) { REC.lane = yy; break; }
  }
  const u = vol(REC.t / D, 0.2, 0.2, 0.35, 0.35), hx = lerp(W + 50, -REC.w - 90, u);
  const hy = Math.min(REC.lane + 6, 54 + 176 * sstep((hx - 180) / 110)) + Math.sin(REC.t * 2.2) * 2, bx = hx + 30, by = hy + 8; // survol du toit, pas de traversée du terminal
  const a = Math.min(1, REC.t / 0.3, (D - REC.t) / 0.3);
  if (lbHit(bx, by - 2 + LBOY, REC.w, bh + 4, 2)) return; // une étiquette passe : la banderole ne la recouvre pas
  lbAdd(bx, by - 2 + LBOY, REC.w, bh + 4, 'banderole', 2);
  c.globalAlpha = a;
  // filin
  c.strokeStyle = 'rgba(40,46,52,.8)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(hx + 8, hy + 4); c.quadraticCurveTo(hx + 20, by + 2, bx, by + bh / 2); c.stroke();
  // toile qui ondule (segments), bord rouge balisage, lettres marine
  const n = 8, sw = REC.w / n;
  for (let k = 0; k < n; k++) { const o0 = Math.sin(REC.t * 7 + k * 0.9) * 1.2, o1 = Math.sin(REC.t * 7 + (k + 1) * 0.9) * 1.2, x0 = bx + k * sw;
    poly(c, [x0, by + o0, x0 + sw + 0.4, by + o1, x0 + sw + 0.4, by + bh + o1, x0, by + bh + o0]); c.fillStyle = k & 1 ? '#f3ede0' : '#f8f3e8'; c.fill(); }
  c.fillStyle = '#d3262e'; c.fillRect(bx, by - 1.2, REC.w, 1.2); c.fillRect(bx, by + bh, REC.w, 1.2);
  c.font = '700 9px ' + FONT; spc(c, '1px'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#1f2f45'; c.fillText(REC.s, bx + REC.w / 2, by + bh / 2 + 0.6); spc(c, '0px');
  const sp = heliSprite('#f3f4f1', 1, 0.82, false, true, 'l', 'F-HREC', ROWLIV[0]);
  drawHeli(c, sp, hx, hy, -1, 0, true, nowClock, 13);
  c.globalAlpha = 1;
}
// vignettage doux et lumière chaude (calque écran en cache) : profondeur sans coût par image
let vigO = null;
function vignette(c, W, H, ox, oy) {
  const nn = NK >= 0.5 ? 1 : 0;
  if (!vigO || vigO.W !== W || vigO.H !== H || vigO.nn !== nn) {
    // -50 : vignette cuite au quart de résolution (dégradé très doux, invisible) :
    // le drawImage plein écran lit 16x moins de pixels source.
    const vw = Math.max(2, W >> 2), vh = Math.max(2, H >> 2);
    vigO = mk(vw, vh); vigO.W = W; vigO.H = H; vigO.nn = nn; const q = vigO.c;
    if (nn) { const g = q.createRadialGradient(vw * 0.5, vh * 0.45, Math.min(vw, vh) * 0.3, vw * 0.5, vh * 0.5, Math.hypot(vw, vh) * 0.6); g.addColorStop(0, 'rgba(8,12,30,0)'); g.addColorStop(1, 'rgba(6,10,28,.3)'); q.fillStyle = g; q.fillRect(0, 0, vw, vh); }
    else {
    const g = q.createRadialGradient(vw * 0.5, vh * 0.45, Math.min(vw, vh) * 0.42, vw * 0.5, vh * 0.5, Math.hypot(vw, vh) * 0.62);
    g.addColorStop(0, 'rgba(8,14,30,0)'); g.addColorStop(0.8, 'rgba(8,14,30,.035)'); g.addColorStop(1, 'rgba(6,10,24,.1)'); q.fillStyle = g; q.fillRect(0, 0, vw, vh); }
  }
  c.drawImage(vigO.cv, ox || 0, oy || 0, W, H);
}
// commandes et repères fixes de la frame (inscrits avant toute étiquette mobile)
function lbStatic(Lo, G, b, sy, H, HG) {
  const y0 = sy - 60, y1 = sy + H + 60;
  for (const row of Lo.rows) {
    if (row.y + RH < y0 || row.y > y1) continue;
    if (row.locked) { const o = row.open; lbAdd(o.x, o.y, o.w, o.h, 'open', 0); continue; }
    const bt = row.btn, m = row.mgr, inf = row.info;
    lbAdd(bt.x, bt.y, bt.w, bt.h, 'kiosk' + row.i, 0);
    if (row.det) lbAdd(row.det.x, row.det.y, row.det.w, row.det.h, 'det' + row.i, 0);
    lbAdd(m.cx - m.r, m.cy - m.r - 7, m.r * 2, m.r * 2 + 7, 'chef' + row.i, 0);
    if (row.mx) lbAdd(row.mx.x, row.mx.y, row.mx.w, row.mx.h, 'visite' + row.i, 0);
    lbAdd(inf.x, inf.y, inf.w, inf.h, 'nom' + row.i, 1);
    if (!NOBUS) lbAdd(LANE_D - 7, row.y + 53, 18, 14, 'marquageBus' + row.i, 1); // « BUS » peint sur la voie
  }
  if (ACCM && AG.acc && AG.acc.y + AG.acc.h > y0) { const bt = AG.acc.btn; lbAdd(bt.x, bt.y, bt.w, bt.h, 'kioskAccueil', 0); }
  if (Lo.head > y0 && !NOTERM) {
    const S = Lo.shuttle, T = Lo.term;
    if (!NOBUS) { lbAdd(S.btn.x, S.btn.y, S.btn.w, S.btn.h, 'kioskBus', 0);
      lbAdd(S.mgr.cx - S.mgr.r, S.mgr.cy - S.mgr.r - 7, S.mgr.r * 2, S.mgr.r * 2 + 7, 'chefBus', 0);
      const smx = S.mx || Lo.shMx; if (smx) lbAdd(smx.x, smx.y, smx.w, smx.h, 'visiteBus', 0); }
    lbAdd(T.btn.x, T.btn.y, T.btn.w, T.btn.h, 'kioskAccueil', 0);
    lbAdd(T.mgr.cx - T.mgr.r, T.mgr.cy - T.mgr.r - 7, T.mgr.r * 2, T.mgr.r * 2 + 7, 'chefAccueil', 0);
    const pn = HG.tp.pn; lbAdd(pn.x, pn.y, pn.w, pn.h, 'afficheurAccueil', 1);
    if (!NOBUS) lbAdd(Lo.colX - 9, Lo.shPad.y + BUS_G + 4, 19, 12, 'marquageBusTete', 1);
  }
}
// mise en page sans minibus : on complète une copie avec des repères hors champ (aucun objet n'y est dessiné ni touché)
let normIn = null, normOut = null;
function normLo(Lo) {
  if (!Lo || (Lo.shuttle && Lo.shPad && Lo.colX != null && typeof Lo.shY === 'function')) return Lo;
  if (Lo === normIn) return normOut;
  const h = Lo.head || 292, o = Object.assign({}, Lo), off = -4000;
  if (!o.shuttle) o.shuttle = { btn: { x: off, y: h - 48, w: 56, h: 42 }, mgr: { cx: off, cy: h - 27, r: 14 }, mx: null, stub: 1 };
  if (!o.shPad) o.shPad = { x: off, y: h - 30 };
  if (o.colX == null) o.colX = off;
  if (typeof o.shY !== 'function') o.shY = () => h - 30;
  normIn = Lo; normOut = o; return o;
}
const SH0 = { st: 'idle', pos: -1, load: 0, run: 0, stop: 0, t: 0 };
function drawInner(c, o) {
  const W = o.W, H = o.H, sy = o.scrollY || 0, b = o.b, G = o.G, S = o.S;
  const Lo0 = o.L || G.layout(W, b); NOBUS = !!((G && G.CFG && G.CFG.noBus) || (Lo0 && Lo0.noBus));
  NOTERM = !!((G && G.CFG && G.CFG.noTerm) || (Lo0 && Lo0.noTerm)); if (NOTERM) NOBUS = true;
  const Lo = normLo(Lo0), now = Date.now();
  ACCM = accOn(G, Lo0) ? 1 : 0; lastG = G; if (ACCM) { AG.acc = accGeo(Lo); AG.rail = railGeo(Lo); AG.W = W; AG.b = b; if (MOV.bk !== b.k) wrReset(b.k);
    const nl = termLv(b); if (!AG.lv) AG.lv = nl; else { AG.lv.eq = nl.eq; AG.lv.term = nl.term; AG.lv.tour = nl.tour; AG.lv.light = nl.light; AG.lv.hang = nl.hang; AG.lv.fuel = nl.fuel; AG.lv.key = nl.key; } }
  const tr = c.getTransform ? c.getTransform() : null;
  DPR = Math.min(3, tr ? Math.abs(tr.a) || 1 : (window.devicePixelRatio || 1));
  const base = G.BASES[b.k], th = TH[base.theme] ? base.theme : 'sea', P = TH[th]; curTh = th; puffCol = shade(P.ground, 0.3);
  measureHud();
  const HG = headGeo(Lo), T = HG.T, tp = HG.tp;
  p2Read(G, S, b, now);
  if (!SNAP) lastS = S; if (S && S.qlt) setQuality(S.qlt); BRAND = brandOf(); if (b.k !== SZN.bk || nowSz(now)) seasonApply(b.k);
  const key = th + '|' + b.k + '|' + W + '|' + DPR + '|' + (NOTERM ? 'nt' + ((Lo.rows[0] && Lo.rows[0].info.x) | 0) + '|' + ntHz(Lo) : NOBUS ? 'nb' + ((Lo.rows[0] && Lo.rows[0].info.x) | 0) : 'bus') + '|' + Lo.head + '|' + Lo.term.btn.y + '|' + Lo.shPad.y + '|' + T.y + '|' + P2.key + '|' + SZN.key + (ACCM ? '|a76|' + (AG.lv ? AG.lv.key : '') : '') + '|br:' + brandKey();
  if (key !== cacheKey) resetCaches(key);
  const clock = o.clock != null ? o.clock : performance.now() / 1000;
  const dt = lastClock < 0 ? 0 : clamp(clock - lastClock, 0, 0.1); lastClock = clock;
  nowClock = clock; FRN++; lastLo = Lo; lastSY = sy; lastW = W; lastH = H; sarEdges(H);
  lbReset(sy, H); PKN = 0; lbStatic(Lo, G, b, sy, H, HG);
  if (heldK >= 0 && clock - heldAt > 30) heldK = -1;
  if (!SNAP) trackState(G, b, Lo);
  mxRead(G, S, b, now, clock); wxRead(G, S, b, now, dt, th); nightRead(G, S, b, now); lqN = 0;

  // \u00e9v\u00e9nements de la frame
  const ev = o.events;
  if (ev && ev.length) {
    for (let k = 0; k < ev.length; k++) {
      const e = ev[k];
      if (e.type === 'mx') { const k = +e.k; if (k >= 0 && k < MXN && since(MX.done[k]) > 2 && !MX.on[k]) { MX.done[k] = clock; MX.told[k] = 0; } }
      else if (e.type === 'trip') {
        const row = Lo.rows[e.i]; if (!row) continue;
        // badge de visite affiché : le gain part plus bas pour ne pas toucher le badge
        const bdg = row.mx && (MX.on[e.i] || MX.due[e.i]) && row.mx.y + row.mx.h > row.y + 30;
        if (clock - lastRowText[e.i] > 0.25 && since(tierT[e.i]) > 1.6) { lastRowText[e.i] = clock; text(row.padX + 4, row.y + 50, '+' + eur(e.amount), '#ffd36a', false, 14); /* monte de l'hélisurface d'arrivée (chiffres ambre) */ }
        burst(row.padX, row.padY - 4, 'puff');
        if (row.y + RH > sy && row.y < sy + H) burst(row.padX, row.padY + 2, 'ring');
      } else if (e.type === 'unload' && !NOBUS) {
        unloadT = clock;
        burst(Lo.colX, Lo.shPad.y - 8, 'sparkle'); burst(Lo.colX, Lo.shPad.y, 'puff');
        text(Lo.colX - SH_PARK + 18, Lo.shPad.y - 57, '+' + eur(e.amount), '#ffffff', false, 14);
        const nw = 3 + Math.min(5, Math.floor(Math.log10(1 + e.amount) / 2));
        for (let q = 0; q < nw; q++) addWalker(q * 0.28);
      } else if (e.type === 'cash' && NOTERM) { // v7.4 : la recette de la rotation s'envole de l'aire vers l'argent écrit dans le ciel
        const row = Lo.rows[e.i]; if (!row || REDUCED || clock - lastCoin[e.i | 0] < 1.6 || clock - coinAll < 0.45) continue; lastCoin[e.i | 0] = clock; coinAll = clock;
        if (row.padY - sy > SAFE.top && row.padY - sy < H - SAFE.bottom) { hudTarget(); flyCoin(row.padX + 6, row.padY - 14 - sy, 0.15, 1); }
      } else if (e.type === 'cash') {
        const cx = T.x + T.w / 2, cy = T.y + tp.ctY - 10;
        // le gain monte du comptoir sans recouvrir le panneau « À encaisser »
        text(tp.pn.x + tp.pn.w / 2, T.y + tp.cashY, '+' + eur(e.amount), '#ffffff', false, tp.cashRise);
        burst(cx, T.y + tp.ctY - 8, 'sparkle'); cashFlash = clock;
        if (cy - sy > -40 && cy - sy < H) { hudTarget(); const nc = 5 + Math.min(5, Math.floor(Math.log10(1 + e.amount) / 3)); for (let q = 0; q < nc; q++) flyCoin(cx + (q - nc / 2) * 8, cy - sy, q * 0.05); }
      }
    }
  }

  // -50 : fond seulement là où rien d'autre ne peint (pied de page + marges de secousse) :
  // l'en-tête et les composites de lignes couvrent le reste, un plein écran de moins par frame.
  { const fy0 = Lo.rows.length ? Lo.rows[Lo.rows.length - 1].y + RH : Lo.head;
    c.fillStyle = P.ground2;
    if (fy0 - sy < H) c.fillRect(0, Math.max(0, fy0 - sy), W, H - Math.max(0, fy0 - sy));
    if (shakeA > 0) c.fillRect(0, 0, W, H); }
  let shx = 0, shy = 0;
  if (shakeA > 0) {
    if (!REDUCED) { shx = (Math.random() - 0.5) * 2 * shakeA; shy = (Math.random() - 0.5) * 2 * shakeA; }
    shakeA = shakeA * Math.exp(-dt * 9) - dt; if (shakeA < 0.15) shakeA = 0;
  }
  sv(c); c.translate(shx, -sy + shy);
  const y0 = sy, y1 = sy + H;
  // -65 filet par section : une erreur dans un morceau de la scène (en-tête, fond
  // d'une ligne, météo, secours…) ne noircit plus tout l'écran et ne laisse ni
  // clip, ni alpha, ni mode de fusion (multiply…) fuiter sur les frames suivantes.
  const secFix = d0 => { try { while (depth > d0) { c.restore(); depth--; } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; if (c.setLineDash) c.setLineDash([]); try { c.filter = 'none'; } catch (_) {} c.setTransform(DPR, 0, 0, DPR, shx * DPR, (-sy + shy) * DPR); } catch (_) { /* rien */ } };
  const sec = (nom, fn) => { const d0 = depth; try { fn(); } catch (e) { errOnce('HTR.' + nom, e); secFix(d0); } };
  const secE = (nom, fn) => { const d0 = depth; try { fn(); } catch (e) { errOnce('HTR.' + nom, e);
    try { while (depth > d0) { c.restore(); depth--; } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; if (c.setLineDash) c.setLineDash([]); c.setTransform(DPR, 0, 0, DPR, 0, 0); } catch (_) { /* rien */ } } };
  // en-t\u00eate
  TINT = 1;
  sec('entete', () => { if (NOTERM) { if (y0 < Lo.head) drawSkyHead(c, Lo, W, th, P, sy, clock); for (let k = 0; k < WMAX; k++) walkers[k].on = 0;
    if (ACCM) { accTrack(G, b, AG.acc); movStep(Lo, b, clock, dt); wrStep(Lo, clock, dt); if (y0 < AG.acc.y + AG.acc.h + 8) accDraw(c, G, S, b, Lo, W, P, th, clock, dt, y0, y1); } }
  else if (y0 < Lo.head) {
    if (!headCache) headCache = buildHead(W, th, P, Lo);
    const par = Math.round(Math.max(0, sy) * 0.22 * DPR) / DPR; // parallaxe : le panorama défile moins vite
    if (par > 0) { c.fillStyle = P.sky[0]; c.fillRect(0, 0, W, par + 1); }
    const NV = GQ > 0 ? nightHeadV(W, Lo, GQ, th, P) : null;
    c.drawImage(NV ? NV.bg.cv : headCache.cv, 0, par, W, Lo.head + 30);
    sv(c); c.translate(0, par); if (GQ > 0) headAmbGraded(c, W, th, P, HG.dy, clock); else drawHeadAmb(c, W, th, P, HG.dy, clock); rs(c);
    drawSky(c, o, clock);
    c.drawImage(NV ? NV.fg.cv : headCache.fg.cv, 0, 0, W, Lo.head);
    drawTug(c, Lo, clock);
    idScene(c, G, b, Lo, W, clock);
    drawHead(c, o, G, S, b, P, Lo, now, clock, dt);
  } else {
    for (let k = 0; k < WMAX; k++) if (walkers[k].on) { walkers[k].t += dt; if (walkers[k].t > 2.6) walkers[k].on = 0; }
  } });
  sec('navette-embarq', () => { if (!NOBUS) busBoarding(G, S, b, now); });
  // lignes
  const rows = Lo.rows;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]; if (row.y + row.h < y0 || row.y > y1) continue;
    sec('fond-ligne', () => {
    let cv = rowCache[row.i]; if (!cv) cv = rowCache[row.i] = buildRow(W, th, P, row.i, base.routes[row.i]);
    // calque lointain légèrement décalé selon la position à l'écran (parallaxe)
    // (composé une fois par décalage entier : quasi gratuit hors défilement)
    // -50 : parallaxe gelée pendant le défilement (recomposer chaque ligne à chaque pixel
    // de scroll = saccades) ; elle se recale en douceur 140 ms après l'arrêt.
    if (sy !== parSy) { parSy = sy; parAt = clock; }
    const off = (clock - parAt < 0.14 && cv.compOff != null) ? cv.compOff
      : Math.round(clamp(((row.y + RH / 2) - (sy + H / 2)) * 0.03, -PM + 1, PM - 1));
    if (!cv.comp) cv.comp = mk(W, RH);
    if (cv.compOff !== off || (cv.compQ | 0) !== GQ * 2 + LT.eve) {
      cv.compOff = off; cv.compQ = GQ * 2 + LT.eve; const cc = cv.comp.c;
      const NR = GQ > 0 && !row.locked ? rowLit(row.i, W, th, P, GQ) : null, fc = NR ? NR.far.cv : cv.far.cv;
      cc.setTransform(1, 0, 0, 1, 0, 0); cc.clearRect(0, 0, cv.comp.cv.width, cv.comp.cv.height);
      cc.drawImage(fc, 0, Math.round((PM + off) * DPR), fc.width, Math.round(RH * DPR), 0, 0, cv.comp.cv.width, cv.comp.cv.height);
      cc.drawImage(NR ? NR.row.cv : cv.cv, 0, 0);
      if (NR && NK > 0.01) { cc.globalCompositeOperation = 'lighter';
        const vl = cv.far.vl; if (vl && vl.length) { cc.setTransform(DPR, 0, 0, DPR, 0, 0); for (let q = 0; q < vl.length; q += 2) { const ly = vl[q + 1] - PM - off; if (ly < GY - 2 && vl[q] > RD1 + 4) glowAt(cc, q % 6 ? '#ffc870' : '#ffe9b8', vl[q], ly, 2.6, NK * (0.6 + 0.4 * ((q * 7) % 3 ? 1 : 0.6))); } cc.setTransform(1, 0, 0, 1, 0, 0); }
        cc.drawImage(NR.lit.cv, 0, 0); cc.globalCompositeOperation = 'source-over'; }
    }
    c.drawImage(cv.comp.cv, 0, row.y, W, RH);
    if (!row.locked) drawRowAnim(c, rowAnim[row.i], row.y, clock, row.i, W);
    });
  }
  TINT = 0;
  // pied de page
  const fy = rows.length ? rows[rows.length - 1].y + RH : Lo.head;
  sec('pied', () => { if (fy < y1) {
    const fh = Math.max(70, y1 - fy);
    c.fillStyle = vgrad(c, fy, fy + 200, [shade(P.ground, 0.08), P.ground, P.ground2]); c.fillRect(0, fy, W, fh);
    c.fillStyle = lgrad(c, 0, fy, W, fy + fh, 'rgba(255,216,160,.1)', 'rgba(90,70,110,.06)'); c.fillRect(0, fy, W, fh);
    c.fillStyle = vgrad(c, fy, fy + 10, ['rgba(10,20,40,.22)', 'rgba(10,20,40,0)']); c.fillRect(0, fy, W, 10);
    if (NOTERM && fh > 84) { const LL = landLayer(W, P, th), lh = Math.min(LL.h, fh - 80); if (lh > 0) c.drawImage(LL.cv, 0, 0, LL.cv.width, Math.round(lh * DPR), 0, fy + 80, W, lh); }
    footDraw(c, W, fy, P, th, b, G, clock);
  } });
  if (NOTERM) WEX[0] = WEX[1] = WEX[2] = WEX[3] = -999; else { const pn = HG.tp.pn; WEX[0] = pn.x; WEX[1] = pn.y; WEX[2] = pn.w; WEX[3] = pn.h; }
  if (th === 'ice' && NK > 0.35) auroraBand(c, 0, W, 0, Math.max(40, Lo.head - 26), clock, Math.min(1, NK)); // tranche C : aurores de nuit
  sec('meteo', () => { weather(c, P.wx, W, H, sy, clock); wxLiveFx(c, G, S, b, W, H, sy, clock); }); // tranche E : pluie/neige/vent/brouillard réels
  // une seule indication « Touche » à la fois, dans l'ordre naturel du circuit
  { const sh = b.sh || SH0; tipK = -1;
    let stock = 0; for (let q = 0; q < rows.length; q++) if (!rows[q].locked && b.rs[rows[q].i] > 0) { stock = 1; break; }
    if (NOTERM) { /* plus d'accueil à toucher */ }
    else if (!b.mt && !b.trun && b.ts > 0 && since(cashFlash) > 1.6) tipK = 11;
    else if (!NOBUS && stock && !b.ms && !sh.run && sh.st === 'idle' && since(unloadT) > 1.3 && !walkNear) tipK = 10;
    else if (!NOTERM && !b.mt && !b.trun && b.ts > 0) tipK = -2; // le gain encaissé finit de monter
    else for (let q = 0; q < rows.length; q++) { const ii = rows[q].i; if (!rows[q].locked && !b.mr[ii] && !b.rr[ii]) { tipK = ii; break; } }
    if (NOBUS && clock - helpAt > 1) { helpAt = clock; const gd = typeof G.guide === 'function' ? gcall(G, 'guide', S) : 1; helpOff = gd === null || gd === undefined ? 1 : 0; if (typeof G.helpOn === 'function') helpOff = gcall(G, 'helpOn', S) === false ? 1 : 0; }
    if (NOBUS && helpOff) tipK = -1; // v7.2 : tutoriel fini ou passé, plus aucune aide permanente
  }
  // contenu dynamique des lignes (décor animé et trafic)
  TRAFN = 0;
  TINT = 1;
  MX.vis = 0;
  sec('rail-personnel', () => { if (ACCM) { railDraw(c, th, y0, y1); for (let r = 0; r < rows.length; r++) { const row = rows[r]; if (row.locked || row.y + row.h < y0 - 4 || row.y > y1 + 4) continue; waitDraw(c, row, G, b, P, th, clock); } movDraw(c, P, th, clock, y0, y1); } });
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]; if (row.y + row.h < y0 - 12 || row.y > y1 + 12) continue;
    if (!row.locked) {
      // filet par ligne : une erreur sur une ligne ne doit jamais faire disparaître les hélicoptères des autres
      const dep0 = depth;
      try { drawRow(c, o, row, G, S, b, P, now, clock, base); }
      catch (e) {
        errOnce('HTR.drawRow', e);
        try { while (depth > dep0) { c.restore(); depth--; } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; if (c.setLineDash) c.setLineDash([]); } catch (_) { /* rien */ }
      }
      if (MX.on[row.i] && row.y + RH > y0 && row.y < y1) MX.vis = 1;
    }
  }
  // navette (ou, sans minibus, flux de passagers vers l'accueil)
  sec('navette', () => { if (NOTERM) { for (let k = 0; k < RIDE.length; k++) RIDE[k].on = 0; } else if (NOBUS) paxFlow(c, Lo, W, y0, y1, clock, dt); else drawShuttle(c, o, G, S, b, Lo, now, clock);
  if (!NOTERM && y0 < Lo.head + 20) presDecor(c, G, S, b, Lo, clock); });
  if (CW.boss && !NOTERM && y0 < Lo.head + 20) { const HGb = headGeo(Lo), bx = HGb.T.x + 42, by = HGb.base + 30; drawFig(c, CW.boss, 'idle', (clock / 4.2) % 1, 8, bx, by, PH, 1, 1.08); crewSeen(CW.boss, bx, by, 1.08); } // la/le patron·ne, devant son accueil
  sec('evenements', () => evScene(c, G, S, b, Lo, W, now, clock));
  if (MX.on[10] && Lo.head > y0) MX.vis = 1;
  // mission de secours (au-dessus des lignes et de la navette)
  sec('secours', () => drawSar(c, o, G, S, b, Lo, now, clock, dt));
  // météo vivante : lignes touchées et en-tête (le panneau de l'accueil reste net)
  sec('meteo-lignes', () => {
  const HGd = headGeo(Lo), Td = HGd.T;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r], i = row.i; if (row.locked || row.y + RH < y0 || row.y > y1) continue;
    if (WX.a[i] > 0) wxFx(c, WX.fx, WX.a[i], row.y, W, RH, clock, i, P.kind === 'coast' || P.kind === 'ocean');
  }
  if (NOTERM && y0 < Lo.head && (WX.a[10] > 0 || WX.r[10] > 0)) { if (WX.a[10] > 0) wxFx(c, WX.fx, WX.a[10], 0, W, Lo.head, clock, 10, false); wxRays(c, WX.r[10], 0, W, Lo.head, clock); }
  else if (y0 < Lo.head && (WX.a[10] > 0 || WX.r[10] > 0)) { // en-tête : bandes rectangulaires autour de l'accueil (découpes simples, rapides)
    const wet = P.kind === 'coast' || P.kind === 'ocean', tY = Math.max(0, Td.y), bY = Math.min(Lo.head, Td.y + Td.h);
    const band = (cx, cy, cw, ch, fy0, fh) => { if (cw < 2 || ch < 2) return; sv(c); c.beginPath(); c.rect(cx, cy, cw, ch); c.clip();
      if (WX.a[10] > 0) wxFx(c, WX.fx, WX.a[10], fy0, W, fh, clock, 10, wet);
      if (cy === 0) wxRays(c, WX.r[10], 0, W, Lo.head, clock); rs(c); }; // rayons : ciel seulement
    band(0, 0, W, tY, 0, tY); band(0, bY, W, Lo.head - bY, bY, Lo.head - bY);
    band(0, tY, Td.x, bY - tY, tY, bY - tY); band(Td.x + Td.w, tY, W - Td.x - Td.w, bY - tY, tY, bY - tY);
  }
  for (let r = 0; r < rows.length; r++) { const row = rows[r]; if (!row.locked && WX.r[row.i] > 0 && row.y + RH > y0 && row.y < y1) wxRays(c, WX.r[row.i], row.y, W, RH, clock + row.i, GY - 4); }
  });
  // jour / nuit : voile multiplié (en cache par ligne et par pas de 0,1) puis lumières additives
  sec('voile-nuit', () => { if (GQ > 0 && fy < y1) { const Gr = gradeAt(GQ, LT.eve); c.globalCompositeOperation = 'multiply'; c.fillStyle = Gr.gr; c.fillRect(0, fy, W, y1 - fy); // pied de page (décor non mis en cache)
    if (Gr.lift > 0.01) { c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(46,62,130,' + Gr.lift.toFixed(3) + ')'; c.fillRect(0, fy, W, y1 - fy); } c.globalCompositeOperation = 'source-over'; } });
  sec('lumieres', () => { lightPass(c, clock);
  if (ACCM) night76(c, Lo, W, y0, y1, clock);
  if (!NOTERM) { decoNight(c, Lo, W, clock);
  if (SZN.fete && y0 < Lo.head) festDeco(c, Lo, W, clock); }
  vignette(c, W, H, -shx, sy - shy); }); // vignettage sous l'interface (les plaques et enseignes restent pleines)
  // interface : lignes verrouillées, pastilles, boutons, chefs (jamais assombris)
  TINT = 0;
  // passe boutons blindée : état canvas propre, une ligne qui plante n'empêche jamais les autres ni ses propres boutons
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; if (c.setLineDash) c.setLineDash([]);
  const uiOff = UIOFF && SNAP; // l'interface ne s'éteint que pendant une vraie photo, jamais en jeu
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]; if (row.y + row.h < y0 - 12 || row.y > y1 + 12) continue;
    if (uiOff) { if (row.locked) { const ls = lockedScene(row, W); if (ls) c.drawImage(ls.cv, 0, row.y, W, RH); } continue; } // mode photo sans interface
    const depUI = depth;
    try {
      if (row.locked) { if (HALO && haloFor('open', row) && row.open) haloRect(c, row.open.x, row.open.y, row.open.w, row.open.h, 8, clock); drawLocked(c, o, row, G, b, base, clock); }
      else drawRowUI(c, o, row, G, S, b, P, now, clock, base);
    } catch (e) {
      errOnce('HTR.rowUI', e);
      try { while (depth > depUI) { c.restore(); depth--; } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; if (c.setLineDash) c.setLineDash([]); c.setTransform(DPR, 0, 0, DPR, shx * DPR, (-sy + shy) * DPR);
        if (!row.locked) { upBtn(c, row.btn, buyInfo(G, b, 'r', row.i, o.buyMode), clock, row.i, 0); chefUI(c, row.mgr, 'r', row.i, b.mr[row.i], G, S, b, 'r' + row.i, clock, row.i, now); detBtn(c, row, clock); }
      } catch (_) { /* rien */ }
    }
  }
  sec('ui-pied', () => { if (fy < y1 && !(UIOFF && SNAP)) footUI(c, G, b, fy, W);
  if (ACCM && !(UIOFF && SNAP) && y0 < AG.acc.y + AG.acc.h + 10) { accUI(c, G, S, b, o, clock); const bt = AG.acc.btn; pkAdd(bt.x - 2, bt.y - 2, bt.w + 4, bt.h + 4, ACCPK); ACCPK.bk = b.k; }
  if (!UIOFF && !NOBUS) drawShuttleUI(c, b, clock, Lo);
  if (!UIOFF && !SNAP) { crewNamesDraw(c); crewFxStep(); crewTagDraw(c); } else NQN = 0; });
  // boutons de l'en-tête
  if (!UIOFF && !NOTERM && y0 < Lo.head + 10) {
    const C = G.CFG;
    if (!NOBUS) kioskLights(c, Lo.shuttle.btn, ((b.bo && b.bo.s) || 0) > now, clock); kioskLights(c, Lo.term.btn, ((b.bo && b.bo.t) || 0) > now, clock);
    if (!NOBUS) upBtn(c, Lo.shuttle.btn, buyInfo(G, b, 's', 0, o.buyMode), clock, 10, G.tiers(b.sl, C.shMile));
    upBtn(c, Lo.term.btn, buyInfo(G, b, 't', 0, o.buyMode), clock, 11, G.tiers(b.tl, C.teMile));
    if (!NOBUS) chefUI(c, Lo.shuttle.mgr, 's', 10, b.ms, G, S, b, 's', clock, 10, now);
    chefUI(c, Lo.term.mgr, 't', 11, b.mt, G, S, b, 't', clock, 11, now);
    const smx = NOBUS ? null : (Lo.shuttle && Lo.shuttle.mx) || Lo.shMx; if (smx) mxBadge(c, smx, 10, clock);
    // « Touche ! » sur le comptoir, pointé vers la porte, sous le panneau ; attend que le gain encaissé ait fini de monter
    const tIdle = tipK === 11;
    if (!tIdle) termIdleT = NEVER; else if (termIdleT === NEVER) termIdleT = nowClock;
    if (tIdle) bubbleSide(c, T.x + 34, T.y + tp.tipY, 'Touche', null, '#ffffff', clock + 1.1, since(termIdleT));
  }
  sec('boutique-monde', () => shopWorldDraw(c, W, Lo, b, clock, G, S));
  if (SNAP) { rs(c); return; } // mode photo : ni effets, ni textes flottants, ni grille publiée
  sec('effets', () => stepFx(c, dt));
  // ondes de toucher
  for (let k = 0; k < ripples.length; k++) {
    const r = ripples[k]; if (!r.on) continue; r.t += dt; const u = r.t / 0.35; if (u >= 1) { r.on = 0; continue; }
    circ(c, r.x, r.y, 6 + 26 * (1 - (1 - u) * (1 - u))); c.strokeStyle = 'rgba(255,255,255,' + (0.75 * (1 - u)) + ')'; c.lineWidth = 3 * (1 - u) + 1; c.stroke();
  }
  rs(c);
  secE('record', () => { drawRecord(c, W, H, dt); sarArrow(c, W, H, sy, clock); });
  // overlays \u00e9cran
  if (flashA > 0) { c.globalAlpha = Math.min(1, flashA); c.fillStyle = flashC; c.fillRect(0, 0, W, H); c.globalAlpha = 1; flashA -= dt * 1.6; }
  secE('hud', () => { stepFly(c, dt); stepHud(c, dt); if (o.gold) drawGold(c, o.gold, clock); });
  lbFinish(); PKlast = PK.slice(0, PKN).map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h, o: p.o }));
}

/* ===================== v6 phase 2 : équipage, évolution du décor, décorations, identité des bases, événements =====================
   Tout ce bloc ne lit que window.HTG (stage, stageInfo, evState, crewList, baseId, S.deco) et reste muet si une fonction manque. */
// ---------- équipage : apparence (visage, coiffure, tenue de métier) ----------
// role : 'pilot' (chemise d'aviatrice, galons, casque radio) · 'mech' (combinaison, bande nominative) · 'agent' (veste, foulard) ·
//        'ops' (cheffe de base : veste, badge, oreillette) · 'winch' (combinaison de vol orange, harnais)
const CREWD = {
  camille: { f: 1, sk: SKN[1], hr: HCOL.dbr, hs: 'bob', gl: 'spec', role: 'ops', tc: '#1f3a5f', sh: '#f3efe6', scarf: '#c8a45a', ear1: 1, badge: '#c8a45a' },
  lea: { f: 1, sk: SKN[0], hr: HCOL.aub, hs: 'pony', role: 'pilot', tc: '#f4f6f8', hset: 1 },
  ines: { f: 1, sk: SKN[3], hr: HCOL.blk, hs: 'bun', role: 'mech', tc: '#2b4a6b', tape: '#e0a514' },
  sofia: { f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'long', role: 'agent', tc: '#22324f', sh: '#f4f6f8', scarf: '#2bb39a' },
  hugo: { sk: SKN[1], hr: HCOL.brn, hs: 'short', beard: 'stub', hat: 'cap', hatc: '#1f2b3a', role: 'mech', tc: '#34495e', tape: '#d3262e' },
  rose: { f: 1, sk: SKN[0], hr: HCOL.wht, hs: 'short', age: 1, role: 'winch', tc: '#e2572b' },
  margaux: { f: 1, sk: SKN[0], hr: HCOL.bln, hs: 'pony', gl: 'sun', role: 'pilot', tc: '#f4f6f8', tie: '#1b2230' },
  aurore: { f: 1, sk: SKN[1], hr: HCOL.red, hs: 'curly', role: 'agent', tc: '#7a2531', sh: '#f3efe6', scarf: '#efe6d2' },
  nadia: { f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'long', hat: 'beanie', hatc: '#c0392b', role: 'mech', tc: '#3b4a3a', tape: '#f2c230' },
  thomas: { sk: SKN[1], hr: HCOL.dbr, hs: 'side', gl: 'sun', role: 'pilot', tc: '#f4f6f8', tie: '#1b2230', hset: 1 },
  aicha: { f: 1, sk: SKN[3], hr: HCOL.blk, hs: 'bun', role: 'pilot', tc: '#f4f6f8', hset: 1 },
  yasmine: { f: 1, sk: SKN[2], hr: HCOL.blk, hs: 'long', role: 'agent', tc: '#4a2338', sh: '#f6f1e7', scarf: '#c9962f' },
  karim: { sk: SKN[3], hr: HCOL.blk, hs: 'short', beard: 'full', role: 'ops', tc: '#c8bfa9', sh: '#ffffff', tie: '#2a4a7a', badge: '#2a4a7a' },
  ingrid: { f: 1, sk: SKN[0], hr: HCOL.bln, hs: 'long', role: 'pilot', tc: '#f4f6f8', hset: 1 },
  freya: { f: 1, sk: SKN[0], hr: HCOL.red, hs: 'bun', role: 'winch', tc: '#d9482b' },
  erik: { sk: SKN[0], hr: HCOL.bln, hs: 'buzz', beard: 'full', hat: 'beanie', hatc: '#1f2b3a', role: 'mech', tc: '#2b3d57', tape: '#f08c2e' },
  valentina: { f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'curly', role: 'pilot', tc: '#f4f6f8', tie: '#1b2230' },
  lucia: { f: 1, sk: SKN[2], hr: HCOL.blk, hs: 'bob', gl: 'spec', role: 'ops', tc: '#6b3a2a', sh: '#f3efe6', scarf: '#3a7bd5', ear1: 1, badge: '#3a7bd5' },
  mateo: { sk: SKN[2], hr: HCOL.dbr, hs: 'curly', beard: 'mous', role: 'agent', tc: '#2e5a4a', sh: '#f4f6f8', tie: '#c9962f' },
  pema: { f: 1, sk: SKN[3], hr: HCOL.blk, hs: 'pony', role: 'pilot', tc: '#f4f6f8', hset: 1 },
  dawa: { f: 1, sk: SKN[3], hr: HCOL.blk, hs: 'bun', hat: 'beanie', hatc: '#7a2531', role: 'mech', tc: '#3a3f5a', tape: '#e0a514' },
  tenzing: { sk: SKN[3], hr: HCOL.gry, hs: 'short', age: 1, gl: 'spec', role: 'ops', tc: '#7a2531', sh: '#f3efe6', tie: '#c9962f', badge: '#d1495b' },
  juliette: { f: 1, sk: SKN[1], hr: HCOL.brn, hs: 'short', role: 'pilot', tc: '#f4f6f8' },
  mei: { f: 1, sk: SKN[1], hr: HCOL.blk, hs: 'bob', gl: 'spec', role: 'mech', tc: '#24495a', tape: '#2bb39a' }
};
const CREW_JOB = { pilote: 'pilot', meca: 'mech', accueil: 'agent', chef: 'ops', treuil: 'winch' };
/* ---------- v7.1 (B11) : apparence personnalisée look = {skin 0-5, hair 0-7, hairColor 0-7, outfit 0-5, acc 0-5} ---------- */
const LOOK_HS = ['short', 'side', 'bob', 'bun', 'pony', 'long', 'curly', 'buzz'];
const LOOK_HC = [HCOL.blk, HCOL.dbr, HCOL.brn, HCOL.aub, HCOL.bln, HCOL.red, HCOL.gry, HCOL.wht];
// tenues : combinaison de vol, polo cargo, bleu de travail, veste d'escale, combinaison orange offshore, tenue d'hiver
const LOOK_OF = [{ role: 'winch', tc: '#3b4a5c' }, { role: 'ground', tc: '#1f2b3a' }, { role: 'mech', tc: '#34495e' }, { role: 'agent', tc: '#22324f' }, { role: 'winch', tc: '#ff6a1a' }, { role: 'ops', tc: '#a8322c' }];
function lookOk(l) { return l && typeof l === 'object' && ['skin', 'hair', 'hairColor', 'outfit', 'acc'].some(k => l[k] != null); }
function li(v, n) { v = Math.floor(+v); return v >= 0 && v < n ? v : 0; }
// description (portrait) d'après un look : part de la description d'origine si elle existe
function lookDesc(d, l) {
  const o = Object.assign({}, d || { f: 1, role: 'agent' });
  if (l.skin != null) o.sk = SKN[li(l.skin, 6)];
  if (l.hair != null) { o.hs = LOOK_HS[li(l.hair, 8)]; if (o.hs === 'buzz' && o.f) o.hs = 'short'; }
  if (l.hairColor != null) o.hr = LOOK_HC[li(l.hairColor, 8)];
  if (l.outfit != null) { const t = LOOK_OF[li(l.outfit, 6)]; o.role = t.role === 'ground' ? 'agent' : t.role; o.tc = t.tc; o.outfit = li(l.outfit, 6); }
  if (l.acc != null) { const a = li(l.acc, 6); o.gl = a === 2 ? 'sun' : d && d.gl === 'spec' ? 'spec' : undefined; o.hat = a === 4 ? 'beanie' : d ? d.hat : undefined; o.hatc = a === 4 ? '#c0392b' : d ? d.hatc : undefined; o.scarf = a === 5 ? '#c8a45a' : d ? d.scarf : undefined; o.acc = a; }
  return o;
}
// figure en pied d'après un look (tenue réaliste)
const LOOKF = new Map();
function lookFig(id, l, job) {
  const key = id + '|' + l.skin + l.hair + l.hairColor + l.outfit + l.acc + '|' + (job || ''); let P = LOOKF.get(key); if (P) return P;
  const d = lookDesc(CREWD[id] || crewDesc(id), l), of = li(l.outfit, 6), a = li(l.acc, 6);
  P = { id: 'lk_' + key, f: d.f ? 1 : 0, sk: d.sk, hr: d.hr, hs: d.hs, gl: d.gl, beard: d.beard, hat: d.hat, hatc: d.hatc, cid: id };
  if (of === 0) Object.assign(P, { top: 'coverall', tc: '#3b4a5c', bot: '#3b4a5c', shoe: '#1a1a1a', hold: job === 'pilote' ? 'flight' : 0, bagc: '#1c1f24' });
  else if (of === 1) Object.assign(P, { top: 'polo', tc: '#1f2b3a', vest: 'y', bs: 'tr', bot: '#232c38', refl: 1, shoe: '#1a1a1a' });
  else if (of === 2) Object.assign(P, { top: 'coverall', tc: '#34495e', bot: '#34495e', shoe: '#1a1a1a', hold: 'tool', bagc: '#c62828' });
  else if (of === 3) Object.assign(P, { top: 'blazer', tc: '#22324f', sh: '#f3f5f7', bs: P.f ? 'skirt' : 'tr', bot: '#22324f', shoe: '#141416', tights: P.f ? 1 : 0 });
  else if (of === 4) Object.assign(P, { top: 'coverall', tc: '#ff6a1a', bot: '#ff6a1a', refl: 1, shoe: '#1a1a1a' });
  else Object.assign(P, { top: 'puffer', tc: '#a8322c', bs: 'jeans', bot: '#2f3d55', shoe: '#5c4632', hat: P.hat || 'beanie', hatc: P.hatc || '#efe6d2' });
  if (a === 3) P.ear = '#d8262b';
  LOOKF.set(key, P); return P;
}
// personnalisé ? (S.crewX[id].look du moteur) ; recrues et patron·ne : toujours le look du moteur
function lookCustom(S, id) { if (id === 'boss' || !CREWD[id]) return true; S = S || (lastO && lastO.S); const x = S && S.crewX && S.crewX[id]; return !!(x && x.look && typeof x.look === 'object'); }
function lookOf(G, S, id) { // look personnalisé ; null = apparence dessinée d'origine
  if (!lookCustom(S, id)) return null;
  const l = gcall(G, 'crewLook', S || (lastO && lastO.S) || null, id); return lookOk(l) ? l : null;
}
// figure d'un membre de crewAt : look si personnalisé, sinon tenue du métier
function memberFig(G, S, m) {
  if (!m || !m.id) return null;
  const l = lookOk(m.look) && lookCustom(S, m.id) ? m.look : lookOf(G, S, m.id);
  if (l) return lookFig(m.id, l, m.job);
  const P = crewFig(m.id, CREW_JOB[m.job] || crewDesc(m.id).role); P.cid = m.id; return P;
}
function crewDesc(id) {
  let d = CREWD[id]; if (d) return d;
  // personne inconnue (ajout futur du moteur) : apparence stable tirée de l'identifiant
  let h = 7; const s = String(id || '?'); for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0;
  const HS = ['bob', 'bun', 'pony', 'long', 'curly', 'short'], HC = [HCOL.blk, HCOL.dbr, HCOL.brn, HCOL.aub, HCOL.bln, HCOL.red];
  d = CREWD[id] = { f: h % 4 ? 1 : 0, sk: SKN[h % 6], hr: HC[(h >> 3) % 6], hs: HS[(h >> 5) % 6], role: 'agent', tc: ['#22324f', '#2e5a4a', '#5a2a3a'][(h >> 7) % 3], sh: '#f4f6f8', scarf: '#c8a45a' };
  return d;
}
// figure en pied (format des figurants) : tenue réaliste du métier
const CREWF = new Map();
function crewFig(id, role) {
  const cold = curTh === 'mount' || curTh === 'north' || curTh === 'south' || curTh === 'peak', key = id + '|' + (role || '') + (cold ? '|c' : ''); let P = CREWF.get(key); if (P) return P;
  const d = crewDesc(id), r = role || d.role;
  P = { id: 'cw_' + key + (cold ? 'c' : ''), f: d.f ? 1 : 0, sk: d.sk, hr: d.hr, hs: d.hs, gl: d.gl, beard: d.beard, age: d.age, hat: d.hat, hatc: d.hatc };
  if (r === 'pilot') Object.assign(P, { top: 'pilot', tc: '#f4f6f8', tie: d.tie || '#1b2230', bs: 'tr', bot: '#1d2636', shoe: '#0f0f10', hold: 'flight', bagc: '#1c1f24' });
  else if (r === 'mech') Object.assign(P, { top: 'coverall', tc: d.tc, bot: d.tc, shoe: '#1a1a1a', neck: '#2c3136', hold: 'tool', bagc: '#c62828' });
  else if (r === 'winch') Object.assign(P, { top: 'coverall', tc: d.tc, bot: shade(d.tc, -0.2), refl: 1, shoe: '#1a1a1a', hold: 0 });
  else if (r === 'ops') Object.assign(P, { top: 'blazer', tc: d.tc, sh: d.sh || '#f3f5f7', tie: d.tie, bs: d.f ? 'tr' : 'tr', bot: shade(d.tc, -0.35), shoe: '#141416', hold: 0 });
  else Object.assign(P, { top: 'blazer', tc: d.tc, sh: d.sh || '#f3f5f7', tie: d.tie, bs: d.f ? 'skirt' : 'tr', bot: d.tc, shoe: '#141416', tights: d.f ? 1 : 0, hold: 0 });
  if (cold && (r === 'pilot' || r === 'agent' || r === 'ops')) Object.assign(P, { top: 'puffer', tc: r === 'pilot' ? '#1d2636' : d.tc, bs: 'tr', hat: d.hat || (r === 'agent' ? 'beanie' : d.hat), hatc: d.hatc || '#efe6d2' });
  CREWF.set(key, P); return P;
}
// buste de métier (portraits) : 'mech' et 'winch' dessinés ici, les autres rôles réutilisent bust()
function crewBust(c, P, role) {
  if (role === 'pilot' || role === 'ops' || role === 'agent') { bust(c, P, role, 2); return; }
  const sk = P.sk, col = P.tc;
  const neck = () => { c.beginPath(); c.moveTo(-3.3, 0.5); c.quadraticCurveTo(-3.2, 5, -4.2, 9); c.lineTo(4.6, 9); c.quadraticCurveTo(3.6, 5, 3.7, 0.5); c.closePath(); };
  neck(); c.fillStyle = lg(c, -3, 0, 4, 0, [shade(sk, 0.04), shade(sk, -0.2)]); c.fill();
  sv(c); neck(); c.clip(); c.fillStyle = lg(c, 0, 1, 0, 6.5, [hexA(shade(sk, -0.55), 0.75), hexA(shade(sk, -0.55), 0)]); c.fillRect(-5, 0.5, 10.5, 6); rs(c);
  const body = () => { c.beginPath(); c.moveTo(-4, 6.6); c.bezierCurveTo(-8, 7.6, -13.4, 8.4, -15.4, 12.4); c.lineTo(-18, 34); c.lineTo(18, 34); c.lineTo(15.6, 12.4); c.bezierCurveTo(13.6, 8.4, 8.4, 7.6, 4.4, 6.6); c.closePath(); };
  body(); c.fillStyle = clothFill(c, col, -14, 14, 8, 30); c.fill();
  sv(c); body(); c.clip();
  c.fillStyle = rg(c, 9, 22, 14, ['rgba(10,10,30,.3)', 'rgba(10,10,30,0)']); c.fillRect(-18, 8, 36, 26);
  if (role === 'mech') {
    // col officier, fermeture éclair, bande nominative, poche à stylos, coutures
    poly(c, [-4.6, 6.4, 0.2, 10.4, -1.2, 12, -6.4, 8.6]); c.fillStyle = shade(col, 0.16); c.fill();
    poly(c, [4.8, 6.4, 0.4, 10.4, 1.8, 12, 6.8, 8.6]); c.fillStyle = shade(col, -0.12); c.fill();
    c.strokeStyle = 'rgba(210,215,220,.7)'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(0.3, 10.6); c.lineTo(0.3, 34); c.stroke();
    rr(c, 4.2, 15.6, 8.2, 2.6, 0.5); c.fillStyle = '#f3f1ea'; c.fill(); c.fillStyle = P.tape || '#e0a514'; c.fillRect(4.2, 15.6, 1.4, 2.6);
    c.fillStyle = 'rgba(40,40,50,.55)'; c.fillRect(6.2, 16.6, 5, 0.5);
    c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 0.35; c.strokeRect(-11, 16, 6, 6.6);
    c.fillStyle = '#c62828'; c.fillRect(-9.8, 14.6, 0.8, 2.4); c.fillStyle = '#2b2f36'; c.fillRect(-8.4, 14.2, 0.8, 2.8);
    crease(c, -14, 27, -10, 25, -7, 29, 0.15, 0.3); crease(c, 14, 26, 10, 23, 7, 29, 0.2, 0.3);
  } else { // treuilliste : combinaison de vol, empiècement sombre, harnais et mousqueton
    c.fillStyle = shade(col, -0.45); c.beginPath(); c.moveTo(-15, 12); c.quadraticCurveTo(0, 16, 15, 12); c.lineTo(15.6, 15); c.quadraticCurveTo(0, 19, -15.6, 15); c.fill();
    c.strokeStyle = '#1d2228'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-8, 8.6); c.lineTo(-5.4, 34); c.moveTo(8.4, 8.6); c.lineTo(5.8, 34); c.moveTo(-6.6, 24); c.lineTo(7, 24); c.stroke();
    c.fillStyle = '#c9ced3'; rr(c, -1.6, 22.4, 3.4, 3.4, 1); c.fill();
    c.fillStyle = lg(c, 0, 0, 0, 2.6, ['#f6f8f9', '#a9b1b7']); c.fillRect(-15, 29, 30, 2.2);
  }
  rs(c);
  if (role === 'mech') { // casque antibruit autour du cou
    c.strokeStyle = '#2a2f35'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-6, 8.4); c.quadraticCurveTo(0, 13, 6.4, 8.4); c.stroke();
    for (const sg of [-1, 1]) { sv(c); c.translate(sg * 6.6, 8.6); c.rotate(sg * -0.5); rr(c, -1.6, -2.4, 3.2, 4.8, 1.2); c.fillStyle = lg(c, 0, -2.4, 0, 2.4, ['#ff9a5c', '#e2572b', '#9a3412']); c.fill(); rs(c); }
  }
  body(); c.strokeStyle = 'rgba(10,10,20,.25)'; c.lineWidth = 0.3; c.stroke();
  headF(c, P, 0, -5, P.turn !== undefined ? P.turn : 0.18, 2);
}
// fond de portrait propre à chaque base (illustration éditoriale : aplats doux, horizon simplifié, grain papier)
const PORT_BG = [
  { paper: '#f3ece0', a: '#9fc6d8', b: '#5d93b0', c: '#e9c98f', sun: '#f6d38a' }, // Côte d'Azur
  { paper: '#eef0ee', a: '#b8c8d8', b: '#7f93ab', c: '#ffffff', sun: '#f2dfb0' }, // Alpes
  { paper: '#f4eadb', a: '#e6c79a', b: '#c99662', c: '#a9bcc8', sun: '#f3c46a' }, // Dubaï
  { paper: '#e9eef0', a: '#a8bccb', b: '#4f6f87', c: '#d8e2e8', sun: '#e8e1c8' }, // Mer du Nord
  { paper: '#eff0ea', a: '#c7d4dc', b: '#8aa1b4', c: '#d9524a', sun: '#efe0b6' }, // Patagonie
  { paper: '#f1ebe2', a: '#b9c4dc', b: '#6c7fa6', c: '#d1495b', sun: '#f3d08a' }  // Himalaya
];
function portraitBg(c, w, h, bk) {
  const B = PORT_BG[clamp(bk | 0, 0, 5)], hz = h * 0.62;
  c.fillStyle = vgrad(c, 0, h, [shade(B.paper, 0.4), B.paper, shade(B.paper, -0.06)]); c.fillRect(0, 0, w, h);
  c.fillStyle = hexA(B.sun, 0.75); circ(c, w * 0.74, h * 0.3, h * 0.13); c.fill();
  c.fillStyle = hexA(B.sun, 0.22); circ(c, w * 0.74, h * 0.3, h * 0.2); c.fill();
  c.fillStyle = hexA(B.a, 0.85); c.beginPath(); c.moveTo(0, hz);
  if (bk === 1 || bk === 5 || bk === 4) { // crêtes
    const pk = bk === 5 ? [[0.12, 0.34], [0.3, 0.5], [0.52, 0.2], [0.74, 0.46], [0.9, 0.36]] : [[0.1, 0.44], [0.34, 0.3], [0.58, 0.5], [0.8, 0.32], [1, 0.46]];
    for (const p of pk) c.lineTo(w * p[0], h * p[1]); c.lineTo(w, hz); c.closePath(); c.fill();
    c.fillStyle = hexA('#ffffff', 0.8); for (const p of pk) { if (p[1] > 0.42) continue; poly(c, [w * p[0], h * p[1], w * p[0] - w * 0.05, h * (p[1] + 0.07), w * p[0] + w * 0.05, h * (p[1] + 0.07)]); c.fill(); }
  } else if (bk === 2) { // dunes et tour
    c.quadraticCurveTo(w * 0.3, hz - h * 0.12, w * 0.6, hz - h * 0.04); c.quadraticCurveTo(w * 0.85, hz - h * 0.1, w, hz - h * 0.02); c.lineTo(w, hz); c.closePath(); c.fill();
    c.fillStyle = hexA(B.c, 0.75); poly(c, [w * 0.18 - 3, hz - h * 0.06, w * 0.18 + 3, hz - h * 0.06, w * 0.18 + 0.8, h * 0.16, w * 0.18 - 0.8, h * 0.16]); c.fill();
  } else { // mer : horizon plat (plateforme en Mer du Nord)
    c.lineTo(w, hz); c.lineTo(w, hz); c.closePath();
    if (bk === 3) { c.fillStyle = hexA(B.b, 0.6); const px = w * 0.16; c.fillRect(px, hz - h * 0.12, w * 0.12, h * 0.05); c.fillRect(px + 2, hz - h * 0.07, 1.6, h * 0.07); c.fillRect(px + w * 0.1, hz - h * 0.07, 1.6, h * 0.07); c.fillRect(px + w * 0.09, hz - h * 0.2, 1.4, h * 0.08); }
  }
  c.fillStyle = vgrad(c, hz, h, [hexA(B.b, 0.75), hexA(shade(B.b, -0.15), 0.9)]); c.fillRect(0, hz, w, h - hz);
  c.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 4; k++) c.fillRect(w * (0.08 + k * 0.23), hz + h * (0.05 + (k % 2) * 0.06), w * 0.12, 0.8);
  if (bk === 4) { c.fillStyle = hexA(B.c, 0.85); c.fillRect(w * 0.08, hz - h * 0.05, w * 0.08, h * 0.05); poly(c, [w * 0.07, hz - h * 0.05, w * 0.12, hz - h * 0.1, w * 0.17, hz - h * 0.05]); c.fill(); }
  // grain papier
  sv(c); c.globalAlpha = 0.07; c.fillStyle = noisePat(c); c.fillRect(0, 0, w, h); rs(c);
}
// HTR.portrait(canvas, crewId, opts) : portrait vectoriel (buste de métier sur fond de sa base)
// opts : {size (px CSS, fixe la taille du canvas), w, h, dpr, shape ('round' | 'card'), bk (fond : base), locked (silhouette « à recruter »),
//         ring (couleur du liseré), bg (false : fond transparent)} → renvoie true si dessiné
function portrait(cv, id, o) {
  o = o || {}; if (!cv || typeof cv.getContext !== 'function') return false;
  const c = cv.getContext('2d'); if (!c) return false;
  let d = crewDesc(id);
  { const l = lookOk(o.look) ? o.look : (window.HTG ? lookOf(window.HTG, null, id) : null); if (l) d = lookDesc(d, l); }
  const role = d.role || 'agent';
  const dpr = clamp(+o.dpr || (typeof window !== 'undefined' && window.devicePixelRatio) || 1, 1, 3);
  let w = +o.w || +o.size || 0, h = +o.h || +o.size || 0;
  if (o.size || o.w || o.h) { if (!w) w = h; if (!h) h = w; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  else { w = cv.width / dpr; h = cv.height / dpr; }
  if (!(w > 4 && h > 4)) return false;
  const shape = o.shape || (Math.abs(w - h) < 2 ? 'round' : 'card');
  let bk = o.bk; if (bk == null) { const G = window.HTG; try { const L = G && G.CFG && G.CFG.crew; const q = L && L.find(x => x.id === id); bk = q ? q.bk : 0; } catch (_) { bk = 0; } }
  const D0 = DPR, d0 = depth; DPR = dpr;
  try {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    sv(c);
    const R = Math.min(w, h) / 2;
    if (shape === 'round') circ(c, w / 2, h / 2, R - 0.5); else rr(c, 0.5, 0.5, w - 1, h - 1, Math.min(w, h) * 0.1);
    c.clip();
    if (o.bg !== false) portraitBg(c, w, h, bk | 0);
    // buste : la tête occupe ~38 % de la hauteur, épaules qui sortent par le bas
    const s = Math.min(w * 1.05, h) / 64, cy0 = h - s * 1.42 * 25, P = Object.assign({ id: 'pt_' + id, turn: 0.22, hold: 0 }, d);
    sv(c); c.translate(w / 2 + w * 0.02, cy0); c.scale(s * 1.42, s * 1.42); c.lineJoin = 'round';
    if (o.locked) { // silhouette : on dessine sur un calque puis on l'aplatit
      rs(c);
      const t = mk(w, h), q = t.c; q.translate(w / 2 + w * 0.02, cy0); q.scale(s * 1.42, s * 1.42); q.lineJoin = 'round'; crewBust(q, P, role);
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = 'rgba(40,52,66,.82)'; q.fillRect(0, 0, t.cv.width, t.cv.height);
      c.drawImage(t.cv, 0, 0, w, h);
    } else { crewBust(c, P, role); rs(c); }
    // lumière éditoriale : léger voile chaud en haut à gauche, ombre douce en bas
    c.fillStyle = rg(c, w * 0.25, h * 0.15, Math.max(w, h) * 0.9, ['rgba(255,246,226,.16)', 'rgba(255,246,226,0)']); c.fillRect(0, 0, w, h);
    c.fillStyle = vgrad(c, h * 0.75, h, ['rgba(20,24,30,0)', 'rgba(20,24,30,.14)']); c.fillRect(0, h * 0.75, w, h * 0.25);
    rs(c);
    if (o.ring !== false) {
      c.strokeStyle = o.ring || 'rgba(255,255,255,.95)'; c.lineWidth = Math.max(1, R * 0.05);
      if (shape === 'round') circ(c, w / 2, h / 2, R - c.lineWidth / 2); else rr(c, c.lineWidth / 2, c.lineWidth / 2, w - c.lineWidth, h - c.lineWidth, Math.min(w, h) * 0.1);
      c.stroke();
    }
  } catch (e) { errOnce('HTR.portrait', e); }
  finally { DPR = D0; while (depth > d0) { try { c.restore(); } catch (_) { /* rien */ } depth--; } }
  return true;
}

// ---------- état de la base affichée (lu une fois par frame) ----------
const STG_AT = { balisage: 1, hangar2: 2, parking: 3, tour: 4, terminal2: 6, secours: 8, signature: 10, ecole: 15, musee: 20 };
const STG_T = [0, 1, 2, 3, 4, 6, 8, 10, 15, 20];
const P2 = { st: 0, D: {}, key: '', bk: 0, crewAt: 0, crew: [], byRole: {}, idn: null, idnAt: -1e9, ev: null, W: 390, depK: '', ceilK: '' };
function stg(id) { return P2.st >= (STG_AT[id] || 99); }
function dh(id) { return !!P2.D[id]; }
function p2Read(G, S, b, now) {
  let st = 0;
  try { st = typeof G.stage === 'function' ? +G.stage(b) : +(b.pres || 0); } catch (_) { st = +(b.pres || 0); }
  if (!(st >= 0)) st = 0; P2.st = st; P2.bk = b.k;
  let tier = 0; for (let k = 0; k < STG_T.length; k++) if (st >= STG_T[k]) tier = k;
  const dl = (S && Array.isArray(S.deco) && Array.isArray(S.deco[b.k])) ? S.deco[b.k] : [];
  const D = {}; for (const id of dl) if (typeof id === 'string') D[id] = 1; P2.D = D;
  P2.depK = b.k === 4 && Array.isArray(b.dep) ? b.dep.map(x => x ? 1 : 0).join('') : '';
  P2.ceilK = b.k === 5 ? String(b.ceil || 0) : '';
  P2.key = tier + ':' + Object.keys(D).sort().join(',') + ':' + P2.depK + ':' + P2.ceilK + ':' + (b.k === 5 ? b.rl.map(x => x ? 1 : 0).join('') : '');
  // équipage affecté à la base (relu toutes les secondes)
  const tn = FRN / 60;
  if (tn - P2.crewAt > 1 || tn < P2.crewAt || P2.crewBk !== b.k || P2.crewTh !== curTh) {
    P2.crewAt = tn; P2.crewTh = curTh; P2.crewBk = b.k; P2.crew = []; P2.byRole = {};
    if (typeof G.crewList === 'function') {
      try { for (const m of G.crewList(S)) if (m && m.have && m.at === b.k) { const r = CREW_JOB[m.job] || crewDesc(m.id).role; P2.crew.push({ id: m.id, role: r, lv: m.lv }); (P2.byRole[r] || (P2.byRole[r] = [])).push(m.id); } } catch (_) { /* rien */ }
    }
    // les figurants de métier prennent les traits de l'équipage de la base (mécanicienne en visite, pilote au hangar)
    let pm = P2.byRole.pilot, mm = P2.byRole.mech;
    if (NOTERM) pm = mm = null; // v7.5 : chacun est dessiné à son poste ; les figurants gardent leur tenue générique (pas de sosie)
    STAFF.pilot = pm && pm.length ? crewFig(pm[0], 'pilot') : STAFF0.pilot;
    STAFF.pilotw = pm && pm.length > 1 ? crewFig(pm[1], 'pilot') : STAFF0.pilotw;
    STAFF.mech = mm && mm.length ? crewFig(mm[0], 'mech') : STAFF0.mech;
    crewAtRead(G, S, b);
  }
  P2.pause = null; if (typeof G.bx === 'function') { try { const x = G.bx(S, b, now); P2.pause = x && x.pause; } catch (_) { P2.pause = null; } }
  if (typeof G.baseId === 'function' && (tn - P2.idnAt > 2 || P2.idnBk !== b.k)) { P2.idnAt = tn; P2.idnBk = b.k; try { P2.idn = G.baseId(S, b.k, now); } catch (_) { P2.idn = null; } }
}
const STAFF0 = { pilot: STAFF.pilot, pilotw: STAFF.pilotw, mech: STAFF.mech };
// v7.1 (A5) : la base grandit à chaque Agrandir (pavois de fanions sur l'acrotère, un par agrandissement) + pancarte de chantier qui explique le gain
const PRX = { t: -9, bk: -1, d: null };
const PFLAG = ['#e0694a', '#f2c14e', '#1f8a5b', '#2f6db0', '#f4f6f8', '#7046b0'];
function presDecor(c, G, S, b, Lo, clock) {
  const HGp = headGeo(Lo), T = HGp.T, n = Math.min(12, Math.max(0, b.pres | 0));
  // v7.7 : gens animés devant le QG — passagers qui traversent le parvis, file qui avance
  if (!REDUCED && typeof drawFig === 'function' && typeof PAX !== 'undefined') {
    const gy = HGp.base + 30, x0 = Math.max(14, T.x - 30), x1 = T.x + T.w + 10;
    for (let k = 0; k < 5; k++) {
      const sp = 14 + k * 3, span = x1 - x0;
      let u = ((clock * sp + k * 67) % (span * 2)) / span; if (u > 1) u = 2 - u;
      const dir = ((clock * sp + k * 67) % (span * 2)) < span ? 1 : -1;
      const x = x0 + u * span, bob = Math.abs(Math.sin(clock * 6 + k * 2)) * 0.7;
      try { drawFig(c, PAX[(k * 3 + b.k) % PAX.length], 'walk', (clock * 1.6 + k * 0.37) % 1, 10, x, gy + (k % 2) * 5 - bob, PH * 1.15, dir, 1); } catch (_) { /* figurant optionnel */ }
    }
  }
  if (n > 0) { const Gr = GQ > 0 ? gradeAt(GQ, LT.eve) : null, x0 = T.x + 4, x1 = T.x + T.w - 4, y = HGp.base + 12, step = (x1 - x0) / Math.max(1, n);
    c.strokeStyle = Gr ? mix('#7d858c', Gr.mid, 0.5) : '#7d858c'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x0, y - 7); c.lineTo(x1, y - 7); c.stroke();
    for (let k = 0; k < n; k++) { const x = x0 + step * (k + 0.5), sw = REDUCED ? 0 : Math.sin(clock * 2.4 + k) * 0.8, col = PFLAG[k % PFLAG.length];
      c.fillStyle = Gr ? mix(col, Gr.mid, 0.45 * LT.u) : col; poly(c, [x - 2.4, y - 7, x + 2.4, y - 7, x + sw, y - 1.6]); c.fill(); } }
  if (FRN - PRX.t > 60 || FRN < PRX.t || PRX.bk !== b.k) { PRX.t = FRN; PRX.bk = b.k; PRX.d = gcall(G, 'presExplain', S, b.k); }
  const d = PRX.d; if (UIOFF || !d || typeof d !== 'object' || typeof d.short !== 'string' || !d.short) return;
  const str = d.short.slice(0, 32), f = '700 8.5px ' + FONT; c.font = f; const w = Math.ceil(c.measureText(str).width) + 12, h = 13, bx0 = T.x + 30, by0 = HGp.base + 34;
  const r = lbFit(bx0, by0, w, h, 'pancarte', 2, [0, 0, -20, 0, -30, 4, 0, 10, -40, 10, -30, 16], [2, lastW - 2, hudClear + 2, lastH - 2]); if (!r) return;
  const bx = bx0 + r[0], by = by0 + r[1], now = d.when && d.when.k === 'now';
  c.fillStyle = '#5b4a36'; c.fillRect(bx + 4, by + h, 1.2, 7); c.fillRect(bx + w - 5, by + h, 1.2, 7); // poteaux
  rr(c, bx, by, w, h, 2); c.fillStyle = now ? '#f2c14e' : '#fbf6ea'; c.fill(); c.strokeStyle = 'rgba(40,30,20,.5)'; c.lineWidth = 0.6; c.stroke();
  c.fillStyle = now ? '#1d2433' : '#e0694a'; for (let k = 0; k < w - 4; k += 6) c.fillRect(bx + 2 + k, by + h - 2.4, 3, 1.6); // bande de chantier
  c.fillStyle = '#1d2433'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, bx + w / 2, by + h / 2 - 0.8);
  if (now && !REDUCED) { const p = (clock * 0.8) % 1; c.strokeStyle = 'rgba(242,193,78,' + (0.6 * (1 - p)).toFixed(3) + ')'; c.lineWidth = 1.2; rr(c, bx - 2 - p * 4, by - 2 - p * 4, w + 4 + p * 8, h + 4 + p * 8, 4); c.stroke(); }
  // v7.7 : la pancarte est du décor, elle ne s'ouvre plus au toucher (bouton « Extension » en bas)
}
const PPK = { kind: 'pres', id: '', i: -1, bk: 0 };
// v7.1 (B11) : qui est où (crewAt), figures reconnaissables, prénom au toucher, « +XP » flottant, montée de niveau
const CW = { bossI: -1, padX: [], pad: [], mech: [], cabin: [], padAny: null, mechAny: null, hangar: null, boss: null, bossN: '', desk: [], lv: new Map(), xp: new Map(), fxF: -1e9,
  ln: [[], [], [], [], [], [], [], [], [], []], ft: [], hangarF: null, hangarI: -1, hangarAt: -9 }; // v7.5 : équipage par ligne (coin d'équipage), au repos (pied de page), à l'atelier
const CNM = new Map(), CW_ORD = { pilote: 0, chef: 1, meca: 2, accueil: 3, treuil: 4, boss: 5 };
function cwCmp(a, b) { return (a.co - b.co) || (a.cid < b.cid ? -1 : a.cid > b.cid ? 1 : 0); }
const CPOS = new Map(), CPK = new Map(), TAG = { id: '', t: -9, n: '' };
function crewAtRead(G, S, b) {
  CW.bossI = -1; for (let q = 0; q < CW.padX.length; q++) if (CW.padX[q]) CW.padX[q].length = 0;
  CW.pad.length = 0; CW.mech.length = 0; CW.cabin.length = 0; CW.padAny = CW.mechAny = CW.hangar = CW.boss = null; CW.desk.length = 0;
  for (let q = 0; q < 10; q++) CW.ln[q].length = 0; CW.ft.length = 0; CW.hangarF = null; CW.hangarI = -1; CNM.clear();
  const at = gcall(G, 'crewAt', S, b.k), rl = Array.isArray(b.rl) ? b.rl : [];
  if (Array.isArray(at)) for (const m of at) {
    if (!m || !m.id) continue; const f = memberFig(G, S, m); if (!f) continue; f.cn = m.n || ''; const i = m.i | 0;
    { // v7.5 : tout le monde à son poste, toujours visible (coin d'équipage de sa ligne, atelier, ou repos près du hangar)
      if (!f.cid) f.cid = m.id; CNM.set(m.id, f.cn); f.co = CW_ORD[m.job] != null ? CW_ORD[m.job] : 4; f.fat = +m.fat || 0; f.rest = !!m.rest;
      const okI = i >= 0 && i < 10 && !!rl[i];
      if (m.post === 'hangar' && okI && !CW.hangarF) { CW.hangarF = f; CW.hangarI = i; }
      else if ((m.post === 'pad' || m.post === 'cabin' || m.post === 'hangar') && okI) CW.ln[i].push(f);
      else CW.ft.push(f);
    }
    if (m.id === 'boss') { CW.boss = f; if (m.post === 'pad') CW.bossI = i; continue; }
    if (m.post === 'pad' && NOTERM && m.job !== 'meca' && (m.slot | 0) > 0 && i >= 0 && i < 10) { (CW.padX[i] || (CW.padX[i] = [])).push(f); continue; } // v7.4 : escale et cheffe·chef de base étalés sur l'aire
    if (m.post === 'pad') { if (m.job === 'meca') { CW.mech[i] = f; CW.mechAny = CW.mechAny || f; } else { CW.pad[i] = f; CW.padAny = CW.padAny || f; } }
    else if (m.post === 'cabin' && i >= 0 && i < 10) (CW.cabin[i] = CW.cabin[i] || [])[m.seat | 0] = f; // -59 : un pilote par cockpit
    else if (m.post === 'hangar') CW.hangar = CW.hangar || f;
    else if (m.post === 'desk') CW.desk.push(f);
  }
  if (!CW.boss) { const B = gcall(G, 'boss', S); if (B && typeof B === 'object' && (B.set || lookOk(B.look))) { const l = lookOk(B.look) ? B.look : { skin: 2, hair: 1, hairColor: 1, outfit: 3, acc: 0 }; CW.boss = lookFig('boss', l, 'boss'); CW.boss.cn = String(B.n || ''); CW.boss.co = 5; CNM.set('boss', CW.boss.cn); let q = 0; while (q < 9 && !rl[q]) q++; (rl[q] ? CW.ln[q] : CW.ft).push(CW.boss); } }
  for (let q = 0; q < 10; q++) if (CW.ln[q].length > 1) CW.ln[q].sort(cwCmp); if (CW.ft.length > 1) CW.ft.sort(cwCmp);
  if (CW.hangar && !NOTERM) STAFF.mech = CW.hangar;
  // montée de niveau / XP vues sans FX (repli si l'interface ne transmet pas les FX à HTR.fx)
  if (typeof G.crewList === 'function' && FRN - CW.fxF > 480) { try { for (const m of G.crewList(S)) { if (!m || !m.have) continue;
    const lv = +m.lv || 0, xp = +m.xp || 0, l0 = CW.lv.get(m.id), x0 = CW.xp.get(m.id);
    if (l0 != null && lv > l0) crewFx({ type: 'crewLv', id: m.id, lv }); else if (x0 != null && xp > x0 + 0.99 && m.at === b.k) crewFx({ type: 'xp', crewId: m.id, n: Math.floor(xp - x0) });
    CW.lv.set(m.id, lv); CW.xp.set(m.id, xp); } } catch (_) { /* rien */ } }
}
function crewSeen(P, x, fy, sc) { // position de la tête (monde) + zone de toucher {kind:'crew', id}
  const id = P && P.cid; if (!id) return;
  let q = CPOS.get(id); if (!q) { q = { x: 0, y: 0, t: 0 }; CPOS.set(id, q); } q.x = x; q.y = fy - PH * (sc || 1) - 3; q.t = nowClock;
  let o = CPK.get(id); if (!o) { o = { kind: 'crew', id, i: -1 }; CPK.set(id, o); }
  pkAdd(x - 6, fy - PH * (sc || 1) - 4, 12, PH * (sc || 1) + 6, o);
}
// v7.5 : prénoms permanents, tout petits, sous les pieds ; abrégés si la place manque, jamais sur une autre étiquette
const NMQ = []; let NQN = 0; const NSH = new Map(), NWC = new Map(), NFONT = () => '600 5.5px ' + FONT;
function nameQ(f, x, fy, bx0, bx1) { /* -51 : plus de prénoms sous les pieds ; le prénom s'affiche au toucher (crewTagDraw) */ }
function nmVar(n) { const v = [n], p = n.split(/[-\s]+/), t = p[0]; if (p.length > 1 && p[1]) v.push(t + (n.charAt(t.length) === '-' ? '-' : ' ') + p[1].charAt(0) + '.'); else if (t.length > 6) v.push(t.slice(0, 5) + '.'); if (t.length > 4) v.push(t.slice(0, 3) + '.'); v.push(n.charAt(0) + '.'); return v; }
function nmW(c, s) { let w = NWC.get(s); if (w == null) { w = Math.ceil(c.measureText(s).width) + 4; if (NWC.size > 400) NWC.clear(); NWC.set(s, w); } return w; }
const NCAND = [0, 0, -3, 0, 3, 0, -6, 0, 6, 0, -10, 0, 10, 0];
function crewNamesDraw(c) {
  NSH.clear(); if (!NQN) return;
  c.font = NFONT(); c.textAlign = 'center'; c.textBaseline = 'middle'; const h = 7;
  for (let k = 0; k < NQN; k++) { const q = NMQ[k], n = q.f.cn, V = nmVar(n);
    const sy = q.fy - LBOY; if (sy < hudClear - 10 || sy > lastH + 10) continue;
    for (let v = 0; v < V.length; v++) { const s = V[v], w = nmW(c, s), x0 = q.x - w / 2, y0 = q.fy + 1;
      const r = lbFit(x0, y0, w, h, 'prenom', 1, NCAND, [q.b0, q.b1, hudClear + 2, lastH - 2]); if (!r) continue;
      const x = x0 + r[0], yy = y0 + r[1];
      rr(c, x, yy, w, h, 3.5); c.fillStyle = 'rgba(16,22,30,.5)'; c.fill();
      c.fillStyle = 'rgba(255,255,255,.94)'; c.fillText(s, x + w / 2, yy + h / 2 + 0.3);
      NSH.set(q.f.cid, v === 0); break; }
  }
  NQN = 0;
}
const XPQ = [];
function crewFx(f) { // FX moteur xp / crewLv / recruit (via HTR.fx ou détection) : « +n XP » au-dessus de la tête, éclat et « Niveau n »
  if (!f || typeof f !== 'object') return false;
  const id = String(f.crewId || f.id || ''); if (!id) return false;
  if (f.type === 'xp') { const n = Math.max(1, Math.floor(+f.n || 1)); XPQ.push({ id, s: '+' + n + ' XP', c: '#a8f0b4', big: 0, t: nowClock }); }
  else if (f.type === 'crewLv') { XPQ.push({ id, s: 'Niveau ' + (Math.floor(+f.lv || +f.n || 0) || '\\u2191'), c: '#ffd36a', big: 1, t: nowClock }); }
  else return false;
  if (XPQ.length > 12) XPQ.shift(); return true;
}
function fxIn(f) { if (f && (f.type === 'xp' || f.type === 'crewLv')) { CW.fxF = FRN; return crewFx(f); } return false; }
function crewFxStep() { // émet les textes quand la personne a été vue à l'écran récemment (sinon on attend un peu, puis on abandonne)
  for (let k = XPQ.length - 1; k >= 0; k--) { const q = XPQ[k], p = CPOS.get(q.id);
    if (p && nowClock - p.t < 0.5) { text(p.x, p.y - 2, q.s, q.c, false, q.big ? 26 : 18); if (q.big) burst(p.x, p.y + 4, 'sparkle'); XPQ.splice(k, 1); }
    else if (nowClock - q.t > 6) XPQ.splice(k, 1); }
}
function crewTagDraw(c) { // prénom discret au toucher (2,5 s), placé dans la grille sans chevauchement
  if (!TAG.id || nowClock - TAG.t > 2.5) return;
  const p = CPOS.get(TAG.id); if (!p || nowClock - p.t > 0.5) return; // -51 : p était avalé par un commentaire (tag planté)
  const f = '600 10px ' + FONT; c.font = f; const w = Math.ceil(c.measureText(TAG.n).width) + 10, h = 14;
  const r = lbFit(p.x - w / 2, p.y - h - 2, w, h, 'crew', 2, [0, 0, 0, -10, 12, -4, -12, -4, 0, -20], [2, lastW - 2, hudClear + 2, lastH - 2]);
  if (r) { c.globalAlpha = clamp((2.5 - (nowClock - TAG.t)) / 0.4, 0, 1); chip(c, p.x + r[0], p.y - h / 2 - 2 + r[1], TAG.n, f, 'rgba(14,20,26,.8)', '#ffffff', h); c.globalAlpha = 1; }
}
function crewOf(role, k) { const L = P2.byRole[role]; return L && L.length ? L[(k || 0) % L.length] : null; }
// figure d'un membre de l'équipage (ou d'un figurant de métier si personne n'est affecté)
function crewOrStaff(role, k, fb) { const id = NOTERM ? null : crewOf(role, k); return id ? crewFig(id, role) : (fb || STAFF.ramp); }

// ---------- petits objets réutilisables ----------
function windsock(c, x, gy, h, cols, tense) { // manche à air sur mât ; tense 0..1 (vent)
  c.strokeStyle = '#8a96a0'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, gy - h); c.stroke();
  const n = 5, L = 2.7, droop = (1 - tense) * 0.55;
  for (let k = 0; k < n; k++) {
    const x0 = x + 1 + k * L, h0 = 4 - k * 0.45, h1 = 4 - (k + 1) * 0.45, m = gy - h + 4 + k * droop * 2.2, m1 = m + droop * 2.2;
    c.fillStyle = cols[k % cols.length]; poly(c, [x0, m - h0, x0 + L + 0.1, m1 - h1, x0 + L + 0.1, m1 + h1, x0, m + h0]); c.fill();
  }
}
function potPlant(c, x, gy, kind, s) { // pot en terre cuite + végétal (olive, lavande, palmier nain)
  s = s || 1;
  c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 1, gy + 0.5, 5 * s, 1.4 * s); c.fill();
  poly(c, [x - 4 * s, gy - 7 * s, x + 4 * s, gy - 7 * s, x + 3 * s, gy, x - 3 * s, gy]); c.fillStyle = lgrad(c, x - 4 * s, 0, x + 4 * s, 0, '#d98a5c', '#9c5432'); c.fill();
  c.fillStyle = '#b8683e'; c.fillRect(x - 4.4 * s, gy - 7.6 * s, 8.8 * s, 1.4 * s);
  if (kind === 'olive') {
    c.strokeStyle = '#6b5a45'; c.lineWidth = 1.3 * s; c.beginPath(); c.moveTo(x, gy - 7 * s); c.quadraticCurveTo(x - 2 * s, gy - 11 * s, x + 0.5 * s, gy - 15 * s); c.stroke();
    for (const [dx, dy, r] of [[-4, -17, 4.2], [2.5, -19, 4.6], [5, -15.5, 3.4], [-1, -21, 3.6]]) { c.fillStyle = '#7d8f5a'; ell(c, x + dx * s, gy + dy * s, r * s, r * 0.75 * s); c.fill(); c.fillStyle = 'rgba(220,230,200,.35)'; ell(c, x + (dx - 1) * s, gy + (dy - 1) * s, r * 0.5 * s, r * 0.35 * s); c.fill(); }
  } else {
    for (let k = -2; k <= 2; k++) { c.fillStyle = k % 2 ? '#6d5aa8' : '#8b78c6'; c.fillRect(x + k * 1.4 * s - 0.4, gy - 13 * s + Math.abs(k), 0.9 * s, 6 * s); }
    c.fillStyle = '#5c7a3e'; c.fillRect(x - 3 * s, gy - 8.4 * s, 6 * s, 1.4 * s);
  }
}
function bench(c, x, gy, s) {
  s = s || 1; c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 8 * s, gy + 0.4, 9 * s, 1.3); c.fill();
  c.fillStyle = '#3d4248'; c.fillRect(x + 1 * s, gy - 4 * s, 1 * s, 4 * s); c.fillRect(x + 14 * s, gy - 4 * s, 1 * s, 4 * s);
  c.fillStyle = '#9a6a42'; c.fillRect(x, gy - 4.6 * s, 16 * s, 1.5 * s); c.fillStyle = '#b07a4c'; c.fillRect(x, gy - 8 * s, 16 * s, 1.3 * s); c.fillRect(x, gy - 6.2 * s, 16 * s, 1.1 * s);
}
function retroLamp(c, x, gy, h) {
  c.fillStyle = '#2f3740'; c.fillRect(x - 0.7, gy - h, 1.4, h); c.fillRect(x - 1.6, gy - 1.5, 3.2, 1.5);
  c.fillStyle = '#2f3740'; poly(c, [x - 2.4, gy - h, x + 2.4, gy - h, x + 1.6, gy - h - 4.4, x - 1.6, gy - h - 4.4]); c.fill();
  c.fillStyle = '#ffe9a8'; c.fillRect(x - 1.5, gy - h - 3.6, 3, 3); c.fillStyle = '#2f3740'; c.fillRect(x - 2.6, gy - h - 5.4, 5.2, 1.2);
}
function palmT(c, x, gy, h, lean) { palm(c, x, gy, h, lean || 0); c.fillStyle = 'rgba(255,220,150,.55)'; ell(c, x, gy + 0.5, 3, 1); c.fill(); }
function hutStilts(c, x, gy, col, rf) {
  c.fillStyle = '#5a4634'; for (const px of [x + 1, x + 9]) c.fillRect(px, gy - 5, 1.2, 5);
  c.fillStyle = col; c.fillRect(x - 1, gy - 14, 12, 9); c.fillStyle = rf; poly(c, [x - 2.4, gy - 13.4, x + 5, gy - 19, x + 12.4, gy - 13.4]); c.fill();
  c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x + 3.6, gy - 11, 3, 3); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + 6, gy - 14, 5, 9);
}
function bikeRack(c, x, gy) {
  c.fillStyle = 'rgba(10,16,22,.18)'; c.fillRect(x - 1, gy - 0.5, 30, 1.5);
  c.fillStyle = '#8a6a48'; c.fillRect(x, gy - 13, 1.4, 13); c.fillRect(x + 27, gy - 13, 1.4, 13); c.fillStyle = '#6b4f35'; poly(c, [x - 2, gy - 13, x + 30, gy - 13, x + 28, gy - 16, x, gy - 16]); c.fill();
  const BC = ['#2f8f9d', '#d1495b', '#e0a514'];
  for (let k = 0; k < 3; k++) { const bx = x + 5 + k * 8, col = BC[k]; c.strokeStyle = '#1d2024'; c.lineWidth = 0.8; circ(c, bx, gy - 2.6, 2.4); c.stroke(); circ(c, bx + 5, gy - 2.6, 2.4); c.stroke();
    c.strokeStyle = col; c.lineWidth = 0.9; c.beginPath(); c.moveTo(bx, gy - 2.6); c.lineTo(bx + 2.4, gy - 6); c.lineTo(bx + 5, gy - 2.6); c.lineTo(bx + 2, gy - 2.6); c.lineTo(bx + 2.4, gy - 6); c.lineTo(bx + 4.4, gy - 6.2); c.stroke(); }
}
// emplacements « parking » de l'en-tête : bande à gauche de la voie de service, sous l'avitailleur
function parkItem(c, id, x, gy) {
  if (id === 'bancs') { bench(c, x + 2, gy, 0.95); retroLamp(c, x + 24, gy, 16); }
  else if (id === 'velos') bikeRack(c, x + 1, gy);
  else if (id === 'oliviers') { potPlant(c, x + 7, gy, 'olive', 0.9); potPlant(c, x + 23, gy, 'olive', 0.8); }
  else if (id === 'palmiers') { palmT(c, x + 8, gy, 24, -3); palmT(c, x + 24, gy, 20, 3); }
  else if (id === 'cabanes') { hutStilts(c, x + 1, gy, '#d1495b', '#5a3a2a'); hutStilts(c, x + 17, gy, '#2f8f9d', '#3a2a22'); }
  else if (id === 'bouees') { for (let k = 0; k < 3; k++) { circ(c, x + 7 + k * 8, gy - 5 - (k % 2) * 3, 3.6); c.fillStyle = ['#e2572b', '#f4f2ec', '#2f6db0'][k]; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 1.1; c.beginPath(); c.arc(x + 7 + k * 8, gy - 5 - (k % 2) * 3, 2.2, 0, TAU); c.stroke(); }
    c.fillStyle = '#8a6a48'; c.fillRect(x + 18, gy - 8, 10, 8); c.strokeStyle = 'rgba(0,0,0,.3)'; c.strokeRect(x + 18, gy - 8, 10, 8); }
  else if (id === 'corral') { c.strokeStyle = '#8a6a48'; c.lineWidth = 1.4; for (const px of [2, 14, 26, 38]) { c.beginPath(); c.moveTo(x + px, gy); c.lineTo(x + px, gy - 10); c.stroke(); }
    c.beginPath(); c.moveTo(x, gy - 9); c.lineTo(x + 40, gy - 9); c.moveTo(x, gy - 5); c.lineTo(x + 40, gy - 5); c.stroke();
    c.fillStyle = '#7a4a28'; ell(c, x + 20, gy - 7, 7, 3); c.fill(); c.strokeStyle = '#7a4a28'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 25, gy - 9); c.lineTo(x + 29, gy - 14); c.stroke(); circ(c, x + 30, gy - 14, 2); c.fill(); }
}
const PARK_IDS = ['bancs', 'velos', 'oliviers', 'palmiers', 'cabanes', 'bouees', 'corral'];
const ACC_IDS = ['jardin', 'terrasse', 'guirlandes', 'lanternes', 'chalet', 'refuge', 'drapeaux'];
const GARD_IDS = ['potager', 'fontaine', 'kiosque', 'parasols', 'sapins', 'phare', 'asado', 'stupa', 'serre', 'pergola', 'ruches', 'bassin', 'moulins', 'hamac', 'pingpong', 'horloge', 'drapeau', 'bougain', 'marche', 'lupins', 'cairns', 'lavande', 'cloche', 'tapisd', 'simu', 'bambi', 'rose'];
const GARD_W = { potager: 40, fontaine: 34, kiosque: 40, parasols: 42, sapins: 36, phare: 22, asado: 36, stupa: 30, bancs: 30, velos: 32, oliviers: 30, palmiers: 32, cabanes: 32, serre: 38, pergola: 38, ruches: 32, bassin: 40, moulins: 38, hamac: 38, pingpong: 38, horloge: 24, drapeau: 24, bougain: 34, marche: 42, lupins: 40, cairns: 30, lavande: 42, cloche: 28, tapisd: 40, simu: 34, bouees: 30, corral: 40, jardin: 40, terrasse: 42, guirlandes: 42, lanternes: 42, drapeaux: 42, chalet: 34, refuge: 34, bambi: 34, marche: 42, cairns: 34, rose: 34 };

// ---------- en-tête : aile d'accueil, chalet/refuge (derrière l'avitailleur) ----------
function terminal2(c, x0, x1, gy, tv, P) {
  const w = x1 - x0; if (w < 22) return;
  const h = 26, y = gy - h;
  c.fillStyle = 'rgba(10,20,30,.22)'; ell(c, x0 + w / 2 + 3, gy + 1, w / 2 + 4, 3); c.fill();
  const wall = tv === 'chalet' ? ['#9a6a42', '#6a4428'] : tv === 'glass' ? ['#56636e', '#323c45'] : tv === 'rig' ? ['#eef1f3', '#c2c9cf'] : ['#f1efe9', '#cfcac0'];
  c.fillStyle = lgrad(c, x0, 0, x1, 0, wall[0], wall[1]); c.fillRect(x0, y, w, h);
  // rez-de-chaussée vitré, étage à brise-soleil
  c.fillStyle = vgrad(c, y + 12, gy - 1, ['#a9cde0', '#3f6c84', '#1d3a4c']); c.fillRect(x0 + 2, y + 12, w - 4, h - 13);
  c.fillStyle = 'rgba(255,255,255,.28)'; poly(c, [x0 + 4, gy - 1, x0 + 9, y + 12, x0 + 13, y + 12, x0 + 8, gy - 1]); c.fill();
  c.fillStyle = tv === 'chalet' ? '#5a3a22' : '#c6ccd0'; for (let xx = x0 + 9; xx < x1 - 3; xx += 9) c.fillRect(xx, y + 12, 1, h - 13);
  const lou = tv === 'chalet' ? '#7a5434' : tv === 'glass' ? '#c9a24a' : tv === 'rig' ? '#e0a800' : '#b5835a';
  c.fillStyle = vgrad(c, y + 3, y + 11, ['#88a9bb', '#2f4a5b']); c.fillRect(x0 + 2, y + 3, w - 4, 8);
  c.fillStyle = lou; for (let xx = x0 + 3; xx < x1 - 2; xx += 2.6) c.fillRect(xx, y + 3, 1.1, 8);
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x0, y + 11, w, 1);
  // toiture végétalisée (enneigée au chalet), acrotère
  if (tv === 'chalet') { c.fillStyle = '#4a3324'; poly(c, [x0 - 3, y + 1, x0 + w / 2, y - 8, x1 + 3, y + 1]); c.fill(); c.fillStyle = '#ffffff'; poly(c, [x0 - 3, y, x0 + w / 2, y - 9, x1 + 3, y, x1 + 1, y + 1.5, x0 + w / 2, y - 7, x0 - 1, y + 1.5]); c.fill(); }
  else { c.fillStyle = tv === 'rig' ? '#4f5b66' : '#5c6770'; c.fillRect(x0 - 2, y - 2, w + 4, 3); c.fillStyle = shade(P.grass, -0.15); c.fillRect(x0, y - 4, w, 2.4); c.fillStyle = shade(P.grass, 0.15); for (let xx = x0 + 2; xx < x1 - 1; xx += 5) { circ(c, xx, y - 4, 1.6); c.fill(); } }
  // entrée et auvent
  const dx = x0 + Math.min(w - 10, 10); c.fillStyle = '#2a4658'; c.fillRect(dx, gy - 10, 7, 10); c.fillStyle = 'rgba(255,240,200,.35)'; c.fillRect(dx + 3.2, gy - 10, 0.6, 10);
  c.fillStyle = tv === 'chalet' ? '#6a4428' : '#8d979e'; c.fillRect(dx - 3, gy - 12, 13, 1.6);
}
function chaletDeco(c, x, gy, refuge) { // chalet d'accueil (Alpes) / refuge au toit de tôle rouge (Patagonie)
  c.fillStyle = 'rgba(10,20,30,.22)'; ell(c, x + 15, gy + 1, 17, 2.4); c.fill();
  c.fillStyle = refuge ? lgrad(c, x, 0, x + 30, 0, '#c9b28a', '#8c7652') : lgrad(c, x, 0, x + 30, 0, '#a97448', '#6e4a2c'); c.fillRect(x + 2, gy - 15, 26, 15);
  c.fillStyle = 'rgba(40,22,10,.3)'; for (let yy = gy - 13; yy < gy; yy += 3) c.fillRect(x + 2, yy, 26, 0.6);
  c.fillStyle = refuge ? '#b8332b' : '#4a3324'; poly(c, [x - 1, gy - 14, x + 15, gy - 25, x + 31, gy - 14]); c.fill();
  if (refuge) { c.fillStyle = 'rgba(255,255,255,.18)'; for (let k = 0; k < 6; k++) { c.fillRect(x + 2 + k * 5, gy - 21 + Math.abs(k - 2.5) * 1.4, 0.8, 6); } }
  else { c.fillStyle = '#ffffff'; poly(c, [x - 1, gy - 15, x + 15, gy - 26, x + 31, gy - 15, x + 29, gy - 13.6, x + 15, gy - 23.6, x + 1, gy - 13.6]); c.fill(); }
  c.fillStyle = '#5b5550'; c.fillRect(x + 22, gy - 26, 3.4, 7); // cheminée
  c.fillStyle = '#ffd98a'; c.fillRect(x + 6, gy - 10, 5, 4); c.fillRect(x + 19, gy - 10, 5, 4); c.fillStyle = '#5a3a22'; c.fillRect(x + 8.2, gy - 10, 0.6, 4); c.fillRect(x + 21.2, gy - 10, 0.6, 4);
  c.fillStyle = '#3a2618'; c.fillRect(x + 13, gy - 8, 4.4, 8);
}
// tour de contrôle neuve (stade 4) : fût élancé, vigie vitrée teintée, radar ; dessinée dans le repère de la tour (translate(tx, dy))
function towerNew(c, P) {
  const o = 18; // vigie sous la barre du haut
  ell(c, 120, 198, 20, 3.2); c.fillStyle = 'rgba(0,0,0,.22)'; c.fill();
  poly(c, [104, 198, 136, 198, 130, 186, 110, 186]); c.fillStyle = lgrad(c, 104, 0, 136, 0, '#eceae4', '#a9a69f'); c.fill();
  c.fillStyle = lgrad(c, 110, 0, 130, 0, '#f1f0ec', '#b9b6ae'); c.fillRect(111, 84 + o, 18, 103 - o);
  texture(c, 0.25, () => c.rect(111, 84 + o, 18, 103 - o), 111, 84 + o, 18, 103 - o);
  c.fillStyle = 'rgba(40,60,80,.55)'; for (let yy = 112; yy < 182; yy += 14) c.fillRect(117.5, yy, 5, 7); // fenêtres de l'escalier
  c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(126, 84 + o, 3, 103 - o);
  c.fillStyle = '#34424e'; c.fillRect(104, 86 + o, 32, 4);
  poly(c, [98, 64 + o, 142, 64 + o, 136, 86 + o, 104, 86 + o]); c.fillStyle = lgrad(c, 0, 64 + o, 0, 86 + o, '#a7d3d3', '#1f4450'); c.fill();
  c.fillStyle = 'rgba(255,255,255,.5)'; poly(c, [103, 66 + o, 110, 66 + o, 108, 84 + o, 106, 84 + o]); c.fill();
  c.strokeStyle = '#2b3640'; c.lineWidth = 0.8; c.beginPath(); for (let k = 0; k <= 5; k++) { c.moveTo(98 + k * 8.8, 64 + o); c.lineTo(104 + k * 6.4, 86 + o); } c.stroke();
  rr(c, 95, 58 + o, 50, 6.4, 2); c.fillStyle = vgrad(c, 58 + o, 64 + o, ['#4a5763', '#26313a']); c.fill(); c.fillStyle = P.accent; c.fillRect(95, 62.4 + o, 50, 1.6);
  c.strokeStyle = '#34424e'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(108, 58 + o); c.lineTo(108, 46 + o); c.moveTo(132, 58 + o); c.lineTo(132, 50 + o); c.stroke();
  poly(c, [100, 46 + o, 116, 46 + o, 114, 43 + o, 102, 43 + o]); c.fillStyle = '#d7dde2'; c.fill(); c.fillStyle = '#ff3b30'; circ(c, 132, 49.4 + o, 1.3); c.fill();
}
// bâtiment signature (stade 10), sur l'horizon de la zone libre à gauche de la tour ; repère du décor lointain (sol à 196)
function signature(c, k, x0, x1, P) {
  const w = x1 - x0, cx = x0 + w * 0.55, g0 = 190;
  c.save();
  const haze = (col) => mix(col, P.sky[2], 0.18);
  if (k === 0) { // héliport panoramique : cap rocheux, villa en gradins blanche, disque de poser en porte-à-faux
    c.fillStyle = haze('#b98a62'); poly(c, [x0 - 4, g0, x0 + 6, 168, cx - 6, 160, cx + 18, 163, x1 + 6, g0]); c.fill();
    c.fillStyle = haze('#f4f2ec'); c.fillRect(cx - 22, 146, 38, 15); c.fillRect(cx - 14, 136, 26, 11);
    c.fillStyle = haze('#6fa9c8'); c.fillRect(cx - 20, 150, 34, 4); c.fillRect(cx - 12, 139, 22, 3.6);
    c.fillStyle = haze('#d7d4cc'); poly(c, [cx + 8, 136, cx + 30, 134, cx + 30, 137, cx + 8, 139]); c.fill();
    c.fillStyle = haze('#5d6a75'); ell(c, cx + 26, 133.6, 11, 2.6); c.fill(); c.fillStyle = haze('#e9e7e1'); ell(c, cx + 26, 132.8, 10, 2.2); c.fill();
    c.strokeStyle = '#ffd23f'; c.lineWidth = 0.7; c.beginPath(); c.ellipse(cx + 26, 132.8, 6, 1.3, 0, 0, TAU); c.stroke();
    c.strokeStyle = haze('#8d979e'); c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx + 18, 137); c.lineTo(cx + 12, 150); c.stroke();
  } else if (k === 1) { // chalet-héliport suspendu sur un éperon
    c.fillStyle = haze('#8b8d93'); poly(c, [x0 - 4, g0, x0 + 4, 150, cx - 4, 120, cx + 8, 132, x1 + 4, g0]); c.fill();
    c.fillStyle = '#ffffff'; poly(c, [x0 + 4, 150, cx - 4, 120, cx + 2, 126, cx - 10, 132, x0 + 10, 152]); c.fill();
    c.fillStyle = haze('#8a5a34'); c.fillRect(cx - 4, 110, 30, 16); c.fillStyle = haze('#4a3324'); poly(c, [cx - 8, 111, cx + 11, 98, cx + 30, 111]); c.fill();
    c.fillStyle = '#ffffff'; poly(c, [cx - 8, 110, cx + 11, 97, cx + 30, 110, cx + 28, 111.4, cx + 11, 99.4, cx - 6, 111.4]); c.fill();
    c.fillStyle = 'rgba(255,214,140,.9)'; for (let k2 = 0; k2 < 4; k2++) c.fillRect(cx - 1 + k2 * 7, 115, 4, 5);
    c.strokeStyle = haze('#5a3a22'); c.lineWidth = 1; c.beginPath(); c.moveTo(cx + 26, 124); c.lineTo(cx + 36, 116); c.moveTo(cx + 26, 118); c.lineTo(cx + 36, 116); c.stroke();
    c.fillStyle = haze('#6b5a45'); c.fillRect(cx + 26, 114.4, 16, 2.2); c.fillStyle = '#ffd23f'; c.fillRect(cx + 31, 113.6, 6, 0.9);
  } else if (k === 2) { // tour-héliport de verre, disque à 60 % de la hauteur
    const top = 82;
    c.fillStyle = haze('#6f8597'); poly(c, [cx - 7, g0, cx + 7, g0, cx + 4, top, cx - 3, top - 6]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; poly(c, [cx - 7, g0, cx - 2, g0, cx, top - 2, cx - 3, top - 6]); c.fill();
    c.fillStyle = 'rgba(255,240,200,.5)'; for (let yy = top + 6; yy < g0 - 4; yy += 5) c.fillRect(cx - 4, yy, 8, 0.8);
    c.fillStyle = haze('#3d4a55'); poly(c, [cx + 3, top + 22, cx + 20, top + 20, cx + 20, top + 22.6, cx + 3, top + 25]); c.fill();
    ell(c, cx + 20, top + 20.4, 10, 2.4); c.fillStyle = haze('#2f3a44'); c.fill(); ell(c, cx + 20, top + 19.6, 9, 2); c.fillStyle = haze('#e9e7e1'); c.fill();
    c.strokeStyle = '#ffd23f'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(cx + 20, top + 19.6, 5.4, 1.2, 0, 0, TAU); c.stroke();
    c.strokeStyle = haze('#3d4a55'); c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx - 0.5, top - 6); c.lineTo(cx - 0.5, top - 20); c.stroke();
  } else if (k === 3) { // plateforme-hôtel : piles, bloc vie, hélipont, torchère
    const y = 150;
    c.fillStyle = haze('#4c5a66'); for (const px of [cx - 18, cx - 4, cx + 10]) c.fillRect(px, y + 12, 3, g0 - y - 12);
    c.fillStyle = haze('#e8edf0'); c.fillRect(cx - 22, y, 36, 13); c.fillStyle = haze('#f08c2e'); c.fillRect(cx - 22, y + 4, 36, 2);
    c.fillStyle = 'rgba(255,230,170,.85)'; for (let k2 = 0; k2 < 6; k2++) c.fillRect(cx - 20 + k2 * 6, y + 8, 3, 2.4);
    c.fillStyle = haze('#3d4852'); c.fillRect(cx - 26, y - 3, 22, 3); c.fillStyle = '#c9ef1e'; c.fillRect(cx - 20, y - 3.6, 10, 0.8);
    c.strokeStyle = haze('#59646e'); c.lineWidth = 1; c.beginPath(); c.moveTo(cx + 10, y); c.lineTo(cx + 26, y - 22); c.stroke();
    c.fillStyle = 'rgba(255,170,60,.85)'; ell(c, cx + 27, y - 24, 2, 3); c.fill();
  } else if (k === 4) { // station australe aux toits rouges
    const y = 170;
    for (const [dx, ww, hh] of [[-24, 14, 10], [-8, 18, 13], [12, 12, 9]]) {
      c.fillStyle = haze('#e9e4d8'); c.fillRect(cx + dx, y + 14 - hh, ww, hh); c.fillStyle = haze('#c0392b'); poly(c, [cx + dx - 2, y + 15 - hh, cx + dx + ww / 2, y + 8 - hh, cx + dx + ww + 2, y + 15 - hh]); c.fill();
      c.fillStyle = 'rgba(255,214,140,.85)'; c.fillRect(cx + dx + 3, y + 8 - hh / 3, 3, 3);
    }
    c.strokeStyle = haze('#59646e'); c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx + 20, y + 4); c.lineTo(cx + 20, y - 24); c.moveTo(cx + 16, y - 16); c.lineTo(cx + 24, y - 16); c.stroke();
    c.fillStyle = '#ff3b30'; circ(c, cx + 20, y - 24, 1.1); c.fill();
  } else { // monastère-héliport : murs blancs à bande ocre, toit doré, terrasse de poser, drapeaux
    const y = 142;
    c.fillStyle = haze('#8a7f74'); poly(c, [x0 - 4, g0, x0 + 8, 160, cx + 20, 156, x1 + 4, g0]); c.fill();
    c.fillStyle = haze('#f3efe6'); c.fillRect(cx - 18, y, 30, 18); c.fillRect(cx - 12, y - 9, 18, 10);
    c.fillStyle = haze('#8c2f2f'); c.fillRect(cx - 18, y + 1, 30, 2.4); c.fillRect(cx - 12, y - 8, 18, 2);
    c.fillStyle = '#d9a52b'; poly(c, [cx - 14, y - 9, cx - 3, y - 16, cx + 8, y - 9]); c.fill(); c.fillRect(cx - 3.6, y - 19, 1.2, 3.4);
    c.fillStyle = 'rgba(60,40,30,.6)'; for (let k2 = 0; k2 < 4; k2++) c.fillRect(cx - 15 + k2 * 7, y + 8, 3, 5);
    c.fillStyle = haze('#cfc8bc'); c.fillRect(cx + 12, y + 10, 18, 2.6); c.strokeStyle = '#ffd23f'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(cx + 21, y + 10.6, 4.6, 1, 0, 0, TAU); c.stroke();
    const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'];
    c.strokeStyle = 'rgba(80,70,60,.6)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(cx - 18, y - 2); c.quadraticCurveTo(cx - 28, y + 4, x0 + 2, y + 12); c.stroke();
    for (let k2 = 0; k2 < 6; k2++) { const u = k2 / 6, xx = lerp(cx - 19, x0 + 3, u), yy = lerp(y - 1, y + 11, u) + Math.sin(u * PI) * 3; c.fillStyle = FL[k2 % 5]; c.fillRect(xx - 1.2, yy, 2.4, 2.6); }
  }
  c.restore();
}
// décor de l'en-tête lié aux stades et aux décorations (dans le calque de premier plan en cache)
function headStageBack(c, g, W, th, P, Lo, tv) {
  const ZW = 94 + g.tx, gy = g.base + 1;
  let x0 = 3;
  if (dh('chalet') || dh('refuge')) { chaletDeco(c, 2, gy, dh('refuge')); x0 = 36; }
  if (stg('terminal2')) terminal2(c, x0, ZW - 10, gy, tv, P);
}
function headStageFront(c, g, W, th, P, Lo, tv) {
  const T = g.T, tp = g.tp, ZW = 94 + g.tx;
  // tour neuve : on efface l'ancienne (calque transparent au-dessus du tarmac), puis on la redessine
  if (stg('tour')) {
    sv(c); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fillRect(g.tx + 94, 80 + g.dy, 48, g.base - 3 - (80 + g.dy)); rs(c);
    sv(c); c.translate(g.tx, g.dy); towerNew(c, P); rs(c);
  }
  // manche à air (colorée avec la décoration)
  if (stg('tour')) { sv(c); c.translate(g.tx, g.dy); windsock(c, 96, 198, 28, dh('manche') ? ['#2f8f9d', '#f2c230', '#d1495b', '#ffffff'] : ['#ff6a1a', '#ffffff'], 0.8); rs(c); }
  else if (dh('manche')) { sv(c); c.translate(g.tx, g.dy); c.globalCompositeOperation = 'destination-out'; c.fillRect(96.8, 168, 16, 12); c.globalCompositeOperation = 'source-over'; windsock(c, 96, 198, 28, ['#2f8f9d', '#f2c230', '#d1495b', '#ffffff'], 0.8); rs(c); }
  // jardinières fleuries le long de la façade
  if (dh('jardin')) {
    const y = T.y + T.h - 6;
    rr(c, T.x - 2, y, T.w + 4, 6, 1.5); c.fillStyle = lgrad(c, 0, y, 0, y + 6, '#c97a4e', '#8e4c2c'); c.fill();
    for (let xx = T.x + 1; xx < T.x + T.w; xx += 3.2) { const k = Math.round(xx); c.fillStyle = k % 3 === 0 ? '#d1495b' : k % 3 === 1 ? '#8b78c6' : '#6d5aa8'; circ(c, xx, y - 1 - (k % 2) * 1.4, 1.3); c.fill(); }
    c.fillStyle = '#5c7a3e'; for (let xx = T.x; xx < T.x + T.w; xx += 4.4) c.fillRect(xx, y - 0.6, 2.4, 1);
  }
  // guirlandes et drapeaux de prière : entre la vigie et l'angle du terminal
  const tA = stg('tour') ? [g.tx + 142, 90 + g.dy] : [g.tx + 136, 112 + g.dy], tB = [T.x - 4, T.y + 8];
  const strand = (a, b, sag, fn, n) => { c.strokeStyle = 'rgba(40,44,50,.65)'; c.lineWidth = 0.45; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + sag, b[0], b[1]); c.stroke();
    for (let k = 1; k < n; k++) { const u = k / n, m = 1 - u, mx = (a[0] + b[0]) / 2, my = Math.max(a[1], b[1]) + sag; fn(m * m * a[0] + 2 * m * u * mx + u * u * b[0], m * m * a[1] + 2 * m * u * my + u * u * b[1], k); } };
  if (dh('guirlandes') && tB[0] - tA[0] > 8) {
    const bulb = (x, y) => { c.fillStyle = 'rgba(255,214,120,.35)'; circ(c, x, y + 1, 1.8); c.fill(); c.fillStyle = '#fff1c2'; circ(c, x, y + 1, 0.9); c.fill(); };
    strand(tA, tB, 14, bulb, 9); strand([tA[0], tA[1] + 14], [tB[0], tB[1] + 18], 10, bulb, 7);
  }
  if (dh('drapeaux') && tB[0] - tA[0] > 8) {
    const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'];
    strand([tA[0], tA[1] + 6], [tB[0], tB[1] + 10], 12, (x, y, k) => { c.fillStyle = FL[k % 5]; c.fillRect(x - 1.4, y, 2.8, 3.4); }, 10);
  }
  // lanternes ciselées sous l'auvent d'entrée
  if (dh('lanternes')) {
    const cy0 = T.y + tp.doorY - 7;
    for (const lx of [T.x - 12, T.x + 2, T.x + 26]) { c.strokeStyle = '#6b5a2a'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(lx, cy0 + 3.6); c.lineTo(lx, cy0 + 6); c.stroke();
      poly(c, [lx - 2.2, cy0 + 6.4, lx + 2.2, cy0 + 6.4, lx + 1.6, cy0 + 11.6, lx - 1.6, cy0 + 11.6]); c.fillStyle = lgrad(c, lx - 2, 0, lx + 2, 0, '#e3c06a', '#9a7426'); c.fill();
      c.fillStyle = '#ffe6a0'; c.fillRect(lx - 1, cy0 + 7.6, 2, 2.8); c.fillStyle = '#9a7426'; poly(c, [lx - 2.6, cy0 + 6.6, lx, cy0 + 4.6, lx + 2.6, cy0 + 6.6]); c.fill(); }
  }
  // terrasse café sur le parvis (tables, parasols, ardoise du jour) : entre la porte et le chef de l'accueil
  if (dh('terrasse')) {
    const a = T.x + 40, b = Math.min(a + 70, Lo.term.mgr.cx - Lo.term.mgr.r - 8), gy = g.base + 22;
    const n = Math.max(1, Math.min(3, Math.floor((b - a) / 22)));
    for (let k = 0; k < n; k++) {
      const x = a + 10 + k * 22;
      c.fillStyle = 'rgba(10,20,30,.18)'; ell(c, x, gy + 0.6, 8, 1.6); c.fill();
      c.fillStyle = '#5b6168'; c.fillRect(x - 0.5, gy - 15, 1, 15);
      c.fillStyle = '#ece8dc'; ell(c, x, gy - 5.4, 4.4, 1.3); c.fill(); c.fillStyle = '#7a8088'; c.fillRect(x - 0.4, gy - 5, 0.8, 5);
      for (const sg of [-1, 1]) { c.fillStyle = '#3b6e8f'; c.fillRect(x + sg * 6 - 1, gy - 6, 2, 6); c.fillRect(x + sg * 6 - 1 - (sg > 0 ? 0 : 0), gy - 8.4, 2, 3); }
      const pc = k % 2 ? '#2f8f9d' : '#e9e4d8';
      poly(c, [x - 9, gy - 13.4, x, gy - 17.6, x + 9, gy - 13.4]); c.fillStyle = pc; c.fill();
      c.fillStyle = k % 2 ? '#e9e4d8' : '#2f8f9d'; poly(c, [x - 3, gy - 14.8, x, gy - 17.6, x + 3, gy - 14.8]); c.fill();
      c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x - 9, gy - 13.4, 18, 0.8);
    }
    if (b - a > 58) { const x = a + 2, gy2 = gy; c.fillStyle = '#6b4f35'; poly(c, [x - 3, gy2, x - 1, gy2 - 11, x + 1, gy2 - 11, x + 3, gy2]); c.fill(); c.fillStyle = '#2b2f2c'; c.fillRect(x - 3, gy2 - 10, 6, 6); c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(x - 2, gy2 - 8.6, 3.4, 0.5); c.fillRect(x - 2, gy2 - 7.2, 4, 0.5); c.fillRect(x - 2, gy2 - 5.8, 2.6, 0.5); }
  }
  // décorations « parking » : bande à gauche de la voie de service, sous l'avitailleur
  let ps = 0; const slots = [g.base + 50, g.base + 74, g.base + 98];
  for (const id of PARK_IDS) { if (!dh(id) || ps >= slots.length) continue; if (slots[ps] > Lo.head - 4) break; parkItem(c, id, 1, slots[ps]); ps++; }
  P2.parkUsed = ps;
}
// ---------- lignes : balisage neuf, ombrières photovoltaïques, manche à air, dépôts (Patagonie), plafond (Himalaya) ----------
function rowStage(c, g, W, th, P, i) {
  if (stg('balisage')) { // feux de bord d'aire (verts) et feux de cheminement (bleus)
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2, x = g.px + Math.cos(a) * 31, y = g.py + 1.5 + Math.sin(a) * 10;
      c.fillStyle = '#2a3036'; c.fillRect(x - 0.6, y - 1.6, 1.2, 1.8); c.fillStyle = 'rgba(120,255,150,.35)'; circ(c, x, y - 2, 1.9); c.fill(); c.fillStyle = '#b8ffc6'; circ(c, x, y - 2, 0.85); c.fill(); }
    for (const [x, y] of [[(NOBUS ? Math.round(g.inf.x + 4) : RD1) + 10, 90], [g.px - 44, 88], [g.px - 36, 84.4]]) { c.fillStyle = 'rgba(90,150,255,.4)'; circ(c, x, y - 1.5, 1.7); c.fill(); c.fillStyle = '#cfe0ff'; circ(c, x, y - 1.5, 0.8); c.fill(); }
  }
  if (stg('parking') && !NOBUS) { // ombrière à panneaux solaires sur le parking
    const y0 = 102.6;
    c.fillStyle = 'rgba(10,16,22,.18)'; c.fillRect(0, y0 + 4, RD0 - 1.4, 3);
    c.fillStyle = '#7c868e'; for (const x of [1.6, 19.6, 36.4]) c.fillRect(x - 0.6, y0 + 2, 1.2, RH - y0 - 4);
    c.fillStyle = vgrad(c, y0 - 1, y0 + 3, ['#2c4a78', '#1b2f52']); poly(c, [0, y0 + 3, RD0 - 1.4, y0 + 3, RD0 - 2.4, y0 - 1.4, 1, y0 - 1.4]); c.fill();
    c.strokeStyle = 'rgba(160,190,230,.45)'; c.lineWidth = 0.35; c.beginPath(); for (let x = 4; x < RD0 - 2; x += 4.4) { c.moveTo(x, y0 - 1.4); c.lineTo(x - 0.4, y0 + 3); } c.moveTo(0.6, y0 + 0.8); c.lineTo(RD0 - 1.8, y0 + 0.8); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(1, y0 - 1.4, RD0 - 3.4, 0.5);
  }
  if (dh('manche') && !NOTERM) { const x = g.inf.x + g.inf.w - 2; windsock(c, x, 70, 16, ['#2f8f9d', '#f2c230', '#d1495b', '#ffffff'], 0.7); } // v7.5 : sans accueil, manche dynamique (vent réel)
  if (P2.bk === 4 && i >= 3) { // dépôt de carburant de la ligne (Patagonie) : citerne souple + fûts, sinon dalle réservée
    const x = RD1 + 6, y = 126, has = P2.depK[i] === '1';
    if (has) {
      c.fillStyle = 'rgba(10,16,22,.25)'; ell(c, x + 8, y + 0.4, 10, 1.6); c.fill();
      c.fillStyle = lgrad(c, 0, y - 6, 0, y, '#3f6b4a', '#223d2a'); rr(c, x, y - 6, 12, 6, 3); c.fill(); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x + 2, y - 5.4, 8, 0.8);
      for (const [dx, col] of [[13, '#2a5fa8'], [16.4, '#c62828']]) { c.fillStyle = lgrad(c, x + dx, 0, x + dx + 3, 0, shade(col, 0.25), shade(col, -0.25)); c.fillRect(x + dx, y - 7, 3, 7); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + dx, y - 5, 3, 0.5); c.fillRect(x + dx, y - 2.4, 3, 0.5); }
    } else { c.setLineDash([1.6, 1.2]); c.strokeStyle = 'rgba(242,194,48,.75)'; c.lineWidth = 0.7; c.strokeRect(x, y - 7, 20, 7); c.setLineDash([]); }
  }
  if (P2.bk === 5) { // plafond d'altitude : destination au-dessus du plafond = voile gris + filet rouge pointillé
    const Gx = window.HTG, alt = Gx && Gx.CFG && Gx.CFG.alt; const ceil = alt ? (alt.ceil0 || 6000) + (alt.step || 1000) * Math.min(alt.max || 3, +P2.ceilK || 0) : 6000;
    const m = alt && alt.m ? alt.m[i] : 0;
    if (m > ceil) {
      c.fillStyle = 'rgba(120,130,150,.22)'; c.fillRect(W - 150, 0, 150, GY - 6);
      c.setLineDash([3, 2]); c.strokeStyle = 'rgba(211,38,46,.7)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(W - 150, 30); c.lineTo(W - 4, 30); c.stroke(); c.setLineDash([]);
    }
  }
}

// ---------- pied de base : hangars, base de secours, école, musée, jardin de l'équipe (calque en cache) ----------
function hangarArch(c, x, gy, w, h, wall, roof, doorOpen, label, inner) {
  c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, x + w / 2 + 4, gy + 2, w / 2 + 8, 4.4); c.fill();
  c.fillStyle = lgrad(c, x, 0, x + w, 0, wall[0], wall[1]); rr(c, x, gy - h, w, h, 5); c.fill();
  c.fillStyle = lgrad(c, 0, gy - h - 18, 0, gy - h + 4, roof[0], roof[1]); c.beginPath(); c.moveTo(x - 6, gy - h + 3); c.quadraticCurveTo(x + w / 2, gy - h - 20, x + w + 6, gy - h + 3); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 6, gy - h - 1); c.quadraticCurveTo(x + w / 2, gy - h - 14, x + w - 6, gy - h - 1); c.stroke();
  const dx = x + w * 0.17, dw = w * 0.66, dh2 = h * 0.66;
  if (!doorOpen) { c.fillStyle = '#3e4a55'; c.fillRect(dx, gy - dh2, dw, dh2);
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let k = 0; k < 4; k++) c.fillRect(dx + 2 + k * dw / 4, gy - dh2, dw / 4 - 4, dh2); }
  else { // hangar ouvert : intérieur sombre, porte relevée en haut de l'ouverture, appareil ou caisses dedans
    c.fillStyle = vgrad(c, gy - dh2, gy, ['#141a20', '#232d36', '#2e3942']); c.fillRect(dx, gy - dh2, dw, dh2);
    c.fillStyle = 'rgba(255,214,150,.16)'; c.fillRect(dx, gy - dh2 + 5, dw, 1.6); // rampe d'éclairage au plafond
    c.fillStyle = 'rgba(255,214,150,.07)'; poly(c, [dx + 4, gy - dh2 + 6, dx + dw - 4, gy - dh2 + 6, dx + dw, gy, dx, gy]); c.fill();
    c.fillStyle = 'rgba(190,215,235,.13)'; c.fillRect(dx, gy - 2.2, dw, 2.2); // dalle claire au seuil
    if (inner === 'heli') { const cx = dx + dw * 0.52, cy = gy - dh2 * 0.34; // appareil en maintenance, silhouette à contre-jour
      c.strokeStyle = 'rgba(200,220,238,.55)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx - dw * 0.34, cy - dh2 * 0.3); c.lineTo(cx + dw * 0.3, cy - dh2 * 0.3); c.moveTo(cx, cy - dh2 * 0.3); c.lineTo(cx, cy - dh2 * 0.18); c.stroke();
      c.fillStyle = '#10161c'; ell(c, cx, cy, dw * 0.2, dh2 * 0.17); c.fill();
      poly(c, [cx - dw * 0.16, cy - 1, cx - dw * 0.4, cy - dh2 * 0.16, cx - dw * 0.4, cy - dh2 * 0.02, cx - dw * 0.16, cy + 1.4]); c.fill();
      c.fillRect(cx - dw * 0.42, cy - dh2 * 0.3, 1.4, dh2 * 0.3);
      c.fillStyle = 'rgba(150,200,235,.5)'; ell(c, cx + dw * 0.1, cy - dh2 * 0.05, dw * 0.07, dh2 * 0.09); c.fill(); // verrière
      c.strokeStyle = '#0b0f13'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx - dw * 0.14, gy - 1.4); c.lineTo(cx + dw * 0.16, gy - 1.4); c.moveTo(cx - dw * 0.08, cy + dh2 * 0.14); c.lineTo(cx - dw * 0.1, gy - 1.4); c.moveTo(cx + dw * 0.1, cy + dh2 * 0.14); c.lineTo(cx + dw * 0.12, gy - 1.4); c.stroke(); }
    // caisses et caisse à outils sur les côtés (jamais au centre : l'appareil garé devant reste lisible)
    for (const [ox, ow, oh, col] of [[2, 8, 6, '#6d543a'], [3, 6, 4.4, '#7d6444'], [dw - 10, 8, 5, '#5d6a72']]) { c.fillStyle = col; c.fillRect(dx + ox, gy - oh, ow, oh); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(dx + ox, gy - oh + oh * 0.45, ow, 0.7); }
    c.fillStyle = '#a52a2a'; c.fillRect(dx + dw - 8, gy - 9.4, 6, 4.4); c.fillStyle = '#c9ced3'; c.fillRect(dx + dw - 6.4, gy - 10.2, 2.8, 0.9);
    // porte relevée : panneau à lamelles replié sous le linteau, rails latéraux
    c.fillStyle = lgrad(c, dx, 0, dx + dw, 0, '#aeb9c1', '#7e8b94'); c.fillRect(dx, gy - dh2, dw, 5);
    c.fillStyle = 'rgba(30,40,50,.35)'; for (let yy = gy - dh2 + 1.2; yy < gy - dh2 + 5; yy += 1.6) c.fillRect(dx, yy, dw, 0.55);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(dx, gy - dh2, dw, 0.7);
    c.fillStyle = '#4a5560'; c.fillRect(dx - 3, gy - dh2, 3, dh2); c.fillRect(dx + dw, gy - dh2, 3, dh2);
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(dx - 2.6, gy - dh2, 0.7, dh2); c.fillRect(dx + dw + 0.4, gy - dh2, 0.7, dh2); }
  c.fillStyle = '#ffc21a'; c.fillRect(dx, gy - dh2 - 2, dw, 2.2);
  if (label) { c.fillStyle = '#4a5560'; c.font = '600 ' + (label.length > 8 ? 6.5 : 8) + 'px ' + FONT; spc(c, '1.2px'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x + w / 2, gy - h + (h - dh2) / 2 + 1); spc(c, '0px'); }
  return { dx, dw, dh: dh2 };
}
function mural(c, x, y, w, h) { // fresque : ciel couchant, montagnes, silhouette d'hélico
  sv(c); rr(c, x, y, w, h, 1.5); c.clip();
  c.fillStyle = lgrad(c, 0, y, 0, y + h, '#f2a65a', '#e8d2a6'); c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,240,200,.85)'; circ(c, x + w * 0.72, y + h * 0.62, h * 0.32); c.fill();
  c.fillStyle = '#7a6aa8'; poly(c, [x, y + h, x + w * 0.2, y + h * 0.45, x + w * 0.38, y + h * 0.8, x + w * 0.55, y + h * 0.35, x + w * 0.8, y + h, x, y + h]); c.fill();
  c.fillStyle = '#2f8f9d'; poly(c, [x + w * 0.45, y + h, x + w * 0.7, y + h * 0.6, x + w, y + h * 0.9, x + w, y + h]); c.fill();
  c.fillStyle = '#26303a'; const hx = x + w * 0.3, hy = y + h * 0.3; ell(c, hx, hy, 4.6, 2.2); c.fill(); c.fillRect(hx + 3, hy - 0.6, 7, 1.2); c.fillRect(hx - 7, hy - 3.6, 14, 0.7); c.fillRect(hx - 0.4, hy - 3.6, 0.8, 1.6);
  rs(c);
}
function catOnBox(c, x, gy) { // chat roux endormi sur la caisse à outils
  c.fillStyle = 'rgba(10,16,22,.22)'; ell(c, x + 6, gy + 0.5, 8, 1.5); c.fill();
  rr(c, x, gy - 7, 13, 7, 1); c.fillStyle = lgrad(c, 0, gy - 7, 0, gy, '#d33a3a', '#8e1b1b'); c.fill(); c.fillStyle = '#5c1010'; c.fillRect(x, gy - 4.4, 13, 0.8); c.fillStyle = '#c9ced3'; c.fillRect(x + 5, gy - 8, 3, 1.2);
  c.fillStyle = '#d9833a'; ell(c, x + 6.5, gy - 9.6, 5.6, 2.8); c.fill(); circ(c, x + 11, gy - 10.4, 2.3); c.fill();
  c.fillStyle = '#b5651d'; poly(c, [x + 10, gy - 12.2, x + 10.8, gy - 14, x + 11.6, gy - 12.4]); c.fill(); poly(c, [x + 11.8, gy - 12.2, x + 12.8, gy - 13.8, x + 13.2, gy - 11.8]); c.fill();
  c.strokeStyle = '#b5651d'; c.lineWidth = 0.5; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(x + 3 + k * 2.4, gy - 12); c.lineTo(x + 3.6 + k * 2.4, gy - 7.8); c.stroke(); }
  c.strokeStyle = '#d9833a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + 1.4, gy - 8.4); c.quadraticCurveTo(x - 1.6, gy - 6.4, x + 2, gy - 6.6); c.stroke();
}
function vitrine(c, x, gy) { // vitrine du hangar musée : pale fendue, casque, carnet
  c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 8, gy + 0.6, 10, 1.6); c.fill();
  c.fillStyle = '#6b4f35'; c.fillRect(x, gy - 7, 16, 7); c.fillStyle = 'rgba(200,225,235,.35)'; c.fillRect(x, gy - 20, 16, 13);
  c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.6; c.strokeRect(x, gy - 20, 16, 13);
  c.fillStyle = '#c9ced3'; c.fillRect(x + 1.5, gy - 17, 13, 1.4); c.fillStyle = '#2b2f36'; c.fillRect(x + 8, gy - 17.4, 1, 2.2);
  c.fillStyle = '#f2f2ee'; circ(c, x + 5, gy - 10.4, 2.6); c.fill(); c.fillStyle = '#2a3a4a'; c.fillRect(x + 3, gy - 10.6, 4, 1.4);
  c.fillStyle = '#8c5a2b'; c.fillRect(x + 10, gy - 11, 4, 3);
}
function planter(c, x, gy, w) { // jardinière fleurie (terminal et allée des décorations)
  c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + w / 2, gy + 0.5, w / 2, 1.4); c.fill();
  rr(c, x, gy - 6, w, 6, 1.2); c.fillStyle = lgrad(c, 0, gy - 6, 0, gy, '#c97a4e', '#8e4c2c'); c.fill();
  c.fillStyle = '#5c7a3e'; for (let xx = x + 2; xx < x + w - 1; xx += 3.4) { ell(c, xx, gy - 6.6, 2, 1.6); c.fill(); }
  const FC = ['#d1495b', '#8b78c6', '#f2c230', '#e45c7c'];
  for (let xx = x + 2.4, k = 0; xx < x + w - 1; xx += 3.6, k++) { c.fillStyle = FC[k % 4]; circ(c, xx, gy - 8.4 - (k % 2) * 1.6, 1.5); c.fill(); }
}
function parasolDeco(c, x, gy, h, col) {
  c.fillStyle = 'rgba(10,16,22,.18)'; ell(c, x, gy + 0.5, 9, 1.5); c.fill();
  c.strokeStyle = '#6b5a45'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, gy - h); c.stroke();
  poly(c, [x - 11, gy - h + 4, x, gy - h - 3, x + 11, gy - h + 4]); c.fillStyle = col; c.fill();
  c.fillStyle = '#f4f2ec'; poly(c, [x - 3.6, gy - h + 2.4, x, gy - h - 3, x + 3.6, gy - h + 2.4]); c.fill();
}
function cafeTable(c, x, gy) {
  c.fillStyle = 'rgba(10,16,22,.18)'; ell(c, x, gy + 0.5, 8, 1.4); c.fill();
  c.fillStyle = '#ece8dc'; ell(c, x, gy - 6, 5, 1.5); c.fill(); c.fillStyle = '#7a8088'; c.fillRect(x - 0.5, gy - 6, 1, 6);
  for (const sg of [-1, 1]) { c.fillStyle = '#3b6e8f'; c.fillRect(x + sg * 7 - 1, gy - 6, 2, 6); c.fillRect(x + sg * 7 - 1, gy - 9, 2, 3.4); }
  c.fillStyle = '#d1495b'; circ(c, x - 1.6, gy - 7.4, 1.1); c.fill();
}
function bulbStrand(c, x0, y0, x1, y1, kind, n) { // 0 ampoules, 1 drapeaux de prière, 2 lanternes
  c.strokeStyle = 'rgba(40,44,50,.7)'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(x0, y0);
  c.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 9, x1, y1); c.stroke();
  const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'];
  for (let k = 1; k < n; k++) { const u = k / n, m = 1 - u, mx = (x0 + x1) / 2, my = Math.max(y0, y1) + 9;
    const x = m * m * x0 + 2 * m * u * mx + u * u * x1, y = m * m * y0 + 2 * m * u * my + u * u * y1;
    if (kind === 1) { c.fillStyle = FL[k % 5]; c.fillRect(x - 1.7, y, 3.4, 4.2); }
    else if (kind === 2) { poly(c, [x - 2, y + 0.6, x + 2, y + 0.6, x + 1.4, y + 5.4, x - 1.4, y + 5.4]); c.fillStyle = '#c9a24a'; c.fill(); c.fillStyle = '#ffe6a0'; c.fillRect(x - 0.9, y + 1.8, 1.8, 2.6); }
    else { c.fillStyle = 'rgba(255,214,120,.4)'; circ(c, x, y + 1.4, 2.4); c.fill(); c.fillStyle = '#fff1c2'; circ(c, x, y + 1.4, 1.2); c.fill(); } }
}
function gardItem(c, id, x, gy, P, th) {
  P = P || { grass: '#5e8f3e' }; // vignette boutique : palette par défaut, jamais de plantage (sapins)
  if (id === 'jardin') { planter(c, x + 1, gy, 18); planter(c, x + 21, gy, 18); }
  else if (id === 'terrasse') { parasolDeco(c, x + 12, gy, 17, '#d1495b'); cafeTable(c, x + 12, gy); cafeTable(c, x + 32, gy); }
  else if (id === 'guirlandes' || id === 'lanternes' || id === 'drapeaux') {
    c.strokeStyle = '#6b4f35'; c.lineWidth = 1.5; for (const px of [x + 3, x + 39]) { c.beginPath(); c.moveTo(px, gy); c.lineTo(px, gy - 24); c.stroke(); }
    bulbStrand(c, x + 3, gy - 24, x + 39, gy - 24, id === 'lanternes' ? 2 : id === 'drapeaux' ? 1 : 0, 8); }
  else if (id === 'chalet' || id === 'refuge') chaletDeco(c, x + 4, gy, id === 'refuge');
  else if (id === 'potager') {
    for (let k = 0; k < 2; k++) { const bx = x + k * 20; c.fillStyle = 'rgba(10,16,22,.2)'; c.fillRect(bx + 1, gy - 1, 18, 2); c.fillStyle = '#8a6a48'; c.fillRect(bx, gy - 6, 18, 6); c.fillStyle = '#5a3f2a'; c.fillRect(bx + 1, gy - 6, 16, 1.6);
      for (let q = 0; q < 4; q++) { c.fillStyle = q % 2 ? '#4f8a3a' : '#6fae4a'; ell(c, bx + 3 + q * 4, gy - 7.4, 2, 2.6); c.fill(); if (k === 0 && q % 2) { c.fillStyle = '#d33a3a'; circ(c, bx + 3 + q * 4, gy - 7, 0.9); c.fill(); } } }
  } else if (id === 'fontaine') {
    c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 17, gy + 0.6, 16, 2.4); c.fill();
    for (const [dx, col] of [[3, '#d1495b'], [27, '#8b78c6']]) { c.fillStyle = '#4f8a3a'; ell(c, x + dx, gy - 2.4, 5, 3); c.fill(); c.fillStyle = col; for (let q = 0; q < 4; q++) { circ(c, x + dx - 3 + q * 2, gy - 4 - (q % 2), 0.9); c.fill(); } }
    c.fillStyle = lgrad(c, 0, gy - 7, 0, gy, '#d8d2c4', '#a39b8a'); ell(c, x + 17, gy - 3, 10, 3.4); c.fill(); c.fillRect(x + 7, gy - 6, 20, 3);
    c.fillStyle = '#6fb6d0'; ell(c, x + 17, gy - 6, 9, 2.2); c.fill(); c.fillStyle = '#c9c2b2'; c.fillRect(x + 15.6, gy - 13, 2.8, 7); ell(c, x + 17, gy - 13, 4, 1.4); c.fill();
  } else if (id === 'kiosque') {
    c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 20, gy + 0.6, 19, 2.4); c.fill();
    c.fillStyle = '#e9e4d8'; c.fillRect(x + 4, gy - 4, 32, 4); c.fillStyle = '#ffffff'; for (const px of [x + 6, x + 14, x + 26, x + 34]) c.fillRect(px - 0.6, gy - 18, 1.2, 14);
    c.strokeStyle = '#ffffff'; c.lineWidth = 0.5; c.beginPath(); for (let px = x + 6; px < x + 34; px += 2) { c.moveTo(px, gy - 4); c.lineTo(px, gy - 8); } c.moveTo(x + 6, gy - 8); c.lineTo(x + 34, gy - 8); c.stroke();
    c.fillStyle = '#3f7a6a'; poly(c, [x + 1, gy - 17, x + 20, gy - 28, x + 39, gy - 17]); c.fill(); c.fillStyle = '#2f5f52'; c.fillRect(x + 1, gy - 18, 38, 1.4); c.fillStyle = '#d9a52b'; c.fillRect(x + 19.4, gy - 31, 1.2, 3.4);
  } else if (id === 'parasols') {
    for (let k = 0; k < 2; k++) { const bx = x + 4 + k * 20; c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, bx + 6, gy + 0.4, 8, 1.4); c.fill();
      c.fillStyle = k ? '#2f8f9d' : '#e2572b'; poly(c, [bx, gy - 1, bx + 12, gy - 1, bx + 9, gy - 5, bx + 2, gy - 5]); c.fill(); c.fillStyle = '#ffffff'; for (let q = 0; q < 3; q++) c.fillRect(bx + 2.6 + q * 2.6, gy - 5, 1, 4);
      c.fillStyle = '#6b5a45'; c.fillRect(bx + 14, gy - 15, 0.9, 15); c.fillStyle = k ? '#f2c230' : '#ffffff'; poly(c, [bx + 6, gy - 13, bx + 14.4, gy - 18, bx + 23, gy - 13]); c.fill(); c.fillStyle = k ? '#e2572b' : '#2f8f9d'; poly(c, [bx + 11, gy - 14.6, bx + 14.4, gy - 18, bx + 17.8, gy - 14.6]); c.fill(); }
  } else if (id === 'sapins') {
    for (let k = 0; k < 3; k++) { const bx = x + 7 + k * 11, h = 20 + (k % 2) * 6; pine(c, bx, gy, h, mix(P.grass, '#1f4f33', 0.55), true);
      const LC = ['#ffd36a', '#ff8a7a', '#a8f0b4', '#9ad0ff']; for (let q = 0; q < 6; q++) { c.fillStyle = LC[(q + k) % 4]; circ(c, bx - 4 + (q * 3.1) % 8, gy - 3 - q * h / 7.5, 0.8); c.fill(); } }
  } else if (id === 'phare') {
    c.fillStyle = 'rgba(10,16,22,.22)'; ell(c, x + 11, gy + 0.5, 10, 2); c.fill();
    c.fillStyle = '#6b7782'; c.fillRect(x + 2, gy - 4, 18, 4);
    poly(c, [x + 6, gy - 4, x + 16, gy - 4, x + 14, gy - 34, x + 8, gy - 34]); c.fillStyle = '#f4f2ec'; c.fill();
    c.fillStyle = '#d3262e'; for (const [a, b2] of [[-4, -10], [-16, -22], [-28, -34]]) poly(c, [x + 6 + (-a) / 15, gy + a, x + 16 - (-a) / 15, gy + a, x + 16 - (-b2) / 15, gy + b2, x + 6 + (-b2) / 15, gy + b2]), c.fill();
    c.fillStyle = '#26303a'; c.fillRect(x + 7, gy - 36, 8, 2); c.fillStyle = '#ffe9a8'; c.fillRect(x + 8, gy - 41, 6, 5); c.fillStyle = '#d3262e'; poly(c, [x + 7, gy - 41, x + 11, gy - 45, x + 15, gy - 41]); c.fill();
  } else if (id === 'asado') {
    c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 18, gy + 0.6, 17, 2); c.fill();
    c.fillStyle = '#8a7f74'; c.fillRect(x + 2, gy - 9, 13, 9); c.fillStyle = '#2b2f36'; c.fillRect(x + 3, gy - 11, 11, 2); c.fillStyle = '#e2572b'; c.fillRect(x + 4, gy - 9, 9, 1.6);
    bench(c, x + 18, gy, 0.95); c.fillStyle = '#9a6a42'; c.fillRect(x + 20, gy - 14, 12, 1.4); c.fillRect(x + 21, gy - 13, 1, 4); c.fillRect(x + 30, gy - 13, 1, 4);
  } else if (id === 'stupa') {
    c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 15, gy + 0.6, 14, 2); c.fill();
    c.fillStyle = '#bdb6aa'; for (let q = 0; q < 6; q++) { ell(c, x + 2 + q * 5.2, gy - 1.2, 2.4, 1.4); c.fill(); }
    c.fillStyle = '#f4f2ec'; c.fillRect(x + 6, gy - 7, 18, 5); ell(c, x + 15, gy - 9, 7.4, 5); c.fill(); c.fillRect(x + 12.6, gy - 17, 4.8, 4);
    c.fillStyle = '#2a3a5a'; c.fillRect(x + 13, gy - 15.6, 1.4, 0.8); c.fillRect(x + 15.6, gy - 15.6, 1.4, 0.8);
    c.fillStyle = '#d9a52b'; poly(c, [x + 13, gy - 17, x + 15, gy - 27, x + 17, gy - 17]); c.fill();
  } else if (id === 'serre') {
    c.fillStyle = 'rgba(10,16,22,.2)'; ell(c, x + 19, gy + 0.6, 18, 2); c.fill();
    c.fillStyle = 'rgba(190,225,235,.55)'; poly(c, [x + 2, gy, x + 2, gy - 12, x + 19, gy - 22, x + 36, gy - 12, x + 36, gy]); c.fill();
    c.strokeStyle = '#5d7a6a'; c.lineWidth = 0.8; c.stroke(); c.beginPath(); for (let k = 1; k < 4; k++) { c.moveTo(x + 2 + k * 8.5, gy); c.lineTo(x + 2 + k * 8.5, gy - 12 - (k === 2 ? 8 : 3)); } c.stroke();
    for (let k = 0; k < 3; k++) { c.fillStyle = '#4f8a3a'; ell(c, x + 9 + k * 10, gy - 5, 4.4, 4); c.fill(); c.fillStyle = '#f2a541'; circ(c, x + 8 + k * 10, gy - 7, 1.2); c.fill(); circ(c, x + 11 + k * 10, gy - 4, 1.2); c.fill(); }
  } else if (id === 'pergola') {
    c.strokeStyle = '#8a6a48'; c.lineWidth = 1.6; for (const px of [4, 34]) { c.beginPath(); c.moveTo(x + px, gy); c.lineTo(x + px, gy - 18); c.stroke(); }
    c.beginPath(); c.moveTo(x, gy - 18); c.lineTo(x + 38, gy - 18); c.stroke();
    for (let k = 0; k < 9; k++) { c.fillStyle = k % 2 ? '#8b78c6' : '#6d5aa8'; circ(c, x + 3 + k * 4, gy - 19 - (k % 3), 2.4); c.fill(); }
    bench(c, x + 8, gy, 0.95);
  } else if (id === 'ruches') {
    for (let k = 0; k < 3; k++) { const bx = x + 2 + k * 10; c.fillStyle = ['#f2c230', '#7fb2d9', '#e88aa0'][k]; c.fillRect(bx, gy - 11, 8, 11);
      c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(bx, gy - 8, 8, 0.8); c.fillRect(bx, gy - 4.6, 8, 0.8); c.fillStyle = '#5a3f2a'; poly(c, [bx - 1, gy - 11, bx + 4, gy - 14.5, bx + 9, gy - 11]); c.fill(); }
    c.fillStyle = '#f2c230'; for (let k = 0; k < 5; k++) { circ(c, x + 4 + k * 6, gy - 16 - (k % 2) * 3, 0.9); c.fill(); }
  } else if (id === 'bassin') {
    c.fillStyle = '#d8d2c4'; ell(c, x + 20, gy - 2, 19, 4.6); c.fill(); c.fillStyle = '#39b6c9'; ell(c, x + 20, gy - 3.4, 16.5, 3.6); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1; for (const dx of [-9, 0, 9]) { c.beginPath(); c.moveTo(x + 20 + dx, gy - 4); c.quadraticCurveTo(x + 20 + dx, gy - 15, x + 20 + dx * 1.5, gy - 5); c.stroke(); }
  } else if (id === 'moulins') {
    c.fillStyle = '#8a6a48'; c.fillRect(x, gy - 3, 38, 3);
    for (let k = 0; k < 4; k++) { const bx = x + 4 + k * 9; c.fillStyle = '#b87333'; rr(c, bx, gy - 15, 6.4, 12, 2.6); c.fill();
      c.fillStyle = '#d9a52b'; c.fillRect(bx + 0.8, gy - 12, 4.8, 1.1); c.fillRect(bx + 0.8, gy - 8, 4.8, 1.1); c.fillStyle = '#5a3f2a'; c.fillRect(bx + 2.4, gy - 17.4, 1.6, 2.6); }
  } else if (id === 'hamac') {
    c.strokeStyle = '#8a6a48'; c.lineWidth = 1.8; for (const px of [3, 35]) { c.beginPath(); c.moveTo(x + px, gy); c.lineTo(x + px, gy - 15); c.stroke(); }
    c.beginPath(); c.moveTo(x + 3, gy - 14); c.quadraticCurveTo(x + 19, gy - 3, x + 35, gy - 14); c.lineTo(x + 35, gy - 11); c.quadraticCurveTo(x + 19, gy, x + 3, gy - 11); c.closePath();
    c.fillStyle = '#e2572b'; c.fill(); c.fillStyle = '#ffffff'; for (let k = 0; k < 4; k++) c.fillRect(x + 8 + k * 6, gy - 10 + Math.abs(k - 1.5) * 1.6, 2.6, 3);
  } else if (id === 'pingpong') {
    c.fillStyle = '#2f6db0'; c.fillRect(x + 2, gy - 9, 34, 2.4); c.fillStyle = '#ffffff'; c.fillRect(x + 2, gy - 9, 34, 0.7);
    c.strokeStyle = '#3a4248'; c.lineWidth = 1.2; for (const px of [6, 32]) { c.beginPath(); c.moveTo(x + px, gy - 7); c.lineTo(x + px, gy); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x + 19, gy - 13); c.lineTo(x + 19, gy - 9); c.stroke();
    c.fillStyle = '#ffffff'; circ(c, x + 27, gy - 12, 1.3); c.fill(); c.fillStyle = '#d33a3a'; circ(c, x + 8, gy - 12.6, 2.4); c.fill();
  } else if (id === 'horloge') {
    c.fillStyle = '#3a4248'; c.fillRect(x + 10.8, gy - 16, 2.4, 16);
    circ(c, x + 12, gy - 22, 8); c.fillStyle = '#f4f2ec'; c.fill(); c.strokeStyle = '#26303a'; c.lineWidth = 1.6; c.stroke();
    c.strokeStyle = '#26303a'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x + 12, gy - 22); c.lineTo(x + 12, gy - 27.4); c.moveTo(x + 12, gy - 22); c.lineTo(x + 15.6, gy - 20.4); c.stroke();
    c.fillStyle = '#e85d04'; circ(c, x + 12, gy - 22, 1.1); c.fill();
  } else if (id === 'drapeau') {
    c.strokeStyle = '#9aa3aa'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 8, gy); c.lineTo(x + 8, gy - 34); c.stroke();
    c.fillStyle = '#e85d04'; poly(c, [x + 8.8, gy - 34, x + 23, gy - 31.4, x + 8.8, gy - 27.6]); c.fill();
    c.fillStyle = '#ffffff'; circ(c, x + 13.4, gy - 30.8, 1.7); c.fill();
  } else if (id === 'bougain') {
    c.fillStyle = '#e9e4d8'; c.fillRect(x + 6, gy - 20, 22, 20); c.fillStyle = '#2a4658'; c.fillRect(x + 14, gy - 12, 7, 12);
    for (let k = 0; k < 14; k++) { c.fillStyle = k % 2 ? '#d1498b' : '#b83a76'; circ(c, x + 4 + (k * 7) % 27, gy - 4 - (k * 5) % 18, 2.6); c.fill(); }
  } else if (id === 'marche') {
    for (let k = 0; k < 2; k++) { const bx = x + 2 + k * 20; c.fillStyle = '#8a5a34'; c.fillRect(bx, gy - 12, 17, 12);
      c.fillStyle = k ? '#2f7a4a' : '#c0392b'; poly(c, [bx - 2, gy - 12, bx + 8.5, gy - 19, bx + 19, gy - 12]); c.fill();
      c.fillStyle = '#ffe9a8'; c.fillRect(bx + 3, gy - 9, 11, 5); }
    c.fillStyle = '#ffd36a'; for (let k = 0; k < 7; k++) { circ(c, x + 3 + k * 6, gy - 20 - (k % 2) * 2, 1); c.fill(); }
  } else if (id === 'lupins' || id === 'lavande') {
    for (let k = 0; k < 9; k++) { const bx = x + 3 + k * 4.4; c.strokeStyle = '#4f7a3a'; c.lineWidth = 1; c.beginPath(); c.moveTo(bx, gy); c.lineTo(bx, gy - 10 - (k % 3) * 2); c.stroke();
      c.fillStyle = id === 'lupins' ? (k % 2 ? '#8b78c6' : '#d1498b') : '#7a68b8'; ell(c, bx, gy - 13 - (k % 3) * 2, 1.8, 3.6); c.fill(); }
  } else if (id === 'cairns') {
    for (let k = 0; k < 3; k++) { const bx = x + 6 + k * 10; for (let q = 0; q < 4; q++) { c.fillStyle = ['#9a9086', '#b7aea3', '#8a8076'][q % 3]; ell(c, bx, gy - 2 - q * 3.4, 5 - q * 0.9, 1.9); c.fill(); } }
    c.strokeStyle = '#4a4036'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x + 6, gy - 15); c.quadraticCurveTo(x + 16, gy - 10, x + 26, gy - 15); c.stroke();
  } else if (id === 'cloche') {
    c.strokeStyle = '#6b4f35'; c.lineWidth = 2; for (const px of [5, 23]) { c.beginPath(); c.moveTo(x + px, gy); c.lineTo(x + px, gy - 20); c.stroke(); }
    c.beginPath(); c.moveTo(x + 3, gy - 20); c.lineTo(x + 25, gy - 20); c.stroke();
    c.fillStyle = '#c9a227'; poly(c, [x + 9, gy - 8, x + 11, gy - 18, x + 17, gy - 18, x + 19, gy - 8]); c.fill(); circ(c, x + 14, gy - 6.6, 1.6); c.fill();
  } else if (id === 'tapisd') {
    c.fillStyle = '#e9dcc0'; poly(c, [x + 2, gy, x + 20, gy - 20, x + 38, gy]); c.fill();
    c.fillStyle = '#7a1f1f'; poly(c, [x + 12, gy, x + 20, gy - 13, x + 28, gy]); c.fill();
    c.fillStyle = '#2f4f3a'; c.fillRect(x + 8, gy - 3, 24, 3); c.fillStyle = '#c9a227'; for (let k = 0; k < 4; k++) c.fillRect(x + 10 + k * 6, gy - 2.4, 3, 1.8);
  } else if (id === 'simu' || id === 'bambi') {
    if (id === 'simu') { c.fillStyle = '#3a4a5a'; rr(c, x + 4, gy - 18, 26, 13, 4); c.fill(); c.fillStyle = '#a9dcea'; rr(c, x + 20, gy - 16, 8, 7, 2); c.fill();
      c.strokeStyle = '#59636b'; c.lineWidth = 1.6; for (const px of [9, 25]) { c.beginPath(); c.moveTo(x + px, gy - 5); c.lineTo(x + px, gy); c.stroke(); } }
    else { c.strokeStyle = '#59636b'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x + 17, gy - 26); c.lineTo(x + 17, gy - 16); c.stroke();
      poly(c, [x + 8, gy - 16, x + 26, gy - 16, x + 21, gy - 4, x + 13, gy - 4]); c.fillStyle = '#e85d04'; c.fill(); c.fillStyle = '#f6c800'; c.fillRect(x + 10, gy - 12, 14, 2); }
  } else if (id === 'rose') {
    ell(c, x + 17, gy - 2, 16, 4.4); c.fillStyle = 'rgba(244,242,236,.85)'; c.fill();
    c.strokeStyle = '#26303a'; c.lineWidth = 0.8; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; c.beginPath(); c.moveTo(x + 17, gy - 2); c.lineTo(x + 17 + Math.cos(a) * 15, gy - 2 + Math.sin(a) * 4); c.stroke(); }
    c.fillStyle = '#e85d04'; circ(c, x + 17, gy - 2, 1.8); c.fill();
  } else parkItem(c, id, x, gy);
}
// v7.5 : sous les lignes, à la place du grand aplat vide, un paysage naturel propre à la base (calque en cache, sans texte).
// y local 0 = juste sous la clôture du hangar (fy + 80) ; les 70 premiers px restent un sol doux (coin repos, bâtiments de stade).
const LAND_H = 460, landCache = { key: '', o: null };
function landWave(c, x0, x1, y, amp, ph, n) { c.moveTo(x0, y); for (let k = 1; k <= n; k++) { const u = k / n, x = lerp(x0, x1, u); c.lineTo(x, y + Math.sin(u * PI * 2 * 1.3 + ph) * amp + Math.sin(u * PI * 5.1 + ph * 2) * amp * 0.35); } }
function landBand(c, W, y, amp, ph, col, bot) { c.beginPath(); landWave(c, 0, W, y, amp, ph, 24); c.lineTo(W, bot); c.lineTo(0, bot); c.closePath(); c.fillStyle = col; c.fill(); }
function oliveTree(c, x, by, h, R) {
  aoFoot(c, x - h * 0.4, by + 0.3, h * 0.8, 0.28);
  c.strokeStyle = '#6a5440'; c.lineWidth = 1.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x - 1.5, by - h * 0.3, x + 0.5, by - h * 0.5); c.stroke();
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, px = x + Math.cos(a) * h * 0.34, py = by - h * 0.68 + Math.sin(a) * h * 0.18;
    ell(c, px, py, h * 0.26, h * 0.17); c.fillStyle = k < 3 ? '#a6b48a' : k < 5 ? '#879a6c' : '#6f8459'; c.fill(); }
  ell(c, x - h * 0.15, by - h * 0.82, h * 0.2, h * 0.08); c.fillStyle = 'rgba(226,234,206,.55)'; c.fill();
}
function landAnimal(c, x, gy, kind, dir) { // silhouettes calmes : chameau couché, guanaco, yak, mouette posée
  sv(c); c.translate(x, gy); c.scale(dir || 1, 1);
  c.fillStyle = SHC + '.22)'; ell(c, 0, 0.4, 6, 1.1); c.fill();
  if (kind === 'camel') { c.fillStyle = '#b98a55'; ell(c, 0, -2.4, 5.4, 2.4); c.fill(); ell(c, -0.6, -4.4, 2.6, 1.8); c.fill(); c.strokeStyle = '#b98a55'; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); c.moveTo(4.4, -3); c.quadraticCurveTo(6.6, -5, 6.2, -7.4); c.stroke(); ell(c, 7, -7.6, 1.5, 0.9); c.fill(); c.fillStyle = 'rgba(255,236,200,.35)'; ell(c, -1, -4.8, 1.6, 0.7); c.fill(); }
  else if (kind === 'guanaco') { c.strokeStyle = '#8c5a34'; c.lineWidth = 0.8; c.beginPath(); for (const dx of [-3, -1.8, 2.2, 3.4]) { c.moveTo(dx, -3); c.lineTo(dx + (dx < 0 ? -0.2 : 0.2), 0); } c.stroke();
    c.fillStyle = '#b9824e'; ell(c, 0, -4, 4.4, 1.8); c.fill(); c.fillStyle = '#f2e6d2'; ell(c, 0.3, -3.2, 3.2, 0.9); c.fill(); c.strokeStyle = '#b9824e'; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); c.moveTo(3.6, -4.6); c.lineTo(4.6, -9); c.stroke(); c.fillStyle = '#9a6a40'; ell(c, 5.2, -9.2, 1.4, 0.8); c.fill(); }
  else if (kind === 'yak') { c.strokeStyle = '#2a2420'; c.lineWidth = 1; c.beginPath(); for (const dx of [-3.4, -2, 2, 3.2]) { c.moveTo(dx, -2.6); c.lineTo(dx, 0); } c.stroke();
    c.fillStyle = '#3a302a'; ell(c, 0, -3.8, 5, 2.6); c.fill(); ell(c, 4.8, -3.4, 1.8, 1.6); c.fill(); c.fillStyle = '#efe7da'; ell(c, 5.6, -3.2, 0.9, 0.8); c.fill();
    c.strokeStyle = '#e8dccb'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(4.4, -4.6); c.quadraticCurveTo(4.8, -6, 5.8, -5.8); c.stroke(); c.fillStyle = 'rgba(120,100,90,.5)'; c.fillRect(-4.4, -1.8, 8.4, 0.8); }
  else { c.fillStyle = '#f4f6f6'; ell(c, 0, -1.6, 2, 1.1); c.fill(); c.fillStyle = '#9aa6ae'; ell(c, -0.6, -1.9, 1.3, 0.6); c.fill(); c.fillStyle = '#f4f6f6'; circ(c, 1.6, -2.6, 0.8); c.fill(); c.fillStyle = '#e8a33a'; c.fillRect(2.3, -2.7, 0.8, 0.35); }
  rs(c);
}
function landTerrace(c, W, y, h, col, ph) { // terrasse cultivée : champ + muret de pierres sèches au bord
  c.beginPath(); landWave(c, 0, W, y, 3, ph, 20); c.lineTo(W, y + h + 6); landWave(c, W, 0, y + h, 3, ph + 0.7, 20); c.closePath(); c.fillStyle = col; c.fill();
  c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 0.6; for (let k = 3; k < h - 2; k += 3.2) { c.beginPath(); landWave(c, 0, W, y + k, 3, ph + k * 0.02, 20); c.stroke(); }
  c.beginPath(); landWave(c, 0, W, y + h, 3, ph + 0.7, 20); c.strokeStyle = '#8f8577'; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = 'rgba(235,226,210,.55)'; c.lineWidth = 0.8; c.stroke();
}
function landLayer(W, P, th) {
  const key = W + '|' + th + '|' + DPR + '|' + P.ground + '|' + P.grass;
  if (landCache.key === key && landCache.o) return landCache.o;
  const H = LAND_H, o = mk(W, H), c = o.c, R = rng(THK.indexOf(th) * 131 + 17), gr = P.grass;
  const tufts = (y0, y1, n, col) => { for (let k = 0; k < n; k++) tuft(c, R() * W, y0 + R() * (y1 - y0), col); };
  const pebbles = (y0, y1, n) => { for (let k = 0; k < n; k++) { c.fillStyle = 'rgba(90,72,56,' + (0.12 + R() * 0.12).toFixed(2) + ')'; ell(c, R() * W, y0 + R() * (y1 - y0), 0.8 + R() * 1.2, 0.5); c.fill(); } };
  const sea = (y0, amp, ph, sunX, deep) => { // plan d'eau qui descend jusqu'en bas du calque
    const edge = () => { c.beginPath(); landWave(c, 0, W, y0, amp, ph, 26); c.lineTo(W, H); c.lineTo(0, H); c.closePath(); };
    edge(); c.fillStyle = vgrad(c, y0, Math.min(H, y0 + 240), [deep ? mix(P.water[0], P.water[1], 0.3) : mix(P.water[0], '#c4f2e6', 0.32), P.water[0], mix(P.water[0], P.water[1], 0.55), P.water[1]]); c.fill();
    sv(c); edge(); c.clip(); c.fillStyle = vgrad(c, y0, y0 + 16, ['rgba(220,255,250,.38)', 'rgba(220,255,250,0)']); c.fillRect(0, y0 - 10, W, 26); waterDetail(c, 0, W, y0 + 4, Math.min(H, y0 + 240), R, sunX); rs(c);
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; c.beginPath(); landWave(c, 0, W, y0 + 0.5, amp, ph, 26); c.stroke();
  };
  pebbles(2, 30, 18);
  if (th === 'sea') { // garrigue : champ de lavande, oliveraie, cyprès, muret de pierres sèches, crique turquoise et pointu au mouillage
    tufts(2, 28, 14, shade('#a7a656', -0.25));
    landBand(c, W, 26, 2.5, 0.4, '#b2a865', H); landBand(c, W, 31, 2, 1.1, '#9aa257', H);
    const lx1 = Math.round(W * 0.55); c.fillStyle = '#b39466'; c.beginPath(); c.moveTo(4, 40); c.quadraticCurveTo(lx1 * 0.5, 34, lx1, 40); c.lineTo(lx1 - 6, 112); c.quadraticCurveTo(lx1 * 0.5, 118, 2, 112); c.closePath(); c.fill();
    for (let k = 0; k < 8; k++) { const yy = 46 + k * 8.4, r = 1.9 + k * 0.17; for (let x = 10 + (k % 2) * 2.5; x < lx1 - 10; x += r * 1.9) { const y = yy - Math.sin((x / lx1) * PI) * 4;
      ell(c, x, y + 0.6, r, r * 0.55); c.fillStyle = '#7768a8'; c.fill(); ell(c, x - 0.3, y - 0.2, r * 0.8, r * 0.45); c.fillStyle = '#ab97dc'; c.fill(); ell(c, x - r * 0.35, y - r * 0.28, r * 0.34, r * 0.2); c.fillStyle = 'rgba(255,240,220,.5)'; c.fill(); } }
    for (let k = 0; k < 8; k++) oliveTree(c, lx1 + 16 + (k % 4) * (W - lx1 - 26) / 3.4 + (k > 3 ? 10 : 0), 58 + (k > 3 ? 44 : 0) + R() * 5, 20 + R() * 5, R);
    cypress(c, lx1 + 4, 70, 30); cypress(c, lx1 + 11, 72, 22); cypress(c, W - 8, 112, 28);
    c.fillStyle = '#d9c7a3'; for (let x = 0; x < W; x += 6) { ell(c, x + 3, 124 + Math.sin(x * 0.05) * 2, 3.4, 2.4); c.fill(); } c.fillStyle = 'rgba(80,60,40,.25)'; for (let x = 0; x < W; x += 6) c.fillRect(x + 1, 126 + Math.sin(x * 0.05) * 2, 4, 0.8);
    for (let k = 0; k < 6; k++) shrub(c, 10 + k * (W / 6) + R() * 10, 118, 3.4, k % 2 ? '#5e8f3e' : '#4f8a45', k % 3 ? null : '#e2458f', R);
    landBand(c, W, 132, 4, 2.2, shade(P.rock, 0.12), H); landBand(c, W, 140, 5, 0.3, P.rock, H);
    sea(152, 6, 1.7, W * 0.3);
    c.fillStyle = P.sand; c.beginPath(); c.moveTo(W, 144); c.quadraticCurveTo(W - 70, 152, W - 104, 184); c.quadraticCurveTo(W - 40, 198, W, 192); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(W - 104, 184); c.quadraticCurveTo(W - 40, 200, W, 194); c.stroke();
    rock(c, [26, 214, 33, 200, 47, 197, 58, 205, 63, 215], shade(P.rock, -0.1)); rock(c, [W * 0.66, 262, W * 0.66 + 6, 252, W * 0.66 + 16, 251, W * 0.66 + 21, 262], shade(P.rock, -0.15));
    { const bx = W * 0.42, by = 208; c.fillStyle = 'rgba(8,40,70,.25)'; ell(c, bx, by + 2.5, 18, 2.2); c.fill(); c.fillStyle = '#f4f2ec'; poly(c, [bx - 16, by - 4, bx + 16, by - 4, bx + 12, by + 2, bx - 12, by + 2]); c.fill(); c.fillStyle = '#2f6db0'; c.fillRect(bx - 15, by - 4, 30, 1.4); c.fillStyle = '#c8553a'; c.fillRect(bx - 4, by - 9, 8, 5); c.strokeStyle = '#6b5a45'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(bx + 8, by - 4); c.lineTo(bx + 8, by - 18); c.stroke(); }
  } else if (th === 'mount') { // alpage fleuri, bosquets d'épicéas, ruisseau, lac d'altitude
    tufts(2, 40, 18, shade(gr, -0.35)); const FL = ['#ffffff', '#ffe066', '#c79be8', '#ff8aa0', '#7fb2ff'];
    for (let k = 0; k < 140; k++) { c.fillStyle = FL[k % 5]; circ(c, R() * W, 24 + R() * 110, 0.7 + R() * 0.5); c.fill(); }
    const lk = 120, grove = (x, y, n, s) => { for (let k = 0; k < n; k++) pine(c, x + (k - n / 2) * 8 * s + R() * 3, y + (k % 2) * 7, (26 + R() * 10) * s, mix(gr, '#1f4f33', 0.58 + R() * 0.1), false); };
    c.strokeStyle = '#5fb5d8'; c.lineWidth = 3.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(W * 0.9, 22); c.bezierCurveTo(W * 0.74, 56, W * 0.86, 86, W * 0.66, lk + 4); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(W * 0.9 - 1, 22); c.bezierCurveTo(W * 0.74 - 1, 56, W * 0.86 - 1, 86, W * 0.66 - 1, lk + 4); c.stroke();
    c.fillStyle = '#7a5a3c'; for (let x = W * 0.5; x < W * 0.8; x += 12) c.fillRect(x, 30, 1.4, 8); c.fillRect(W * 0.5, 32, W * 0.3, 1); c.fillRect(W * 0.5, 35.4, W * 0.3, 0.8);
    grove(W * 0.16, 66, 5, 1.05); grove(W * 0.42, 92, 3, 0.9);
    for (let k = 0; k < 4; k++) rock(c, [W * 0.3 + k * 10, 62 + (k % 2) * 4, W * 0.3 + k * 10 + 3, 55 + (k % 2) * 4, W * 0.3 + k * 10 + 9, 54 + (k % 2) * 4, W * 0.3 + k * 10 + 11, 62 + (k % 2) * 4], shade(P.rock, (k % 3) * 0.08));
    const lc = W * 0.56, lw = W * 0.48; c.beginPath(); ell(c, lc, lk + 40, lw, 34); c.fillStyle = vgrad(c, lk + 6, lk + 74, [shade(P.water[0], 0.12), P.water[0], P.water[1]]); c.fill();
    sv(c); ell(c, lc, lk + 40, lw, 34); c.clip();
    c.fillStyle = vgrad(c, lk + 6, lk + 26, ['rgba(20,70,56,.28)', 'rgba(20,70,56,0)']); ell(c, W * 0.36, lk + 12, W * 0.16, 9); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 0.7; for (let k = 0; k < 14; k++) { const x = lc - lw * 0.8 + R() * lw * 1.6, y = lk + 16 + R() * 48; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6 + R() * 8, y); c.stroke(); }
    rs(c); c.strokeStyle = 'rgba(240,250,255,.65)'; c.lineWidth = 1; ell(c, lc, lk + 40, lw, 34); c.stroke();
    for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#a39a90' : '#c0b8ae'; ell(c, lc - lw + 6 + R() * lw * 2 - 12, lk + 74 + R() * 4, 1.6 + R() * 1.4, 1); c.fill(); }
    grove(W * 0.08, lk + 112, 4, 1.1); grove(W * 0.9, lk + 104, 3, 1.05); grove(W * 0.48, lk + 150, 6, 1.2); grove(W * 0.2, lk + 210, 5, 1.2); grove(W * 0.76, lk + 230, 5, 1.2);
    for (let k = 0; k < 120; k++) { c.fillStyle = FL[k % 5]; circ(c, R() * W, lk + 84 + R() * 200, 0.7 + R() * 0.5); c.fill(); }
  } else if (th === 'city') { // dunes ridées et oasis : bassin turquoise, palmeraie, chameaux au repos
    for (let k = 0; k < 9; k++) { const y = 16 + k * 46, x0 = -40 + ((k * 53) % 90), sw = W * (0.7 + (k % 3) * 0.12);
      c.beginPath(); c.moveTo(x0 - 20, y + 30); c.bezierCurveTo(x0 + sw * 0.3, y - 8, x0 + sw * 0.5, y - 6, x0 + sw * 0.72, y + 12); c.bezierCurveTo(x0 + sw * 0.9, y + 24, W, y + 22, W + 60, y + 34); c.lineTo(W + 60, y + 70); c.lineTo(x0 - 20, y + 70); c.closePath();
      c.fillStyle = vgrad(c, y - 8, y + 56, [shade(P.sand, 0.14), P.sand, shade(P.ground2, 0.08)]); c.fill();
      c.beginPath(); c.moveTo(x0 + sw * 0.46, y - 4); c.bezierCurveTo(x0 + sw * 0.56, y + 8, x0 + sw * 0.6, y + 22, x0 + sw * 0.52, y + 50); c.lineTo(x0 + sw * 0.8, y + 50); c.bezierCurveTo(x0 + sw * 0.82, y + 30, x0 + sw * 0.78, y + 18, x0 + sw * 0.72, y + 12); c.closePath(); c.fillStyle = 'rgba(150,92,40,.15)'; c.fill();
      c.strokeStyle = 'rgba(255,240,210,.55)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x0 + sw * 0.3, y + 2); c.bezierCurveTo(x0 + sw * 0.4, y - 6, x0 + sw * 0.5, y - 5, x0 + sw * 0.72, y + 12); c.stroke();
      c.strokeStyle = 'rgba(140,90,40,.17)'; c.lineWidth = 0.7; for (let q = 0; q < 7; q++) { const yy = y + 14 + q * 5, xx = x0 + R() * sw * 0.4; c.beginPath(); c.moveTo(xx, yy); c.bezierCurveTo(xx + 10, yy - 2, xx + 22, yy + 2, xx + 34, yy); c.stroke(); } }
    const ox = W * 0.6, oy = 118; c.fillStyle = 'rgba(110,140,60,.4)'; ell(c, ox, oy + 4, W * 0.3, 24); c.fill();
    c.fillStyle = vgrad(c, oy - 12, oy + 16, [shade(P.water[0], 0.1), mix(P.water[0], P.water[1], 0.5)]); ell(c, ox, oy + 2, W * 0.17, 12); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.8; ell(c, ox, oy + 2, W * 0.17, 12); c.stroke(); for (let k = 0; k < 7; k++) { c.beginPath(); const x = ox - W * 0.12 + R() * W * 0.22, y = oy - 4 + R() * 12; c.moveTo(x, y); c.lineTo(x + 6, y); c.stroke(); }
    for (const [dx, dy, h, l] of [[-0.25, -8, 34, -3], [-0.18, -16, 28, 2], [0.16, -14, 32, 4], [0.24, 0, 26, -2], [-0.08, 20, 30, 3], [0.08, 22, 36, -4], [-0.27, 14, 24, 2]]) palm(c, ox + dx * W, oy + dy, h, l);
    shrub(c, ox - W * 0.33, oy + 18, 4, '#8a9645', null, R); shrub(c, ox + W * 0.32, oy + 14, 3.6, '#7d8a3c', null, R);
    landAnimal(c, W * 0.16, 70, 'camel', 1); landAnimal(c, W * 0.16 + 18, 76, 'camel', -1); landAnimal(c, W * 0.86, 210, 'camel', -1);
    for (let k = 0; k < 6; k++) shrub(c, 12 + R() * (W - 24), 40 + R() * 300, 2.6 + R() * 1.4, k % 2 ? '#8a9645' : '#7d8a3c', null, R);
  } else if (th === 'north') { // bord du pont, puis la mer du Nord : jambes de la plateforme, navire de ravitaillement, bouée, goélands
    c.fillStyle = 'rgba(40,46,52,.16)'; for (let x = 0; x < W; x += 5) c.fillRect(x, 0, 0.6, 30); for (let y = 0; y < 30; y += 5) c.fillRect(0, y, W, 0.5);
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 24); c.lineTo(W, 24); c.moveTo(0, 28); c.lineTo(W, 28); for (let x = 2; x < W; x += 16) { c.moveTo(x, 23); c.lineTo(x, 30); } c.stroke();
    c.fillStyle = '#1d2228'; c.fillRect(0, 30, W, 6); c.fillStyle = '#e0a800'; for (let x = -6; x < W; x += 12) poly(c, [x, 36, x + 6, 30, x + 12, 30, x + 6, 36]), c.fill();
    const sy0 = 40; c.fillStyle = vgrad(c, sy0, H, [mix(P.water[0], P.sky[2], 0.2), P.water[0], P.water[1]]); c.fillRect(0, sy0, W, H - sy0);
    c.fillStyle = vgrad(c, sy0, sy0 + 16, ['rgba(0,0,0,.3)', 'rgba(0,0,0,0)']); c.fillRect(0, sy0, W, 16);
    for (const lx of [W * 0.12, W * 0.84]) { c.fillStyle = '#d9a400'; c.fillRect(lx - 4, 36, 8, 62); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(lx + 1.5, 36, 2.5, 62);
      c.strokeStyle = '#c99a00'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(lx - 4, 44); c.lineTo(lx - 18, 92); c.moveTo(lx + 4, 44); c.lineTo(lx + 18, 92); c.stroke();
      c.fillStyle = vgrad(c, 84, 98, ['rgba(20,60,80,0)', 'rgba(20,60,80,.45)']); c.fillRect(lx - 20, 84, 40, 14); c.fillStyle = 'rgba(255,255,255,.6)'; ell(c, lx, 98, 10, 1.8); c.fill(); }
    waterDetail(c, 0, W, sy0 + 8, Math.min(H, sy0 + 260), R, W * 0.66);
    c.fillStyle = 'rgba(255,255,255,.62)'; for (let k = 0; k < 22; k++) { const x = R() * W, y = 70 + R() * (H - 80); c.fillRect(x, y, 4 + R() * 7, 0.8); }
    { const bx = W * 0.46, by = 158; c.fillStyle = 'rgba(255,255,255,.6)'; ell(c, bx - 54, by + 3, 18, 1.8); c.fill(); c.fillStyle = 'rgba(6,24,40,.32)'; ell(c, bx, by + 3.5, 54, 3.4); c.fill();
      c.fillStyle = '#c8452e'; poly(c, [bx - 52, by - 7, bx + 54, by - 7, bx + 47, by + 2, bx - 47, by + 2]); c.fill(); c.fillStyle = '#26303a'; c.fillRect(bx - 50, by - 1, 98, 3);
      c.fillStyle = '#f2f4f5'; c.fillRect(bx + 20, by - 26, 26, 19); c.fillRect(bx + 25, by - 33, 16, 7); c.fillStyle = '#2b3a46'; c.fillRect(bx + 22, by - 22, 22, 3); c.fillRect(bx + 27, by - 31, 12, 2.2); c.fillStyle = '#5a6672'; c.fillRect(bx + 32, by - 40, 1.4, 7);
      c.fillStyle = '#5a6672'; c.fillRect(bx - 40, by - 12, 16, 5); c.fillStyle = '#3f7fa8'; c.fillRect(bx - 22, by - 13, 14, 6); c.fillStyle = '#e0a800'; c.fillRect(bx - 6, by - 12, 12, 5); }
    { const x = W * 0.2, y = 232; c.fillStyle = '#e0a800'; poly(c, [x - 3.4, y, x + 3.4, y, x + 1.6, y - 9, x - 1.6, y - 9]); c.fill(); c.fillStyle = '#26303a'; c.fillRect(x - 0.5, y - 13, 1, 4); c.fillStyle = 'rgba(255,255,255,.6)'; ell(c, x, y + 1, 7, 1.3); c.fill(); }
    c.strokeStyle = 'rgba(250,252,255,.9)'; c.lineWidth = 0.8; for (const [x, y] of [[W * 0.64, 96], [W * 0.7, 104], [W * 0.32, 124], [W * 0.78, 214]]) { c.beginPath(); c.moveTo(x - 3, y); c.quadraticCurveTo(x - 1.5, y - 1.6, x, y); c.quadraticCurveTo(x + 1.5, y - 1.6, x + 3, y); c.stroke(); }
  } else if (th === 'south') { // steppe dorée, calafates, lengas, guanacos, lac glaciaire turquoise et son glaçon
    tufts(2, 30, 12, '#8a8445');
    for (let k = 0; k < 110; k++) { const x = R() * W, y = 24 + R() * 80; c.strokeStyle = R() < 0.5 ? 'rgba(214,184,100,.8)' : 'rgba(150,130,60,.6)'; c.lineWidth = 0.6; c.beginPath(); for (let q = -2; q <= 2; q++) { c.moveTo(x, y); c.lineTo(x + q * 1.4, y - 3 - R() * 2.4); } c.stroke(); }
    for (let k = 0; k < 7; k++) shrub(c, 12 + R() * (W - 24), 36 + R() * 66, 3.2 + R() * 1.6, '#6b7440', k % 2 ? '#f2c230' : null, R);
    pine(c, W * 0.1, 64, 30, '#3f5f3a', false); pine(c, W * 0.17, 70, 22, '#46603a', false); pine(c, W * 0.9, 84, 26, '#3f5f3a', false); pine(c, W * 0.82, 92, 18, '#46603a', false);
    landAnimal(c, W * 0.44, 74, 'guanaco', 1); landAnimal(c, W * 0.52, 80, 'guanaco', -1); landAnimal(c, W * 0.6, 70, 'guanaco', -1);
    const lk = 110; for (let k = 0; k < 20; k++) { c.fillStyle = k % 2 ? '#9c938a' : '#b7aea3'; ell(c, R() * W, lk - 2 + R() * 5, 1.6 + R() * 1.6, 1); c.fill(); }
    sea(lk, 5, 0.9, null);
    c.fillStyle = '#eef6fa'; poly(c, [W * 0.3, 176, W * 0.3 + 9, 166, W * 0.3 + 22, 165, W * 0.3 + 29, 176]); c.fill(); c.fillStyle = '#a9dcea'; poly(c, [W * 0.3 + 15, 176, W * 0.3 + 22, 165, W * 0.3 + 29, 176]); c.fill();
    c.fillStyle = 'rgba(120,200,220,.4)'; ell(c, W * 0.3 + 14, 178, 16, 2.2); c.fill();
    c.fillStyle = '#f4f8fa'; poly(c, [W * 0.72, 214, W * 0.72 + 5, 209, W * 0.72 + 12, 210, W * 0.72 + 15, 214]); c.fill();
    rock(c, [W * 0.7, lk + 2, W * 0.7 + 6, lk - 12, W * 0.7 + 22, lk - 14, W * 0.7 + 28, lk + 2], P.rock);
  } else if (th === 'ice') { // champ de lave moussu, lagon turquoise, maisons colorées
    tufts(2, 30, 10, '#5e7a4a');
    for (let k = 0; k < 26; k++) rock(c, (() => { const x = R() * W, y = 26 + R() * 90, w = 5 + R() * 9; return [x, y, x + w * 0.4, y - 3 - R() * 4, x + w, y]; })(), shade(P.rock, (k % 3) * 0.07));
    for (let k = 0; k < 8; k++) shrub(c, 10 + R() * (W - 20), 34 + R() * 80, 3.4, '#6a8a52', k % 2 ? '#c86aa0' : null, R);
    c.fillStyle = vgrad(c, 128, 168, ['#a8e2e8', '#4fb4c4']); ell(c, W * 0.5, 148, W * 0.42, 21); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.4; ell(c, W * 0.5, 148, W * 0.42, 21); c.stroke();
    for (let k = 0; k < 6; k++) { const x = W * 0.12 + k * (W * 0.13), col = ['#c84a3c', '#e8b83c', '#3c7ab8', '#f2eee4', '#4a9a5c', '#e4783c'][k]; c.fillStyle = col; c.fillRect(x, 196, 15, 11); poly(c, [x - 1.6, 196, x + 7.5, 188, x + 16.6, 196]); c.fillStyle = '#3a3f46'; c.fill(); c.fillStyle = '#ffe9b0'; c.fillRect(x + 5.4, 200, 4, 4); }
    sea(232, 5, 1.2, W * 0.3);
  } else if (th === 'japan') { // rizières en terrasses, cerisiers, torii
    tufts(2, 24, 10, '#5e9a4a');
    const TC = ['#8fc25e', '#a8d47a', '#7ab452', '#b8dc8e'];
    for (let k = 0; k < 5; k++) landTerrace(c, W, 24 + k * 24, 20, TC[k % 4], k * 1.1);
    for (let k = 0; k < 7; k++) shrub(c, 12 + R() * (W - 24), 36 + (k % 4) * 26, 5, '#e8a8bc', '#f6d4e0', R);
    for (let k = 0; k < 4; k++) pine(c, W * (0.16 + k * 0.24), 168 + (k % 2) * 26, 30, '#2f5f42', false);
    const tx = W * 0.5; c.fillStyle = '#c83c34'; c.fillRect(tx - 26, 196, 52, 5); c.fillRect(tx - 20, 208, 40, 3.6); c.fillRect(tx - 21, 201, 5, 34); c.fillRect(tx + 16, 201, 5, 34);
    sea(248, 5, 0.8, W * 0.7);
  } else if (th === 'canyon') { // strates, rivière verte au fond
    tufts(2, 26, 8, '#a89a58');
    for (let k = 0; k < 6; k++) { const y = 22 + k * 30; c.fillStyle = ['#c98a5c', '#b4744e', '#d99a68', '#a85c3c', '#c08050', '#b06a42'][k]; c.beginPath(); landWave(c, 0, W, y, 4, k * 0.9, 22); c.lineTo(W, y + 30); landWave(c, W, 0, y + 30, 4, k * 0.9 + 0.6, 22); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,230,200,.35)'; c.lineWidth = 0.8; c.beginPath(); landWave(c, 0, W, y + 1, 4, k * 0.9, 22); c.stroke(); }
    for (let k = 0; k < 10; k++) shrub(c, 10 + R() * (W - 20), 34 + R() * 150, 3, '#8a9645', null, R);
    c.strokeStyle = '#2ea8a0'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-6, 226); c.bezierCurveTo(W * 0.3, 206, W * 0.55, 248, W + 6, 224); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-6, 223); c.bezierCurveTo(W * 0.3, 203, W * 0.55, 245, W + 6, 221); c.stroke();
  } else if (th === 'safari') { // savane, acacias, point d'eau
    tufts(2, 34, 16, '#a89a48');
    for (let k = 0; k < 130; k++) { const x = R() * W, y = 26 + R() * 190; c.strokeStyle = R() < 0.5 ? 'rgba(214,184,100,.8)' : 'rgba(160,140,60,.6)'; c.lineWidth = 0.6; c.beginPath(); for (let q = -2; q <= 2; q++) { c.moveTo(x, y); c.lineTo(x + q * 1.4, y - 3 - R() * 2.6); } c.stroke(); }
    for (const [fx, fy, fs] of [[0.18, 84, 1], [0.78, 104, 1.15], [0.42, 196, 1.3], [0.88, 226, 1]]) { const x = W * fx;
      c.strokeStyle = '#6b4a2c'; c.lineWidth = 2.2 * fs; c.beginPath(); c.moveTo(x, fy); c.lineTo(x + 2 * fs, fy - 20 * fs); c.moveTo(x + 2 * fs, fy - 20 * fs); c.lineTo(x - 13 * fs, fy - 28 * fs); c.moveTo(x + 2 * fs, fy - 20 * fs); c.lineTo(x + 17 * fs, fy - 27 * fs); c.stroke();
      ell(c, x + 2 * fs, fy - 30 * fs, 26 * fs, 5 * fs); c.fillStyle = '#6f8a3c'; c.fill(); ell(c, x - 7 * fs, fy - 33 * fs, 14 * fs, 3 * fs); c.fillStyle = '#84a34c'; c.fill(); }
    c.fillStyle = vgrad(c, 138, 168, ['#7cc8c0', '#2e8a84']); ell(c, W * 0.56, 152, W * 0.24, 15); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1; ell(c, W * 0.56, 152, W * 0.24, 15); c.stroke();
    landAnimal(c, W * 0.3, 140, 'guanaco', 1); landAnimal(c, W * 0.66, 168, 'guanaco', -1);
  } else if (th === 'carib') { // plage, palmeraie, lagon
    tufts(2, 26, 12, '#5fae5c');
    for (let k = 0; k < 8; k++) palm(c, W * (0.1 + k * 0.12), 58 + (k % 3) * 30, 30 + (k % 2) * 8, (k % 2 ? 4 : -4));
    for (let k = 0; k < 8; k++) shrub(c, 10 + R() * (W - 20), 40 + R() * 90, 3.6, '#4f9a4a', k % 2 ? '#e45c7c' : '#f2c230', R);
    landBand(c, W, 150, 5, 1.4, P.sand, H);
    sea(168, 6, 1.7, W * 0.35);
    { const bx = W * 0.62, by = 214; c.fillStyle = '#f4f2ec'; poly(c, [bx - 15, by - 3, bx + 15, by - 3, bx + 11, by + 2, bx - 11, by + 2]); c.fill(); poly(c, [bx, by - 4, bx, by - 20, bx + 9, by - 4]); c.fill(); c.strokeStyle = '#6b5a45'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(bx, by - 3); c.lineTo(bx, by - 21); c.stroke(); }
  } else if (th === 'aus') { // terre rouge, eucalyptus, côte turquoise
    tufts(2, 28, 10, '#9aa452');
    for (let k = 0; k < 5; k++) { const y = 22 + k * 26; c.fillStyle = ['#d88a58', '#c87848', '#e09a68', '#b8683c', '#d08050'][k]; c.beginPath(); landWave(c, 0, W, y, 4, k * 0.8, 24); c.lineTo(W, y + 26); landWave(c, W, 0, y + 26, 4, k * 0.8 + 0.5, 24); c.closePath(); c.fill(); }
    for (let k = 0; k < 6; k++) { const x = W * (0.12 + k * 0.16), y = 66 + (k % 3) * 34; c.strokeStyle = '#d8d2c4'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 2, y - 16, x - 3, y - 26); c.stroke(); shrub(c, x - 3, y - 24, 6, '#7a9a6a', null, R); }
    for (let k = 0; k < 10; k++) shrub(c, 10 + R() * (W - 20), 40 + R() * 110, 3.2, '#8a9645', k % 3 ? null : '#e4783c', R);
    landBand(c, W, 166, 5, 1.1, P.sand, H);
    sea(184, 6, 1.4, W * 0.6);
  } else { // peak : terrasses d'orge, rhododendrons, yaks, mur à mani, drapeaux de prières, rivière glaciaire
    tufts(2, 24, 8, '#7f8a45');
    const TC = ['#b7b25e', '#9aa957', '#c9b46a', '#8ea052', '#c2a862', '#a4ad5c'];
    for (let k = 0; k < 4; k++) landTerrace(c, W, 24 + k * 24, 20, TC[k], k * 1.3);
    for (let k = 0; k < 8; k++) shrub(c, 10 + R() * (W - 20), 30 + (k % 4) * 24 + 2, 3.2, '#4f6a3a', '#d1495b', R);
    landAnimal(c, W * 0.66, 58, 'yak', -1); landAnimal(c, W * 0.76, 64, 'yak', 1); landAnimal(c, W * 0.24, 88, 'yak', 1);
    { const x0 = W * 0.06, y = 126; c.fillStyle = '#9a9086'; rr(c, x0, y - 6, W * 0.38, 7, 2); c.fill(); c.fillStyle = '#c4bbb0'; for (let x = x0 + 3; x < x0 + W * 0.38 - 4; x += 7) { rr(c, x, y - 5, 5, 3.4, 1); c.fill(); } c.fillStyle = 'rgba(60,50,40,.2)'; c.fillRect(x0, y + 1, W * 0.38, 1.4); }
    { const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'], x0 = W * 0.54, x1 = W * 0.95; c.strokeStyle = '#4a4036'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x0, 104); c.lineTo(x0, 126); c.moveTo(x1, 100); c.lineTo(x1, 122); c.stroke();
      c.lineWidth = 0.4; c.beginPath(); c.moveTo(x0, 104); c.quadraticCurveTo((x0 + x1) / 2, 114, x1, 100); c.stroke();
      for (let k = 0; k < 14; k++) { const u = (k + 0.5) / 14, x = lerp(x0, x1, u), y = lerp(104, 100, u) + 2 * u * (1 - u) * 10 * 1.6; c.fillStyle = FL[k % 5]; c.fillRect(x - 1.3, y, 2.6, 3.2); } }
    const ry = 134; c.beginPath(); c.moveTo(0, ry + 8); c.bezierCurveTo(W * 0.3, ry - 6, W * 0.5, ry + 30, W, ry + 14); c.lineTo(W, ry + 52); c.bezierCurveTo(W * 0.5, ry + 66, W * 0.3, ry + 30, 0, ry + 42); c.closePath();
    c.fillStyle = vgrad(c, ry, ry + 60, ['#b4e0e6', '#7cc0cf']); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.7; for (let k = 0; k < 18; k++) { const x = R() * W, y = ry + 16 + R() * 26; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 4, y - 1, x + 9, y); c.stroke(); }
    for (let k = 0; k < 30; k++) { c.fillStyle = k % 2 ? '#c7beb3' : '#a69c90'; ell(c, R() * W, ry + 4 + R() * 56, 1.4 + R() * 2, 1 + R()); c.fill(); }
    for (let k = 0; k < 6; k++) landTerrace(c, W, ry + 70 + k * 24, 20, TC[(k + 2) % 6], k * 0.9 + 3);
    for (let k = 0; k < 6; k++) shrub(c, 10 + R() * (W - 20), ry + 80 + (k % 5) * 24, 3, '#4f6a3a', '#d1495b', R);
  }
  gradeOpaque(c, W, H); texture(c, 0.06, null, 0, 0, W, H);
  o.c = null; landCache.key = key; landCache.o = o; return o;
}
// dépôt de carburant : deux cuves horizontales sur berceaux, tuyauterie, marquage JET A-1 (calque en cache)
function fuelFarm(c, x, gy, lv) {
  c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, x + 19, gy + 1, 21, 2.6); c.fill();
  c.fillStyle = '#9aa39c'; c.fillRect(x - 1, gy - 1.6, 40, 1.6); // dalle de rétention
  c.fillStyle = '#c8c2b4'; c.fillRect(x - 1, gy - 3.4, 40, 1.8);
  const tank = (tx, ty, tw, th) => { // cylindre couché : corps, fonds bombés, bandeau rouge, berceaux
    c.fillStyle = '#5d666d'; c.fillRect(tx + 2, ty + th - 1, 3, gy - 3 - (ty + th) + 1); c.fillRect(tx + tw - 5, ty + th - 1, 3, gy - 3 - (ty + th) + 1);
    rr(c, tx, ty, tw, th, th / 2); c.fillStyle = vgrad(c, ty, ty + th, ['#ffffff', '#dfe5e9', '#9fb0ba', '#6e7f8a']); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(tx + 3, ty + 1.2, tw - 6, 1);
    c.fillStyle = '#c62828'; c.fillRect(tx + 1, ty + th * 0.52, tw - 2, 1.6);
    c.strokeStyle = 'rgba(50,65,78,.35)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(tx + tw * 0.3, ty + 0.6); c.lineTo(tx + tw * 0.3, ty + th - 0.6); c.moveTo(tx + tw * 0.72, ty + 0.6); c.lineTo(tx + tw * 0.72, ty + th - 0.6); c.stroke();
    c.fillStyle = '#7d8b94'; c.fillRect(tx + tw / 2 - 1.6, ty - 1.8, 3.2, 2); }; // trou d'homme
  tank(x, gy - 19, 26, 10);
  tank(x + 17, gy - 13.5, 21, 8);
  if (lv && lv.fuel > 0) { // cuve supplémentaire + liseré de prestige + pastilles (niveau Carburant)
    tank(x + 4, gy - 30 - Math.min(6, prestStep(lv.fuel)), 24, 9);
    c.fillStyle = prestCol(lv.fuel); c.fillRect(x - 1, gy - 3.4, 40, 1.2);
    lvlPips(c, x + 2, gy - 33 - Math.min(6, prestStep(lv.fuel)), lv.fuel, prestCol(lv.fuel)); }
  // tuyauterie : collecteur entre cuves, descente vers la pompe, vanne rouge
  c.strokeStyle = '#6e7a82'; c.lineWidth = 1.4; c.beginPath();
  c.moveTo(x + 13, gy - 20.6); c.lineTo(x + 13, gy - 23); c.lineTo(x + 27, gy - 23); c.lineTo(x + 27, gy - 15.2);
  c.moveTo(x + 33, gy - 5.5); c.lineTo(x + 37.5, gy - 5.5); c.lineTo(x + 37.5, gy - 3.4); c.stroke();
  c.fillStyle = '#c62828'; circ(c, x + 20, gy - 23, 1.5); c.fill(); c.fillStyle = '#f4f2ec'; c.fillRect(x + 19.4, gy - 23.4, 1.2, 0.8);
  c.fillStyle = '#3e4a55'; c.fillRect(x + 35.4, gy - 9, 4.4, 5.6); c.fillStyle = '#f2c230'; c.fillRect(x + 36, gy - 8.2, 3.2, 1.6); // pompe
  c.fillStyle = '#2a3036'; c.font = '700 3.6px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('JET A-1', x + 13, gy - 15.6);
}
const footCache = { key: '', o: null };
function footLayer(W, P, th, b, G) {
  const key = W + '|' + th + '|' + DPR + '|' + P2.key + '|' + (P2.parkUsed || 0) + '|' + G.openRoutes(b) + '/' + G.maxRoutes(b) + '|' + termLv(b).key;
  if (footCache.key === key && footCache.o) return footCache.o;
  const decoOwned = []; for (const id of ACC_IDS.concat(GARD_IDS, PARK_IDS)) if (dh(id) && decoOwned.indexOf(id) < 0) decoOwned.push(id);
  const dCols = Math.max(4, Math.floor((W - 16) / 48)), dRows = Math.ceil(decoOwned.length / dCols);
  const H = Math.max(150, 186 + dRows * 48 + 10), o = mk(W, H), c = o.c, R = rng(THK.indexOf(th) * 53 + 9);
  const hx = W - 120, gyA = 56, gyB = 132, lv = termLv(b), M = termMat(th, P);
  if (ACCM) { // socle du terminal vertical : rez-de-chaussée, fin de la gaine d'ascenseur, entrée, marquage au sol vers hangar et cuves
    c.fillStyle = 'rgba(30,22,40,.2)'; c.fillRect(58, 6, 4, 46);
    c.fillStyle = lgrad(c, 2, 0, 58, 0, M.wall[0], M.wall[1]); c.fillRect(2, 0, 56, 46);
    c.fillStyle = vgrad(c, 0, 46, ['rgba(38,58,74,.94)', 'rgba(22,36,48,.94)']); c.fillRect(5, 0, 11, 46);
    c.fillStyle = 'rgba(170,215,240,.25)'; poly(c, [6, 46, 9, 46, 14, 0, 11, 0]); c.fill();
    c.fillStyle = 'rgba(70,90,105,.3)'; c.fillRect(20, 8, 36, 26);
    c.fillStyle = 'rgba(255,214,150,.4)'; c.fillRect(20, 28, 36, 6);
    for (let x = 20; x <= 56; x += 9) { c.fillStyle = M.frame; c.fillRect(x - 0.5, 8, 1, 26); }
    c.fillStyle = M.frame; c.fillRect(20, 20, 36, 0.8);
    c.fillStyle = vgrad(c, 0, 6, M.slab); c.fillRect(2, 0, 56, 6);
    c.fillStyle = lv.term > 0 ? prestCol(lv.term) : P.accent; c.fillRect(2, 4.6, 56, 1.4); c.fillRect(2, 42, 56, 2);
    c.fillStyle = '#12283e'; rr(c, 20, 36, 34, 5.4, 1.2); c.fill();
    c.fillStyle = '#ffffff'; c.font = '800 3.8px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TERMINAL', 37, 38.8);
    if (lv.term > 0) lvlPips(c, 20, 33.8, lv.term, prestCol(lv.term));
    c.strokeStyle = 'rgba(251,250,244,.7)'; c.lineWidth = 1.1; c.setLineDash([5, 4]);
    c.beginPath(); c.moveTo(60, 48); c.lineTo(Math.max(96, hx - 6), 48); c.stroke(); c.setLineDash([]); // cheminement socle -> hangar/cuves
  }
  const ex = [], fr = []; // emplacements libres (rangée du fond / de devant)
  // rangée du fond : hangar principal, second hangar, base de secours
  const h1 = hangarArch(c, hx, gyA, 96, 42, ['#eef2f5', '#c9d2d9'], ['#b8c4cd', '#8b98a3'], true, dh('fresque') ? '' : 'HANGAR', 'heli');
  if (lv.hang > 0) { c.fillStyle = prestCol(lv.hang); c.fillRect(hx, gyA - 42, 96, 2); lvlPips(c, hx + 4, gyA - 46, lv.hang, prestCol(lv.hang)); } // hangar : prestige + pastilles
  if (dh('fresque')) mural(c, hx + 8, gyA - 42 + 2, 80, 11);
  let left = hx - 8;
  if (stg('hangar2')) { const x = hx - 92; hangarArch(c, x, gyA, 82, 34, ['#e7ebee', '#bcc6ce'], ['#9aa7b1', '#74818c'], true, 'HANGAR 2', 'crate');
    const sp = heliSprite(HELI_COL[(b.k * 3 + 6) % 10], 1, 0.62, false, false, 't', 'F-HGAR'); c.globalAlpha = 0.95; c.drawImage(sp.cv, x + 41 - sp.ox, gyA - 12.5 * 0.62 - 2 - sp.oy, sp.w, sp.h); c.globalAlpha = 1; left = x - 8; }
  if (stg('secours')) { const x = left - 86, w = 80;
    if (x > -10) {
      c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, x + w / 2 + 4, gyA + 2, w / 2 + 6, 4); c.fill();
      c.fillStyle = lgrad(c, x, 0, x + w, 0, '#f6f6f4', '#cfd3d6'); c.fillRect(x, gyA - 30, w, 30);
      c.fillStyle = '#d3262e'; c.fillRect(x, gyA - 30, w, 4); c.fillRect(x, gyA - 12, w, 1.6);
      c.fillStyle = '#2b3138'; c.fillRect(x + 6, gyA - 22, 30, 22); c.fillStyle = 'rgba(255,255,255,.08)'; for (let k = 0; k < 5; k++) c.fillRect(x + 7, gyA - 21 + k * 4.4, 28, 2);
      c.fillStyle = '#f6f6f4'; rr(c, x + 44, gyA - 22, 30, 14, 1); c.fill(); c.fillStyle = '#d3262e'; c.fillRect(x + 57, gyA - 20.4, 4, 11); c.fillRect(x + 53.4, gyA - 16.6, 11, 3.6);
      const sp = heliSprite('#d3262e', 1, 0.58, false, false, 'r', 'F-HSAR', SAR_DEF.pal ? { id: 'sar-std', a: '#f4f5f6', b: '#d3262e', c: '#c8ef1e', pat: 'band', key: 'sarf' } : null, null, false, 'sar');
      c.drawImage(sp.cv, x + 60 - sp.ox, gyA + 6 - 12.5 * 0.58 - sp.oy, sp.w, sp.h);
      left = x - 8;
    } }
  const fuel = left > 48; // cuves de carburant dans la zone libre de gauche, si les bâtiments de stade laissent la place
  if (left > 30) ex.push([fuel ? 48 : 6, left]);
  // rangée de devant : école de pilotage, hangar musée
  let right = W - 8;
  const pal = G.openRoutes(b) >= G.maxRoutes(b) && G.maxRoutes(b) < 10; // palissade « Agrandis la base » à gauche
  if (stg('ecole')) { const x = W - 142, w = 76;
    c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, x + w / 2 + 3, gyB + 2, w / 2 + 6, 3.4); c.fill();
    c.fillStyle = lgrad(c, x, 0, x + w, 0, '#e8dcc8', '#c4b394'); c.fillRect(x, gyB - 30, w, 30);
    c.fillStyle = '#7a3a2a'; c.fillRect(x - 3, gyB - 33, w + 6, 4);
    c.fillStyle = vgrad(c, gyB - 26, gyB - 6, ['#a9cde0', '#3f6c84']); for (let k = 0; k < 4; k++) c.fillRect(x + 5 + k * 18, gyB - 26, 13, 9); c.fillRect(x + 5, gyB - 14, 13, 14);
    c.fillStyle = '#2a4658'; c.fillRect(x + 31, gyB - 13, 10, 13);
    c.fillStyle = '#26303a'; c.font = '700 5.4px ' + FONT; spc(c, '0.8px'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ÉCOLE DE PILOTAGE', x + w / 2, gyB - 31); spc(c, '0px');
    const sp = heliSprite('#f2b705', 0, 0.6, false, false, 'l', 'F-HECO'); c.drawImage(sp.cv, x + w + 16 - sp.ox, gyB - 12.5 * 0.6 - sp.oy, sp.w, sp.h);
    right = x - 6; }
  if (stg('musee')) { const w = 92, x = right - w - 30;
    if (x > 4) {
      c.fillStyle = 'rgba(10,20,30,.2)'; ell(c, x + w / 2 + 3, gyB + 2, w / 2 + 6, 3.4); c.fill();
      c.fillStyle = lgrad(c, x, 0, x + w, 0, '#5a6570', '#3a444d'); rr(c, x, gyB - 34, w, 34, 3); c.fill();
      c.fillStyle = vgrad(c, gyB - 30, gyB, ['#bcdbe6', '#6c98ac']); c.fillRect(x + 4, gyB - 28, w - 8, 28);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.6; c.beginPath(); for (let xx = x + 16; xx < x + w - 4; xx += 12) { c.moveTo(xx, gyB - 28); c.lineTo(xx, gyB); } c.stroke();
      // hélico ancien à bulle (treillis de queue) sous la verrière
      const cx = x + w / 2, cy = gyB - 9;
      c.strokeStyle = '#c62828'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx + 5, cy - 3); c.lineTo(cx + 26, cy - 5); c.moveTo(cx + 5, cy); c.lineTo(cx + 26, cy - 5); for (let k = 0; k < 5; k++) { c.moveTo(cx + 7 + k * 4, cy - 3.2 - k * 0.4); c.lineTo(cx + 9 + k * 4, cy - 0.2 - k * 0.9); } c.stroke();
      c.fillStyle = 'rgba(220,240,250,.8)'; circ(c, cx - 2, cy - 3, 6); c.fill(); c.strokeStyle = '#8d979e'; c.stroke();
      c.fillStyle = '#c62828'; c.fillRect(cx - 4, cy + 1, 10, 2.4); c.strokeStyle = '#2b2f36'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx - 10, cy + 7); c.lineTo(cx + 8, cy + 7); c.moveTo(cx - 24, cy - 11); c.lineTo(cx + 22, cy - 11); c.moveTo(cx, cy - 11); c.lineTo(cx, cy - 8); c.stroke();
      c.fillStyle = '#e8dcc8'; c.fillRect(x + 4, gyB - 33, w - 8, 3.6); c.fillStyle = '#26303a'; c.font = '700 3.6px ' + FONT; spc(c, '1px'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HANGAR MUSÉE', x + w / 2, gyB - 31.2); spc(c, '0px');
      right = x - 6;
    } }
  const fl0 = pal ? W - 128 : 6; if (right - fl0 > 28) fr.push([fl0, right]);
  // pins dans les trous de la rangée du fond (si le jardin ne les remplit pas)
  // jardin : décorations « jardin » puis « parking » en surplus, posées de gauche à droite dans les emplacements libres
  // allée des décorations : emplacement garanti pour CHAQUE décoration possédée (accueil, jardin, parking),
  // en grille au pied de base — aucun abandon silencieux quand les zones libres sont pleines
  P2.parkUsed = 0;
  if (decoOwned.length) {
    const slotW = (W - 16) / dCols;
    for (let r2 = 0; r2 < dRows; r2++) { const gy = 186 + r2 * 48;
      c.fillStyle = 'rgba(244,238,222,.55)'; rr(c, 4, gy - 34, W - 8, 40, 6); c.fill();
      c.fillStyle = 'rgba(120,96,64,.35)'; c.fillRect(4, gy + 4, W - 8, 2); }
    decoOwned.forEach((id, k) => { const col = k % dCols, row2 = Math.floor(k / dCols);
      gardItem(c, id, 8 + col * slotW + Math.max(0, (slotW - 42) / 2), 186 + row2 * 48, P, th); });
  }
  for (const z of ex) for (let xx = z[0] + 6; xx < z[1] - 6; xx += 18) pine(c, xx, gyA + 10, 16 + R() * 8, mix(P.grass, '#1f4f33', 0.5), P.wx === 'snow');
  // décorations du hangar : vitrine, chat
  if (dh('musee')) vitrine(c, W - 22, gyA + 2);
  if (dh('chat')) catOnBox(c, hx - 16, gyA + 3);
  if (fuel) fuelFarm(c, 2, gyA + 2, lv); // cuves alignées sur la colonne de gauche
  // clôture
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5; c.beginPath();
  for (let xx = 0; xx < W; xx += 14) { c.moveTo(xx, 66); c.lineTo(xx, 76); } c.moveTo(0, 69); c.lineTo(W, 69); c.stroke();
  o.hx = hx; o.door = h1; o.pal = pal; footCache.key = key; footCache.o = o; return o;
}
// v7.5 : équipage au repos (ou sans ligne) : coin repos devant la clôture, à gauche du hangar ; prénom sous les pieds
function footCrew(c, W, fy, hx, clock) {
  const F = CW.ft; if (!F.length) return; const xm = hx - 24; let n = 0;
  for (let k = 0; k < F.length; k++) {
    const tier = n % 2, j = n >> 1, pp = pingPong(clock, 15 + k * 2.3, k * 0.41), x = lerp(14 + j * 26 + tier * 13, Math.min(xm, 90 + j * 20), pp[0]), gy = fy + lerp(tier ? 112 : 92, 66, pp[0]);
    if (x > xm + 30) break; n++;
    const f = F[k]; drawFig(c, f, pp[2] ? 'walk' : 'idle', pp[2] ? (clock * 1.6 + k * 0.37) % 1 : (clock / 3.5 + k * 0.31) % 1, pp[2] ? 10 : 8, x, gy, PH, pp[1], 0.95); crewSeen(f, x, gy, 0.95); nameQ(f, x, gy, 2, hx - 2);
  }
}
function footDraw(c, W, fy, P, th, b, G, clock) {
  const L = footLayer(W, P, th, b, G), hx = L.hx;
  c.drawImage(L.cv, 0, fy, W, L.h);
  // hélico garé devant le hangar, tour de l'appareil par la pilote, mécanicienne et sa caisse
  const hsp = heliSprite(HELI_COL[(b.k * 3 + 4) % 10], 1, 0.9, false, false, 't', 'F-HMNT'), hsh = heliShadow('t', 0.9, false);
  c.globalAlpha = 0.6; c.drawImage(hsh.cv, hx + 36 - hsh.ox, fy + 51 - hsh.oy, hsh.w, hsh.h); c.globalAlpha = 1;
  drawHeli(c, hsp, hx + 34, fy + 50, 1, 0, false, clock, 0);
  { const per = 12, ph = (clock + 1) % per, a = hx + 12, z = hx + 40, wk = 3.2, pf = crewOrStaff('pilot', 0, STAFF.pilot);
    if (ph < wk || (ph >= per / 2 && ph < per / 2 + wk)) { const back = ph >= per / 2, u = sstep((back ? ph - per / 2 : ph) / wk); drawFig(c, pf, 'walk', (ph * 1.3) % 1, 10, back ? lerp(z, a, u) : lerp(a, z, u), fy + 65, PH, back ? -1 : 1); }
    else drawFig(c, pf, 'idle', (clock / 3.4) % 1, 8, ph < per / 2 ? z : a, fy + 65, PH, 1); }
  drawFig(c, crewOrStaff('mech', 0, STAFF.mech), 'idle', (clock / 4.4 + 0.3) % 1, 8, hx - 5 - (dh('chat') ? 14 : 0), fy + 60, PH, 1);
  if (NOTERM) footCrew(c, W, fy, hx, clock);
  else if (stg('secours')) { const w = crewOf('winch', 0); if (w) drawFig(c, crewFig(w, 'winch'), 'idle', (clock / 3.9) % 1, 8, Math.max(10, hx - 92 - 8 - 86 + 30), fy + 62, PH, 1); }
  if (stg('ecole')) { const x = W - 142; drawFig(c, crewOrStaff('pilot', 1, STAFF.pilotw), 'idle', (clock / 3.1) % 1, 8, x + 78, fy + 136, PH, -1); drawFig(c, paxOf(10), 'idle', (clock / 3.6 + 0.4) % 1, 8, x + 86, fy + 137, PH, -1); }
  if (dh('chat')) { const t = Math.sin(clock * 1.6); c.fillStyle = 'rgba(255,255,255,.0)'; c.strokeStyle = '#d9833a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(hx - 14.6, fy + 50.6); c.quadraticCurveTo(hx - 18 + t, fy + 52.6, hx - 15 + t * 1.5, fy + 54.4); c.stroke(); }
}

// ---------- événements aléatoires montrés dans le décor (objets, personnages, météo) + objets touchables ----------
const EVV = { uid: -1, t0: 0, doneAt: -1, got: 0, gotAt: -9 };
function evPk(x, y, w, h, e, act, i, allow) { pkAdd(x, y, w, h, { kind: 'ev', id: e.uid, act, i: i == null ? -1 : i, allow: allow || '' }); }
function closedX(c, x, y, a) { // marquage « aire fermée » : grande croix jaune posée sur l'hélisurface
  sv(c); c.globalAlpha = a == null ? 0.9 : a; c.translate(x, y + 1); c.scale(1, 0.32); c.strokeStyle = '#f2c230'; c.lineWidth = 8; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(-17, -17); c.lineTo(17, 17); c.moveTo(17, -17); c.lineTo(-17, 17); c.stroke(); rs(c);
}
function cone(c, x, gy, s) { s = s || 1; c.fillStyle = '#e4580b'; poly(c, [x - 2.4 * s, gy, x + 2.4 * s, gy, x + 0.7 * s, gy - 6 * s, x - 0.7 * s, gy - 6 * s]); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(x - 1.3 * s, gy - 3.4 * s, 2.6 * s, 1 * s); c.fillStyle = '#c24a0a'; c.fillRect(x - 3 * s, gy - 0.6, 6 * s, 0.8); }
function car(c, x, gy, col, dir, kind) { // voiture de profil (berline, utilitaire, ambulance, car), ~26 px
  sv(c); c.translate(x, gy); if (dir < 0) c.scale(-1, 1);
  const L = kind === 'coach' ? 46 : kind === 'van' || kind === 'amb' || kind === 'truck' ? 30 : 26, H = kind === 'coach' ? 15 : kind === 'van' || kind === 'amb' ? 11 : kind === 'truck' ? 12 : 7;
  c.fillStyle = 'rgba(8,14,20,.3)'; ell(c, 0, 0.6, L / 2 + 2, 1.6); c.fill();
  if (kind === 'sedan' || !kind) {
    c.fillStyle = col; rr(c, -L / 2, -6.6, L, 4.6, 1.6); c.fill(); poly(c, [-L / 2 + 6, -6.4, -L / 2 + 9.5, -10.4, L / 2 - 9, -10.4, L / 2 - 5, -6.4]); c.fill();
    c.fillStyle = 'rgba(150,190,215,.85)'; poly(c, [-L / 2 + 7.4, -6.6, -L / 2 + 10, -9.6, -0.6, -9.6, -0.6, -6.6]); c.fill(); poly(c, [0.6, -6.6, 0.6, -9.6, L / 2 - 9.4, -9.6, L / 2 - 6.4, -6.6]); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-L / 2 + 1, -6.2, L - 2, 0.6);
  } else if (kind === 'coach') {
    rr(c, -L / 2, -H - 2, L, H, 2.4); c.fillStyle = vgrad(c, -H - 2, -2, ['#ffffff', col]); c.fill();
    c.fillStyle = 'rgba(40,70,95,.85)'; c.fillRect(-L / 2 + 2, -H + 0.4, L - 6, 5); c.fillStyle = col; c.fillRect(-L / 2, -5, L, 2);
    c.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 7; k++) c.fillRect(-L / 2 + 4 + k * 6, -H + 0.4, 0.6, 5);
  } else {
    const cab = kind === 'truck' ? 10 : 0;
    rr(c, -L / 2, -H - 2, L - cab, H, 1.6); c.fillStyle = kind === 'amb' ? '#f6f6f4' : col; c.fill();
    if (cab) { rr(c, L / 2 - cab, -9.6, cab, 7.6, 1.6); c.fillStyle = col; c.fill(); c.fillStyle = 'rgba(150,190,215,.85)'; c.fillRect(L / 2 - cab + 4, -8.6, 5, 3.4); }
    else { c.fillStyle = 'rgba(150,190,215,.85)'; poly(c, [L / 2 - 8, -H - 1, L / 2 - 2.6, -H - 1, L / 2, -6.4, L / 2 - 8, -6.4]); c.fill(); }
    if (kind === 'amb') { c.fillStyle = '#d3262e'; c.fillRect(-L / 2, -6.6, L, 1.6); c.fillRect(-6.4, -H + 1, 2.6, 6.6); c.fillRect(-8.4, -H + 3, 6.6, 2.6); c.fillStyle = '#2f6fd4'; c.fillRect(L / 2 - 9, -H - 3.4, 3, 1.4); }
  }
  c.fillStyle = '#16191c'; for (const wx of kind === 'coach' ? [-L / 2 + 8, L / 2 - 9] : [-L / 2 + 5.4, L / 2 - 5.6]) { circ(c, wx, -1.6, 2.3); c.fill(); }
  c.fillStyle = '#9aa3aa'; for (const wx of kind === 'coach' ? [-L / 2 + 8, L / 2 - 9] : [-L / 2 + 5.4, L / 2 - 5.6]) { circ(c, wx, -1.6, 0.9); c.fill(); }
  c.fillStyle = '#fff1c2'; c.fillRect(L / 2 - 1.2, -5.6, 1.2, 1.2); c.fillStyle = '#c62828'; c.fillRect(-L / 2, -5.6, 1, 1.2);
  rs(c);
}
function placard(c, x, fy, txt, col, clock, k) { // pancarte tenue au-dessus de la tête
  const bob = Math.sin(clock * 3 + k) * 0.8, y = fy - 24 + bob;
  c.fillStyle = '#6b5a45'; c.fillRect(x - 0.4, y + 5, 0.8, 8);
  rr(c, x - 7, y - 1, 14, 6.4, 0.6); c.fillStyle = col || '#f4f2ec'; c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.4; c.stroke();
  c.fillStyle = '#c62828'; c.font = '800 3.6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y + 2.3);
}
function camFlash(c, x, y, clock, k) { const f = (clock * 1.7 + k * 0.37) % 1; if (f < 0.09) { glowAt(c, '#ffffff', x, y, 9, 1 - f / 0.09); } }
function crowdAt(c, x0, x1, fy, n, clock, seed, row2) {
  for (let k = 0; k < n; k++) { const x = lerp(x0, x1, n > 1 ? k / (n - 1) : 0.5), yy = fy + (row2 && k % 2 ? 4 : 0);
    drawFig(c, paxOf((seed + k * 3) % PAX.length), 'idle', (clock / 3.4 + k * 0.23) % 1, 8, x, yy, PH, (k + seed) % 2 ? 1 : -1, 0.94); }
}
function droneAt(c, x, y, clock) {
  sv(c); c.translate(x, y); c.scale(1.7, 1.7); x = 0; y = 0;
    c.strokeStyle = '#2b2f36'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 7, y - 1); c.lineTo(x + 7, y + 1); c.moveTo(x - 7, y + 1); c.lineTo(x + 7, y - 1); c.stroke();
  rr(c, x - 3, y - 1.8, 6, 3.6, 1.2); c.fillStyle = '#e9ecef'; c.fill(); c.fillStyle = '#26303a'; c.fillRect(x - 1, y + 1.8, 2, 1.4);
  for (const [dx, dy] of [[-7, -1], [7, -1], [-7, 1], [7, 1]]) { c.fillStyle = 'rgba(40,45,50,.35)'; ell(c, x + dx, y + dy - 1.2, 3.6, 0.9); c.fill(); }
  const bl = (clock * 4) % 1 < 0.5; c.fillStyle = bl ? '#ff3b30' : '#3f2020'; circ(c, x - 7, y - 0.4, 0.7); c.fill(); c.fillStyle = bl ? '#3f2020' : '#43ff7a'; circ(c, x + 7, y - 0.4, 0.7); c.fill();
  rs(c);
}
function debris(c, k, x, y, clock) {
  sv(c); c.translate(x, y); c.scale(1.5, 1.5); x = 0; y = 0; debris0(c, k, x, y, clock); rs(c);
}
function debris0(c, k, x, y, clock) {
  const fl = Math.sin(clock * 9 + k * 2);
  if (k === 0) { c.fillStyle = 'rgba(245,246,248,.92)'; poly(c, [x - 3, y, x + 3, y - 0.4, x + 2 + fl * 0.6, y - 4.4, x - 1.6, y - 4 + fl * 0.4]); c.fill(); c.strokeStyle = 'rgba(120,130,140,.6)'; c.lineWidth = 0.4; c.stroke(); }
  else if (k === 1) { c.fillStyle = '#b98a55'; poly(c, [x - 3.6, y, x + 3.4, y - 0.6, x + 3, y - 4, x - 3.2, y - 3.4]); c.fill(); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x - 3.4, y - 2, 6.6, 0.5); }
  else if (k === 2) { c.strokeStyle = '#6b4a2b'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x + 4, y - 1.6); c.moveTo(x, y - 0.8); c.lineTo(x + 2, y - 3.6); c.stroke(); c.fillStyle = '#5f8a3e'; circ(c, x + 2.2, y - 3.8, 1.2); c.fill(); }
  else if (k === 3) { sv(c); c.translate(x, y); c.rotate(1.3); cone(c, 0, 2, 0.8); rs(c); }
  else { c.fillStyle = '#2f6fd4'; poly(c, [x - 5, y, x + 4, y + 0.4, x + 5 + fl, y - 3, x - 3, y - 3.6 - fl * 0.5]); c.fill(); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(x - 3, y - 2.6, 6, 0.5); }
}
const FOD_P = [[-22, -5], [-6, -9], [12, -3], [24, -8], [-12, 3]];
function lightStand(c, x, gy, ang, on) {
  c.strokeStyle = '#2b2f36'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x - 3, gy); c.lineTo(x, gy - 14); c.lineTo(x + 3, gy); c.moveTo(x, gy); c.lineTo(x, gy - 14); c.stroke();
  sv(c); c.translate(x, gy - 15); c.rotate(ang); c.fillStyle = '#26303a'; c.fillRect(-3, -2.4, 6, 4.8); c.fillStyle = on ? '#fff6d0' : '#8d979e'; c.fillRect(2.6, -2, 1, 4); rs(c);
  if (on) { sv(c); c.globalCompositeOperation = 'lighter'; drawCone(c, x, gy - 15, -ang - PI / 2 + PI, 36, 16, 0.18); rs(c); }
}
function smoke(c, x, y, clock, n, col, sp) {
  for (let k = 0; k < n; k++) { const u = ((clock * (sp || 0.18) + k / n) % 1), r = 4 + u * 16, a = (1 - u) * 0.6;
    c.fillStyle = hexA(col || '#8a8a8a', a); circ(c, x + Math.sin(k * 3 + clock) * 2 + u * 10, y - u * 46, r); c.fill(); }
}
function bambiHeli(c, x, y, clock, dir) { // hélico bombardier d'eau avec seau ventral (bambi bucket)
  const sp = heliSprite('#d3262e', 1, 0.62, false, true, 't', 'F-HFEU');
  c.strokeStyle = '#1d2024'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x - dir * 1.5, y + 18); c.stroke();
  c.fillStyle = '#e4580b'; poly(c, [x - dir * 1.5 - 3, y + 18, x - dir * 1.5 + 3, y + 18, x - dir * 1.5 + 2.2, y + 23, x - dir * 1.5 - 2.2, y + 23]); c.fill();
  drawHeli(c, sp, x, y, dir, 0.05 * dir, true, clock, 3);
}
function auroraBand(c, x0, x1, y0, y1, clock, a) {
  sv(c); c.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 3; k++) {
    const col = k === 1 ? '150,90,220' : '80,240,160', ph = clock * 0.25 + k * 1.7;
    c.beginPath(); c.moveTo(x0, y1);
    for (let x = x0; x <= x1; x += 12) c.lineTo(x, y0 + (y1 - y0) * (0.35 + 0.25 * Math.sin(x * 0.025 + ph) + k * 0.08));
    c.lineTo(x1, y1); c.closePath(); c.fillStyle = vgrad(c, y0, y1, ['rgba(' + col + ',0)', 'rgba(' + col + ',' + (0.22 * a) + ')', 'rgba(' + col + ',0)']); c.fill();
  }
  rs(c);
}
function whale(c, x, y, clock, k) {
  const u = (clock * 0.16 + k * 0.45) % 1, up = Math.sin(u * PI);
  if (up > 0.05) { c.fillStyle = '#2d3a46'; ell(c, x, y, 9 * up + 2, 2.4 * up); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(x - 8 * up, y + 1, 16 * up, 0.6); }
  if (u > 0.3 && u < 0.5) { const s = (u - 0.3) / 0.2; c.fillStyle = 'rgba(255,255,255,' + (0.8 * (1 - s)) + ')'; for (let q = 0; q < 4; q++) { circ(c, x - 3 + q * 0.8 + s * 2, y - 3 - s * 8 - q, 1 + s * 1.5); c.fill(); } }
  if (u > 0.7 && u < 0.85) { const s = (u - 0.7) / 0.15; c.fillStyle = '#2d3a46'; poly(c, [x + 8, y, x + 12, y - 5 * Math.sin(s * PI), x + 15, y - 4 * Math.sin(s * PI), x + 11, y]); c.fill(); }
}
function heliOnPad(row, W) { const i = row.i, sc = Math.round((0.79 + i * 0.028) * (W < 360 ? 0.9 : 1) * 100) / 100; return { x: row.padX, y: row.padY - 12.5 * sc, s: sc }; }
// scène de l'événement en cours (coordonnées monde) ; appelée après les lignes et le minibus
function evScene(c, G, S, b, Lo, W, now, clock) {
  P2.ev = null; if (typeof G.evState !== 'function') return;
  let e = null; try { e = G.evState(S, now); } catch (_) { e = null; }
  if (!e || e.bk !== b.k) { EVV.uid = -1; return; }
  P2.ev = e;
  if (EVV.uid !== e.uid) { EVV.uid = e.uid; EVV.t0 = clock; EVV.doneAt = -1; EVV.got = e.got; EVV.gotAt = -9; }
  if (e.done && EVV.doneAt < 0) EVV.doneAt = clock;
  if (e.got !== EVV.got) { EVV.got = e.got; EVV.gotAt = clock; }
  const age = clock - EVV.t0, gone = EVV.doneAt >= 0 ? clock - EVV.doneAt : -1, offer = e.st === 'offer';
  const rowOf = i => { const r = Lo.rows[i]; return r && !r.locked ? r : null; };
  const row = rowOf(e.i), row2 = e.j >= 0 ? rowOf(e.j) : null;
  // -50 : scène d'événement hors écran = rien à dessiner (l'état ci-dessus reste suivi)
  if (row && NOTERM && (row.y + RH < lastSY - 30 || row.y > lastSY + lastH + 30)) return;
  // v7.4 sans accueil : les scènes qui se jouaient sur le parvis se jouent dans la bande naturelle (à gauche) de la ligne concernée
  const NR = NOTERM ? (row || rowOf(0)) : null; if (NOTERM && !NR) return;
  const g = NOTERM ? { T: { x: -10, y: NR.y + 40, w: 0, h: 30 }, base: NR.y + 70, tx: -70, dy: NR.y - 10, plY1: NR.y + 96, tp: { roofH: 0, glassY: 0 } } : headGeo(Lo), T = g.T, gy = g.base, ZW = 94 + g.tx;
  const pvA = NOTERM ? 6 : T.x + 36, pvB = NOTERM ? 80 : Lo.term.mgr.cx - Lo.term.mgr.r - 6, pvY = NOTERM ? NR.y + 122 : gy + 26; // parvis libre
  const P = TH[curTh] || TH.sea, id = e.id, sl = (S && S.ev && S.ev.cur) || null; void sl;
  const mech = crewOrStaff('mech', 0, STAFF.mech), pil = crewOrStaff('pilot', 0, STAFF.pilot), agent = crewOrStaff('agent', 0, STAFF.ramp2), chief = crewOrStaff('ops', 0, STAFF.ramp);

  // badge d'impact : petit bouton plaque HTML sur la ligne (index.html), le décor garde la scène
  switch (id) {
    case 'drone': { if (!row) break; let x = row.padX + 44 + Math.sin(clock * 1.3) * 6, y = row.y + 44 + Math.sin(clock * 2.1) * 2;
      if (gone < 0) { c.fillStyle = 'rgba(10,16,22,.25)'; ell(c, x, row.y + 80, 9, 2); c.fill(); }
      if (gone >= 0) { x += gone * 60; y -= gone * 50; if (gone > 1.5) break; } else closedX(c, row.padX, row.padY, 0.75);
      droneAt(c, x, y, clock); if (gone < 0) evPk(x - 16, y - 12, 32, 26, e, 'tap', 0); break; }
    case 'fod': { if (!row) break; closedX(c, row.padX, row.padY, 0.55);
      for (let k = 0; k < 5; k++) { if (e.bits & (1 << k)) continue; const x = row.padX + FOD_P[k][0], y = row.padY + FOD_P[k][1] + 6; debris(c, k, x, y, clock); evPk(x - 9, y - 10, 18, 14, e, 'tap', k); }
      drawFig(c, STAFF.ramp2, 'idle', (clock / 2.8) % 1, 8, row.padX - 40, row.y + 90, PH * 1.15, 1); break; }
    case 'oiseau': { if (!row) break; const h = heliOnPad(row, W);
      for (let k = 0; k < 5; k++) { const a = k * 1.3 + clock * 0.4; c.fillStyle = k % 2 ? '#8d8a84' : '#d9d4ca'; ell(c, h.x + 10 + Math.cos(a) * 4, h.y - 4 + Math.sin(a * 1.4) * 3, 2.8, 1.1); c.fill(); }
      { const u = (age * 0.25) % 1, bx = h.x + 20 + u * 90, by = h.y - 14 - u * 30, f = Math.sin(clock * 12) * 2.4; c.strokeStyle = '#3a3f46'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(bx - 5, by - f); c.quadraticCurveTo(bx - 2, by - 2, bx, by); c.quadraticCurveTo(bx + 2, by - 2, bx + 5, by - f); c.stroke(); }
      for (let k = 0; k < 3; k++) { const u = (clock * 0.3 + k / 3) % 1; c.fillStyle = 'rgba(220,215,205,' + (1 - u) + ')'; ell(c, h.x + 14 + u * 14, h.y - 2 + u * 14 + Math.sin(u * 9) * 2, 1.6, 0.6); c.fill(); }
      drawFig(c, mech, 'idle', (clock / 2.6) % 1, 8, h.x - 30, row.y + 88, PH * 1.15, 1);
      c.strokeStyle = 'rgba(242,194,48,.9)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(h.x - 26, row.y + 76); c.lineTo(h.x - 14, h.y - 10); c.stroke();
      if (!e.done) { evPk(h.x - 34, h.y - 22, 68, 40, e, 'tap', 0); if (row.mx) evPk(row.mx.x, row.mx.y, row.mx.w, row.mx.h, e, 'tap', 0, 'visite' + row.i); } break; }
    case 'aog': case 'limaille': { if (!row) break; const h = heliOnPad(row, W);
      if (id === 'aog' || !offer) { // capot moteur ouvert, chaussette de pale, carton AOG
        c.fillStyle = '#e9ecef'; poly(c, [h.x - 2, h.y - 13, h.x + 8, h.y - 13, h.x + 12, h.y - 22, h.x + 4, h.y - 23]); c.fill(); c.strokeStyle = 'rgba(40,50,60,.5)'; c.lineWidth = 0.5; c.stroke();
        c.fillStyle = '#d3262e'; c.fillRect(h.x + 18, h.y - 14, 2.4, 6); c.fillRect(h.x - 22, h.y - 14, 2.4, 6);
        const bx = row.padX + 22, by = row.y + 90; c.fillStyle = '#c99a5a'; c.fillRect(bx, by - 6, 9, 6); c.fillStyle = '#d3262e'; c.fillRect(bx + 1, by - 4.6, 7, 3); c.fillStyle = '#ffffff'; c.font = '800 2.6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(id === 'aog' ? 'AOG' : 'BTP', bx + 4.5, by - 3.1);
      }
      const bl = (clock * 2.4) % 1 < 0.55; if (id === 'limaille' && bl) glowAt(c, '#ff9f1c', h.x + 13, h.y - 5, 6, 0.9);
      drawFig(c, mech, 'idle', (clock / 2.2) % 1, 8, row.padX - 34, row.y + 88, PH * 1.15, 1);
      if (id === 'aog') { c.fillStyle = '#1d2024'; c.fillRect(row.padX - 30.6, row.y + 74.4, 1.4, 2.6); } // téléphone
      else { c.fillStyle = '#c9ced3'; circ(c, row.padX - 30, row.y + 77, 1); c.fill(); }
      if (id === 'limaille' && offer) evPk(row.padX - 44, row.y + 66, 24, 26, e, 'ok', 0); break; }
    case 'greffon': { if (!row) break; const x = row.padX - 40, y = row.y + 90;
      car(c, 18, row.y + 126, '#f6f6f4', 1, 'amb'); const fl = (clock * 3) % 1 < 0.5; glowAt(c, '#2f6fd4', 18 + 9, row.y + 126 - 14, 6, fl ? 0.9 : 0.2);
      if (offer || age < 4) { c.fillStyle = 'rgba(10,16,22,.25)'; ell(c, x + 10, y + 0.6, 6, 1.4); c.fill(); rr(c, x + 5, y - 7, 10, 7, 1.2); c.fillStyle = lgrad(c, 0, y - 7, 0, y, '#ff8a2b', '#d9480f'); c.fill();
        c.fillStyle = '#ffffff'; c.fillRect(x + 9.2, y - 6, 1.6, 5); c.fillRect(x + 7.5, y - 4.3, 5, 1.6); c.fillStyle = '#2b2f36'; c.fillRect(x + 7, y - 8.2, 6, 1.2); }
      drawFig(c, NURSE, 'idle', (clock / 3) % 1, 8, x, y, PH * 1.15, 1);
      if (offer) evPk(x - 10, y - 22, 30, 26, e, 'ok', 0); break; }
    case 'tournage': { if (!row) break; const x = row.padX + 46, y = row.y + 72, on = !offer;
      // grue de caméra : pied, bras incliné, caméra au bout ; réalisatrice et clap
      c.strokeStyle = '#2b2f36'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 8); c.stroke();
      const a = -0.5 + Math.sin(clock * 0.6) * 0.15; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 6, y - 8 - Math.sin(a) * 6); c.lineTo(x - 22, y - 8 + Math.sin(a) * 22); c.stroke();
      c.fillStyle = '#1d2024'; c.fillRect(x - 26, y - 10 + Math.sin(a) * 22, 6, 4); c.fillRect(x + 5, y - 9 - Math.sin(a) * 6, 4, 4);
      lightStand(c, row.padX - 44, row.y + 74, -0.4, on); lightStand(c, x + 14, row.y + 70, 0.5, on);
      drawFig(c, crewFig('lucia', 'ops'), 'idle', (clock / 3.3) % 1, 8, x + 4, row.y + 90, PH * 1.15, -1);
      if (((clock * 0.5) % 1) < 0.12) { c.fillStyle = '#1d2024'; c.fillRect(x - 6, row.y + 76, 6, 4); c.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) c.fillRect(x - 5.6 + k * 2, row.y + 75, 1, 1); }
      if (offer) evPk(x - 30, y - 22, 44, 34, e, 'ok', 0); break; }
    case 'photo': { if (!row) break; const x = row.padX - 38, y = row.y + 88; drawFig(c, paxOf(2), 'idle', (clock / 3) % 1, 8, x, y, PH * 1.15, 1);
      c.fillStyle = '#1d2024'; c.fillRect(x + 2, y - 11.6, 6, 1.8); c.fillRect(x + 1, y - 12.4, 2.4, 3); camFlash(c, x + 8, y - 11, clock, 1);
      if (!offer) { const h = heliOnPad(row, W); c.fillStyle = 'rgba(20,26,32,.85)'; c.fillRect(h.x - 3, h.y - 7, 6, 6); } break; }
    case 'renfort': { if (!row) break; const u = clamp(age / 4, 0, 1), x = lerp(8, row.padX - 30, sstep(u)), y = row.y + 90;
      drawFig(c, crewOrStaff('pilot', 1, STAFF.pilotw), u < 1 ? 'walk' : 'idle', u < 1 ? (clock * 1.3) % 1 : (clock / 3) % 1, u < 1 ? 10 : 8, x, y, PH * 1.15, 1);
      c.fillStyle = '#f4f5f6'; circ(c, x + 3.6, y - 8.6, 2.2); c.fill(); c.fillStyle = '#1f3a5f'; c.fillRect(x + 2.2, y - 9.4, 3, 1); break; }
    case 'stagiaire': { if (!row) break; const y = row.y + 90;
      const team = [crewOrStaff('ops', 0, STAFF.ramp), crewOrStaff('mech', 0, STAFF.mech), crewOrStaff('agent', 0, STAFF.ramp2), STAFF.marsh2];
      for (let k = 0; k < 4; k++) { const x = row.padX - 46 + k * 7; drawFig(c, team[k], 'idle', (clock / 2.4 + k * 0.2) % 1, 8, x, y + (k % 2), PH * 1.15, 1, 0.92);
        if (((clock * 3 + k * 0.3) % 1) < 0.35) { c.strokeStyle = 'rgba(255,236,170,.9)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x + 2, y - 12); c.lineTo(x + 4, y - 14); c.moveTo(x - 2, y - 12); c.lineTo(x - 4, y - 14); c.stroke(); } }
      const h = heliOnPad(row, W); c.fillStyle = '#f2c230'; c.fillRect(h.x - 22, h.y - 2, 4, 3); break; }
    case 'charter': case 'horspiste': case 'expedition': { if (!row) break; const y = row.y + 90;
      const grp = id === 'charter' ? [paxOf(6), paxOf(11), paxOf(1)] : id === 'expedition' ? [crewFig('nadia', 'mech'), crewFig('freya', 'winch')] : [paxOf(8)];
      grp.forEach((p, k) => drawFig(c, p, 'idle', (clock / 3.2 + k * 0.3) % 1, 8, row.padX - 46 + k * 8, y + (k % 2), PH * 1.15, 1));
      if (id === 'charter') { for (let k = 0; k < 3; k++) { c.fillStyle = '#7a2531'; rr(c, row.padX - 26 + k * 4.4, y - 5, 3.6, 5, 0.6); c.fill(); } }
      else if (id === 'expedition') { c.fillStyle = '#c0c6cc'; c.fillRect(row.padX - 30, y - 18, 1.6, 18); c.fillStyle = '#f2c230'; c.fillRect(row.padX - 26, y - 5, 8, 5); c.fillStyle = '#26303a'; c.fillRect(row.padX - 26, y - 3, 8, 0.6); }
      else { c.strokeStyle = '#d3262e'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(row.padX - 42, y); c.lineTo(row.padX - 40, y - 18); c.moveTo(row.padX - 40.4, y); c.lineTo(row.padX - 38.4, y - 18); c.stroke(); }
      if (id === 'charter' && offer) evPk(row.padX - 54, y - 22, 34, 26, e, 'ok', 0); break; }
    case 'houle': { if (!row) break; const x = row.destX, y = row.y + LY;
      for (let k = 0; k < 4; k++) { const ph = clock * 1.6 + k; c.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.3 * Math.sin(ph)) + ')'; ell(c, x - 30 + k * 18, y + 10 + Math.sin(ph) * 2, 7, 1.6); c.fill(); }
      smoke(c, x + 14, y + 10, clock, 3, '#ffffff', 0.5);
      const ox = x - 18, oy = y - 1; drawFig(c, STAFF.marsh2, 'marsh', (clock * 0.8) % 1, 8, ox, oy, PH, 1);
      c.fillStyle = '#f2c230'; circ(c, ox - 6, oy - 12 + Math.sin(clock * 3) * 1.4, 1.8); c.fill(); circ(c, ox + 6, oy - 12 - Math.sin(clock * 3) * 1.4, 1.8); c.fill();
      if (offer) evPk(ox - 14, oy - 22, 28, 26, e, 'ok', 0); break; }
    case 'surres': { if (!row) break; const y = row.y + 88;
      for (let k = 0; k < 3; k++) { const x = 8 + k * 9; drawFig(c, paxOf((k * 4 + 1) % PAX.length), 'idle', 0, 8, x, y + (k % 2) * 2, PH * 1.15, 1, 0.92);
        if (((clock * 1.2 + k * 0.33) % 1) < 0.4) { c.strokeStyle = 'rgba(60,60,70,.7)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x + 3, y - 18); c.lineTo(x + 5, y - 20); c.moveTo(x + 4.6, y - 17.4); c.lineTo(x + 6.6, y - 18.6); c.stroke(); } }
      drawFig(c, agent, 'idle', (clock / 2) % 1, 8, row.padX - 40, y + 2, PH * 1.15, -1); c.fillStyle = '#1d2024'; c.fillRect(row.padX - 41.6, y - 13.4, 1.2, 2.6); break; }
    case 'audit': { if (!row) break; const y = row.y + 90; const u = e.done ? 1 : clamp(age / 3, 0, 1);
      for (let k = 0; k < 2; k++) { const x = row.padX - 48 + k * 9 + (1 - sstep(u)) * -30; drawFig(c, INSP[k], u < 1 ? 'walk' : 'idle', u < 1 ? (clock * 1.3) % 1 : (clock / 3.6 + k * 0.4) % 1, u < 1 ? 10 : 8, x, y + k, PH * 1.15, 1);
        c.fillStyle = '#6b4f35'; c.fillRect(x + 2.2, y - 10.4, 3, 4); c.fillStyle = '#f4f2ec'; c.fillRect(x + 2.6, y - 10, 2.2, 3); }
      car(c, 19, row.y + 126, '#f4f5f6', 1, 'sedan');
      if (!e.done) { evPk(row.padX - 58, y - 22, 30, 26, e, 'mx', row.i); if (row.mx) evPk(row.mx.x, row.mx.y, row.mx.w, row.mx.h, e, 'mx', row.i, 'visite' + row.i); } break; }
    case 'mariage': { if (!row) break; const x = row.destX - 22, y = row.y + LY + 1;
      c.fillStyle = 'rgba(235,244,252,.92)'; ell(c, x + 4, y + 1, 16, 3.2); c.fill();
      drawFig(c, paxOf(3), 'idle', (clock / 3) % 1, 8, x + 8, y, PH, -1); drawFig(c, paxOf(0), 'rest', 0.2, 8, x, y + 1.5, PH * 0.82, 1);
      c.fillStyle = '#d1495b'; circ(c, x + 6, y - 8, 1.2); c.fill(); c.fillStyle = '#ffd36a'; circ(c, x + 3, y - 6, 0.6); c.fill();
      if (!offer) { const t = (clock * 0.8) % 1; c.fillStyle = 'rgba(209,73,91,' + (1 - t) + ')'; const hx = x + 4, hy = y - 16 - t * 8; circ(c, hx - 1, hy, 1.2); c.fill(); circ(c, hx + 1, hy, 1.2); c.fill(); poly(c, [hx - 2.2, hy + 0.4, hx + 2.2, hy + 0.4, hx, hy + 2.8]); c.fill(); }
      if (offer) evPk(x - 10, y - 22, 28, 26, e, 'ok', 0); break; }
    case 'poudreuse': { for (let r = 0; r < Lo.rows.length; r++) { const rw = rowOf(r); if (!rw) continue; for (let k = 0; k < 6; k++) { const ph = (clock * 1.7 + k * 1.3 + r) % 3; if (ph < 0.4) glowAt(c, '#ffffff', (k * 67 + r * 41) % (W - 20) + 10, rw.y + 20 + (k * 13) % 44, 4, 1 - ph / 0.4); } }
      if (row) { for (let k = 0; k < 3; k++) { const x = 8 + k * 10, y = row.y + 89 + (k % 2) * 2; drawFig(c, paxOf(k === 1 ? 3 : 2), 'idle', (clock / 3 + k * 0.3) % 1, 8, x, y, PH * 1.15, 1, 0.92);
        c.strokeStyle = ['#d1495b', '#2f6fd4', '#f2c230'][k]; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 4, y); c.lineTo(x + 6, y - 19); c.moveTo(x + 5.4, y); c.lineTo(x + 7.4, y - 19); c.stroke(); } } break; }
    case 'baleines': { if (!row) break; for (let k = 0; k < 3; k++) whale(c, W * (0.42 + k * 0.13), row.y + 58 + (k % 2) * 5, clock, k); break; }
    case 'dunes': { if (!row) break; sv(c); c.fillStyle = 'rgba(255,170,80,.14)'; c.fillRect(0, row.y, W, GY - 4); rs(c);
      for (let k = 0; k < 4; k++) { const x = (W * 0.3 + clock * 3 + k * 9) % (W * 0.5) + W * 0.3, y = row.y + 56; c.fillStyle = '#5a3a22'; ell(c, x, y - 3, 3, 1.6); c.fill(); c.fillRect(x + 2, y - 6, 1, 3); circ(c, x + 3, y - 6, 0.9); c.fill(); c.fillRect(x - 2, y - 2, 0.6, 2.4); c.fillRect(x + 1.6, y - 2, 0.6, 2.4); } break; }
    case 'aurores': { if (NOTERM) auroraBand(c, 0, W, 0, Lo.head - 30, clock, 1); else auroraBand(c, 0, W, Math.max(0, g.T.y - 40), gy - 20, clock, 1); for (let r = 0; r < Lo.rows.length; r++) { const rw = rowOf(r); if (rw) auroraBand(c, 0, W, rw.y, rw.y + 50, clock + r, r === e.i ? 1 : 0.5); } break; }
    case 'ciel': { const L = e.lines || [e.i]; for (const i of L) { const rw = rowOf(i); if (!rw) continue; sv(c); c.fillStyle = 'rgba(30,90,200,.12)'; c.fillRect(0, rw.y, W, GY - 6); rs(c); for (let k = 0; k < 2; k++) softCloud(c, (W * (0.3 + k * 0.4) + clock * 4) % W, rw.y + 16 + k * 10, 0.5, 0.7); } break; }
    case 'feu': { const rs2 = [row, row2]; for (let q = 0; q < 2; q++) { const rw = rs2[q]; if (!rw) continue; const x = W * (0.5 + q * 0.12), y = rw.y + 60;
        glowAt(c, '#ff7a28', x, y, 16, 0.8); c.fillStyle = 'rgba(255,150,50,.8)'; for (let k = 0; k < 4; k++) { const f = Math.sin(clock * 9 + k * 2) * 1.5; poly(c, [x - 9 + k * 5, y + 2, x - 6 + k * 5, y - 6 - f, x - 4 + k * 5, y + 2]); c.fill(); } smoke(c, x, y - 4, clock + q, 8, '#6f6a66', 0.12);
        if (!offer) { const u = (clock * 0.12 + q * 0.5) % 1, dir = u < 0.5 ? 1 : -1, hx = u < 0.5 ? lerp(rw.padX + 20, x, u * 2) : lerp(x, rw.padX + 20, (u - 0.5) * 2); bambiHeli(c, hx, rw.y + 22 + Math.sin(u * TAU) * 4, clock, dir);
          if (Math.abs(hx - x) < 8) { c.fillStyle = 'rgba(180,220,255,.6)'; for (let k = 0; k < 5; k++) c.fillRect(hx - 3 + k * 1.4, rw.y + 46 + k % 2 * 3, 0.8, 6); } }
        if (offer && q === 0) evPk(x - 18, y - 50, 36, 54, e, 'ok', 0); } break; }
    case 'everest': { const rw = rowOf(9) || row; if (!rw) break; sv(c); c.fillStyle = 'rgba(16,30,80,.22)'; c.fillRect(0, rw.y, W, GY - 6); rs(c);
      const x = rw.destX, y = rw.y + LY - 6, FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a'];
      for (let k = 0; k < 8; k++) { c.fillStyle = FL[k % 5]; c.fillRect(x - 26 + k * 6, y - 8 + Math.abs(k - 3.5) * 1.2 + Math.sin(clock * 3 + k) * 0.6, 3, 3.4); }
      if (!offer) { const sp = heliSprite('#d1495b', 2, 0.7, false, true, 'r', 'F-HEVR'); const u = clamp(age / 20, 0, 1); drawHeli(c, sp, lerp(rw.padX + 60, x - 4, u), lerp(rw.y + 20, y - 8, u), 1, 0, true, clock, 9); } break; }
    case 'paquebot': { if (!row) break; const sea = P.kind === 'coast' || P.kind === 'ocean';
      if (sea) { const x = W * 0.58, y = row.y + 66; c.fillStyle = '#f4f5f6'; poly(c, [x - 34, y - 6, x + 30, y - 6, x + 26, y + 2, x - 30, y + 2]); c.fill(); c.fillStyle = '#1f3a5f'; c.fillRect(x - 32, y - 2, 60, 3);
        c.fillStyle = '#f4f5f6'; c.fillRect(x - 24, y - 12, 44, 6); c.fillRect(x - 14, y - 17, 26, 5); c.fillStyle = 'rgba(40,70,95,.7)'; for (let k = 0; k < 10; k++) c.fillRect(x - 22 + k * 4.2, y - 10, 2.2, 1.6); c.fillStyle = '#d3262e'; c.fillRect(x + 4, y - 22, 5, 5); }
      else if (!NOBUS) car(c, 20, row.y + 127, '#2a6f9a', 1, 'coach');
      if (NOTERM) { crowdAt(c, 8, 78, row.y + 120, 4, clock, 3, true); break; }
      if (NOBUS) { const N = nbX(rowGeo(row.i)); if (N.ok) crowdAt(c, N.wk0 + 3, N.wk1 - 3, row.y + 104, 4, clock, 3, true);
        const g = headGeo(Lo), T = g.T; if (!e.done) evPk(T.x + 34, T.y + g.tp.glassY, T.w - 40, T.h - g.tp.glassY - 4, e, 'tap', 0); break; }
      crowdAt(c, 6, 34, row.y + 89, 5, clock, 3, true);
      if (BUSV.x != null && BUSV.gy != null && !e.done) evPk(BUSV.x - 18, BUSV.gy - 48, 46, 54, e, 'tap', 0); break; }
    case 'creve': case 'sable': { if (BUSV.x == null || BUSV.gy == null) break; const x = BUSV.x, y = BUSV.gy;
      if (id === 'creve') { const f = e.need ? e.got / e.need : 0; cone(c, x - 22, y + 2); c.fillStyle = '#1d2024'; circ(c, x + 22, y - 2, 3.4); c.fill(); c.fillStyle = '#8d979f'; circ(c, x + 22, y - 2, 1.5); c.fill();
        c.fillStyle = '#e4580b'; c.fillRect(x + 12, y - 2 - f * 2, 4, 3 + f * 2); drawFig(c, crewOrStaff('mech', 1, STAFF.fuel), 'idle', (clock / 1.6) % 1, 8, x + 30, y + 3, PH * 1.15, -1);
        if (clock - EVV.gotAt < 0.3) glowAt(c, '#ffd36a', x + 14, y - 3, 7, 1 - (clock - EVV.gotAt) / 0.3);
        if (!e.done) evPk(x - 20, y - 50, 58, 56, e, 'tap', 0); }
      else { busMx(c, x, y, true, clock); smoke(c, x, y - 12, clock, 5, '#d9b77a', 0.35); c.fillStyle = '#8a6a48'; c.fillRect(x + 18, y - 2, 6, 3); }
      break; }
    case 'salon': { const n = Math.max(2, Math.floor((pvB - pvA) / 14)); for (let k = 0; k < 2; k++) { const x = k ? pvB - 4 : pvA + 2; c.fillStyle = '#2b2f36'; c.fillRect(x - 3, pvY - 1, 6, 1.4); rr(c, x - 2.6, pvY - 19, 5.2, 18, 0.6); c.fillStyle = k ? '#2f8f9d' : '#1f3a5f'; c.fill(); c.fillStyle = '#f2c230'; c.fillRect(x - 2, pvY - 16, 4, 1.4); c.fillStyle = '#ffffff'; c.fillRect(x - 1.6, pvY - 12, 3.2, 0.6); c.fillRect(x - 1.6, pvY - 10.6, 2.4, 0.6); }
      crowdAt(c, pvA + 10, pvB - 10, pvY, Math.min(5, n), clock, 5, true);
      if (NOTERM) break;
      for (let k = 0; k < 5; k++) { c.fillStyle = k < e.got ? '#ffd36a' : 'rgba(40,40,40,.4)'; circ(c, T.x + T.w * 0.5 - 8 + k * 4, T.y + T.h - 8, 1.1); c.fill(); }
      if (!e.done) { evPk(T.x + 34, T.y + g.tp.glassY, T.w - 40, T.h - g.tp.glassY - 4, e, 'tap', 0); evPk(pvA - 4, pvY - 24, pvB - pvA + 8, 26, e, 'tap', 0); } break; }
    case 'gala': case 'cannes': case 'cortege': case 'presse': case 'hsup': case 'aide': case 'fidele': case 'assur': case 'tapis': {
      if (!NOTERM && (id === 'gala' || id === 'cannes' || id === 'cortege')) { // tapis rouge de la porte au bas du parvis
        c.fillStyle = '#a3202a'; poly(c, [T.x + 12, gy, T.x + 28, gy, T.x + 32, g.plY1 - 4, T.x + 6, g.plY1 - 4]); c.fill(); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(T.x + 14, gy + 2, 2, g.plY1 - gy - 8);
        for (const sx of [T.x + 3, T.x + 35]) for (let k = 0; k < 3; k++) { const yy = gy + 8 + k * 14; c.fillStyle = '#c9a24a'; c.fillRect(sx - 0.6, yy - 6, 1.2, 6); } }
      if (id === 'gala') { crowdAt(c, pvA + 6, pvB - 4, pvY, 6, clock, 1, true);
        const FL = ['#1f3a5f', '#f4f2ec', '#c8a45a']; for (let k = 0; k < (NOTERM ? 0 : 14); k++) { const x = T.x + 4 + k * (T.w - 8) / 13; c.fillStyle = FL[k % 3]; poly(c, [x - 3, T.y + g.tp.roofH, x + 3, T.y + g.tp.roofH, x, T.y + g.tp.roofH + 5]); c.fill(); }
        sv(c); c.globalCompositeOperation = 'lighter'; for (let k = 0; k < 2; k++) drawCone(c, 20 + k * 40, gy + 4, PI + Math.sin(clock * 0.7 + k * 2) * 0.5, 160, 22, 0.12); rs(c); }
      else if (id === 'cannes') { for (let k = 0; k < 3; k++) { const x = pvA + 6 + k * 14; drawFig(c, paxOf(k ? 0 : 12), 'idle', (clock / 3 + k * 0.3) % 1, 8, x, pvY, PH * 1.15, -1); c.fillStyle = '#1d2024'; c.fillRect(x - 4, pvY - 12, 3, 2); camFlash(c, x - 4, pvY - 11, clock, k); } drawFig(c, paxOf(6), 'idle', (clock / 3) % 1, 8, T.x + 20, gy + 18, PH * 1.15, 1); }
      else if (id === 'cortege') { car(c, 18, gy + 50, '#16191d', 1, 'sedan'); car(c, NOTERM ? 50 : 18, NOTERM ? gy + 50 : gy + 74, '#16191d', 1, 'sedan'); const bl = (clock * 4) % 1 < 0.5; glowAt(c, '#2f6fd4', 8, gy + 40, 5, bl ? 0.9 : 0.15); glowAt(c, '#2f6fd4', 28, gy + 64, 5, bl ? 0.15 : 0.9);
        drawFig(c, paxOf(6), 'idle', (clock / 3) % 1, 8, T.x + 20, gy + 20, PH * 1.15, 1); drawFig(c, paxOf(0), 'idle', (clock / 3.4) % 1, 8, T.x + 30, gy + 22, PH * 1.15, -1);
        if (row) closedX(c, row.padX, row.padY, 0.8);
        if (offer) evPk(2, gy + 30, 36, 50, e, 'ok', 0); }
      else if (id === 'presse') { car(c, 20, gy + 52, '#eef1f3', 1, 'van'); c.strokeStyle = '#8d979e'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(20, gy + 39); c.lineTo(20, gy + 33); c.stroke(); c.fillStyle = '#e9ecef'; ell(c, 20, gy + 32, 5, 2.4); c.fill();
        const x = pvA + 12; c.strokeStyle = '#1d2024'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - 3, pvY); c.lineTo(x, pvY - 10); c.lineTo(x + 3, pvY); c.stroke(); c.fillStyle = '#1d2024'; c.fillRect(x - 3, pvY - 13, 7, 4);
        drawFig(c, paxOf(1), 'idle', (clock / 2.6) % 1, 8, x + 14, pvY, PH * 1.15, -1); c.fillStyle = '#d3262e'; c.fillRect(x + 10.6, pvY - 12, 1.2, 2.2); }
      else if (id === 'hsup') { const x = pvA + 4; c.fillStyle = '#5b6168'; c.fillRect(x, pvY - 26, 1.4, 26); sv(c); c.globalCompositeOperation = 'lighter'; drawCone(c, x + 1, pvY - 26, 0.5, 40, 22, 0.22); rs(c); c.fillStyle = '#fff6d0'; c.fillRect(x - 2, pvY - 28, 6, 3);
        const team = [crewOrStaff('mech', 0), STAFF.ramp, crewOrStaff('pilot', 0), STAFF.ramp2]; team.forEach((p, k) => { drawFig(c, p, 'idle', (clock / 3 + k * 0.25) % 1, 8, x + 12 + k * 9, pvY + (k % 2) * 2, PH * 1.15, k % 2 ? -1 : 1, 0.94); c.fillStyle = '#f4f2ec'; c.fillRect(x + 14 + k * 9, pvY - 9.6, 1.6, 2); });
        const cx = T.x + T.w - 12, cy = T.y + g.tp.roofH + 7; if (!NOTERM) { c.fillStyle = '#f4f2ec'; circ(c, cx, cy, 4); c.fill(); c.strokeStyle = '#26303a'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx - 2.6, cy - 1.4); c.moveTo(cx, cy); c.lineTo(cx, cy - 3.2); c.stroke(); } }
      else if (id === 'aide') { const x = T.x + 40; c.fillStyle = '#6b4f35'; c.fillRect(x - 0.6, pvY - 16, 1.2, 16); c.fillStyle = '#f4f2ec'; c.fillRect(x - 8, pvY - 22, 16, 8); c.fillStyle = '#2f8f9d'; c.fillRect(x - 8, pvY - 22, 16, 2);
        c.fillStyle = '#26303a'; c.font = '800 3.4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ON RECRUTE', x, pvY - 17); crowdAt(c, x + 12, Math.min(pvB, x + 44), pvY, 3, clock, 7, true); }
      else if (id === 'fidele' || id === 'assur') { const x = T.x + 40; drawFig(c, id === 'fidele' ? PAX[0] : PAX[1], 'idle', (clock / 3) % 1, 8, x, pvY - 4, PH * 1.15, -1); drawFig(c, agent, 'idle', (clock / 3.4) % 1, 8, x - 10, pvY - 6, PH * 1.15, 1);
        c.fillStyle = id === 'fidele' ? '#c99a5a' : '#26303a'; c.fillRect(x - 5, pvY - 13, 3.4, 2.6); if (id === 'fidele' && offer) evPk(x - 18, pvY - 28, 30, 28, e, 'ok', 0); }
      else if (id === 'tapis') { const x = T.x + 38, y = pvY - 4; c.fillStyle = '#3a4248'; rr(c, x, y - 4, 40, 4, 2); c.fill(); c.fillStyle = '#6b757d'; c.fillRect(x + 2, y - 4.6, 36, 0.8);
        const LC = LUGC; for (let k = 0; k < 6; k++) { c.fillStyle = LC[k % LC.length]; rr(c, x + 3 + (k % 4) * 9, y - 9 - (k >= 4 ? 5 : 0), 7, 5, 1); c.fill(); }
        const f = (clock * 1.5) % 1; glowAt(c, '#ff9f1c', x + 42, y - 10, 7, 0.4 + 0.6 * Math.abs(Math.sin(f * PI))); c.fillStyle = '#ff9f1c'; circ(c, x + 42, y - 10, 1.6); c.fill(); }
      break; }
    case 'greve': case 'radio': case 'balisage': {
      const tx = g.tx, bx = tx + 128, by = gy + 2;
      if (id === 'greve') { for (let k = 0; k < 3; k++) { const x = tx + 100 + k * 11; drawFig(c, k === 1 ? STAFF.ramp2 : STAFF.ramp, 'idle', (clock / 2.4 + k * 0.3) % 1, 8, x, gy + 18 + (k % 2) * 2, PH * 1.15, k % 2 ? -1 : 1, 0.92); placard(c, x, gy + 18 + (k % 2) * 2, 'GRÈVE', '#f4f2ec', clock, k); }
        if (row) closedX(c, row.padX, row.padY, 0.8); if (row2) closedX(c, row2.padX, row2.padY, 0.8); }
      else if (id === 'radio') { const ax = tx + (stg('tour') ? 132 : 118.5), ay = g.dy + (stg('tour') ? 66 : 96);
        if ((clock * 6) % 1 < 0.5) { c.strokeStyle = 'rgba(255,214,90,.9)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(ax - 4, ay - 2); c.lineTo(ax - 2, ay - 4); c.lineTo(ax, ay - 2); c.lineTo(ax + 2, ay - 4); c.lineTo(ax + 4, ay - 2); c.stroke(); }
        for (const rw of [row, row2]) { if (!rw) continue; const m = rw.mgr; if ((clock * 4) % 1 < 0.6) { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(m.cx - 14, m.cy - 22); c.lineTo(m.cx - 11, m.cy - 25); c.lineTo(m.cx - 8, m.cy - 22); c.lineTo(m.cx - 5, m.cy - 25); c.stroke(); } } }
      else { // tableau électrique ouvert au pied de la tour, étincelles ; feux d'aire qui clignotent
        c.fillStyle = 'rgba(10,16,22,.22)'; ell(c, bx + 5, by + 0.5, 7, 1.4); c.fill(); c.fillStyle = '#8d979e'; c.fillRect(bx, by - 14, 10, 14); c.fillStyle = '#3a4248'; c.fillRect(bx + 1, by - 13, 8, 12);
        c.fillStyle = '#b9c1c6'; poly(c, [bx + 10, by - 14, bx + 15, by - 12, bx + 15, by - 1, bx + 10, by]); c.fill();
        for (let k = 0; k < 3; k++) { const up = k < e.got; c.fillStyle = up ? '#43ff7a' : '#ff3b30'; c.fillRect(bx + 2 + k * 2.4, by - (up ? 11 : 8), 1.4, 3); }
        if ((clock * 7) % 1 < 0.3 && !e.done) { glowAt(c, '#ffe27a', bx + 5, by - 6, 6, 0.9); }
        drawFig(c, crewOrStaff('mech', 0, STAFF.mech), 'idle', (clock / 2) % 1, 8, bx - 6, by + 4, PH * 1.15, 1);
        if (!e.done) evPk(bx - 8, by - 22, 30, 28, e, 'tap', 0); }
      break; }
    case 'kero': case 'jeta1': { const x = 4, by = gy + 26;
      if (id === 'kero') { c.fillStyle = '#d3262e'; rr(c, x + 6, by - 24, 16, 7, 1); c.fill(); c.fillStyle = '#ffffff'; c.font = '800 4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('+25 %', x + 14, by - 20.4); c.strokeStyle = '#d3262e'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(x + 14, by - 17); c.lineTo(x + 14, by - 14); c.stroke(); }
      else { const tx2 = Math.max(4, ZW - 26), ty2 = gy - 2; c.fillStyle = lgrad(c, tx2, 0, tx2 + 18, 0, '#e9ecef', '#a7b0b7'); rr(c, tx2, ty2 - 12, 18, 12, 5); c.fill(); c.fillStyle = '#26303a'; c.fillRect(tx2 + 6, ty2 - 9, 6, 5); c.fillStyle = (clock * 2) % 1 < 0.5 ? '#ff3b30' : '#6a1a1a'; c.fillRect(tx2 + 7, ty2 - 5.6, 4, 1.4);
        const fx = (W * 0.2 + Math.sin(clock * 0.2) * 4); glowAt(c, '#ff9f1c', fx, gy - 14, 4, (clock * 2) % 1 < 0.5 ? 0.9 : 0.2); }
      drawFig(c, STAFF.fuel, 'idle', (clock / 3) % 1, 8, x + 48, by + 2, PH * 1.15, -1); break; }
    case 'chaleur': { const hot = b.k === 0 || b.k === 2;
      if (hot) { sv(c); c.globalAlpha = 0.16; c.strokeStyle = '#ffffff'; c.lineWidth = 0.8; for (let k = 0; k < 6; k++) { const yy = gy + 6 + k * 12; c.beginPath(); for (let x = 0; x <= W; x += 8) c.lineTo(x, yy + Math.sin(x * 0.12 + clock * 5 + k) * 1.2); c.stroke(); } rs(c); }
      else { car(c, 20, gy + 54, '#e4580b', 1, 'truck'); c.strokeStyle = '#5b6168'; c.lineWidth = 1; c.beginPath(); c.moveTo(14, gy + 42); c.lineTo(36, gy + 30); c.stroke(); for (let k = 0; k < 6; k++) { const u = (clock * 0.8 + k / 6) % 1; c.fillStyle = 'rgba(255,200,120,' + (0.6 * (1 - u)) + ')'; circ(c, 37 + u * 12, gy + 30 + u * 6, 1 + u * 2); c.fill(); } }
      for (let r = 0; r < Lo.rows.length; r++) { const rw = rowOf(r); if (!rw) continue; c.fillStyle = hot ? 'rgba(255,200,120,.10)' : 'rgba(210,235,255,.28)'; ell(c, rw.padX, rw.padY + 1, 30, 9.5); c.fill(); }
      break; }
    case 'ventarr': { for (let r = 0; r < Lo.rows.length; r++) { const rw = rowOf(r); if (!rw) continue; c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.7; c.beginPath();
        for (let k = 0; k < 4; k++) { const x = ((clock * 120 + k * 97 + r * 31) % (W + 60)) - 30, y = rw.y + 14 + k * 11; c.moveTo(x, y); c.lineTo(x + 18, y); } c.stroke(); } break; }
    case 'ponct': { if (NOTERM) break; const x = T.x + T.w - 12, y = T.y + g.tp.roofH + 7; c.fillStyle = '#f4f2ec'; circ(c, x, y, 4.4); c.fill(); c.strokeStyle = '#26303a'; c.lineWidth = 0.6; c.stroke(); const a = clock * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * 3.4, y - Math.cos(a) * 3.4); c.stroke();
      const f = e.need ? e.got / e.need : 0; c.fillStyle = '#26303a'; c.fillRect(x - 26, y - 3, 18, 6); c.fillStyle = '#43ff7a'; for (let k = 0; k < 5; k++) if (k / 5 < f + 0.001) c.fillRect(x - 25 + k * 3.4, y - 2, 2.6, 4); break; }
    case 'pieces': case 'collec': case 'rachat': { const by = gy + 52;
      if (id === 'pieces') { car(c, 20, by, '#eef1f3', 1, 'truck'); for (let k = 0; k < 3; k++) { c.fillStyle = '#b98a55'; c.fillRect(2 + k * 7, by + 14 - (k === 1 ? 5 : 0), 6, 5); } }
      else if (id === 'collec') { const sp = heliSprite('#2a6f4a', 2, 0.7, false, false, 'l', 'F-HVTG'); drawHeli(c, sp, 22, by + 4, 1, 0, false, clock, 4); drawFig(c, PAX[9], 'idle', (clock / 3.4) % 1, 8, 6, by + 10, PH * 1.15, 1); }
      else { const x = 4, y = by + 4; c.fillStyle = '#6b757d'; c.fillRect(x, y - 14, 32, 14); c.fillStyle = '#f2c230'; c.fillRect(x + 6, y - 22, 20, 7); c.fillStyle = '#26303a'; c.font = '800 3.4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('À VENDRE', x + 16, y - 18.4); c.fillStyle = '#8d979e'; ell(c, x + 16, y - 4, 12, 4); c.fill(); }
      break; }
  }
}
const NURSE = { id: 'nurse', f: 1, sk: SKN[2], hr: HCOL.dbr, hs: 'bun', top: 'coverall', tc: '#4fa3b8', bot: '#4fa3b8', shoe: '#f2f2f2', hold: 0 };
const INSP = [{ id: 'insp1', f: 1, sk: SKN[0], hr: HCOL.bln, hs: 'bob', gl: 'spec', top: 'blazer', tc: '#2a2f38', sh: '#ffffff', vest: 'y', refl: 1, bs: 'tr', bot: '#2a2f38', shoe: '#141416', hold: 0 },
  { id: 'insp2', sk: SKN[4], hr: HCOL.blk, hs: 'buzz', top: 'blazer', tc: '#3a4250', sh: '#ffffff', vest: 'y', refl: 1, bs: 'tr', bot: '#2a2f38', shoe: '#141416', hold: 'brief', bagc: '#2d2d33' }];
// identité de la base (bulletin du jour) montrée dans l'en-tête : voiles, drapeau d'avalanche, thermomètre, houle, vent, altimètre
function idScene(c, G, b, Lo, W, clock) {
  const o = P2.idn; if (!o) return;
  const g = headGeo(Lo), gy = g.base, tx = g.tx, px = tx + 86; // mât d'identité, entre l'aile et la tour
  const sea = curTh === 'sea' || curTh === 'north';
  if (b.k === 0) { const n = o.v === 'ete' || o.v === 'gp' || o.v === 'cannes' ? 6 : o.v === 'mi' ? 3 : 1;
    for (let k = 0; k < n; k++) { const x = ((k * 61 + clock * (2 + k % 3)) % (W + 20)) - 10, y = g.dy + 176 + (k % 3) * 4; if (x > g.T.x - 8 && x < g.T.x + g.T.w + 4) continue; c.fillStyle = '#ffffff'; poly(c, [x, y, x + 3.4, y, x + 1.2, y - 6]); c.fill(); c.fillStyle = '#5b6770'; c.fillRect(x - 0.6, y, 4.6, 1); }
    if (o.v === 'gp') { for (const fx of [px - 6, px]) { c.fillStyle = '#26303a'; c.fillRect(fx, gy - 22, 0.8, 22); for (let q = 0; q < 6; q++) { c.fillStyle = (q + (q >> 1)) % 2 ? '#ffffff' : '#111'; c.fillRect(fx + 1 + (q % 3) * 2, gy - 22 + (q >> 1) * 2, 2, 2); } } }
    return; }
  if (b.k === 1) { const r = clamp(+o.v || 1, 1, 5), wave = Math.sin(clock * 3) * 0.6;
    c.fillStyle = '#6b757d'; c.fillRect(px, gy - 30, 1, 30);
    for (let q = 0; q < 12; q++) { const cx2 = q % 4, cy2 = q >> 2; const yel = r <= 2 ? 1 : r >= 5 ? 0 : (cx2 + cy2) % 2; c.fillStyle = yel ? '#f2c230' : '#141414'; c.fillRect(px + 1 + cx2 * 2.6, gy - 30 + cy2 * 2.4 + wave * cx2 * 0.3, 2.6, 2.4); }
    const s = String(r), bx = px - 5, by = gy - 9; const ok = lbFit(bx, by, 9, 8, 'avalanche', 1); if (ok) { rr(c, bx, by, 9, 8, 1); c.fillStyle = '#f4f2ec'; c.fill(); c.fillStyle = r >= 4 ? '#d3262e' : '#26303a'; c.font = '800 6px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, bx + 4.5, by + 4.3); }
    return; }
  if (b.k === 2) { const ex = o.extra || {}, t = ex.temp != null ? ex.temp : o.v;
    if (ex.gold) { sv(c); c.globalCompositeOperation = 'soft-light'; c.fillStyle = 'rgba(255,170,60,.35)'; c.fillRect(0, 0, W, Lo.head); rs(c); }
    else if (t >= 45) { sv(c); c.globalAlpha = 0.18; c.strokeStyle = '#ffffff'; c.lineWidth = 0.7; for (let k = 0; k < 3; k++) { c.beginPath(); for (let x = 0; x <= W; x += 6) c.lineTo(x, gy - 4 - k * 3 + Math.sin(x * 0.2 + clock * 6 + k) * 0.8); c.stroke(); } rs(c); }
    const str = Math.round(+t || 0) + '°', bx = px - 9, by = gy - 26; c.fillStyle = '#5b6168'; c.fillRect(px - 0.5, gy - 18, 1, 18);
    const ok = lbFit(bx, by, 18, 9, 'thermometre', 1); if (ok) { rr(c, bx, by, 18, 9, 1.5); c.fillStyle = '#121418'; c.fill(); c.fillStyle = t >= 45 ? '#ff7a5c' : '#ffd36a'; c.font = '700 6.4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, bx + 9, by + 4.8); }
    return; }
  if (b.k === 3) { const s = clamp((o.extra && o.extra.sea) || +o.v || 1, 1, 7);
    if (sea) for (let k = 0; k < s * 2; k++) { const x = ((k * 47 + clock * 6) % (W + 20)) - 10, y = g.dy + 166 + (k * 7) % 22; if (x > g.T.x - 8 && x < g.T.x + g.T.w + 4) continue; const a = 0.35 + 0.35 * Math.sin(clock * 2 + k); c.fillStyle = 'rgba(255,255,255,' + a + ')'; ell(c, x, y, 3 + s * 0.6, 0.6 + s * 0.08); c.fill(); }
    return; }
  if (b.k === 4) { const w = clamp((o.extra && o.extra.wind) || 1, 0.5, 1.5); c.fillStyle = '#6b757d'; c.fillRect(px, gy - 30, 1, 30);
    const L = 6 + w * 8, dir = w >= 1 ? 1 : -1; for (let q = 0; q < 4; q++) { c.fillStyle = q % 2 ? '#3a7bd5' : '#f4f2ec'; const x0 = px + 1 + dir * q * L / 4; poly(c, [x0, gy - 30 + Math.sin(clock * 8 + q) * 0.6, x0 + dir * L / 4, gy - 30 + Math.sin(clock * 8 + q + 1) * 0.6, x0 + dir * L / 4, gy - 25.4, x0, gy - 25]); c.fill(); }
    const ex = o.extra || {}; if (ex.need) { const str = (ex.depots | 0) + '/' + ex.need, bx = px - 8, by = gy - 9; const ok = lbFit(bx, by, 16, 8, 'depots', 1); if (ok) { rr(c, bx, by, 16, 8, 1); c.fillStyle = '#f4f2ec'; c.fill(); c.fillStyle = '#26303a'; c.font = '700 5.4px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, bx + 8, by + 4.3); } }
    return; }
  if (b.k === 5) { const ceil = (o.extra && o.extra.ceil) || +o.v || 6000, x = px - 1, y = gy - 16; c.fillStyle = '#5b6168'; c.fillRect(x - 0.5, y + 6, 1, 10);
    c.fillStyle = '#1b1f24'; circ(c, x, y, 6.4); c.fill(); c.strokeStyle = '#c9ced3'; c.lineWidth = 0.8; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 0.4; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; c.beginPath(); c.moveTo(x + Math.sin(a) * 4.6, y - Math.cos(a) * 4.6); c.lineTo(x + Math.sin(a) * 5.8, y - Math.cos(a) * 5.8); c.stroke(); }
    const a = clamp(ceil / 10000, 0, 1) * TAU; c.strokeStyle = '#ffd36a'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * 4.4, y - Math.cos(a) * 4.4); c.stroke();
    if (o.extra && o.extra.everest) { c.fillStyle = '#d9a52b'; circ(c, x + 5, y - 5, 1.4); c.fill(); }
  }
}
// lumières de nuit des décorations (guirlandes, lanternes, lampadaires) : halos additifs, peu coûteux
/* ===================== v7 saisons réelles : date réelle et hémisphère de la base (Patagonie inversée) =====================
   HTR.season(bk) lit window.HTG.season(S, bk, date) s'il existe, sinon une version locale. Le décor en cache en dépend
   (neige, feuillage d'automne, floraison, herbe sèche, cuits une fois dans les calques) ; fêtes : décorations discrètes. */
const SZ_IDS = ['hiver', 'printemps', 'ete', 'automne'], SZ_LBL = { hiver: 'Hiver', printemps: 'Printemps', ete: 'Été', automne: 'Automne' };
const SZN = { cell: 14, on: 0, id: '', key: '', snow: 0, fall: 0, red: 0, dry: 0, bloom: 0, lush: 0, fl: [[255, 255, 255]], fete: null, bk: -1 };
let lastS = null, SZ_OVR = null;
function seasonLocal(bk, date) {
  const d = date instanceof Date && !isNaN(date) ? date : new Date(), m = d.getMonth(), day = d.getDate(), south = bk === 4;
  let k = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0][m]; if (south) k = (k + 2) % 4;
  let fete = null;
  if (m === 11 && day <= 26) fete = 'noel';
  else if ((m === 11 && day >= 27) || (m === 0 && day <= 6)) fete = 'nouvel-an';
  else if (south ? (m === 0 || m === 1) : (m === 6 || m === 7)) fete = 'ete';
  return { id: SZ_IDS[k], fete, hemisphere: south ? 'sud' : 'nord' };
}
function seasonNorm(r, bk) {
  let id = '', fete;
  if (typeof r === 'string') id = r; else if (r && typeof r === 'object') { id = String(r.id || r.season || r.saison || r.name || ''); fete = r.fete !== undefined ? r.fete : r.holiday; }
  id = id.toLowerCase().normalize ? id.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : id.toLowerCase();
  const map = { hiver: 'hiver', winter: 'hiver', printemps: 'printemps', spring: 'printemps', ete: 'ete', summer: 'ete', automne: 'automne', autumn: 'automne', fall: 'automne' };
  return { id: map[id] || null, fete };
}
function season(bk, date) {
  const G = window.HTG; bk = bk == null ? (lastS && lastS.cur) || 0 : +bk || 0;
  const loc = seasonLocal(bk, date); let id = loc.id, fete = loc.fete, src = 'local';
  if (SZ_OVR) { id = SZ_OVR.id || id; if (SZ_OVR.fete !== undefined) fete = SZ_OVR.fete; src = 'force'; }
  else if (G && typeof G.season === 'function') { try { const n = seasonNorm(G.season(lastS, bk, date || new Date()), bk); if (n.id) { id = n.id; src = 'moteur'; } if (n.fete !== undefined) fete = n.fete || null; } catch (_) { /* repli local */ } }
  const th = THK[bk] || 'sea', w = id === 'hiver';
  const snow = w ? ({ mount: 0.95, peak: 0.85, south: 0.75, north: 0.35 }[th] || 0) : 0;
  return { id, label: SZ_LBL[id] || id, bk, hemisphere: loc.hemisphere, fete: fete || null, source: src,
    snow, fall: id === 'automne' ? ({ mount: 0.9, south: 0.95, north: 0.7, sea: 0.45, peak: 0.6 }[th] || 0) : 0,
    bloom: id === 'printemps' ? ({ sea: 1, mount: 1, south: 0.7, peak: 0.9, north: 0.6, city: 0.5 }[th] || 0) : (id === 'hiver' && th === 'sea') ? 0.5 : 0,
    dry: id === 'ete' ? ({ sea: 0.35, south: 0.3, city: 0.25 }[th] || 0) : 0 };
}
// paramètres cuits dans les calques (punch) ; renvoie la clé de cache
function seasonApply(bk) {
  const z = season(bk), th = THK[bk] || 'sea';
  SZN.cell = 6 * DPR + 2; SZN.on = z.snow || z.fall || z.bloom || z.dry ? 1 : 0; SZN.id = z.id; SZN.fete = z.fete; SZN.bk = bk;
  SZN.snow = z.snow; SZN.fall = z.fall; SZN.red = th === 'south' ? 1 : th === 'mount' ? 0.4 : 0.6; SZN.dry = z.dry; SZN.bloom = z.bloom; SZN.lush = z.id === 'printemps' || (z.id === 'ete' && !z.dry) ? 1 : 0;
  SZN.fl = th === 'sea' && z.id === 'hiver' ? [[246, 214, 60], [255, 228, 92]] /* mimosa */ : th === 'peak' ? [[214, 52, 74], [240, 120, 150], [255, 255, 255]] /* rhododendrons */ : [[255, 255, 255], [247, 190, 214], [255, 226, 110], [200, 160, 232]];
  return SZN.key = z.id + (z.fete || '');
}
let szAt = -1e12; function nowSz(now) { if (now - szAt < 60000) return false; szAt = now; return true; } // relu une fois par minute
// décorations de fête (en-tête, autour de l'accueil) : discrètes, jamais sur une commande ni sur un texte
let festO = null;
function festDeco(c, Lo, W, clock) { // calque en cache (par pas de lumière) + scintillement global ; feux d'artifice seuls dessinés par image
  const f = SZN.fete; if (!f) return;
  const g = headGeo(Lo), T = g.T, key = f + '|' + W + '|' + T.x + '|' + T.y + '|' + T.w + '|' + T.h + '|' + NQ + '|' + DPR;
  if (!festO || festO.key !== key) { const x0 = T.x - 40, y0 = T.y - 12, o = mk(T.w + 56, T.h + 26); o.c.translate(-x0, -y0); festDraw(o.c, Lo, W, 0, g); o.key = key; o.x0 = x0; o.y0 = y0; festO = o; }
  c.globalAlpha = NK > 0.05 && !REDUCED ? 0.9 + 0.1 * Math.sin(clock * 2.3) : 1; c.drawImage(festO.cv, festO.x0, festO.y0, festO.w, festO.h); c.globalAlpha = 1;
  if (f === 'nouvel-an' && NK > 0.4 && !REDUCED) { const a = NK; // feux d'artifice lointains au-dessus du panorama
    for (let k = 0; k < 2; k++) { const per = 5.5 + k * 1.7, ph = ((clock + k * 2.9) % per) / per; if (ph > 0.42) continue;
      const u = ph / 0.42, cx = W * (0.12 + 0.2 * k + 0.05 * Math.sin(Math.floor((clock + k * 2.9) / per) * 3.1)), cy = 92 + g.dy - k * 8, r = 6 + 12 * Math.sqrt(u), al = (1 - u) * a, cl = k ? '#ffd27a' : '#ff9ad0';
      sv(c); c.globalCompositeOperation = 'lighter'; for (let s = 0; s < 12; s++) { const t = s / 12 * TAU; glowAt(c, cl, cx + Math.cos(t) * r, cy + Math.sin(t) * r + u * u * 4, 1.8, al); } glowAt(c, cl, cx, cy, r * 0.9, al * 0.18); rs(c); } }
}
function festDraw(c, Lo, W, clock, g) {
  const f = SZN.fete, T = g.T, a = NK, y0 = T.y + 1.5;
  if (f === 'noel' || f === 'nouvel-an') {
    // guirlande d'ampoules chaudes le long de l'acrotère (festons)
    const n = Math.max(6, Math.floor(T.w / 22)), cols = f === 'noel' ? ['#ffd27a', '#ff6a5a', '#ffd27a', '#8fe3a8'] : ['#ffe39a', '#fff4d8'];
    c.strokeStyle = 'rgba(40,36,34,.6)'; c.lineWidth = 0.5; c.beginPath();
    for (let k = 0; k < n; k++) { const xa = T.x - 3 + k * (T.w + 6) / n, xb = xa + (T.w + 6) / n; c.moveTo(xa, y0); c.quadraticCurveTo((xa + xb) / 2, y0 + 4, xb, y0); } c.stroke();
    for (let k = 0; k < n; k++) for (let j = 1; j < 4; j++) { const xa = T.x - 3 + k * (T.w + 6) / n, xb = xa + (T.w + 6) / n, u = j / 4, x = lerp(xa, xb, u), y = y0 + 4 * 2 * u * (1 - u) * 1; const cl = cols[(k * 3 + j) % cols.length], tw = 0.75 + 0.25 * Math.sin(clock * 2.2 + k * 1.7 + j * 2.3);
      c.fillStyle = cl; circ(c, x, y + 0.6, 0.75); c.fill(); if (a > 0.05) { sv(c); c.globalCompositeOperation = 'lighter'; glowAt(c, cl, x, y + 0.6, 4.2, a * tw * 0.8); rs(c); } }
    if (f === 'noel' && T.x > 46) { // petit sapin illuminé près de l'entrée
      const x = T.x - 26, gy = T.y + T.h + 1;
      c.fillStyle = 'rgba(20,16,30,.25)'; ell(c, x + 3, gy, 8, 1.6); c.fill(); c.fillStyle = '#7a4a2a'; c.fillRect(x - 1, gy - 4, 2, 4); c.fillStyle = '#9a5a3e'; rr(c, x - 3.5, gy - 3, 7, 3.4, 1); c.fill();
      for (let k = 0; k < 3; k++) { const w = 8 - k * 2, yb = gy - 3 - k * 5; poly(c, [x - w, yb, x + w, yb, x, yb - 8]); c.fillStyle = k % 2 ? '#2f6a48' : '#24563b'; c.fill(); poly(c, [x - w, yb, x, yb, x, yb - 8]); c.fillStyle = 'rgba(160,220,170,.18)'; c.fill(); }
      c.fillStyle = HONEY; star(c, x, gy - 21, 2, 0.9, 0); c.fill();
      for (let k = 0; k < 9; k++) { const t = k / 9, bx = x + Math.sin(k * 2.4) * (7 - t * 6) * 0.8, by = gy - 4 - t * 15; const cl = ['#ffd27a', '#ff6a5a', '#9fe0ff'][k % 3]; c.fillStyle = cl; circ(c, bx, by, 0.7); c.fill(); if (a > 0.05) { sv(c); c.globalCompositeOperation = 'lighter'; glowAt(c, cl, bx, by, 3.4, a * (0.6 + 0.4 * Math.sin(clock * 3 + k))); rs(c); } }
      if (a > 0.05) { sv(c); c.globalCompositeOperation = 'lighter'; glowAt(c, '#ffe08a', x, gy - 21, 8, a * 0.8); rs(c); }
    }
  } else if (f === 'ete') { // fanions (couleurs douces) entre la tour et l'accueil
    const n = Math.max(6, Math.floor(T.w / 14)), cols = [CORAL, HONEY, '#3fb7b0', IVORY, SAGE];
    c.strokeStyle = 'rgba(40,36,34,.55)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(T.x - 4, y0); c.quadraticCurveTo(T.x + T.w / 2, y0 + 6, T.x + T.w + 4, y0); c.stroke();
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, x = lerp(T.x - 4, T.x + T.w + 4, u), y = y0 + 6 * 2 * u * (1 - u) * 2 * 0.5 * 2, sw = Math.sin(clock * 3 + k) * 0.4; poly(c, [x - 2.2, y, x + 2.2, y, x + sw, y + 4.4]); c.fillStyle = cols[k % cols.length]; c.fill(); }
  }
}
function decoNight(c, Lo, W, clock) {
  if (NK < 0.25) return; const g = headGeo(Lo), T = g.T, a = clamp((NK - 0.25) / 0.5, 0, 1);
  sv(c); c.globalCompositeOperation = 'lighter';
  if (dh('guirlandes')) { const tA = stg('tour') ? [g.tx + 142, 90 + g.dy] : [g.tx + 136, 112 + g.dy], tB = [T.x - 4, T.y + 8];
    for (let k = 1; k < 9; k++) { const u = k / 9, m = 1 - u, mx = (tA[0] + tB[0]) / 2, my = Math.max(tA[1], tB[1]) + 14; glowAt(c, '#ffcc66', m * m * tA[0] + 2 * m * u * mx + u * u * tB[0], m * m * tA[1] + 2 * m * u * my + u * u * tB[1] + 1, 5, 0.6 * a * (0.85 + 0.15 * Math.sin(clock * 3 + k))); } }
  if (dh('lanternes')) { const cy0 = T.y + g.tp.doorY - 7; for (const lx of [T.x - 12, T.x + 2, T.x + 26]) glowAt(c, '#ffb347', lx, cy0 + 9, 7, 0.7 * a); }
  if (dh('bancs') && (P2.parkUsed || 0) > 0) glowAt(c, '#ffe0a0', 25, g.base + 50 - 19, 8, 0.6 * a);
  rs(c);
}

/* ===================== v7 mode photo : HTR.snapshot(opts) =====================
   Rend une base entière (ou la vue courante) hors écran, haute définition, sans toucher à l'état de l'écran de jeu :
   caches, minibus, météo, secours et grille de collision sont mis de côté puis restaurés.
   opts : { bk, hour (0..24, heure locale), filter: 'naturel'|'chaud'|'argentique'|'noir-blanc', hideUI (défaut true),
            frame: 'aucun'|'polaroid'|'carnet', caption, view: 'base'|'courante', width, scale, blob }
   Renvoie un canvas ; avec opts.blob : une Promise<Blob> (PNG). null si le jeu n'a encore rien dessiné. */
let SNAP = 0, UIOFF = 0, lastO = null;
function keepState() {
  const ta = o => { const r = {}; for (const k in o) { const v = o[k]; r[k] = v && v.slice && typeof v !== 'string' ? v.slice() : v; } return r; };
  return { cacheKey, rowCache, rowAnim, headCache, cloudSpr, spr, lockCache, vigO, ambO, fk: footCache.key, fo: footCache.o,
    btn: new Map(btnCache), pill: new Map(pillCache), lv: new Map(lvSpr), lastClock, nowClock, lastLo, lastSY, lastW, lastH, DPR,
    BUSV: ta(BUSV), BOARD: ta(BOARD), SARV: ta(SARV), WX: ta(WX), EVV: ta(EVV), LCYC: LCYC.slice(), LRT: LRT.slice(), LLAND: LLAND.slice(), LRR: LRR.slice(),
    rowPad: rowPad.slice(), sh: shakeA, fl: flashA, lt: Object.assign({}, LT), GQ, NK, NQ, lqN, sar: [SARV.top, SARV.bot] };
}
function restoreState(K) {
  cacheKey = K.cacheKey; rowCache = K.rowCache; rowAnim = K.rowAnim; headCache = K.headCache; cloudSpr = K.cloudSpr; spr = K.spr; lockCache = K.lockCache; vigO = K.vigO; ambO = K.ambO;
  footCache.key = K.fk; footCache.o = K.fo;
  btnCache.clear(); K.btn.forEach((v, k) => btnCache.set(k, v)); pillCache.clear(); K.pill.forEach((v, k) => pillCache.set(k, v)); lvSpr.clear(); K.lv.forEach((v, k) => lvSpr.set(k, v));
  lastClock = K.lastClock; nowClock = K.nowClock; lastLo = K.lastLo; lastSY = K.lastSY; lastW = K.lastW; lastH = K.lastH; DPR = K.DPR;
  const put = (o, r) => { for (const k in r) { if (o[k] && o[k].set && r[k] && r[k].length !== undefined && typeof r[k] !== 'string') o[k].set(r[k]); else o[k] = r[k]; } };
  put(BUSV, K.BUSV); put(BOARD, K.BOARD); put(SARV, K.SARV); put(WX, K.WX); put(EVV, K.EVV);
  LCYC.set(K.LCYC); LRT.set(K.LRT); LLAND.set(K.LLAND); LRR.set(K.LRR); rowPad.length = 0; for (const p of K.rowPad) rowPad.push(p);
  shakeA = K.sh; flashA = K.fl; Object.assign(LT, K.lt); GQ = K.GQ; NK = K.NK; NQ = K.NQ; lqN = 0; SZN.bk = -1;
}
function photoFilter(cv, f) {
  if (!f || f === 'naturel') return;
  const c = cv.getContext('2d'), w = cv.width, h = cv.height; c.setTransform(1, 0, 0, 1, 0, 0);
  if (f === 'chaud') {
    c.globalCompositeOperation = 'soft-light'; c.fillStyle = 'rgba(255,170,96,.42)'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'screen'; c.fillStyle = rg(c, w * 0.15, h * 0.1, Math.hypot(w, h) * 0.7, ['rgba(255,196,120,.22)', 'rgba(255,196,120,0)']); c.fillRect(0, 0, w, h);
  } else if (f === 'argentique') {
    c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,.28)'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#f4e4c8'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(46,38,52,.3)'; c.fillRect(0, 0, w, h); // noirs délavés
    c.globalCompositeOperation = 'soft-light'; c.fillStyle = 'rgba(80,140,120,.16)'; c.fillRect(0, 0, w, h);
  } else if (f === 'noir-blanc') {
    c.globalCompositeOperation = 'saturation'; c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'soft-light'; c.fillStyle = 'rgba(128,128,128,.5)'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'overlay'; c.fillStyle = 'rgba(120,120,120,.22)'; c.fillRect(0, 0, w, h);
  }
  if (f === 'argentique' || f === 'noir-blanc') { // grain et vignettage
    c.globalCompositeOperation = 'overlay'; c.globalAlpha = f === 'argentique' ? 0.2 : 0.16; c.fillStyle = c.createPattern(noiseTex(), 'repeat'); c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    c.globalCompositeOperation = 'multiply'; c.fillStyle = rg(c, w / 2, h / 2, Math.hypot(w, h) * 0.55, ['rgba(255,255,255,1)', 'rgba(255,255,255,1)', 'rgba(150,140,130,1)']); c.fillRect(0, 0, w, h);
  }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
}
const SERIF = 'ui-serif, "New York", Georgia, "Times New Roman", serif';
function watermark(c, x, y, s, col, align) {
  c.font = 'italic 600 ' + (11 * s).toFixed(1) + 'px ' + SERIF; spc(c, (0.6 * s).toFixed(1) + 'px'); c.textAlign = align || 'right'; c.textBaseline = 'alphabetic';
  c.fillStyle = col; c.fillText('Heli Tycoon', x, y); spc(c, '0px');
  const w = c.measureText('Heli Tycoon').width, x0 = align === 'left' ? x : x - w, dx = x0 - 6 * s, dy = y - 3.6 * s; // petit losange miel
  c.fillStyle = HONEY; poly(c, [dx, dy - 2.2 * s, dx + 2.2 * s, dy, dx, dy + 2.2 * s, dx - 2.2 * s, dy]); c.fill();
}
function fitText(c, str, wt, f0, fmin, maxW, fam) { let f = f0; c.font = wt + ' ' + f + 'px ' + fam; while (f > fmin && c.measureText(str).width > maxW) { f -= 0.5; c.font = wt + ' ' + f + 'px ' + fam; }
  if (c.measureText(str).width > maxW) { while (str.length > 1 && c.measureText(str + '…').width > maxW) str = str.slice(0, -1); str += '…'; } return str; }
function snapshot(opts) {
  opts = opts || {};
  const G = window.HTG, S = opts.S || lastS; if (!G || !S || !S.bases || typeof G.layout !== 'function') return null;
  let bk = opts.bk == null ? S.cur : Math.floor(+opts.bk); if (!S.bases[bk] || (S.bases[bk].open === 0 && bk !== S.cur)) bk = S.cur;
  const b = S.bases[bk], W = Math.round(clamp(+opts.width || lastW || 390, 280, 600)), Lo = G.layout(W, b), whole = opts.view !== 'courante' && opts.view !== 'current';
  let H, sy = 0;
  if (whole) { // jusqu'à la dernière ligne ouverte (les chantiers ne sont pas photographiés sans interface)
    const full = (Lo.rows.length ? Lo.rows[Lo.rows.length - 1].y + RH : Lo.head) + 90; let yEnd = Lo.head, all = 1;
    for (const r of Lo.rows) { if (r.locked) { all = 0; break; } yEnd = r.y + RH; }
    H = opts.hideUI === false || all ? full : yEnd; }
  else { H = lastH || 760; sy = bk === S.cur ? lastSY : 0; }
  H = Math.round(H); let sc = clamp(+opts.scale || Math.max(2, Math.min(3, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 2))), 1, 3); sc = Math.min(sc, 14000 / H);
  const img = document.createElement('canvas'); img.width = Math.round(W * sc); img.height = Math.round(H * sc);
  const ctx = img.getContext('2d'); ctx.setTransform(sc, 0, 0, sc, 0, 0);
  const K = keepState(), dep0 = depth;
  SNAP = 1; UIOFF = opts.hideUI === false ? 0 : 1; spr = new Map(); rowCache = []; rowAnim = []; headCache = null; cloudSpr = null; lockCache = null; vigO = null; ambO = null; cacheKey = ''; footCache.key = ''; footCache.o = null;
  if (opts.hour != null && isFinite(+opts.hour)) LT.ovr = ((+opts.hour % 24) + 24) % 24;
  try {
    const lo = lastO || {};
    drawInner(ctx, { W, H, scrollY: sy, b, G, S, L: Lo, clock: nowClock || performance.now() / 1000, events: null, buyMode: lo.buyMode, gold: null });
  } catch (e) { errOnce('HTR.snapshot', e); try { while (depth > dep0) { ctx.restore(); depth--; } } catch (_) { /* rien */ } }
  finally { SNAP = 0; UIOFF = 0; LT.ovr = null; restoreState(K); depth = dep0; }
  photoFilter(img, opts.filter);
  // cadre
  const fr = opts.frame || 'aucun', cap = opts.caption ? String(opts.caption).slice(0, 80) : '';
  let out = img;
  if (fr === 'plaque') { // tranche E : cadre plaque aéro sobre — métal riveté, liseré compagnie, blason + légende
    const iw = img.width, ih = img.height, u = iw / 390, m = Math.round(14 * u), bot = Math.round(62 * u);
    out = document.createElement('canvas'); out.width = iw + 2 * m; out.height = ih + m + bot; const c = out.getContext('2d');
    c.fillStyle = vgrad(c, 0, out.height, ['#3d424b', '#2b2f36', '#22252b']); c.fillRect(0, 0, out.width, out.height);
    c.strokeStyle = '#131519'; c.lineWidth = Math.max(2, 2 * u); c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, out.width - c.lineWidth, out.height - c.lineWidth);
    c.drawImage(img, m, m);
    c.strokeStyle = 'rgba(19,21,25,.85)'; c.lineWidth = Math.max(1.5, 1.6 * u); c.strokeRect(m, m, iw, ih);
    const br = brandOf();
    c.fillStyle = br ? br.c1 : '#e85d04'; c.fillRect(m, m + ih + Math.round(6 * u), iw, Math.max(2, Math.round(3 * u)));
    const riv = (x, y) => { c.beginPath(); c.arc(x, y, 3.2 * u, 0, TAU); c.fillStyle = '#565d66'; c.fill(); c.strokeStyle = '#131519'; c.lineWidth = u; c.stroke();
      c.beginPath(); c.arc(x - u, y - u, 1.1 * u, 0, TAU); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(); };
    riv(9 * u, 9 * u); riv(out.width - 9 * u, 9 * u); riv(9 * u, out.height - 9 * u); riv(out.width - 9 * u, out.height - 9 * u);
    let tx = m + 4 * u; const cy = m + ih + bot * 0.6;
    if (br) { brandLogo(c, br.logo, tx + 13 * u, cy, 13 * u, br.c1, br.c2); tx += 36 * u; }
    if (cap) { const t = fitText(c, cap.toUpperCase(), '800', 16.5 * u, 10 * u, out.width - tx - m - 76 * u, FONT);
      c.fillStyle = '#ece5d3'; c.textAlign = 'left'; c.textBaseline = 'middle'; spc(c, (1.1 * u).toFixed(1) + 'px'); c.fillText(t, tx, cy); spc(c, '0px'); }
    c.font = '700 ' + (10 * u).toFixed(1) + 'px ' + FONT; c.fillStyle = '#a79f8d'; c.textAlign = 'right'; c.textBaseline = 'middle';
    c.fillText('HELI TYCOON', out.width - m - 2 * u, cy);
  } else if (fr === 'polaroid' || fr === 'carnet') {
    const iw = img.width, ih = img.height, u = iw / 390, m = Math.round((fr === 'polaroid' ? 16 : 34) * u), bot = Math.round((fr === 'polaroid' ? 74 : 86) * u);
    out = document.createElement('canvas'); out.width = iw + 2 * m; out.height = ih + m + bot; const c = out.getContext('2d');
    if (fr === 'polaroid') {
      c.fillStyle = '#fbf8f2'; c.fillRect(0, 0, out.width, out.height);
      c.globalAlpha = 0.06; c.fillStyle = c.createPattern(noiseTex(), 'repeat'); c.fillRect(0, 0, out.width, out.height); c.globalAlpha = 1;
      c.drawImage(img, m, m); c.strokeStyle = 'rgba(29,36,51,.18)'; c.lineWidth = u; c.strokeRect(m + 0.5 * u, m + 0.5 * u, iw - u, ih - u);
      c.fillStyle = 'rgba(29,36,51,.08)'; c.fillRect(m, m, iw, 2 * u);
      if (cap) { const t = fitText(c, cap, 'italic 500', 22 * u, 12 * u, iw - 20 * u, SERIF); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, m + 4 * u, ih + m + bot * 0.42); }
      watermark(c, out.width - m - 2 * u, out.height - 14 * u, u * 0.95, 'rgba(29,36,51,.55)', 'right');
    } else {
      c.fillStyle = vgrad(c, 0, out.height, ['#f3ead8', '#ebdfc8']); c.fillRect(0, 0, out.width, out.height);
      c.strokeStyle = 'rgba(80,110,150,.16)'; c.lineWidth = u; for (let y = 18 * u; y < out.height; y += 18 * u) { c.beginPath(); c.moveTo(0, y); c.lineTo(out.width, y); c.stroke(); }
      c.strokeStyle = 'rgba(238,123,91,.4)'; c.beginPath(); c.moveTo(m * 0.55, 0); c.lineTo(m * 0.55, out.height); c.stroke(); // marge du carnet
      c.save(); c.translate(out.width / 2, m + ih / 2); c.rotate(-0.012);
      c.shadowColor = 'rgba(40,30,20,.28)'; c.shadowBlur = 10 * u; c.shadowOffsetY = 3 * u; c.fillStyle = '#ffffff'; c.fillRect(-iw / 2 - 6 * u, -ih / 2 - 6 * u, iw + 12 * u, ih + 12 * u); c.shadowColor = 'rgba(0,0,0,0)';
      c.drawImage(img, -iw / 2, -ih / 2);
      for (const [tx, ty, a] of [[-iw / 2 + 8 * u, -ih / 2 - 4 * u, -0.6], [iw / 2 - 8 * u, -ih / 2 - 4 * u, 0.6]]) { c.save(); c.translate(tx, ty); c.rotate(a); c.fillStyle = 'rgba(233,185,73,.72)'; c.fillRect(-20 * u, -6 * u, 40 * u, 12 * u); c.fillStyle = 'rgba(255,255,255,.25)'; for (let k = -16; k < 20; k += 6) c.fillRect(k * u, -6 * u, 2 * u, 12 * u); c.restore(); } // ruban adhésif
      c.restore();
      if (cap) { const t = fitText(c, cap, 'italic 500', 21 * u, 12 * u, iw - 10 * u, SERIF); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, out.width / 2, ih + m + bot * 0.42); }
      watermark(c, out.width - m, out.height - 16 * u, u * 0.95, 'rgba(29,36,51,.5)', 'right');
    }
  } else { const c = out.getContext('2d'), u = out.width / 390; c.setTransform(1, 0, 0, 1, 0, 0); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 4 * u; watermark(c, out.width - 12 * u, out.height - 12 * u, u, 'rgba(246,239,227,.88)', 'right'); c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0;
    if (cap) { const t = fitText(c, cap, 'italic 500', 15 * u, 10 * u, out.width * 0.6, SERIF); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 4 * u; c.fillStyle = 'rgba(246,239,227,.95)'; c.fillText(t, 12 * u, out.height - 12 * u); c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)'; } }
  if (opts.blob) return new Promise(res => { try { out.toBlob(bl => res(bl), 'image/png'); } catch (_) { res(null); } });
  return out;
}
// tranche E : ambiance de la météo réelle de la base (Open-Meteo via HTG.wxLiveGet, relu 1 fois / 2 s).
// Particules coupées en mode batterie (QLT.part) et si l'utilisateur préfère moins d'animations.
let WXL = { t: -99, bk: -1, cond: '', wind: 0 };
function wxLiveFx(c, G, S, b, W, H, sy, clock) {
  if (!QLT.part || REDUCED) return;
  if (WXL.bk !== b.k || clock - WXL.t > 2 || clock < WXL.t) {
    WXL.t = clock; WXL.bk = b.k; WXL.cond = ''; WXL.wind = 0;
    const w = gcall(G, 'wxLiveGet', S, b.k, Date.now());
    if (w && w.fresh) { WXL.cond = w.cond; WXL.wind = +w.wind || 0; }
  }
  const cond = WXL.cond, wind = WXL.wind;
  if (!cond) return;
  const y0 = sy, y1 = sy + H;
  if (cond === 'pluie' || cond === 'averses' || cond === 'orage' || cond === 'bruine' || cond === 'mousson') {
    const n = cond === 'bruine' ? 36 : cond === 'averses' ? 70 : 110, slant = clamp(wind / 28, 0, 1) * 10;
    c.strokeStyle = 'rgba(190,220,245,.42)'; c.lineWidth = 1.1; c.beginPath();
    for (let q = 0; q < n; q++) {
      const sp = 340 + (q % 5) * 46;
      const x = ((q * 67.3 + clock * (26 + slant * 6)) % (W + 40)) - 20;
      const y = y0 + ((q * 97.7 + clock * sp) % (H + 30)) - 15;
      c.moveTo(x, y); c.lineTo(x - slant, y + 13 + (q % 3) * 4);
    }
    c.stroke();
    if (cond === 'orage' && Math.sin(clock * 0.7) > 0.985) { c.fillStyle = 'rgba(255,250,220,.16)'; c.fillRect(0, y0, W, H); }
  } else if (cond === 'neige') {
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (let q = 0; q < 70; q++) {
      const x = ((q * 53.7 + Math.sin(clock * 0.9 + q) * 14 + clock * 8) % (W + 20)) - 10;
      const y = y0 + ((q * 83.1 + clock * (26 + (q % 4) * 9)) % (H + 20)) - 10;
      c.beginPath(); c.arc(x, y, 1.1 + (q % 3) * 0.7, 0, TAU); c.fill();
    }
  } else if (cond === 'vent' || wind >= 25) {
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.4; c.beginPath();
    for (let q = 0; q < 16; q++) {
      const y = y0 + ((q * 61.3) % H), x = ((q * 131.7 + clock * 260) % (W + 160)) - 80;
      c.moveTo(x, y); c.quadraticCurveTo(x + 34, y - 5, x + 72, y);
    }
    c.stroke();
  } else if (cond === 'brouillard' || cond === 'brume') {
    c.fillStyle = 'rgba(225,232,238,.13)';
    for (let q = 0; q < 5; q++) {
      const y = y0 + H * (0.16 + q * 0.19) + Math.sin(clock * 0.25 + q * 1.7) * 8;
      c.beginPath(); c.ellipse(W / 2 + Math.sin(clock * 0.12 + q) * 30, y, W * 0.62, 17 + q * 3, 0, 0, TAU); c.fill();
    }
  }
}
function draw(ctx, o) {
  depth = 0; if (o && o.S) lastO = o;
  try { drawInner(ctx, o); }
  catch (e) {
    errOnce('HTR.draw', e);
    try { while (depth > 0) { ctx.restore(); depth--; } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.setLineDash([]); try { ctx.filter = 'none'; } catch (_) {} } catch (_) { /* rien */ }
    // filet de sécurité : même si la scène plante avant la passe interface, les boutons de ligne se dessinent
    try {
      const G = o && o.G, b = o && o.b, Lo = o && (o.L || (G && G.layout(o.W, b)));
      if (G && b && Lo && Lo.rows && !SNAP) {
        const clock = o.clock != null ? o.clock : performance.now() / 1000, sy = o.scrollY || 0;
        ctx.save(); ctx.translate(0, -sy); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        for (const row of Lo.rows) {
          if (row.locked || row.y + row.h < sy - 40 || row.y > sy + (o.H || 800) + 40) continue;
          try { upBtn(ctx, row.btn, buyInfo(G, b, 'r', row.i, o.buyMode), clock, row.i, 0); } catch (_) {}
          try { chefUI(ctx, row.mgr, 'r', row.i, b.mr[row.i], G, o.S, b, 'r' + row.i, clock, row.i, Date.now()); } catch (_) {}
          try { detBtn(ctx, row, clock); } catch (_) {}
        }
        ctx.restore();
      }
    } catch (_) { /* rien */ }
  }
}

// treuillage maintenu par le joueur (0..1), à appeler à chaque image pendant l'appui : la civière monte en direct
function sarHold(p) { SARV.hold = clamp(+p || 0, 0, 1); SARV.holdT = nowClock; }
// position monde de la mission en cours (pour faire défiler jusqu'à elle), ou null
function sarTarget() { return SARV.on ? { x: SARV.x, y: SARV.y } : null; }

/* ===================== art v7.5 b : vue d'ensemble, halo, souffle rotor, phases de vol, suivi d'un vol, équilibrage =====================
   Tout ce bloc ne lit que window.HTG (via gcall, test d'existence + try/catch) et ne touche aucune zone d'interface. */
// ---------- vent de la base (manche à air, approche face au vent) ----------
let WS = 1; // côté d'où vient le vent à l'écran : +1 de la droite (est), -1 de la gauche (ouest) ; caméra tournée vers le nord
const WIND = { t: -99, bk: -1, kt: 6, gust: 0, dir: 90, side: 1, tense: 0.4, fore: 1 };
const WINDK = [];
function windOf(G, S, bk, now, store) {
  let w = null; try { w = gcall(G, 'wxReal', S, bk, now); } catch (_) { w = null; }
  let kt = 6, gu = 0, dir = 90;
  if (w && typeof w === 'object') { if (isFinite(+w.wind)) kt = Math.max(0, +w.wind); if (isFinite(+w.gust)) gu = Math.max(0, +w.gust); if (isFinite(+w.dir)) dir = +w.dir; if (w.cond === 'vent') kt = Math.max(kt, 25); }
  const sx = Math.sin(dir * PI / 180);
  store.kt = kt; store.gust = gu; store.dir = dir;
  store.side = kt < 3 ? 1 : (sx >= 0 ? 1 : -1);
  store.tense = clamp(kt / 15, 0.06, 1); // manche pleinement tendue à 15 kt (repère OACI)
  store.fore = 0.5 + 0.5 * Math.abs(sx); // vent de face ou de dos par rapport à la caméra : manche vue en raccourci
  return store;
}
function windRead(G, S, b, now) {
  if (WIND.bk !== b.k || nowClock - WIND.t > 2 || nowClock < WIND.t) { WIND.t = nowClock; WIND.bk = b.k; windOf(G, S, b.k, now, WIND); }
  WS = WIND.side; return WIND;
}
// manche à air réglementaire (bandes orange et blanches), pointe sous le vent ; tense 0..1, battement aux rafales
function sock2(c, x, gy, h, side, tense, fore, gust, clock, seed, cols) {
  const dk = clamp(LT.u * 0.8, 0, 0.72), night = '#1b2440';
  c.lineCap = 'round';
  c.fillStyle = 'rgba(20,16,30,.28)'; ell(c, x + 1.5, gy, 3.2, 1); c.fill();
  c.strokeStyle = mix('#cfd5da', night, dk); c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, gy); c.lineTo(x, gy - h); c.stroke();
  c.strokeStyle = mix('#8d969e', night, dk); c.lineWidth = 0.6; c.beginPath(); c.moveTo(x + 0.5, gy); c.lineTo(x + 0.5, gy - h); c.stroke();
  const top = gy - h + 1.5, d = -side, L = 17 * fore, n = 5, fl = REDUCED ? 0 : 1;
  const sag = (1 - tense) * 1.15, flap = fl * (0.05 + 0.22 * tense * (gust > 0 ? 1.6 : 1)), fr = 5 + 9 * tense;
  // ligne médiane de la manche (s : 0 au mât, 1 à la pointe)
  const P = [], Rr = [];
  let px = x, py = top, a0 = 0;
  for (let k = 0; k <= n; k++) {
    const s = k / n;
    if (k) { const a = sag * Math.pow(s, 0.9) + flap * s * Math.sin(clock * fr - s * 4.2 + seed) + 0.05 * Math.sin(clock * 2.1 + seed); a0 = a; px += d * Math.cos(a) * L / n; py += Math.sin(a) * L / n; }
    P.push(px, py); Rr.push(2.7 * (1 - 0.42 * s) * (0.8 + 0.2 * tense));
  }
  for (let k = 0; k < n; k++) {
    const x0 = P[k * 2], y0 = P[k * 2 + 1], x1 = P[k * 2 + 2], y1 = P[k * 2 + 3], r0 = Rr[k], r1 = Rr[k + 1];
    const ux = x1 - x0, uy = y1 - y0, l = Math.hypot(ux, uy) || 1, nx = -uy / l, ny = ux / l;
    poly(c, [x0 + nx * r0, y0 + ny * r0, x1 + nx * r1, y1 + ny * r1, x1 - nx * r1, y1 - ny * r1, x0 - nx * r0, y0 - ny * r0]);
    c.fillStyle = mix(cols[k % cols.length], night, dk); c.fill();
    c.fillStyle = 'rgba(0,0,0,' + (0.16 + 0.1 * (k % 2)) + ')'; poly(c, [x0, y0, x1, y1, x1 - nx * r1, y1 - ny * r1, x0 - nx * r0, y0 - ny * r0]); c.fill(); // ombre du dessous
  }
  c.strokeStyle = mix('#5a636b', night, dk); c.lineWidth = 0.9; c.beginPath(); c.moveTo(P[0], P[1] - Rr[0]); c.lineTo(P[0], P[1] + Rr[0]); c.stroke(); // anneau
  if (NK > 0.25) glowAt(c, '#fff3d6', x, top - 1.5, 6, 0.75 * NK); // manche éclairée la nuit
}
// ---------- rotor : régime visuel par appareil (pales qui accélèrent et ralentissent) ----------
let ROTOV = null, RPMV = 1;
const ROTA = new Float64Array(48), RCL = new Float64Array(12).fill(-1), PLB = new Array(48).fill(''), PAIR = new Uint8Array(48), PHT = {};
function rpmGround(u) { return u < 0.18 ? 1 - 0.45 * sstep(u / 0.18) : u < 0.7 ? 0.55 : 0.55 + 0.45 * sstep((u - 0.7) / 0.3); }
function rotW(rpm) { return 38 * Math.pow(clamp(rpm, 0, 1), 1.6); }
// son : une seule fois par phase (et au plus toutes les 2,5 s par nom), seulement pour la base affichée
function phaseSnd(name) {
  if (SNAP || MINI) return; const A = window.HTAudio; if (!A || typeof A.phase !== 'function') return;
  const t = nowClock; if (PHT[name] != null && t - PHT[name] < 2.5 && t >= PHT[name]) return; PHT[name] = t;
  try { A.phase(name); } catch (_) { /* son facultatif */ }
}
// souffle du rotor : ombre des pales qui tourne au sol + effet du terrain (herbe couchée, eau ridée, sable, neige, embruns)
function downwash(c, x, gy, k, rpm, R, ang, clock, seed, mode, gcol, sh) {
  if (k <= 0.02 || R <= 2) return;
  const kk = clamp(k * 1.25, 0, 1) * clamp(rpm * 1.6, 0, 1), dn = clamp(LT.u, 0, 1), nt = '#3a4770';
  const sx = x + sh, ry = R * 0.26;
  // ombre du disque et des pales (même angle que les pales dessinées : vue de dessus projetée au sol)
  c.fillStyle = 'rgba(26,18,38,' + (0.1 * k).toFixed(3) + ')'; ell(c, sx, gy, R, ry); c.fill();
  c.lineCap = 'round'; c.lineWidth = Math.max(1, R * 0.075);
  const gh = rpm > 0.62 ? 3 : 1;
  for (let g = 0; g < gh; g++) {
    const a = ang - g * 0.2; c.strokeStyle = 'rgba(22,16,32,' + ((g ? 0.12 / g : 0.36) * k).toFixed(3) + ')'; c.beginPath();
    for (let b = 0; b < 2; b++) { const t = a + b * PI / 2, ex = Math.cos(t) * R, ey = Math.sin(t) * ry; c.moveTo(sx - ex, gy - ey); c.lineTo(sx + ex, gy + ey); }
    c.stroke();
  }
  if (kk <= 0.04) return;
  const fade = 1 - 0.45 * dn, R1 = rng(seed * 7 + 3);
  if (mode === 'grass') { // herbe couchée : rayons clairs qui se plient vers l'extérieur, vagues concentriques
    const gc = mix(mix(gcol, '#f4f8d8', 0.45), nt, 0.5 * dn);
    c.lineWidth = 1.4;
    for (let j = 0; j < 3; j++) { const ph = (clock * 1.4 + j / 3) % 1, r = R * (0.55 + ph * 1.0); c.strokeStyle = hexA(gc, 0.42 * kk * (1 - ph) * fade); ell(c, x, gy + 1, r, r * 0.27); c.stroke(); }
    c.strokeStyle = hexA(gc, 0.9 * kk * fade); c.lineWidth = 1.3; c.beginPath();
    const n = 30;
    for (let q = 0; q < n; q++) { const th = q / n * TAU + R1() * 0.15, r0 = R * (0.62 + 0.5 * R1()), w = Math.sin(clock * 16 + q * 1.7) * 0.5 + 0.5, L = (3 + 5 * kk) * (0.6 + 0.4 * w);
      const cx = Math.cos(th), cy = Math.sin(th) * 0.27, bx = x + cx * r0, by = gy + 1 + cy * r0; c.moveTo(bx, by); c.lineTo(bx + cx * L, by + cy * L - 0.8); }
    c.stroke();
  } else if (mode === 'water') { // eau ridée : anneaux qui s'écartent, disque sombre frisé, embruns au bord
    c.fillStyle = 'rgba(8,40,62,' + (0.16 * kk).toFixed(3) + ')'; ell(c, x, gy + 1, R * 0.95, R * 0.26); c.fill();
    c.lineWidth = 1.2;
    for (let j = 0; j < 4; j++) { const ph = (clock * 1.25 + j / 4) % 1, r = R * (0.35 + ph * 1.3); c.strokeStyle = 'rgba(240,252,255,' + (0.6 * kk * (1 - ph) * fade).toFixed(3) + ')'; ell(c, x, gy + 1, r, r * 0.26); c.stroke(); }
    c.fillStyle = mix('#f4fbff', nt, 0.45 * dn);
    for (let q = 0; q < 12; q++) { const ph = (clock * 1.6 + q / 12 + seed * 0.13) % 1, th = q / 12 * TAU, r = R * (0.8 + ph * 0.6);
      c.globalAlpha = 0.55 * kk * (1 - ph) * fade; ell(c, x + Math.cos(th) * r, gy + Math.sin(th) * r * 0.27 - ph * 7, 1.6 + ph * 3.4, 1 + ph * 2); c.fill(); }
    c.globalAlpha = 1;
  } else { // sable (Dubaï), poussière, neige soulevée (Alpes, Himalaya), embruns (Mer du Nord)
    const snow = mode === 'snow', spray = mode === 'spray', sand = mode === 'sand';
    const col = mix(snow ? '#f7fbff' : spray ? '#e8f3f8' : sand ? '#dcc08a' : mix(gcol, '#e6dccb', 0.5), nt, 0.5 * dn);
    const n = snow ? 14 : 12, rise = snow ? 0.85 : spray ? 0.5 : 0.42, a0 = (snow ? 0.9 : spray ? 0.75 : sand ? 0.85 : 0.7) * fade;
    // voile au ras du sol
    c.fillStyle = rg(c, x, gy - 2, R * 1.7, [hexA(col, 0.5 * kk * a0), hexA(col, 0.2 * kk * a0), hexA(col, 0)]); c.fillRect(x - R * 1.8, gy - R * 1.2, R * 3.6, R * 1.6);
    c.fillStyle = col; c.strokeStyle = hexA(shade(col, -0.18), 0.5);
    for (let q = 0; q < n; q++) {
      const ph = (clock * (snow ? 0.8 : 1.05) + q / n + seed * 0.13) % 1, side = q % 2 ? 1 : -1, sw = Math.sin(clock * 2 + q) * 0.15;
      c.globalAlpha = a0 * kk * Math.pow(1 - ph, 0.8);
      const px = x + side * (R * (0.3 + sw * 0.2) + ph * R * 1.25), py = gy - ph * R * rise - (q % 3) * 1.5 + (snow ? -Math.sin(ph * PI) * 3 : 0), r = R * (0.16 + ph * (snow ? 0.46 : 0.38));
      ell(c, px, py, r, r * (spray ? 0.55 : 0.7)); c.fill(); if (!spray && q % 2) { c.lineWidth = 0.6; c.stroke(); }
    }
    c.globalAlpha = 1;
    if (snow || spray) { // paillettes de neige / gouttelettes
      c.fillStyle = snow ? 'rgba(255,255,255,' + (0.9 * kk * fade).toFixed(3) + ')' : 'rgba(225,240,250,' + (0.75 * kk * fade).toFixed(3) + ')';
      for (let q = 0; q < 16; q++) { const ph = (clock * 1.5 + q / 16) % 1, th = q * 2.4, r = R * (0.5 + ph * 1.2); c.fillRect(x + Math.cos(th) * r, gy - ph * R * (snow ? 0.9 : 0.4) + Math.sin(th) * 3, 1.1, 1.1); }
    } else { // traînées de sable rasantes
      c.strokeStyle = hexA(col, 0.45 * kk * a0); c.lineWidth = 1; c.beginPath();
      for (let q = 0; q < 8; q++) { const ph = (clock * 1.6 + q / 8) % 1, side = q % 2 ? 1 : -1, r = R * (0.7 + ph * 1.1), yy = gy + 1 + (q % 3) - 1; c.moveTo(x + side * r, yy); c.lineTo(x + side * (r + 6 + 6 * kk), yy + 0.3); }
      c.stroke();
    }
  }
}
// ---------- halo du meilleur achat (n°80) ----------
let HALO = null;
function setHalo(h) {
  if (!h || typeof h !== 'object') { HALO = null; return; }
  const i = +h.i, k = String(h.kind || '');
  HALO = k && (isFinite(i) || k === 'none') ? { kind: k, i: isFinite(i) ? i | 0 : -1, t: nowClock } : null;
}
function haloRect(c, x, y, w, h, r, clock) { // lueur miel qui respire lentement, liseré doré, reflet qui fait le tour
  if (UIOFF) return;
  const br = REDUCED ? 0.75 : 0.62 + 0.38 * Math.sin(clock * 2.2), a = 0.9;
  sv(c);
  c.shadowColor = 'rgba(255,196,84,' + (0.95 * br * a).toFixed(3) + ')'; c.shadowBlur = (12 + 5 * br) * DPR;
  rr(c, x - 2.5, y - 2.5, w + 5, h + 5, r + 2.5); c.strokeStyle = 'rgba(255,214,120,' + (0.55 + 0.4 * br).toFixed(3) + ')'; c.lineWidth = 2; c.stroke();
  c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)';
  rr(c, x - 2.5, y - 2.5, w + 5, h + 5, r + 2.5); c.strokeStyle = 'rgba(255,246,214,' + (0.5 * br).toFixed(3) + ')'; c.lineWidth = 0.8; c.stroke();
  if (!REDUCED) { // reflet qui glisse le long du cadre (un tour toutes les 3,2 s)
    const per = 2 * (w + h + 10), u = ((clock / 3.2) % 1) * per; let px0, py0;
    const W5 = w + 5, H5 = h + 5; let d = u;
    if (d < W5) { px0 = x - 2.5 + d; py0 = y - 2.5; } else if ((d -= W5) < H5) { px0 = x + w + 2.5; py0 = y - 2.5 + d; } else if ((d -= H5) < W5) { px0 = x + w + 2.5 - d; py0 = y + h + 2.5; } else { d -= W5; px0 = x - 2.5; py0 = y + h + 2.5 - Math.min(d, H5); }
    glowAt(c, '#fff4cf', px0, py0, 5, 0.85);
  }
  rs(c);
}
function haloCirc(c, cx, cy, r, clock) {
  if (UIOFF) return;
  const br = REDUCED ? 0.75 : 0.62 + 0.38 * Math.sin(clock * 2.2);
  sv(c); c.shadowColor = 'rgba(255,196,84,' + (0.85 * br).toFixed(3) + ')'; c.shadowBlur = (8 + 4 * br) * DPR;
  circ(c, cx, cy, r + 3); c.strokeStyle = 'rgba(255,214,120,' + (0.55 + 0.4 * br).toFixed(3) + ')'; c.lineWidth = 2; c.stroke();
  c.shadowBlur = 0; c.shadowColor = 'rgba(0,0,0,0)';
  if (!REDUCED) { const a = (clock / 3.2) * TAU; glowAt(c, '#fff4cf', cx + Math.cos(a) * (r + 3), cy + Math.sin(a) * (r + 3), 5, 0.85); }
  rs(c);
}
function haloFor(kind, row) { return HALO && HALO.i === row.i && (HALO.kind === kind || (kind === 'line' && (HALO.kind === 'r' || HALO.kind === 'lvl' || HALO.kind === 'level' || HALO.kind === 'btn'))); }

/* ---------- n°14 : suivre un vol (plan cinématique ~8 s) ---------- */
const FOL = { on: 0, k: 0, i: 0, t0: 0, key: '', L: null, dur: 8 };
let MINI = 0;
function followStart(k, i) {
  k = Math.max(0, Math.min(5, +k | 0)); i = Math.max(0, Math.min(9, +i | 0));
  FOL.on = 1; FOL.k = k; FOL.i = i; FOL.t0 = nowClock; FOL.key = ''; FOL.L = null; FOL.snd = 0;
  return true;
}
// relief qui boucle sans couture sur la longueur L (somme de sinus à nombre entier de périodes)
function loopRidge(c, L, by, amp, col, snow, seed, bot, sharp) {
  const R = rng(seed), ph = [R() * TAU, R() * TAU, R() * TAU, R() * TAU], nn = [2, 5, 11, 23], aa = [0.5, 0.28, 0.14, 0.06];
  const yAt = x => { let v = 0; for (let j = 0; j < 4; j++) { const s = Math.sin(nn[j] * TAU * x / L + ph[j]); v += aa[j] * (j === 1 && sharp ? 1 - 2 * Math.abs(s) : s); } return by - amp * (0.55 + 0.5 * v); };
  const path = () => { c.beginPath(); c.moveTo(0, bot); for (let x = 0; x <= L; x += 3) c.lineTo(x, yAt(x)); c.lineTo(L, bot); c.closePath(); };
  path(); c.fillStyle = vgrad(c, by - amp, bot, [shade(col, 0.06), col, shade(col, -0.12)]); c.fill();
  if (snow) { sv(c); path(); c.clip(); c.fillStyle = vgrad(c, by - amp * 1.05, by - amp * 0.3, ['rgba(255,255,255,.95)', 'rgba(255,255,255,0)']); c.fillRect(0, by - amp * 1.1, L, amp); rs(c); }
  return yAt;
}
function folBuild(W, H, th, P, k) {
  const L = Math.ceil(W * 2), o = { L };
  // lointain propre à la base (ciel + horizon du jeu), un peu plus large que l'écran pour le panoramique
  const hz = Math.round(H * 0.5), LoF = { head: Math.round(H * 0.56), sky: { horizon: hz } };
  const NS = NSKY; o.sky = buildSky(W + 60, th, P, LoF);
  NSKY = 1; try { o.skyN = buildSky(W + 60, th, P, LoF); } finally { NSKY = NS; }
  o.hz = hz; o.sh = LoF.head + 30;
  // plan moyen : collines, côtes ou dunes ; premier plan : sol propre à la base (bouclent tous les deux)
  const mid = mk(L, H), m = mid.c, near = mk(L, H), n = near.c, R = rng(THK.indexOf(th) * 53 + 9);
  const y0 = hz + 4;
  if (th === 'sea' || th === 'north') {
    m.fillStyle = vgrad(m, y0, H, [mix(P.water[1], P.sky[2], 0.5), mix(P.water[1], P.water[0], 0.5), P.water[0], shade(P.water[0], 0.08)]); m.fillRect(0, y0, L, H - y0);
    m.fillStyle = 'rgba(255,255,255,.35)'; m.fillRect(0, y0, L, 1);
    if (th === 'sea') { const yA = loopRidge(m, L, y0 + 2, H * 0.018, mix(P.far, P.sky[3], 0.35), false, 31, y0 + 3, false); // caps et îles au loin
      for (let q = 0; q < 10; q++) { const x = R() * L, y = yA(x) + 2; m.fillStyle = mix('#f3ead8', P.sky[3], 0.3); m.fillRect(x, y - 2, 2.4, 2); } }
    else { for (let q = 0; q < 3; q++) { const x = (q + 0.3) * L / 3, by = y0 + 8; m.fillStyle = mix('#4a5866', P.sky[3], 0.4); for (const lx of [-9, -3, 3, 9]) m.fillRect(x + lx, by - 9, 1.4, 10); m.fillRect(x - 12, by - 12, 24, 3); m.fillRect(x - 9, by - 17, 12, 5); m.fillRect(x + 5, by - 28, 1.6, 16); } }
    n.strokeStyle = 'rgba(255,255,255,.55)'; n.lineWidth = 1;
    for (let q = 0; q < 140; q++) { const x = R() * L, y = y0 + H * 0.14 + Math.pow(R(), 0.7) * (H - y0 - H * 0.14), w = 4 + (y - y0) / H * 26 * R(); n.beginPath(); n.moveTo(x, y); n.quadraticCurveTo(x + w / 2, y - 1.5, x + w, y); n.stroke(); }
    if (th === 'sea') { for (let q = 0; q < 4; q++) { const x = (q + R()) * L / 4, y = y0 + H * 0.2 + R() * H * 0.2; n.fillStyle = '#ffffff'; poly(n, [x - 10, y, x + 12, y, x + 8, y + 4, x - 8, y + 4]); n.fill(); n.fillStyle = 'rgba(255,255,255,.6)'; n.fillRect(x - 20, y + 5, 26, 1); n.fillStyle = '#f6efe3'; poly(n, [x - 1, y - 1, x - 1, y - 22, x + 9, y - 2]); n.fill(); } }
    else { for (let q = 0; q < 2; q++) { const x = (q + 0.5) * L / 2, y = y0 + H * 0.3; n.fillStyle = '#2f4858'; poly(n, [x - 40, y, x + 40, y, x + 34, y + 9, x - 36, y + 9]); n.fill(); n.fillStyle = '#eef2f5'; n.fillRect(x + 14, y - 14, 18, 14); n.fillStyle = '#e0a800'; n.fillRect(x - 30, y - 4, 36, 4); } }
  } else if (th === 'city') {
    const yA = loopRidge(m, L, y0 + 10, H * 0.05, mix(P.far2, P.sky[3], 0.4), false, 17, H, false);
    o.vl = []; for (let q = 0; q < 26; q++) { const x = R() * L, bh = 14 + R() * 60, bw = 7 + R() * 10, by = yA(x) + 4; for (let yy = by - bh + 3; yy < by - 2; yy += 4) for (let xx = x + 1.5; xx < x + bw - 1; xx += 3) if (R() < 0.35) o.vl.push(xx, yy); m.fillStyle = vgrad(m, by - bh, by, [mix('#9ab3c8', '#ffe2b0', 0.3), mix('#7f9cb8', P.sky[3], 0.25)]); m.fillRect(x, by - bh, bw, bh + 4); m.fillStyle = 'rgba(255,255,255,.3)'; m.fillRect(x, by - bh, bw * 0.3, bh); }
    for (let j = 0; j < 3; j++) { const yB = loopRidge(n, L, y0 + H * (0.16 + j * 0.12), H * 0.05, mix(P.ground, j === 2 ? P.ground2 : '#f6e2b8', 0.4 + j * 0.2), false, 70 + j, H, false);
      n.strokeStyle = 'rgba(150,100,50,.22)'; n.lineWidth = 1; for (let q = 0; q < 50; q++) { const x = R() * L, y = yB(x) + 4 + R() * 30; n.beginPath(); n.moveTo(x, y); n.quadraticCurveTo(x + 8, y - 2, x + 16, y); n.stroke(); } }
  } else { // montagne, steppe, Himalaya
    const snow = th !== 'south';
    loopRidge(m, L, y0 + 4, H * (th === 'peak' ? 0.22 : th === 'mount' ? 0.17 : 0.13), mix(P.far, P.sky[3], 0.2), snow, 41 + THK.indexOf(th), H, true);
    loopRidge(m, L, y0 + H * 0.08, H * 0.1, mix(P.far2, P.far, 0.5), snow && th === 'peak', 47, H, true);
    const base = th === 'south' ? P.ground : th === 'peak' ? mix(P.ground, '#ffffff', 0.15) : P.ground;
    const yB = loopRidge(n, L, y0 + H * 0.2, H * 0.06, mix(base, P.sky[3], 0.18), false, 90, H, false);
    loopRidge(n, L, y0 + H * 0.33, H * 0.05, shade(base, -0.08), false, 91, H, false);
    for (let q = 0; q < 70; q++) { const x = R() * L, y = yB(x) + 6 + Math.pow(R(), 0.8) * (H - yB(x)) * 0.9, s = 0.6 + (y - y0) / H * 1.6;
      if (th === 'mount') { n.fillStyle = '#2f5a45'; poly(n, [x, y - 14 * s, x + 4.5 * s, y, x - 4.5 * s, y]); n.fill(); n.fillStyle = 'rgba(255,255,255,.7)'; poly(n, [x, y - 14 * s, x + 2 * s, y - 8 * s, x - 2 * s, y - 8 * s]); n.fill(); }
      else if (th === 'south') { n.fillStyle = shade(P.grass, -0.25); ell(n, x, y, 3 * s, 1.4 * s); n.fill(); }
      else { n.fillStyle = 'rgba(80,66,56,.5)'; ell(n, x, y, 2.4 * s, 1 * s); n.fill(); if (q % 9 === 0) { const FL = ['#2f6fd4', '#f4f2ec', '#d1495b', '#3f9e55', '#e8c32a']; for (let f = 0; f < 5; f++) { n.fillStyle = FL[f]; n.fillRect(x + f * 3 * s, y - 8 * s + f * 0.6 * s, 2 * s, 2.4 * s); } } } }
    if (th !== 'peak') { const lx = R() * L, ly = yB(lx) + 30; n.fillStyle = vgrad(n, ly, ly + 20, [P.water[0], P.water[1]]); ell(n, lx, ly, 60, 9); n.fill(); }
  }
  // brume de profondeur cuite dans le plan moyen
  m.fillStyle = vgrad(m, y0 - 20, y0 + H * 0.14, [hexA(mix(P.sky[2], P.sky[3], 0.4), 0.45), hexA(P.sky[2], 0)]); m.globalCompositeOperation = 'source-atop'; m.fillRect(0, 0, L, H); m.globalCompositeOperation = 'source-over';
  o.mid = mid; o.near = near; return o;
}
function folGrade(o, Gr, W, H) { // étalonnage du moment (calques graduables mis en cache par pas de lumière)
  const q = Gr.u * 20 * 2 + (Gr.gc === '#ff8a4c' ? 1 : 0); if (o.gq === q) return; o.gq = q;
  o.gmid = gradeInto(o.gmid || mk(o.L, H), o.mid, o.L, H, Gr, 0, o.hz, H, W * 0.12);
  o.gnear = gradeInto(o.gnear || mk(o.L, H), o.near, o.L, H, Gr, 0, o.hz, H, W * 0.12);
  if (Gr.u > 0.02) o.gsky = gradeInto(o.gsky || mk(W + 60, o.sh), Gr.u >= 0.6 ? o.skyN : o.sky, W + 60, o.sh, Gr, 0, o.hz, o.sh, W * 0.12); else o.gsky = null;
}
function drawFollow(ctx, W, H, t, G, S) {
  if (!FOL.on) return false;
  t = +t || 0; if (t >= FOL.dur || t < 0) { FOL.on = 0; FOL.L = null; return false; }
  G = G || window.HTG; S = S || lastS; if (!G || !S || !G.BASES) { FOL.on = 0; return false; }
  const k = FOL.k, i = FOL.i, base = G.BASES[k] || G.BASES[0], th = TH[base.theme] ? base.theme : 'sea', P = TH[th], b = (S.bases && S.bases[k]) || S.bases[0];
  const dep0 = depth, KS = { DPR, TINT, GQ, NK, NQ, u: LT.u, eve: LT.eve, star: LT.star, h: LT.h, curTh, spr, WS };
  let ok = true;
  try {
    const tr = ctx.getTransform ? ctx.getTransform() : null; DPR = Math.min(3, tr ? Math.abs(tr.a) || 1 : (window.devicePixelRatio || 1));
    curTh = th; spr = FOLSPR; if (FOLSPR.size > 160) FOLSPR.clear();
    // lumière du moment à l'heure locale de la base
    miniLight(G, k, Date.now());
    const Gr = gradeAt(GQ, LT.eve);
    const key = k + '|' + W + '|' + H + '|' + DPR + '|' + th;
    if (FOL.key !== key || !FOL.L) { const D1 = DPR; DPR = Math.min(DPR, 1.5); try { FOL.L = folBuild(W, H, th, P, k); } finally { DPR = D1; } FOL.key = key; }
    const o = FOL.L; folGrade(o, Gr, W, H);
    const fin = Math.min(1, t / 0.6), fout = clamp((FOL.dur - t) / 0.7, 0, 1), cam = 1.05 - 0.05 * sstep(t / FOL.dur);
    sv(ctx); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    // ciel
    if (GQ >= 12) { skyNight(ctx, W, 0, o.sh, o.hz, LT.u, k * 19 + 5, [W * 0.8, H * 0.12], 160); }
    const pan = 40 * (t / FOL.dur), sk = o.gsky ? o.gsky.cv : o.sky.cv;
    ctx.drawImage(sk, -pan, 0, W + 60, o.sh);
    if (GQ < 12) { ctx.fillStyle = vgrad(ctx, o.sh - 30, o.sh, [hexA(ntHaze(P), 0), ntHaze(P)]); ctx.fillRect(0, o.sh - 30, W, 30); }
    // nuages lointains qui dérivent
    const cs = cloudSpriteF(P);
    for (let q = 0; q < 4; q++) { const sp = 6 + q * 3, x = W - ((q * 173 + t * sp * 6) % (W + 160)) + 40, y = H * (0.12 + q * 0.07), s2 = 0.9 + q * 0.25; ctx.globalAlpha = (0.55 + 0.1 * q) * (1 - 0.6 * LT.star); ctx.drawImage(cs.cv, x, y, 90 * s2, 36 * s2); }
    ctx.globalAlpha = 1;
    // plans qui défilent (parallaxe) : moyen lent, premier plan rapide
    const L = o.L, scroll = (img, v, yoff) => { const off = ((t * v) % L + L) % L; ctx.drawImage(img, -off, yoff, L, H); ctx.drawImage(img, L - off, yoff, L, H); };
    sv(ctx); ctx.translate(W / 2, H / 2); ctx.scale(cam, cam); ctx.translate(-W / 2, -H / 2);
    scroll(o.gmid ? o.gmid.cv : o.mid.cv, W * 0.06, 0);
    if (NK > 0.2 && o.vl) { ctx.globalCompositeOperation = 'lighter'; const off = ((t * W * 0.06) % L + L) % L; ctx.fillStyle = 'rgba(255,206,120,' + (0.85 * NK).toFixed(3) + ')';
      for (let q = 0; q < o.vl.length; q += 2) { let xx = o.vl[q] - off; if (xx < -2) xx += L; if (xx < W + 2) ctx.fillRect(xx, o.vl[q + 1], 1.4, 1.6); } ctx.globalCompositeOperation = 'source-over'; }
    scroll(o.gnear ? o.gnear.cv : o.near.cv, W * 0.22, 0);
    if (NK > 0.2) { // lumières au sol la nuit
      ctx.globalCompositeOperation = 'lighter'; const R = rng(k * 7 + 1);
      for (let q = 0; q < 40; q++) { const x = ((R() * L - t * W * 0.22) % L + L) % L, y = o.hz + H * 0.08 + R() * H * 0.4; if (x < W) glowAt(ctx, q % 3 ? '#ffc870' : '#fff0c8', x, y, 3 + R() * 2, 0.7 * NK); }
      ctx.globalCompositeOperation = 'source-over';
    }
    rs(ctx);
    // l'appareil : gros plan, assiette de croisière nez bas, léger roulis de caméra
    const RM = miniModel(G, S, b, k, i), sc = clamp(W / 390 * 4, 2.6, 5.2) * RM.k, lv = RM.liv || livForRow(G, S, b, i);
    const tier = b.rl ? (b.rl[i] >= 400 ? 3 : b.rl[i] >= 100 ? 2 : b.rl[i] >= 25 ? 1 : 0) : 0;
    TINT = 1;
    const sp = heliSprite(HELI_COL[i % 10], tier, Math.round(sc * 20) / 20, false, true, RM.ty, RM.reg, lv, null, false, missionTypeOf(G, S, b, i));
    const hx = W * (0.5 + 0.04 * Math.sin(t * 0.45)), hy = H * (0.42 + 0.02 * Math.sin(t * 0.8)) + Math.sin(t * 2.1) * 2.5;
    // ombre portée lointaine sur le premier plan (soleil bas à gauche)
    if (GQ < 14) { ctx.globalAlpha = 0.18 * (1 - LT.u); ctx.fillStyle = '#1b1430'; ell(ctx, hx + W * 0.18, H * 0.86, 40 * sc / 3, 6 * sc / 3); ctx.fill(); ctx.globalAlpha = 1; }
    ROTOV = t * 7.3; RPMV = 1; // rotor : obturation de caméra, les pales semblent tourner lentement
    try { drawHeli(ctx, sp, hx, hy, 1, 0.085 + 0.015 * Math.sin(t * 0.6), true, nowClock, i * 3); } finally { ROTOV = null; RPMV = 1; }
    // disque rotor flou
    { const g = sp.g, s2 = sp.s, rx = g.R * s2, cx = hx + (g.hx * s2) * Math.cos(0.09) - g.hy * s2 * Math.sin(0.09), cy = hy + g.hx * s2 * Math.sin(0.09) + g.hy * s2 * Math.cos(0.09);
      ctx.fillStyle = 'rgba(40,46,56,' + (0.12 * (1 - 0.4 * LT.u)).toFixed(3) + ')'; sv(ctx); ctx.translate(cx, cy); ctx.rotate(0.09); ell(ctx, 0, 0, rx, rx * 0.06); ctx.fill(); rs(ctx); }
    // traînées d'air et brume de vitesse
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.22 * (1 - 0.5 * LT.u)).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.beginPath();
    for (let q = 0; q < 9; q++) { const yy = H * (0.2 + (q * 0.093) % 0.6), x0 = W - ((t * W * 0.9 + q * 137) % (W + 200)); ctx.moveTo(x0, yy); ctx.lineTo(x0 + 40 + (q % 3) * 20, yy); }
    ctx.stroke();
    // nuages de premier plan qui traversent vite
    for (let q = 0; q < 2; q++) { const x = W + 120 - ((t * W * 0.55 + q * (W * 0.9)) % (W * 1.8 + 300)), y = H * (q ? 0.68 : 0.22), s2 = 2.4 + q; ctx.globalAlpha = 0.5 * (1 - 0.5 * LT.star); ctx.drawImage(cs.cv, x, y, 90 * s2, 36 * s2); }
    ctx.globalAlpha = 1;
    // bandes cinéma + légende (immatriculation · ligne), jamais tronquée
    const bar = Math.round(Math.max(44, H * 0.075) * sstep(Math.min(1, t / 0.9)));
    ctx.fillStyle = '#0b0f18'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    const route = (base.routes && base.routes[i]) || '', reg = String(RM.reg || '').split('\n')[0];
    const cap = (reg ? reg + ' · ' : '') + route, a = clamp((t - 0.8) / 0.6, 0, 1) * fout;
    if (cap && a > 0 && bar > 20) { ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; let f = 17; ctx.font = 'italic 500 ' + f + 'px ' + SERIF; while (f > 10 && ctx.measureText(cap).width > W - 40) { f -= 0.5; ctx.font = 'italic 500 ' + f + 'px ' + SERIF; }
      ctx.fillStyle = 'rgba(246,239,227,.92)'; if (ctx.measureText(cap).width <= W - 24) ctx.fillText(cap, W / 2, H - bar / 2);
      const sub = base.n || ''; if (sub) { ctx.font = '600 10px ' + FONT; spc(ctx, '1.6px'); const s2 = sub.toUpperCase(); if (ctx.measureText(s2).width < W - 40) { ctx.fillStyle = 'rgba(233,185,73,.85)'; ctx.fillText(s2, W / 2, bar / 2); } spc(ctx, '0px'); }
      ctx.globalAlpha = 1; }
    // fondus d'ouverture et de fermeture
    const fa = 1 - Math.min(fin, fout); if (fa > 0.003) { ctx.fillStyle = 'rgba(8,10,16,' + fa.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    rs(ctx);
  } catch (e) { errOnce('HTR.drawFollow', e); ok = false; }
  finally {
    while (depth > dep0) { try { ctx.restore(); } catch (_) { /* rien */ } depth--; }
    DPR = KS.DPR; TINT = KS.TINT; GQ = KS.GQ; NK = KS.NK; NQ = KS.NQ; LT.u = KS.u; LT.eve = KS.eve; LT.star = KS.star; LT.h = KS.h; curTh = KS.curTh; spr = KS.spr; WS = KS.WS;
  }
  if (!ok) { FOL.on = 0; return false; }
  return true;
}
const FOLSPR = new Map();
let folCloud = null;
function cloudSpriteF(P) { if (folCloud && folCloud.p === P && folCloud.d === DPR) return folCloud; const o = mk(90, 36); goldCloud(o.c, 44, 27, 0.78, rng(77), 1, P.sky[1]); o.p = P; o.d = DPR; folCloud = o; return o; }

/* ---------- lumière à l'heure locale d'une autre base (vignettes, suivi de vol) ---------- */
function miniLight(G, k, now) {
  const N = G.CFG && G.CFG.night && G.CFG.night.dusk && G.CFG.night.dawn ? G.CFG.night : { dusk: [18.5, 20.5], dawn: [5.5, 7.5] };
  let h = LT.ovr; if (h == null && typeof G.localHour === 'function') { try { h = +G.localHour(k, now); } catch (_) { h = null; } }
  let u = 0, eve = 1;
  if (h != null && h === h) { h = ((h % 24) + 24) % 24; const r = phaseU(h, N); u = r[0]; eve = r[1]; LT.h = h; }
  LT.u = u; LT.eve = eve; GQ = Math.round(u * 20); NK = GQ ? sstep((u - 0.42) / 0.3) : 0; NQ = Math.round(NK * 10); LT.star = sstep((u - 0.58) / 0.3);
}
// appareil d'une ligne d'une base quelconque (comme rowModel, sans toucher à son cache)
const MMC = {};
function miniModel(G, S, b, k, i) {
  const ck = k * 10 + i; let m = MMC[ck]; if (m && nowClock - m.t < 2 && nowClock >= m.t) return m;
  m = MMC[ck] = { t: nowClock };
  const th = THK[k] || (G.BASES[k] && G.BASES[k].theme) || 'sea';
  let id = '', ty = '', kk = 1, liv = null;
  const rare = gcall(G, 'rareFor', S, k, i);
  if (rare && typeof rare === 'object') { const sh = String(rare.shape || ''); ty = geoOf(sh) || geoOf(rare.id) || (HT[rare.ty] ? rare.ty : ''); kk = RSCALE[sh] || RSCALE[rare.id] || 1; liv = rare.livObj && typeof rare.livObj === 'object' ? rare.livObj : null; id = String(rare.id || sh); }
  if (!ty) { const f = gcall(G, 'fleetFor', S, k, i); id = f && typeof f === 'object' ? String(f.id || f.model || '') : typeof f === 'string' ? f : ''; ty = (f && typeof f === 'object' && geoOf(f.model)) || geoOf(id); if (ty) kk = MODEL[id] ? MODEL[id].k : RSCALE[id] || 1; }
  if (!ty) { ty = heliType(th, i); kk = 1; }
  const rg = gcall(G, 'regFor', S, k, i);
  m.ty = ty; m.k = kk; m.liv = liv; m.reg = typeof rg === 'string' && rg ? rg.slice(0, 8) : regOf(th, i);
  return m;
}

/* ---------- vue d'ensemble : HTR.miniBase (miniature vivante d'une base) ---------- */
const MB = [], MINISPR = new Map(); let mbBuildF = -1, mbBuilt = 0;
const MBW = 360; // largeur logique du monde dessiné en miniature
function mbRaw(G, S, b, k, w, h, dprm) { // calque fixe de la base (ciel, horizon, lignes, paysage), cuit par étapes courtes (une par appel, budget par image)
  const base = G.BASES[k], th = TH[base.theme] ? base.theme : 'sea', P = TH[th], open = mbOpen(S, k);
  let Lo = null; try { Lo = G.layout(MBW, b); } catch (_) { Lo = null; }
  if (!Lo || !Lo.rows) return null;
  const s = w / MBW, oy = Math.max(0, Math.round(Lo.head - 70)), nOpen = Lo.rows.filter(r => !r.locked).length, rows = Lo.rows.filter(r => r.y < oy + h / s + 4); // haut du ciel rogné : l'horizon et plus de lignes
  const am = accOn(G, Lo) ? 1 + Math.min(14, Math.floor((+b.acc || 0) / 10)) : 0, sea = season(k), key = [k, w, h, dprm, open ? 1 : 0, nOpen, rows.length, Lo.head, sea.id, am].join('|');
  const o0 = MB[k]; if (o0 && o0.key === key) return o0;
  let o = MBP[k];
  if (!o || o.key !== key) o = MBP[k] = { key, k, s, oy, Lo, pads: [], head: Lo.head, hz: ntHz(Lo), step: 0, D: s * dprm, rows: rows.map(r => ({ i: r.i, y: r.y, locked: !!r.locked, padX: r.padX, padY: r.padY })) };
  if (performance.now() - mbT0 > 12) return o0 || null; // assez construit pour cette image : la suite à la prochaine
  const K = { DPR, spr, rowAnim, rp: rowPad.slice(), padRec, curTh, NOTERM, NOBUS, NSKY, lastLo, lastW, SZN: Object.assign({}, SZN), lk: landCache.key, lo: landCache.o, TINT, GQ, dep: depth, ACCM };
  let fail = false;
  try {
    DPR = o.D; spr = MBSPR; if (MBSPR.size > 300) MBSPR.clear(); rowAnim = []; curTh = th; NOTERM = true; NOBUS = true; lastLo = Lo; lastW = MBW; TINT = 0; GQ = 0; seasonApply(k); ACCM = am ? 1 : 0;
    const HV = oy + h / s, nr = o.rows.length;
    if (o.step === 0) {
      o.raw = mk(MBW, h / s); const c = o.raw.c; c.translate(0, -oy);
      const sky = buildSky(MBW, th, P, Lo); c.drawImage(sky.cv, 0, 0, MBW, Lo.head + 30);
      NSKY = 1; try { o.skyN = buildSky(MBW, th, P, Lo); } finally { NSKY = K.NSKY; }
      o.vl = sky.vl || []; o.blink = sky.blink || [];
      if (ACCM) { const A = accGeo(Lo), ao = accSprite(th, P, A, am - 1, termLv(base)); c.drawImage(ao.cv, A.x + (ao.ox || -6), A.y + (ao.oy || -14), ao.w, ao.h); } // v7.6 : accueil passagers
    } else if (o.step <= nr) {
      const r = o.rows[o.step - 1], c = o.raw.c, R = buildRow(MBW, th, P, r.i, base.routes[r.i]);
      c.drawImage(R.far.cv, 0, Math.round(PM * DPR), R.far.cv.width, Math.round(RH * DPR), 0, r.y, MBW, RH);
      c.drawImage(R.cv, 0, r.y, MBW, RH);
      o.pads[r.i] = rowPad[r.i] ? { x: rowPad[r.i].x, y: rowPad[r.i].y, r: rowPad[r.i].r } : { x: MBW - 46, y: LY, r: 13 };
      if (ACCM) { const LR = Lo.rows.find(q => q.i === r.i), rg = railGeo(Lo); if (r.y < rg.y1) { const t = railTile(th), sh = Math.min(RH, rg.y1 + 4 - r.y); c.drawImage(t.cv, 0, 0, t.cv.width, Math.round(sh * DPR), rg.x - 10, r.y, 20, sh); }
        if (r.i === 0) { const t = railTile(th); c.drawImage(t.cv, 0, 0, t.cv.width, 8 * DPR, rg.x - 10, rg.y0 - 4, 20, 8); }
        if (LR && !r.locked) { const w = termGeo(LR), lv = termLv(base); lv.i = r.i; lv.code = lineCode(base.routes[r.i]); const bk = waitBack(th, P, 80, lv), fr = waitFront(th, P, 80, lv); c.drawImage(bk.cv, w.x - 1.4, w.y, bk.w * TERM_K, bk.h);
          for (let q = 0; q < 3; q++) { const sp = WSPOT[q], pv = paxOf((r.i * 7 + q * 5 + 1) % PAX.length); drawFig(c, pv, 'idle', 0.3, 8, w.x + sp[0] * TERM_K, w.y + sp[1], PH, q % 2 ? -1 : 1, 0.74); }
          c.drawImage(fr.cv, w.x - 2.1, w.y, fr.w * TERM_K, fr.h);
          const pd = o.pads[r.i], sl = dSlots(LR, MBW, pd), d = dlOf(r.i), cat = dCat((LMK[th] || LMK.sea)[r.i]); c.save(); c.translate(0, r.y);
          for (let q = 0; q < sl.n; q++) { const g = d.g[q] || d.g[0], sp = sl.out[q]; slotDecor(c, cat, sp[0], sp[1], g.s, 0, q); slotLife(c, cat, sp[0], sp[1], g.s, q, 0.74); } c.restore(); } } // v7.6 : rail, salles d'attente, vacanciers
      if (r.locked) { c.fillStyle = 'rgba(52,62,84,.62)'; c.fillRect(0, r.y, MBW, RH); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, r.y, MBW, 1); }
    } else {
      const c = o.raw.c, fy = Lo.rows.length ? Lo.rows[Lo.rows.length - 1].y + RH : Lo.head;
      if (fy < HV) { c.fillStyle = vgrad(c, fy, fy + 160, [P.ground, P.ground2]); c.fillRect(0, fy, MBW, HV - fy); landCache.key = ''; landCache.o = null; const LL = landLayer(MBW, P, th); c.drawImage(LL.cv, 0, fy + 20, MBW, LL.h); }
      if (!open) { // base pas encore ouverte : brume, couleurs passées
        c.globalCompositeOperation = 'saturation'; c.fillStyle = 'rgba(128,128,128,.7)'; c.fillRect(0, oy, MBW, HV - oy);
        c.globalCompositeOperation = 'source-over'; c.fillStyle = vgrad(c, oy, HV, ['rgba(226,232,240,.35)', 'rgba(214,222,232,.62)', 'rgba(200,210,224,.72)']); c.fillRect(0, oy, MBW, HV - oy);
      }
      o.done = 1;
    }
    o.step++;
  } catch (e) { errOnce('HTR.miniBase', e); fail = true; }
  finally {
    DPR = K.DPR; spr = K.spr; rowAnim = K.rowAnim; for (let q = 0; q < K.rp.length; q++) rowPad[q] = K.rp[q]; padRec = K.padRec; curTh = K.curTh; NOTERM = K.NOTERM; NOBUS = K.NOBUS; NSKY = K.NSKY;
    lastLo = K.lastLo; lastW = K.lastW; Object.assign(SZN, K.SZN); landCache.key = K.lk; landCache.o = K.lo; TINT = K.TINT; GQ = K.GQ; ACCM = K.ACCM;
    while (depth > K.dep) depth--;
  }
  if (fail) { MBP[k] = null; return o0 || null; }
  if (o.done) { MB[k] = o; MBP[k] = null; return o; }
  return o0 || null;
}
const MBP = [], MBSPR = new Map(); let mbT0 = 0;
function mbOpen(S, k) { const b = S && S.bases && S.bases[k]; return !!(k === 0 || (b && b.open)); }
let FRN2 = 0, lastMiniClock = -1;
function mbGraded(o, w, h, dprm) { // étalonnage jour/nuit de la vignette (recomposé seulement quand la lumière change de pas)
  const q = GQ * 2 + LT.eve; if (o.gq === q && o.g) return o.g;
  o.gq = q; const s = o.s, HV = h / s, D0 = DPR, oy = o.oy || 0, hz = o.hz - oy, hd = o.head - oy; DPR = s * dprm;
  try {
    if (GQ <= 0) { o.g = o.raw; return o.g; }
    const Gr = gradeAt(GQ, LT.eve);
    const g = o.gbuf || (o.gbuf = mk(MBW, HV)), gc = clearCv(g);
    if (GQ >= 12) { // nuit : ciel peint (étoiles, lune), puis le décor étalonné, ciel de jour retiré
      const t = o.tbuf || (o.tbuf = mk(MBW, HV)); const tc = clearCv(t); tc.drawImage(o.raw.cv, 0, 0, MBW, HV);
      tc.globalCompositeOperation = 'destination-out'; tc.fillStyle = vgrad(tc, hz - 30, hz + 4, ['rgba(0,0,0,1)', 'rgba(0,0,0,0)']); tc.fillRect(0, 0, MBW, hz + 4); tc.globalCompositeOperation = 'source-over';
      if (o.skyN) tc.drawImage(o.skyN.cv, 0, -oy, MBW, o.head + 30); // horizon (sans ciel) par-dessus
      const gt = gradeInto(o.ntb || (o.ntb = mk(MBW, HV)), t, MBW, HV, Gr, 0, hz, hd + 40, MBW * 0.12);
      skyNight(gc, MBW, 0, hd + 30, hd, Gr.u, o.k * 19 + 5, [MBW * 0.8, 22], 90);
      gc.drawImage(gt.cv, 0, 0, MBW, HV);
    } else gradeInto(g, o.raw, MBW, HV, Gr, 0, hz, hd + 40, MBW * 0.12);
    if (GQ >= 8) { gc.globalCompositeOperation = 'screen'; gc.fillStyle = 'rgba(70,86,140,' + (0.22 * sstep((GQ - 8) / 8)).toFixed(3) + ')'; gc.fillRect(0, hz, MBW, HV); gc.globalCompositeOperation = 'source-over'; } // lisibilité de nuit sur petit écran
    if (NK > 0.01) { // fenêtres et villages allumés
      gc.globalCompositeOperation = 'lighter'; const vl = o.vl;
      for (let q = 0; q < vl.length; q += 2) if (vl[q + 1] > oy) gc.fillStyle = 'rgba(255,206,120,' + (0.85 * NK).toFixed(3) + ')', gc.fillRect(vl[q] - 0.7, vl[q + 1] - oy - 0.7, 1.6, 1.6);
      gc.globalCompositeOperation = 'source-over';
    }
    o.g = g; return g;
  } finally { DPR = D0; }
}
function miniBase(ctx, x, y, w, h, G, S, k, now, clock) {
  G = G || window.HTG; S = S || lastS; k = +k | 0; w = +w; h = +h;
  if (!ctx || !G || !G.BASES || !S || !S.bases || !(w > 4) || !(h > 4) || k < 0 || k >= G.BASES.length) return false;
  now = now || Date.now(); clock = clock != null ? +clock : performance.now() / 1000;
  if (clock !== lastMiniClock) { FRN2++; lastMiniClock = clock; mbBuilt = 0; mbT0 = performance.now(); }
  const b = S.bases[k]; if (!b) return false;
  const base = G.BASES[k], th = TH[base.theme] ? base.theme : 'sea', P = TH[th], open = mbOpen(S, k);
  const tr = ctx.getTransform ? ctx.getTransform() : null, dprm = Math.min(3, tr ? Math.abs(tr.a) || 1 : (window.devicePixelRatio || 1));
  const dep0 = depth, KS = { DPR, TINT, GQ, NK, NQ, u: LT.u, eve: LT.eve, star: LT.star, h: LT.h, curTh, spr, WS, nowClock, MINI };
  let ok = true;
  try {
    MINI = 1; nowClock = clock;
    miniLight(G, k, now);
    const o = mbRaw(G, S, b, k, w, h, dprm);
    sv(ctx); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (!o) { // en attente de construction : ciel et sol de la base
      const Gr = gradeAt(GQ, LT.eve);
      ctx.fillStyle = vgrad(ctx, y, y + h, [P.sky[0], P.sky[2], P.ground, P.ground2]); ctx.fillRect(x, y, w, h);
      if (GQ > 0) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = Gr.mid; ctx.fillRect(x, y, w, h); ctx.globalCompositeOperation = 'source-over'; }
      rs(ctx); return true;
    }
    const s = o.s, HV = (o.oy || 0) + h / s, g = mbGraded(o, w, h, dprm);
    ctx.drawImage(g.cv, x, y, w, h);
    ctx.translate(x, y); ctx.scale(s, s); ctx.translate(0, -(o.oy || 0));
    DPR = s * dprm; curTh = th; spr = MINISPR; if (MINISPR.size > 400) MINISPR.clear();
    const hz = o.hz;
    // nuages qui dérivent, oiseaux ; la nuit : feux d'obstacle qui clignotent
    if (GQ < 14) { ctx.fillStyle = 'rgba(255,255,255,1)'; for (let q = 0; q < 3; q++) { const span = MBW + 140, xx = ((q * 151 + clock * (5 + q * 2)) % span) - 70, yy = (o.oy || 0) + 12 + q * 16; softCloud(ctx, xx, yy, 0.9 + q * 0.25, (0.55 - 0.1 * q) * (1 - LT.u * 0.8)); } }
    if (NK > 0.05) { const B = o.blink, on = (clock * 0.8) % 1 < 0.5; for (let q = 0; q < B.length; q += 3) if (!B[q + 2] && on) glowAt(ctx, '#ff3b30', B[q], B[q + 1], 4, 0.9 * NK); }
    if (!open) { // brume qui passe lentement, pas d'hélico
      const fa = 1 - 0.6 * LT.u; for (let q = 0; q < 3; q++) { const yy = (o.oy || 0) + (HV - (o.oy || 0)) * (0.25 + q * 0.25), xx = ((clock * (8 + q * 3) + q * 200) % (MBW + 300)) - 150; sv(ctx); ctx.translate(xx, yy); ctx.scale(2.6, 1); ctx.fillStyle = rg(ctx, 0, 0, 60, ['rgba(236,240,246,' + (0.5 * fa).toFixed(3) + ')', 'rgba(236,240,246,' + (0.2 * fa).toFixed(3) + ')', 'rgba(236,240,246,0)']); ctx.fillRect(-60, -60, 120, 120); rs(ctx); }
    } else {
      windOf(G, S, k, now, WINDK[k] || (WINDK[k] = {})); WS = WINDK[k].side;
      TINT = 1;
      for (const r of o.rows) {
        if (r.locked || r.y > HV) continue; const i = r.i;
        const RM = miniModel(G, S, b, k, i), L = (b.rl && b.rl[i]) || 0, tier = L >= 400 ? 3 : L >= 100 ? 2 : L >= 25 ? 1 : 0;
        const sc = Math.round((0.86 + i * 0.035) * 100) / 100 * RM.k, lv = RM.liv || livForRow(G, S, b, i);
        const managed = !!(b.mr && b.mr[i]), runR = !!(b.rr && b.rr[i]);
        const pd = o.pads[i] || { x: MBW - 46, y: LY, r: 13 }, cy = 12.5 * sc;
        const Q = GEO; Q.hx = r.padX; Q.hy = r.padY - cy; Q.dx = pd.x; Q.dy = r.y + pd.y - cy; Q.d1x = Q.dx - 40; Q.d1y = r.y + 17; Q.h1x = Q.hx + 52; Q.h1y = r.y + 54; Q.top = r.y; Q.sc = sc; Q.ty = RM.ty; Q.edge = 58.5;
        let H0 = null, spin = false;
        if (managed || runR) { const T = 9 + i * 0.7, tau = managed ? ((clock / T + i * 0.37) % 1) : clamp(+b.rt[i] || 0, 0, 0.999); H0 = pose(tau, schedOf(1), Q, clock, i * 3); spin = true; }
        const hx = H0 ? H0.x : Q.hx, hy = H0 ? H0.y : Q.hy, dir = H0 ? H0.dir : 1, tilt = H0 ? H0.tilt : 0, bank = H0 ? H0.bank : 0, air = H0 ? H0.air : 0;
        const sp = heliSprite(HELI_COL[i % 10], tier, sc, false, spin, RM.ty, RM.reg, lv, MINISPR, false, missionTypeOf(G, S, b, i)), sh = heliShadow(RM.ty, sc, air);
        // ombre au sol (suit l'altitude), lumières de l'aire la nuit
        const gy = hx <= Q.hx + 4 ? r.padY + 6 : hx >= Q.dx - 4 ? r.y + pd.y + 2 : lerp(r.padY + 6, r.y + pd.y + 2, (hx - Q.hx) / (Q.dx - Q.hx));
        const alt = Math.max(0, gy - (hy + cy)), f = clamp(1 - alt / 80, 0.25, 1);
        ctx.globalAlpha = 0.5 * f; ctx.drawImage(sh.cv, hx + 4 + alt * 0.5 - sh.ox, gy - sh.oy, sh.w, sh.h); ctx.globalAlpha = 1;
        if (NK > 0.1) { for (let q = 0; q < 8; q++) { const a = q / 8 * TAU; glowAt(ctx, '#7dff9a', Q.hx + Math.cos(a) * 22, r.padY + 4 + Math.sin(a) * 5, 3.5, 0.8 * NK); } glowAt(ctx, '#ffd27a', pd.x, r.y + pd.y + 1, 9, 0.5 * NK); }
        if (air && alt < 26 && spin) downwash(ctx, hx, gy - 2, clamp(1 - alt / 26, 0, 1), 1, HT[RM.ty] ? HT[RM.ty].R * sc : 20, clock * 38 + i, clock, i, mbMode(th), P.grass, 4 + alt * 0.5);
        const bob = air ? Math.sin(clock * 3.1 + i) * 0.9 : 0;
        drawHeli(ctx, sp, hx, hy + bob, dir, tilt, spin, clock, i * 3, bank);
      }
    }
    rs(ctx);
  } catch (e) { errOnce('HTR.miniBase', e); ok = false; }
  finally {
    while (depth > dep0) { try { ctx.restore(); } catch (_) { /* rien */ } depth--; }
    DPR = KS.DPR; TINT = KS.TINT; GQ = KS.GQ; NK = KS.NK; NQ = KS.NQ; LT.u = KS.u; LT.eve = KS.eve; LT.star = KS.star; LT.h = KS.h; curTh = KS.curTh; spr = KS.spr; WS = KS.WS; nowClock = KS.nowClock; MINI = KS.MINI;
  }
  return ok;
}
function mbMode(th) { return th === 'city' || th === 'canyon' || th === 'aus' ? 'sand' : th === 'north' || th === 'ice' ? 'spray' : th === 'peak' ? 'snow' : th === 'mount' ? (SZN.snow > 0.3 ? 'snow' : 'grass') : 'grass'; }

/* ---------- n°49 : équilibrage des pales (tracking, balourd, vibration 1/rev) ---------- */
const BLD = { cols: ['#e8453c', '#2f7fd8', '#f2c230'], names: ['Rouge', 'Bleue', 'Jaune'] };
function drawBlades(ctx, W, H, st, t) {
  W = +W; H = +H; if (!ctx || !(W > 40) || !(H > 40)) return false;
  st = st && typeof st === 'object' ? st : {}; t = +t || 0;
  const offs = [0, 1, 2].map(q => { const v = st.offs ? +st.offs[q] : 0; return isFinite(v) ? clamp(v, -30, 30) : 0; }), vib = clamp(+st.vib || 0, 0, 1);
  const dep0 = depth; let ok = true;
  try {
    sv(ctx); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    // atelier au crépuscule : aire de point fixe, projecteurs
    ctx.fillStyle = vgrad(ctx, 0, H, ['#2a3550', '#1d2433', '#141a26']); ctx.fillRect(0, 0, W, H);
    const portrait = H > W * 1.05, vh = portrait ? H * 0.56 : H, vw = portrait ? W : W * 0.56;
    // ----- vue principale : appareil au point fixe, disque rotor vu de trois quarts -----
    const shake = REDUCED ? 0 : vib * 3.2 * Math.sin(t * TAU * 5.1), sway = REDUCED ? 0 : vib * 1.2 * Math.sin(t * TAU * 5.1 + 1.3);
    const s = clamp(Math.min(vw / 122, vh / 80), 0.8, 4.4), cx = vw * 0.5, gy = vh * 0.9;
    ctx.fillStyle = vgrad(ctx, gy - 6, vh, ['#3a4258', '#272d3d']); ctx.fillRect(0, gy - 6, vw, vh - gy + 6);
    ctx.strokeStyle = 'rgba(233,185,73,.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(0, gy + 6); ctx.lineTo(vw, gy + 6); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = rg(ctx, cx, gy - vh * 0.4, vw * 0.7, ['rgba(255,230,180,.16)', 'rgba(255,230,180,0)']); ctx.fillRect(0, 0, vw, vh);
    const sp = heliSprite('#35608f', 1, Math.round(s * 1.35 * 20) / 20, false, true, 'l', 'F-HBAL', ROWLIV[3], BLDSPR);
    const hx = cx + sp.g.hx * 0 - 4 * s, hy = gy - 13 * sp.s + shake * 0.5;
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ell(ctx, hx + 2 * s, gy + 1, 34 * s, 4 * s); ctx.fill();
    ctx.drawImage(sp.cv, hx - sp.ox + sway, hy - sp.oy, sp.w, sp.h);
    // moyeu et plan des bouts de pales (tracking) : une trace par pale, décalée de son écart en mm
    const g = sp.g, Rr = g.R * sp.s * 1.12, mx = hx + g.hx * sp.s + sway, my = hy + g.hy * sp.s - 2 * s, ry = Rr * 0.2, mm = clamp(0.32 * s, 0.35, 1.3);
    ctx.fillStyle = 'rgba(200,210,225,.08)'; ell(ctx, mx, my, Rr, ry); ctx.fill();
    for (let q = 0; q < 3; q++) { const dy = -offs[q] * mm; ctx.strokeStyle = hexA(BLD.cols[q], 0.75); ctx.lineWidth = 1.3; ell(ctx, mx, my + dy, Rr, ry); ctx.stroke(); }
    const om = t * 9.5; // pales (rotation lente apparente : stroboscope)
    for (let q = 0; q < 3; q++) { const a = om + q * TAU / 3, ex = Math.cos(a) * Rr, ey = Math.sin(a) * ry - offs[q] * mm * (0.5 + 0.5 * Math.abs(Math.cos(a)));
      ctx.strokeStyle = 'rgba(28,32,40,.85)'; ctx.lineWidth = 2.2 * Math.max(1, s * 0.6); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + ex, my + ey); ctx.stroke();
      ctx.fillStyle = BLD.cols[q]; circ(ctx, mx + ex, my + ey, 2.2 * Math.max(1, s * 0.55)); ctx.fill(); }
    ctx.fillStyle = '#2a2f37'; circ(ctx, mx, my, 3 * Math.max(1, s * 0.5)); ctx.fill();
    // ----- panneau de tracking : cible de référence et position des bouts de pales -----
    const px = portrait ? 12 : vw + 10, py = portrait ? vh + 8 : 12, pw = portrait ? (W - 36) * 0.56 : W - vw - 22, ph = portrait ? H - vh - 20 : (H - 36) * 0.56;
    const panel = (x0, y0, w0, h0, title) => {
      rr(ctx, x0, y0, w0, h0, 10); ctx.fillStyle = 'rgba(246,239,227,.96)'; ctx.fill(); ctx.strokeStyle = 'rgba(233,185,73,.8)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; let f = 12; ctx.font = '700 ' + f + 'px ' + FONT; while (f > 8 && ctx.measureText(title).width > w0 - 16) { f -= 0.5; ctx.font = '700 ' + f + 'px ' + FONT; }
      if (ctx.measureText(title).width <= w0 - 12) ctx.fillText(title, x0 + 8, y0 + 7); return f;
    };
    panel(px, py, pw, ph, 'Tracking des pales (mm)');
    { const ix = px + 30, iw = pw - 44, iy = py + 28, ih = ph - 40, c0 = iy + ih / 2, sc2 = ih / 2 / 17; // ±17 mm (écarts de −15 à +15)
      ctx.fillStyle = 'rgba(29,36,51,.06)'; ctx.fillRect(ix, iy, iw, ih);
      ctx.strokeStyle = 'rgba(29,36,51,.18)'; ctx.lineWidth = 1; ctx.font = '600 9px ' + FONT; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(29,36,51,.6)';
      for (const v of [-15, -10, -5, 0, 5, 10, 15]) { const yy = c0 - v * sc2; ctx.beginPath(); ctx.moveTo(ix, yy); ctx.lineTo(ix + iw, yy); ctx.stroke(); ctx.fillText(v > 0 ? '+' + v : v < 0 ? '−' + -v : '0', ix - 4, yy); }
      ctx.strokeStyle = '#ee7b5b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ix, c0); ctx.lineTo(ix + iw, c0); ctx.stroke(); // cible de référence
      ctx.fillStyle = 'rgba(238,123,91,.14)'; ctx.fillRect(ix, c0 - 1.5 * sc2, iw, 3 * sc2); // tolérance ±1,5 mm
      for (let q = 0; q < 3; q++) { const xx = ix + iw * (q + 0.5) / 3, yy = c0 - clamp(offs[q], -16, 16) * sc2 + (REDUCED ? 0 : Math.sin(t * 17 + q) * 0.6), col = BLD.cols[q];
        ctx.strokeStyle = hexA(col, 0.55); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(xx - iw / 9, yy); ctx.lineTo(xx + iw / 9, yy); ctx.stroke();
        ctx.fillStyle = col; circ(ctx, xx, yy, 4); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); }
    }
    // ----- panneau vibration 1/rev -----
    const qx = portrait ? px + pw + 12 : px, qy = portrait ? py : py + ph + 12, qw = portrait ? W - qx - 12 : pw, qh = portrait ? ph : H - qy - 12;
    panel(qx, qy, qw, qh, 'Vibration 1/rev');
    { const ix = qx + 10, iw = qw - 20, iy = qy + 28, ih = qh - 58, c0 = iy + ih / 2;
      ctx.fillStyle = 'rgba(29,36,51,.06)'; ctx.fillRect(ix, iy, iw, ih);
      ctx.strokeStyle = vib > 0.5 ? '#d1495b' : vib > 0.2 ? '#d99a2a' : '#3f9e55'; ctx.lineWidth = 2; ctx.beginPath();
      for (let xx = 0; xx <= iw; xx += 2) { const v = Math.sin((xx / iw) * TAU * 2.5 - t * TAU * 1.2) * vib * ih * 0.45 + Math.sin(xx * 0.9 + t * 30) * 0.6; if (xx) ctx.lineTo(ix + xx, c0 - v); else ctx.moveTo(ix, c0 - v); }
      ctx.stroke();
      const ips = (vib * 1.0).toFixed(2).replace('.', ','), txt = ips + ' ips';
      ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; let f = 15; ctx.font = '700 ' + f + 'px ' + FONT; while (f > 9 && ctx.measureText(txt).width > iw * 0.6) { f -= 0.5; ctx.font = '700 ' + f + 'px ' + FONT; }
      ctx.fillText(txt, ix, qy + qh - 15);
      const bw = Math.max(20, iw * 0.34), bx = ix + iw - bw; rr(ctx, bx, qy + qh - 20, bw, 9, 4.5); ctx.fillStyle = 'rgba(29,36,51,.12)'; ctx.fill();
      rr(ctx, bx, qy + qh - 20, Math.max(9, bw * vib), 9, 4.5); ctx.fillStyle = vib > 0.5 ? '#d1495b' : vib > 0.2 ? '#e9b949' : '#3f9e55'; ctx.fill(); }
    rs(ctx);
  } catch (e) { errOnce('HTR.drawBlades', e); ok = false; }
  finally { while (depth > dep0) { try { ctx.restore(); } catch (_) { /* rien */ } depth--; } }
  return ok;
}
const BLDSPR = new Map();

/* ===================== art v7.6 : vrai parcours passager (accueil, navette sur rail, salles d'attente, destination vivante) =====================
   Actif seulement avec un moteur v7.6 (HTG.accInfo ou layout().sky.acc) ; sinon le rendu v7.5 reste intact. Chaque champ de layout absent
   est remplacé par un repli conforme au contrat (api-v7.6). Aucun texte dans le décor hors du tableau des départs (codes de 3 lettres,
   inscrit dans labelBoxes). Aucune zone de toucher ajoutée hors de la cabine de l'accueil (pick {kind:'acc'}). */
let ACCM = 0; // mode v7.6 actif pour la frame
const AG = { acc: null, rail: null, W: 0, lv: null };
// v7.7 terminal vertical : niveaux qui font grandir le bâtiment (équipements accueil + bâtiments Boutique)
function termLv(b) {
  const u = (b && b.bup) || {}, g = id => Math.max(0, Math.floor(+u[id] || 0));
  const lv = { eq: Math.min(14, Math.floor(Math.max(0, +((b && b.acc) || 0)) / 10)), term: g('term'), tour: g('tour'), light: g('light'), hang: g('hang'), fuel: g('fuel') };
  lv.key = lv.eq + '.' + lv.term + '.' + lv.tour + '.' + lv.light + '.' + lv.hang + '.' + lv.fuel;
  return lv;
}
const STOPF = new Int8Array(10), STOPAT = new Float64Array(10).fill(-9), GATEAT = new Float64Array(10).fill(-9); // ligne arrêtée / porte d'embarquement ouverte
function seatedFig(c, pv, x, y, clock, ph, sc) { if (!QLT.pers) return; // assis : léger balancement, tête qui bouge, téléphone parfois
  const bob = Math.sin(clock * 1.7 + ph * 9) * 0.35 * sc, tilt = Math.sin(clock * 0.6 + ph * 7) * 0.7 * sc;
  c.fillStyle = pv.p; c.fillRect(x - 1.8 * sc, y - 1.6 * sc, 3.6 * sc, 1.8 * sc); // jambes pliées
  c.fillStyle = pv.t; rr(c, x - 2 * sc, y - 6.4 * sc + bob, 4 * sc, 5.2 * sc, 1.4 * sc); c.fill();
  c.strokeStyle = pv.t; c.lineWidth = 1.3 * sc; c.lineCap = 'round'; c.beginPath();
  c.moveTo(x + 1.6 * sc, y - 5.4 * sc + bob); c.lineTo(x + 3 * sc, y - 2.8 * sc + Math.sin(clock * 2.2 + ph * 5) * 0.4 * sc); c.stroke();
  if ((ph * 10 | 0) % 3 === 0) { c.fillStyle = '#18202a'; c.fillRect(x + 2.7 * sc, y - 3.6 * sc + bob, 1.1 * sc, 1.7 * sc); c.fillStyle = '#bfe0ee'; c.fillRect(x + 2.9 * sc, y - 3.4 * sc + bob, 0.7 * sc, 1.2 * sc); }
  c.fillStyle = pv.sk; circ(c, x + tilt, y - 8 * sc + bob, 1.7 * sc); c.fill();
  c.fillStyle = pv.hr || '#3a2a20'; c.beginPath(); c.arc(x + tilt, y - 8.4 * sc + bob, 1.75 * sc, PI, TAU); c.fill();
}
const TERM_K = 0.7; // terminal affiné (retour Julien : trop large) : 56 px au lieu de 80, place rendue aux lignes et au décor
function termGeo(row) { return { x: 2, y: row.y, w: 56, h: RH }; } // étage-porte : colonne fine du terminal, alignée sur la ligne
function accOn(G, Lo) { return !!(NOTERM && ((G && typeof G.accInfo === 'function') || (Lo && Lo.sky && Lo.sky.acc))); }
const okR = r => r && isFinite(r.x) && isFinite(r.y) && r.w > 0 && r.h > 0;
function accGeo(Lo) {
  const a = Lo && Lo.sky && Lo.sky.acc, h = (Lo && Lo.head) || 132;
  const g = okR(a) ? { x: 2, y: +a.y, w: 56, h: +a.h } : { x: 2, y: h - 56, w: 56, h: 56 }; // bord gauche commun x=2
  g.btn = a && okR(a.btn) ? { x: 4, y: +a.btn.y, w: 56, h: +a.btn.h } : { x: 2, y: g.y - 28, w: 56, h: 42 };
  return g;
}
function waitGeo(row) { const w = row && row.wait; return okR(w) ? w : { x: 20, y: row.y + 6, w: 60, h: 46 }; }
function destGeo(row, W) { const d = row && row.dest; if (okR(d)) return d; const x = Math.round(W * 0.6); return { x, y: row.y + 4, w: W - x, h: 72 }; }
function railGeo(Lo) {
  const r = Lo && Lo.rail; let y1 = Lo.head;
  for (const row of Lo.rows) if (!row.locked) y1 = row.y + RH - 10;
  if (r && isFinite(r.x) && isFinite(r.y0) && isFinite(r.y1) && r.y1 > r.y0) return { x: 8, y0: +r.y0, y1: +r.y1 }; // gaine alignée sur le noyau du terminal
  return { x: 8, y0: Lo.head - 4, y1 };
}
// ---------- état du parcours (par base) ----------
const WR = []; for (let k = 0; k < 10; k++) WR.push({ n: 2 + (k % 3), q: 1, qs: k * 11 + 3, bs: k * 11, wk: [], lastB: new Float32Array(4).fill(-1), dropT: -9, wave: -9 });
const MOV = { st: 0, y: 0, t: 0, tgt: -1, load: 0, seed: 1, bk: -1, rr: 0, dir: 1, v: 0 };
const ACCS = { bk: -1, L: -1, eq: -1, taxi: -20, walk: [] };
function wrReset(bk) { for (let k = 0; k < 10; k++) { const w = WR[k]; w.n = 2 + ((k + bk) % 3); w.q = 1; w.wk.length = 0; w.lastB.fill(-1); } MOV.st = 0; MOV.t = 0; MOV.tgt = -1; MOV.load = 0; MOV.bk = bk; MOV.y = -1; for (let i = 0; i < 10; i++) DL[i] = null; }
// ---------- sprites (en cache) ----------
const A76 = new Map();
function a76(key, w, h, fn) { key += '@' + DPR; let o = A76.get(key); if (o) return o; o = mk(w, h); fn(o.c, w, h); A76.set(key, o); if (A76.size > 220) { const k0 = A76.keys().next().value; A76.delete(k0); } return o; }
const WOODY = th => th === 'mount' || th === 'peak' || th === 'south';
// gaine d'ascenseur du terminal : noyau béton, fente vitrée, guides, palier à chaque étage (tronçon de 128 px)
function railTile(th) {
  return a76('lift' + th, 20, 128, (c) => {
    const wd = WOODY(th);
    c.fillStyle = 'rgba(30,22,40,.22)'; c.fillRect(17, 0, 3, 128);
    c.fillStyle = lgrad(c, 1, 0, 18, 0, wd ? '#a97c50' : th === 'north' ? '#dfe5e9' : '#f0e7d6', wd ? '#6e4a2c' : th === 'north' ? '#9aa7b1' : '#c3b49c'); c.fillRect(1, 0, 17, 128);
    c.fillStyle = vgrad(c, 0, 128, ['rgba(38,58,74,.92)', 'rgba(24,38,50,.92)']); c.fillRect(4, 0, 11, 128); // fente vitrée
    c.fillStyle = 'rgba(170,215,240,.28)'; poly(c, [5, 128, 8, 128, 13, 0, 10, 0]); c.fill();
    c.fillStyle = '#59636b'; c.fillRect(5.2, 0, 0.8, 128); c.fillRect(12.8, 0, 0.8, 128); // guides
    c.fillStyle = wd ? '#5a3c22' : '#4b5560'; c.fillRect(1, 0, 17, 2.4); c.fillRect(1, 60, 17, 2); // dalles d'étage
    c.fillStyle = '#ffd98a'; c.fillRect(8.4, 4.6, 2.2, 1.4); // voyant de palier
  });
}
// étage-porte d'embarquement du terminal vertical (un par ligne) : intérieur vu à travers la vitre ; ox, oy : coin haut gauche de termGeo vitrée surélevée (quai de la navette), escalier vers l'aire ; ox, oy : origine (coin haut gauche de wait)
function termMat(th, P) { // matériaux du terminal selon la base (12 thèmes, même géométrie)
  if (th === 'mount' || th === 'peak' || th === 'south') return { frame: '#5a3c22', slab: ['#8a5a34', '#5a3c22'], wall: ['#e8d2ae', '#c19a68'], wood: 1, snow: th !== 'south' };
  if (th === 'city') return { frame: '#3d4658', slab: ['#46536a', '#232c3e'], wall: ['#e9e2d2', '#c9bda6'], glass: 1 };
  if (th === 'north') return { frame: '#7d8a94', slab: ['#5d6870', '#39434c'], wall: ['#eef1f3', '#c2c9cf'], rig: 1 };
  if (th === 'ice' || th === 'canyon' || th === 'aus') return { frame: '#4a4038', slab: ['#6b5a4c', '#453a30'], wall: ['#efe4d2', '#cbb69a'] };
  return { frame: '#54606c', slab: ['#3d4a63', '#232e42'], wall: ['#f8eeda', '#e4cda8'] };
}
function waitBack(th, P, w, lv) {
  const M = termMat(th, P), e = lv ? lv.eq : 0, tL = lv ? lv.term : 0, trim = tL > 0 ? prestCol(tL) : P.accent;
  return a76('gateB' + th + '|' + e + '|' + tL, w + 4, RH, (c) => {
    c.translate(2, 0);
    // ombre portée du bâtiment sur l'aire, à droite
    c.fillStyle = 'rgba(30,22,40,.18)'; c.fillRect(w - 1, 8, 4, RH - 12);
    // noyau d'ascenseur (gauche) : gaine vitrée continue, porte palière de l'étage
    c.fillStyle = lgrad(c, 0, 0, 18, 0, M.wall[0], M.wall[1]); c.fillRect(0, 0, 18, RH);
    c.fillStyle = vgrad(c, 0, RH, ['rgba(38,58,74,.94)', 'rgba(22,36,48,.94)']); c.fillRect(3, 0, 11, RH);
    c.fillStyle = 'rgba(170,215,240,.25)'; poly(c, [4, RH, 7, RH, 12, 0, 9, 0]); c.fill();
    c.fillStyle = '#59636b'; c.fillRect(4.4, 0, 0.8, RH); c.fillRect(11.8, 0, 0.8, RH);
    c.strokeStyle = 'rgba(220,232,240,.55)'; c.lineWidth = 0.6; c.strokeRect(3.4, 18, 10.2, 34); // porte palière
    c.beginPath(); c.moveTo(8.5, 18); c.lineTo(8.5, 52); c.stroke();
    c.fillStyle = '#ffd98a'; c.fillRect(7.4, 13.6, 2.2, 1.6);
    // hall de la porte : mur du fond chaud, sol, plafond à caissons et suspensions
    c.fillStyle = vgrad(c, 6, 52, M.wood ? ['#e2c8a2', '#b88f62'] : ['#f3e6ca', '#d8bf96', '#c2a87e']); c.fillRect(18, 6, w - 18, 46);
    if (M.wood) { c.fillStyle = 'rgba(110,70,30,.18)'; for (let y = 9; y < 52; y += 3.4) c.fillRect(18, y, w - 18, 0.6); }
    if (M.rig) { c.fillStyle = 'rgba(90,105,118,.22)'; for (let x = 20; x < w; x += 4) c.fillRect(x, 6, 0.7, 46); }
    c.fillStyle = 'rgba(120,90,50,.16)'; c.fillRect(18, 40, w - 18, 12);
    c.fillStyle = vgrad(c, 48, 52, ['#e8e0d0', '#b8ab94']); c.fillRect(18, 48, w - 18, 4); // sol brillant
    c.fillStyle = 'rgba(255,214,150,.4)'; c.fillRect(20, 49.4, w - 24, 0.9);
    for (const lx of [30, 48, 64]) { c.strokeStyle = 'rgba(80,60,40,.5)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(lx, 6); c.lineTo(lx, 10); c.stroke();
      c.fillStyle = '#ffe2a8'; circ(c, lx, 11.2, 1.5); c.fill(); c.fillStyle = 'rgba(255,214,140,.3)'; circ(c, lx, 11.2, 2.9); c.fill(); }
    if (e >= 13) { // mezzanine éclairée sous le plafond (étage gagné)
      c.fillStyle = 'rgba(255,224,170,.75)'; c.fillRect(19, 7, w - 21, 5);
      c.strokeStyle = M.frame; c.lineWidth = 0.6; c.beginPath(); c.moveTo(19, 12.4); c.lineTo(w - 2, 12.4);
      for (let x = 21; x < w - 2; x += 4) { c.moveTo(x, 9); c.lineTo(x, 12.4); } c.stroke(); }
    // écran des départs de la porte, horloge
    const bw = e >= 7 ? 30 : 20;
    rr(c, 46 - bw / 2, 15, bw, 9, 1); c.fillStyle = '#141c26'; c.fill();
    c.fillStyle = '#ffb22e'; for (let k = 0; k < 3; k++) c.fillRect(46 - bw / 2 + 2, 16.8 + k * 2.2, bw * (0.55 - k * 0.1), 1);
    c.fillStyle = '#3fd27a'; c.fillRect(46 + bw / 2 - 4, 16.8, 2, 1);
    circ(c, 24, 19, 2.8); c.fillStyle = '#fbfaf6'; c.fill(); c.strokeStyle = M.frame; c.lineWidth = 0.6; c.stroke();
    c.beginPath(); c.moveTo(24, 19); c.lineTo(24, 17.1); c.moveTo(24, 19); c.lineTo(25.3, 19.7); c.stroke();
    // comptoir de porte + agent (animé à part), bornes d'enregistrement
    c.fillStyle = '#6d4f37'; c.fillRect(62, 42, 15, 7); c.fillStyle = '#f6efe3'; c.fillRect(62, 41.2, 15, 1.4);
    c.fillStyle = trim; c.fillRect(62, 44.6, 15, 1.2);
    if (e >= 1) for (const kx of [21, 25.5]) { c.fillStyle = '#e9edf0'; rr(c, kx, 40, 3.4, 9, 0.8); c.fill(); c.fillStyle = '#2f6db0'; c.fillRect(kx + 0.7, 41.2, 2, 2.6); }
    if (e >= 4) { const sx = 20; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { c.fillStyle = ['#e94f37', '#f4c430', '#2bb39a', '#8b5cf6'][(r + k) % 4]; c.fillRect(sx + k * 2.6, 26 + r * 3.4, 1.8, 2); }
      c.fillStyle = '#8a6a4a'; for (let r = 0; r < 3; r++) c.fillRect(sx - 0.4, 28.2 + r * 3.4, 11, 0.6); } // boutique de la porte
    if (e >= 8) { c.fillStyle = 'rgba(201,162,74,.9)'; c.fillRect(52, 24, 13, 1.2); c.fillStyle = '#141518'; rr(c, 53, 44, 11, 4, 1); c.fill(); } // salon VIP
    for (const px of [20, w - 4]) { c.fillStyle = '#8a6a4a'; c.fillRect(px - 2, 44, 4, 5); c.fillStyle = '#4f8a45'; circ(c, px, 41.5, 3.2); c.fill(); c.fillStyle = '#6fae58'; circ(c, px - 1, 40.6, 1.7); c.fill(); }
    // dalle d'étage (nez de dalle, liseré aux couleurs / prestige, pastilles de niveau)
    c.fillStyle = vgrad(c, 52, 60, M.slab); c.fillRect(0, 52, w + 2, 8);
    c.fillStyle = trim; c.fillRect(0, 58.2, w + 2, 1.8);
    c.fillStyle = 'rgba(255,226,180,.45)'; c.fillRect(0, 52.4, w + 2, 0.7);
    if (tL > 0) lvlPips(c, 22, 55.6, tL, prestCol(tL));
    if (e >= 5) { // terrasse sur la dalle : garde-corps et parasol
      c.strokeStyle = 'rgba(230,238,244,.85)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(20, 47); c.lineTo(58, 47);
      for (let x = 20; x <= 58; x += 4.6) { c.moveTo(x, 47); c.lineTo(x, 52); } c.stroke();
      c.fillStyle = P.accent; poly(c, [34, 44, 40, 40.6, 46, 44]); c.fill(); c.fillStyle = '#59636b'; c.fillRect(39.6, 43, 0.8, 9); }
    // niveau bas : salle d'exploitation / café / bagages, en retrait sous la dalle (équipage devant)
    c.fillStyle = vgrad(c, 60, 122, M.wood ? ['#c9a67c', '#8a6238'] : ['#e9dcc2', '#bfae8e']); c.fillRect(18, 60, w - 18, 62);
    c.fillStyle = 'rgba(70,90,105,.28)'; c.fillRect(20, 66, w - 24, 34); // baie vitrée du rez-de-chaussée
    c.fillStyle = 'rgba(255,214,150,.35)'; c.fillRect(20, 92, w - 24, 8);
    for (let x = 20; x <= w - 4; x += 12) { c.fillStyle = M.frame; c.fillRect(x - 0.5, 66, 1, 34); }
    c.fillStyle = M.frame; c.fillRect(20, 82, w - 24, 0.8);
    // bureaux, écrans d'exploitation, casiers équipage
    for (const dx of [26, 42]) { c.fillStyle = '#5d6a72'; c.fillRect(dx, 94, 13, 3); c.fillStyle = '#18202a'; c.fillRect(dx + 2, 88, 6, 4.6); c.fillStyle = '#7fd1ff'; c.fillRect(dx + 2.6, 88.6, 4.8, 0.7); c.fillRect(dx + 2.6, 90, 3.4, 0.7); }
    for (let k = 0; k < 4; k++) { c.fillStyle = ['#3d7fd6', '#c0392b', '#2e7a5a', '#e0a514'][k]; c.fillRect(64 + k * 3.6, 86, 3, 12); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(64.6 + k * 3.6, 88, 1.8, 0.6); }
    if (e >= 3) { const ax = 20, aw = 22; for (let k = 0; k < 6; k++) { c.fillStyle = k % 2 ? '#fbfaf6' : P.accent; poly(c, [ax + k * aw / 6, 62, ax + (k + 1) * aw / 6, 62, ax + (k + 1) * aw / 6 + 0.6, 65.4, ax + k * aw / 6 + 0.6, 65.4]); c.fill(); } } // café : store
    if (e >= 6) { c.fillStyle = '#2b2f36'; c.fillRect(24, 114, 40, 3.4); c.fillStyle = 'rgba(255,255,255,.18)'; for (let x = 25; x < 63; x += 4) c.fillRect(x, 114.4, 2, 0.7); } // tapis à bagages
    if (e >= 11) for (const px of [22, 74]) { c.fillStyle = '#8a6a4a'; c.fillRect(px - 2, 116, 4, 5); c.fillStyle = '#4f8a45'; circ(c, px, 113.5, 3); c.fill(); }
    // poteaux de la dalle, terrasse équipage, socle
    for (const px of [18, 48, w - 3]) { c.fillStyle = lgrad(c, px, 0, px + 4, 0, M.wall[0], M.wall[1]); c.fillRect(px, 60, 4, 62); c.fillStyle = 'rgba(40,30,20,.22)'; c.fillRect(px + 3.2, 60, 0.8, 62); }
    c.strokeStyle = 'rgba(230,238,244,.7)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(18, 102); c.lineTo(w - 1, 102);
    for (let x = 20; x < w; x += 6) { c.moveTo(x, 102); c.lineTo(x, 108); } c.stroke(); // garde-corps de la terrasse équipage
    c.fillStyle = vgrad(c, 120, RH, ['#cfc5b3', '#a69c8a']); c.fillRect(0, 120, w + 2, RH - 120);
    c.fillStyle = M.rig ? '#e0a800' : trim; c.fillRect(0, 120, w + 2, 1.6);
    if (M.rig) { c.fillStyle = '#1d2228'; for (let x = 0; x < w; x += 8) c.fillRect(x, 120, 4, 1.6); }
    // bandeau d'étage en haut (plafond de l'étage inférieur / toit du dernier) + neige éventuelle
    c.fillStyle = vgrad(c, 0, 6, M.slab); c.fillRect(0, 0, w + 2, 6);
    c.fillStyle = trim; c.fillRect(0, 4.6, w + 2, 1.4);
    if (M.snow) { c.fillStyle = '#ffffff'; rr(c, -1, -1.6, w + 4, 3, 1.4); c.fill(); }
    if (e >= 10) { // verrière : arc vitré sur le hall
      c.fillStyle = 'rgba(190,225,245,.5)'; poly(c, [22, 6, 34, -3, 62, -3, 74, 6]); c.fill();
      c.strokeStyle = M.frame; c.lineWidth = 0.6; c.beginPath(); for (let x = 34; x <= 62; x += 7) { c.moveTo(x, -3); c.lineTo(x - (x - 48) * 0.35, 6); } c.stroke(); }
    sunWash(c, 0, 0, w + 2, RH, 0.1);
  });
}
function waitFront(th, P, w, lv) {
  const M = termMat(th, P), e = lv ? lv.eq : 0, tL = lv ? lv.term : 0, lL = lv ? lv.light : 0, trim = tL > 0 ? prestCol(tL) : P.accent;
  const i = lv ? lv.i : 0, code = lv && lv.code ? lv.code : '';
  return a76('gateF' + th + '|' + e + '|' + tL + '|' + lL + '|' + i + code, w + 30, RH, (c) => {
    c.translate(3, 0);
    // banquettes devant les voyageurs assis
    for (const bx of [24, 52]) { c.fillStyle = M.wood ? '#7a5634' : '#3f5f7a'; rr(c, bx, 45, 20, 3.6, 1); c.fill(); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(bx + 1, 45.4, 18, 0.7);
      c.fillStyle = '#59616a'; c.fillRect(bx + 2, 48.6, 1, 3.4); c.fillRect(bx + 17, 48.6, 1, 3.4); }
    // mur-rideau du hall : reflets, montants, traverse
    c.fillStyle = 'rgba(170,215,240,.15)'; c.fillRect(18, 6, w - 18, 46);
    c.fillStyle = 'rgba(255,255,255,.22)'; for (let k = 0; k < 4; k++) { const x0 = 20 + k * 16; poly(c, [x0, 52, x0 + 5, 52, x0 + 15, 6, x0 + 10, 6]); c.fill(); }
    c.fillStyle = vgrad(c, 6, 15, ['rgba(190,225,250,.36)', 'rgba(190,225,250,0)']); c.fillRect(18, 6, w - 18, 9);
    c.fillStyle = M.frame;
    for (let x = 18; x <= w; x += (w - 18) / 5) c.fillRect(Math.min(w - 1.2, x - 0.6), 6, 1.2, 46);
    c.fillRect(18, 28, w - 18, 0.8); c.fillRect(18, 50.6, w - 18, 1.4);
    // plaque de porte : numéro + code destination (lisible depuis l'aire)
    rr(c, w - 21, 7, 20, 11, 1.6); c.fillStyle = e >= 12 ? '#12283e' : 'rgba(14,24,36,.92)'; c.fill();
    c.strokeStyle = trim; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = '#ffffff'; c.font = '800 8px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('P' + (i + 1), w - 11, 12.6);
    if (code) { c.fillStyle = '#ffb22e'; c.font = '700 4.6px ' + FONT; c.fillText(code, w - 11, 16.4); }
    // porte d'embarquement (vantaux vitrés, ouverts à part quand ça embarque)
    c.fillStyle = 'rgba(40,60,75,.3)'; c.fillRect(w - 13, 20, 12, 32);
    c.strokeStyle = M.frame; c.lineWidth = 1; c.strokeRect(w - 13, 20, 12, 32);
    c.beginPath(); c.moveTo(w - 7, 20); c.lineTo(w - 7, 52); c.stroke();
    c.fillStyle = '#d9dde0'; c.fillRect(w - 8.4, 33, 0.7, 3); c.fillRect(w - 6.3, 33, 0.7, 3);
    // auvent de porte (grandit avec le terminal) + enseigne verticale éclairée
    const can = 10 + Math.min(10, prestStep(Math.max(1, tL)) + (e >= 12 ? 4 : 0));
    c.fillStyle = vgrad(c, 16, 20, M.slab); poly(c, [w - 15, 19.4, w + can, 17.4, w + can, 20, w - 15, 21.4]); c.fill();
    c.fillStyle = trim; c.fillRect(w - 15, 20.6, can + 15, 1);
    if (e >= 12) { rr(c, w + 1, 22, 5.4, 30, 1.4); c.fillStyle = '#12283e'; c.fill(); c.strokeStyle = trim; c.lineWidth = 0.7; c.stroke();
      c.fillStyle = '#ffd98a'; c.font = '800 4.4px ' + FONT; c.textAlign = 'center';
      const word = 'TERMINAL'; for (let k = 0; k < word.length; k++) c.fillText(word[k], w + 3.7, 26 + k * 3.3); }
    // passerelle couverte : de la porte jusqu'au pied de l'aire (marche des passagers)
    const ax = w - 4, ay = 50, bx = w + 22, by = 88;
    c.fillStyle = 'rgba(30,22,40,.2)'; poly(c, [ax + 2, ay + 5, bx + 2, by + 5, bx + 2, by + 8, ax + 2, ay + 8]); c.fill();
    c.fillStyle = 'rgba(170,215,240,.34)'; poly(c, [ax, ay - 13, bx, by - 13, bx, by, ax, ay]); c.fill(); // flanc vitré
    c.fillStyle = 'rgba(255,255,255,.3)'; poly(c, [ax + 4, ay - 2, ax + 8, ay - 2, bx - 4, by - 13, bx - 8, by - 13]); c.fill();
    c.strokeStyle = M.frame; c.lineWidth = 0.9; c.beginPath();
    for (let k = 0; k <= 4; k++) { const u = k / 4, x = ax + (bx - ax) * u, y = ay + (by - ay) * u; c.moveTo(x, y - 13); c.lineTo(x, y); } c.stroke();
    c.fillStyle = vgrad(c, ay - 16, by - 10, M.slab); poly(c, [ax - 2, ay - 13, bx + 3, by - 13, bx + 3, by - 10.4, ax - 2, ay - 10.4]); c.fill(); // toit
    c.fillStyle = trim; poly(c, [ax - 2, ay - 10.8, bx + 3, by - 10.8, bx + 3, by - 9.6, ax - 2, ay - 9.6]); c.fill();
    c.fillStyle = '#8d979e'; poly(c, [ax - 1, ay, bx + 2, by, bx + 2, by + 2.4, ax - 1, ay + 2.4]); c.fill(); // tablier
    c.fillStyle = '#59636b'; c.fillRect(bx - 4, by + 2, 2.4, 14); c.fillRect(bx - 6, by + 15, 6.4, 1.6); // appui
    // feux de guidage le long de la passerelle (balisage / éclairage gagné)
    const nL = 2 + Math.min(5, prestStep(Math.max(1, lL)) + (lL > 0 ? 1 : 0));
    for (let k = 0; k < nL; k++) { const u = (k + 0.5) / nL, x = ax + (bx - ax) * u, y = ay + (by - ay) * u;
      c.fillStyle = 'rgba(90,150,255,.4)'; circ(c, x, y + 3.4, 1.7); c.fill(); c.fillStyle = '#cfe0ff'; circ(c, x, y + 3.4, 0.8); c.fill(); }
    if (lL > 0) { // mât d'éclairage d'aire au pied de la passerelle, pastilles de niveau
      c.fillStyle = '#4a545c'; c.fillRect(bx + 5, by - 26, 1.4, 42);
      c.fillStyle = '#2b3238'; rr(c, bx + 1.6, by - 29, 8, 3.4, 1); c.fill();
      c.fillStyle = '#fff1c2'; for (let k = 0; k < 3; k++) c.fillRect(bx + 2.6 + k * 2.4, by - 28.2, 1.6, 1.8);
      lvlPips(c, bx - 2, by + 19, lL, prestCol(lL)); }
  });
}
// ---------- accueil passagers (bas du ciel, à gauche) ----------
const EQX = ['bornes', 'salon', 'cafe', 'boutique', 'terrasse', 'tapis', 'ecran', 'vip', 'aireVip', 'hall'];
function accSprite(th, P, A, eqN, lv) {
  const e = Math.min(eqN, 14), bt = A.btn, tL = lv ? lv.term : 0, twL = lv ? lv.tour : 0, trim = tL > 0 ? prestCol(tL) : P.accent;
  const o = a76('acc' + th + '|' + e + '|' + tL + '|' + twL + '|' + A.x + ',' + A.y + ',' + bt.x + ',' + bt.y, 132, 118, (c) => {
    c.translate(-(A.x - 6), -(A.y - 60)); // coordonnées monde dans le calque (place pour la tour de contrôle)
    const X = A.x, Y = A.y, fl = Y + A.h, hx0 = X + 16, hx1 = X + 56, tall = e >= 10 ? 3 : 0, rf = Y + 8 - tall;
    const wd = WOODY(th);
    // terrasse dallée (bord du belvédère) et muret
    c.fillStyle = 'rgba(30,22,40,.22)'; c.fillRect(X, fl - 5, hx1 - X, 6);
    c.fillStyle = vgrad(c, fl - 7, fl, ['#ece4d4', '#cfc5b3']); c.fillRect(X, fl - 7, hx1 - X, 7);
    c.fillStyle = 'rgba(90,70,50,.18)'; for (let x = X + 2; x < hx1; x += 7) c.fillRect(x, fl - 7, 0.5, 7);
    c.fillStyle = '#a69c8a'; c.fillRect(X, fl - 1.4, hx1 - X, 1.4);
    // noyau du terminal (gauche) : gaine d'ascenseur vitrée qui descend vers les étages-portes
    c.fillStyle = lgrad(c, X - 1, 0, X + 17, 0, wd ? '#a97c50' : '#f0e7d6', wd ? '#6e4a2c' : '#c3b49c'); c.fillRect(X, Y + 14, 16, fl - Y - 14);
    c.fillStyle = vgrad(c, Y + 14, fl, ['rgba(38,58,74,.94)', 'rgba(22,36,48,.94)']); c.fillRect(X + 2.5, Y + 14, 11, fl - Y - 14);
    c.fillStyle = 'rgba(170,215,240,.25)'; poly(c, [X + 3, fl, X + 6, fl, X + 11, Y + 14, X + 8, Y + 14]); c.fill();
    c.fillStyle = '#59636b'; c.fillRect(X + 3.4, Y + 14, 0.8, fl - Y - 14); c.fillRect(X + 10.8, Y + 14, 0.8, fl - Y - 14);
    c.strokeStyle = 'rgba(220,232,240,.55)'; c.lineWidth = 0.6; c.strokeRect(X + 2.4, fl - 34, 10.2, 27);
    c.beginPath(); c.moveTo(X + 7.5, fl - 34); c.lineTo(X + 7.5, fl - 7); c.stroke();
    c.fillStyle = '#ffd98a'; c.fillRect(X + 6.4, fl - 38.4, 2.2, 1.6);
    c.fillStyle = trim; c.fillRect(X, Y + 14, 16, 1.8);
    // hall vitré
    longShadow(c, hx0, fl - 7, hx1 - hx0, fl - 7 - rf, 0.22, 0.6);
    c.fillStyle = vgrad(c, rf, fl - 7, wd ? ['#f0dcc0', '#c9a67c'] : ['#fff3de', '#e7d4b4']); c.fillRect(hx0, rf + 3, hx1 - hx0, fl - 7 - rf - 3);
    // fond du hall : panneaux du mur arrière, suspensions chaudes, sol brillant (lus à travers la vitre)
    c.fillStyle = wd ? 'rgba(110,70,30,.16)' : 'rgba(140,110,70,.14)'; for (let x = hx0 + 5; x < hx1 - 2; x += 5) c.fillRect(x, rf + 3, 0.6, fl - 7 - rf - 3);
    c.fillStyle = 'rgba(255,214,150,.35)'; c.fillRect(hx0, fl - 10, hx1 - hx0, 3);
    for (const lx of [hx0 + 5, hx1 - 5]) { c.strokeStyle = 'rgba(80,60,40,.55)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(lx, rf + 3); c.lineTo(lx, rf + 7); c.stroke();
      c.fillStyle = '#ffe2a8'; circ(c, lx, rf + 8.2, 1.5); c.fill(); c.fillStyle = 'rgba(255,214,140,.3)'; circ(c, lx, rf + 8.2, 2.8); c.fill(); }
    // intérieur : comptoir et agente, voyageurs, équipements
    const iy = fl - 7;
    c.fillStyle = '#6d4f37'; c.fillRect(hx0 + 2, iy - 7, 12, 5); c.fillStyle = '#f6efe3'; c.fillRect(hx0 + 2, iy - 7.6, 12, 1.2); // comptoir
    // agente et voyageurs du hall : dessinés animés dans accDraw (aucun figurant figé)
    if (e >= 2) { for (let k = 0; k < 2; k++) { c.fillStyle = '#5a7a96'; rr(c, hx0 + 3 + k * 6, iy - 3.4, 5, 3, 1); c.fill(); } } // salon climatisé : fauteuils
    if (e >= 4) { const sx = hx1 - 13; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { c.fillStyle = ['#e94f37', '#f4c430', '#2bb39a', '#8b5cf6'][(r + k) % 4]; c.fillRect(sx + k * 2.6, rf + 16 + r * 3.4, 1.8, 2); } c.fillStyle = "#8a6a4a"; for (let r = 0; r < 3; r++) c.fillRect(sx - 0.4, rf + 18.2 + r * 3.4, 11, 0.6); } // boutique
    if (e >= 6) { c.fillStyle = '#2b2f36'; c.fillRect(hx0 + 15, iy - 2.2, hx1 - hx0 - 17, 2.2); } // tapis à bagages (valises animées à part)
    if (e >= 8) { c.fillStyle = 'rgba(201,162,74,.85)'; c.fillRect(hx1 - 13, iy - 13, 11, 1.2); c.fillStyle = '#141518'; rr(c, hx1 - 12, iy - 4, 9, 3.4, 1); c.fill(); } // salon VIP
    // vitrage et montants
    c.fillStyle = 'rgba(160,210,240,.2)'; c.fillRect(hx0, rf + 3, hx1 - hx0, iy - rf - 3);
    c.fillStyle = vgrad(c, rf + 3, rf + 12, ['rgba(190,225,250,.4)', 'rgba(190,225,250,0)']); c.fillRect(hx0, rf + 3, hx1 - hx0, 9); // reflet du ciel en haut des baies
    c.fillStyle = 'rgba(255,255,255,.3)'; for (let x0 = hx0 + 2; x0 < hx1; x0 += 14) { poly(c, [x0, iy, x0 + 4, iy, x0 + 12, rf + 3, x0 + 8, rf + 3]); c.fill(); }
    c.fillStyle = 'rgba(255,244,214,.5)'; poly(c, [hx0 + 7, iy, hx0 + 9, iy, hx0 + 15, rf + 3, hx0 + 13.4, rf + 3]); c.fill(); // éclat du soleil sur une baie
    c.fillStyle = wd ? '#5a3c22' : '#4b5560';
    for (let x = hx0; x <= hx1 + 0.1; x += (hx1 - hx0) / 4) c.fillRect(Math.min(hx1 - 1, x - 0.5), rf + 3, 1, iy - rf - 3);
    c.fillRect(hx0, iy - 1, hx1 - hx0, 1); c.fillRect(hx0, rf + 13, hx1 - hx0, 0.8);
    // porte et auvent d'entrée
    const dx = Math.round((hx0 + hx1) / 2) - 1; c.fillStyle = 'rgba(40,60,75,.28)'; c.fillRect(dx - 4.5, iy - 12, 9, 12);
    c.strokeStyle = '#4b5560'; c.lineWidth = 0.7; c.strokeRect(dx - 4.5, iy - 12, 9, 12); c.beginPath(); c.moveTo(dx, iy - 12); c.lineTo(dx, iy); c.stroke();
    c.fillStyle = '#d9dde0'; c.fillRect(dx - 1.6, iy - 6.6, 0.6, 2.4); c.fillRect(dx + 1, iy - 6.6, 0.6, 2.4);
    c.fillStyle = 'rgba(30,22,40,.25)'; c.fillRect(dx - 7, iy - 13, 14, 2.4);
    const canW = 8 + Math.min(9, prestStep(Math.max(1, tL)) * 0.8 + (e >= 12 ? 3 : 0));
    c.fillStyle = trim; poly(c, [dx - canW, iy - 15.4, dx + canW, iy - 15.4, dx + canW - 1, iy - 13, dx - canW + 1, iy - 13]); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(dx - canW + 0.4, iy - 15.2, canW * 2 - 0.8, 0.5);
    // toit plat débordant, bandeau couleur de la base, pictogramme hélicoptère
    rr(c, hx0, rf, hx1 - hx0, 4, 1); c.fillStyle = vgrad(c, rf, rf + 4, wd ? ['#4a3324', '#2b1d14'] : ['#36405a', INK]); c.fill();
    c.fillStyle = trim; c.fillRect(hx0, rf + 2.6, hx1 - hx0, 1.4); c.fillStyle = 'rgba(255,226,180,.45)'; c.fillRect(hx0 + 0.4, rf + 0.4, hx1 - hx0 - 0.8, 0.6);
    if (tL > 0) lvlPips(c, hx0 - 1, rf + 6.6, tL, prestCol(tL));
    c.fillStyle = vgrad(c, rf + 4, rf + 8, [SHC + '.3)', SHC + '0)']); c.fillRect(hx0, rf + 4, hx1 - hx0, 4);
    // tableau des départs (cadre ; lignes allumées à part)
    const big = e >= 7, bw = big ? hx1 - hx0 - 4 : 26, bx = Math.round((hx0 + hx1) / 2 - bw / 2), by = rf + 5.4, bh = big ? 9 : 7.4;
    rr(c, bx - 0.8, by - 0.8, bw + 1.6, bh + 1.6, 1.2); c.fillStyle = '#59616a'; c.fill(); rr(c, bx, by, bw, bh, 0.8); c.fillStyle = '#10161d'; c.fill();
    // équipements extérieurs
    if (e >= 1) for (const kx of [hx1 - 4, hx1 - 8.5]) { c.fillStyle = '#e9edf0'; rr(c, kx - 1.6, iy - 8, 3.2, 8, 0.8); c.fill(); c.fillStyle = '#2f6db0'; c.fillRect(kx - 1, iy - 7, 2, 2.4); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(kx + 1, iy - 8, 0.6, 8); } // bornes d'enregistrement
    if (e >= 2) for (const ax of [hx0 + 4, hx0 + 11]) { c.fillStyle = '#c9cfd4'; c.fillRect(ax, rf - 3, 5, 3); c.fillStyle = '#7d868e'; circ(c, ax + 2.5, rf - 1.5, 1); c.fill(); } // climatiseurs
    if (e >= 3) { const ax = hx0 + 1, aw = 13; for (let k = 0; k < 5; k++) { c.fillStyle = k % 2 ? '#fbfaf6' : P.accent; poly(c, [ax + k * aw / 5, rf + 14, ax + (k + 1) * aw / 5, rf + 14, ax + (k + 1) * aw / 5 + 0.6, rf + 17, ax + k * aw / 5 + 0.6, rf + 17]); c.fill(); } } // café-comptoir : store
    if (e >= 5) { c.strokeStyle = '#d9dde0'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(hx0 - 2, rf - 3.4); c.lineTo(hx1 + 2, rf - 3.4); for (let x = hx0 - 2; x <= hx1 + 2; x += 4) { c.moveTo(x, rf - 3.4); c.lineTo(x, rf); } c.stroke(); // terrasse panoramique
      c.fillStyle = '#59616a'; c.fillRect(hx1 - 4, rf - 6, 0.8, 6); c.fillRect(hx1 - 6, rf - 7, 4, 1.6); }
    if (e >= 9) { c.fillStyle = '#b3202a'; c.fillRect(dx - 3, iy, 6, fl - iy - 1.4); c.fillStyle = '#c9a24a'; for (const px of [dx - 5, dx + 5]) { c.fillRect(px - 0.4, iy - 4, 0.8, 4); circ(c, px, iy - 4.4, 0.8); c.fill(); } } // aire VIP : tapis rouge
    if (e >= 10) { c.fillStyle = 'rgba(190,225,245,.8)'; poly(c, [hx0 + 6, rf, hx0 + 12, rf - 5, hx1 - 12, rf - 5, hx1 - 6, rf]); c.fill(); c.strokeStyle = '#4b5560'; c.lineWidth = 0.6; c.stroke(); c.beginPath(); for (let x = hx0 + 12; x <= hx1 - 12; x += 4) { c.moveTo(x, rf - 5); c.lineTo(x - (x - (hx0 + hx1) / 2) * 0.1, rf); } c.stroke(); } // hall vitré agrandi : verrière
    if (e >= 11) for (const px of [X + 3, hx1 - 3]) { c.fillStyle = '#8a6a4a'; c.fillRect(px - 2, fl - 12, 4, 5); c.fillStyle = '#4f8a45'; circ(c, px, fl - 14, 3); c.fill(); } // jardinières
    // tour de contrôle sur le noyau du terminal : fût, vigie vitrée, radar, antenne (plus haute avec le niveau Tour)
    { const tw = prestStep(Math.max(1, twL)), th2 = 26 + (twL > 0 ? tw * 3.2 : 0) + Math.min(8, e * 0.5), vx = X + 8, vy = Y + 14, top = vy - th2;
      c.fillStyle = lgrad(c, vx - 5, 0, vx + 5, 0, wd ? '#c9a67c' : '#f4eedd', wd ? '#8a6238' : '#b7ab93');
      poly(c, [vx - 5.4, vy, vx + 5.4, vy, vx + 3.6, top + 9, vx - 3.6, top + 9]); c.fill();
      c.fillStyle = 'rgba(40,60,80,.55)'; for (let yy = top + 13; yy < vy - 3; yy += 6) c.fillRect(vx - 1, yy, 2, 3);
      c.fillStyle = trim; c.fillRect(vx - 4.4, top + 8.2, 8.8, 1.2);
      poly(c, [vx - 7.4, top + 9, vx + 7.4, top + 9, vx + 5.8, top, vx - 5.8, top]); // vigie trapézoïdale
      c.fillStyle = vgrad(c, top, top + 9, ['#bfe0ee', '#5d87a0', '#2c4a5e']); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; poly(c, [vx - 5, top + 0.6, vx - 3, top + 0.6, vx - 4.4, top + 8.6, vx - 6.2, top + 8.6]); c.fill();
      c.fillStyle = wd ? '#5a3c22' : '#3d4652'; for (const mx of [-5.8, -2, 2, 5.8]) c.fillRect(vx + mx - 0.4, top, 0.8, 9);
      rr(c, vx - 8.2, top - 2.6, 16.4, 2.8, 1); c.fillStyle = vgrad(c, top - 2.6, top + 0.2, wd ? ['#4a3324', '#2b1d14'] : ['#36405a', INK]); c.fill();
      c.fillStyle = twL > 0 ? prestCol(twL) : P.accent; c.fillRect(vx - 8.2, top - 0.6, 16.4, 1);
      c.strokeStyle = '#59616a'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(vx + 4.6, top - 2.6); c.lineTo(vx + 4.6, top - 8); c.moveTo(vx + 2.6, top - 6.2); c.lineTo(vx + 6.6, top - 6.2); c.stroke(); // antenne
      if (twL > 0) lvlPips(c, vx - 7, vy - 2.6, twL, prestCol(twL)); }
    // prix + niveau : plaque au-dessus du terminal, dessinée par l'interface (accUI), aucun bâtiment à côté
    sunWash(c, X - 6, Y - 44, 132, 102, 0.12);
  });
  o.ox = -6; o.oy = -60; return o;
}
// codes de 3 lettres des lignes ouvertes (tableau des départs)
const LCC = new Map();
function lineCode(nm) { let v = LCC.get(nm); if (v === undefined) { v = lineCode0(nm); LCC.set(nm, v); } return v; }
function lineCode0(nm) { const s = String(nm || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(LES?|LA|L'|ILES? DE|CAP|COL DU|COL DE|PLAGE DE|PORT DE|MONT|LAC|BAIE DE)\s+/, '').replace(/[^A-Z]/g, ''); return (s + 'XXX').slice(0, 3); }
function accBoard(th, A, eqN, codes) {
  const e = Math.min(eqN, 14), big = e >= 7, hx0 = A.x + 18, hx1 = A.x + 60, tall = e >= 10 ? 3 : 0, rf = A.y + 8 - tall;
  const bw = big ? hx1 - hx0 - 4 : 26, bx = Math.round((hx0 + hx1) / 2 - bw / 2), by = rf + 5.4, bh = big ? 9 : 7.4;
  return { x: bx, y: by, w: bw, h: bh, big, o: a76('brd' + bw + '|' + bh + '|' + codes.join(','), bw, bh, (c) => {
    const rows = big ? 3 : 2, lh = bh / rows; c.textBaseline = 'middle'; c.textAlign = 'left';
    for (let r = 0; r < rows && r < codes.length; r++) {
      const yy = r * lh + lh / 2 + 0.3; c.font = '700 ' + (big ? 2.9 : 3.2) + 'px ' + FONT; c.fillStyle = '#ffb22e'; c.fillText(codes[r], 1.4, yy);
      c.fillStyle = 'rgba(255,178,46,.55)'; const cw = c.measureText(codes[r]).width; c.fillRect(1.4 + cw + 1.4, yy - 0.3, bw - cw - 9, 0.6);
    }
  }) };
}
function accDraw(c, G, S, b, Lo, W, P, th, clock, dt, y0, y1) {
  const A = AG.acc; if (!A || A.y + A.h + 8 < y0) return;
  const eqN = accEq(G, S, b);
  const o = tintOf(accSprite(th, P, A, eqN, AG.lv)); c.drawImage(o.cv, A.x + (o.ox || -6), A.y + (o.oy || -14), o.w, o.h);
  { const br = S && S.co && S.co.brand && S.co.brand.set ? S.co.brand : null; // tranche D : enseigne de la compagnie
    if (br) { const sx = A.x + 17, sy2 = A.y + 42, sw = 38;
      rr(c, sx, sy2, sw, 11, 2); c.fillStyle = 'rgba(10,24,40,.94)'; c.fill();
      c.fillStyle = br.c1; c.fillRect(sx, sy2, sw, 2); c.fillStyle = br.c2; c.fillRect(sx, sy2 + 9, sw, 2);
      brandLogo(c, br.logo, sx + 6, sy2 + 5.5, 4, br.c1, br.c2);
      c.fillStyle = '#f8f6f0'; c.font = '800 6.5px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText((br.name || 'Compagnie').toUpperCase(), sx + 12, sy2 + 5.8, sw - 14); } }
  const e = Math.min(eqN, 14), hx0 = A.x + 16, hx1 = A.x + 56, tall = e >= 10 ? 3 : 0, rf = A.y + 8 - tall, iy = A.y + A.h - 7, dxr = Math.round((hx0 + hx1) / 2) - 1;
  // tableau des départs : codes des lignes ouvertes qui défilent, voyant vert qui clignote
  { const codes = []; const base = G.BASES[b.k]; for (const r of Lo.rows) if (!r.locked) codes.push(lineCode(base.routes[r.i]));
    if (codes.length) { const rows = e >= 7 ? 3 : 2, k0 = Math.floor(clock / 3.2) % codes.length, sh = []; for (let r = 0; r < rows; r++) sh.push(codes[(k0 + r) % codes.length]);
      const B = accBoard(th, A, eqN, sh); c.drawImage(B.o.cv, B.x, B.y, B.w, B.h); lbAdd(B.x, B.y, B.w, B.h, 'departs', 1);
      if ((clock * 1.3) % 1 < 0.6) { c.fillStyle = '#3fd27a'; c.fillRect(B.x + B.w - 3, B.y + B.h / rows / 2 - 0.4, 1.6, 1); } } }
  // drapeau de la base qui flotte (mât sur le toit)
  { const mx = hx0 - 1, top = Math.max(A.y + 2, rf - 13); c.fillStyle = '#9aa2a8'; c.fillRect(mx - 0.4, top, 0.8, rf - top + 1);
    const wv = clock * 5; c.fillStyle = P.accent; c.beginPath(); c.moveTo(mx + 0.4, top + 0.4);
    for (let k = 1; k <= 4; k++) c.lineTo(mx + 0.4 + k * 2.2, top + 0.4 + Math.sin(wv - k) * 0.6 * k / 4);
    for (let k = 4; k >= 0; k--) c.lineTo(mx + 0.4 + k * 2.2, top + 4.6 + Math.sin(wv - k) * 0.6 * k / 4); c.closePath(); c.fill();
    c.fillStyle = '#ffffff'; c.fillRect(mx + 3.2, top + 2, 2.6, 0.8); }
  // tour de contrôle : contrôleur assis qui travaille (tête/bras animés), radar tournant, voyant rouge
  { const twL = AG.lv ? AG.lv.tour : 0, th2 = 26 + (twL > 0 ? prestStep(twL) * 3.2 : 0) + Math.min(8, e * 0.5), vx = A.x + 8, top = A.y + 14 - th2;
    const bob = Math.sin(clock * 1.9) * 0.3;
    c.fillStyle = '#22324f'; rr(c, vx - 2, top + 5.4 + bob, 4, 3.6, 1); c.fill();
    c.fillStyle = SKN[3]; circ(c, vx + Math.sin(clock * 0.7) * 0.8, top + 4 + bob, 1.6); c.fill();
    c.fillStyle = '#1d2228'; c.beginPath(); c.arc(vx + Math.sin(clock * 0.7) * 0.8, top + 3.7 + bob, 1.65, PI, TAU); c.fill();
    c.strokeStyle = '#22324f'; c.lineWidth = 1.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(vx + 1.6, top + 6 + bob);
    c.lineTo(vx + 3.6, top + 7.6 + Math.sin(clock * 3.1) * 0.7); c.stroke(); // bras sur la console / radio
    if (twL > 0) { const ra = clock * 1.8; c.strokeStyle = '#e9edf0'; c.lineWidth = 1.4; c.beginPath();
      c.moveTo(vx - 3.4 - Math.cos(ra) * 3.4, top - 3.6 - Math.sin(ra) * 0.9); c.lineTo(vx - 3.4 + Math.cos(ra) * 3.4, top - 3.6 + Math.sin(ra) * 0.9); c.stroke();
      c.fillStyle = '#59636b'; c.fillRect(vx - 3.9, top - 3.4, 1, 1.4); } // radar
    if ((clock * 0.9) % 1 < 0.55) { c.fillStyle = 'rgba(255,70,60,.35)'; circ(c, vx + 4.6, top - 8.4, 3); c.fill(); c.fillStyle = '#ff4d4d'; circ(c, vx + 4.6, top - 8.4, 1.3); c.fill(); } }
  // hall : agente au comptoir (geste de travail), voyageurs qui traversent, voyageur assis
  drawFig(c, STAFF.marsh2, 'marsh', (clock * 0.55) % 1, 8, hx0 + 8, iy - 0.6, PH, 1, 0.66);
  for (let k = 0; k < (W < 360 ? 1 : 2); k++) { const u = (clock * 0.045 + k * 0.47) % 1, dir = k % 2 ? -1 : 1, xx = dir > 0 ? lerp(hx0 + 16, hx1 - 4, u) : lerp(hx1 - 4, hx0 + 16, u);
    drawFig(c, paxOf((k * 11 + 4) % PAX.length), 'walk', (clock * 1.5 + k * 0.4) % 1, 8, xx, iy - 0.4, PH, dir, 0.68); }
  seatedFig(c, paxOf(7), hx0 + 6.5, iy - 2.6, clock, 0.31, 0.72);
  // tapis à bagages : valises qui défilent
  if (e >= 6) { const bx0 = hx0 + 15, bx1 = hx1 - 2; for (let k = 0; k < 3; k++) { const xx = bx0 + (((clock * 6 + k * 9) % (bx1 - bx0)) + (bx1 - bx0)) % (bx1 - bx0); c.fillStyle = ['#c0392b', '#1d8585', '#e9b949'][k]; c.fillRect(xx, iy - 4, 2.6, 2); } }
  // terrasse panoramique : deux silhouettes accoudées
  if (e >= 5) { const tx = hx0 + 6; drawFig(c, paxOf(2), 'marsh', (clock * 0.65) % 1, 8, tx, rf - 0.2, PH, 1, 0.52); } // -51 : une silhouette en terrasse
  // voyageurs qui arrivent : taxi qui dépose (de la gauche, il repart en marche arrière), voyageurs à pied avec valise
  const fl = A.y + A.h - 3, per = 9;
  { const ph = (clock + 3) % per, n = Math.floor((clock + 3) / per), xs = A.x + 6;
    let tx = -30; if (ph < 1.4) tx = lerp(-34, xs, sstep(ph / 1.4)); else if (ph < 4.2) tx = xs; else if (ph < 5.8) tx = lerp(xs, -34, sstep((ph - 4.2) / 1.6));
    if (tx > -30) { const to = taxiSpr(th); c.drawImage(tintOf(to).cv, tx - 11, fl - 8, 22, 9); }
    if (ph > 1.5 && ph < 4.8) for (let k = 0; k < 2; k++) { const s = (ph - 1.6 - k * 0.5) / 2.2; if (s <= 0 || s >= 1) continue; const pv = paxOf((n * 3 + k * 5) % PAX.length);
      drawFig(c, pv, 'walk', (clock * 1.6 + k * 0.4) % 1, 8, lerp(xs + 6, dxr, s), fl - 1, PH, 1, 0.78 * (s > 0.85 ? 1 - (s - 0.85) / 0.15 * 0.0001 : 1)); }
  }
  // voyageurs de l'accueil qui montent dans la navette (quai sous l'auvent)
  if (MOV.st === 0 && MOV.t > 0.3 && MOV.t < 2.2) for (let k = 0; k < 2; k++) { const s = (MOV.t - 0.4 - k * 0.45) / 1.1; if (s <= 0 || s >= 1) continue;
    drawFig(c, paxOf((MOV.seed + k * 3) % PAX.length), 'walk', (clock * 1.6 + k * 0.3) % 1, 8, lerp(hx0 + 4, AG.rail.x + 5, s), fl - 6, PH, -1, 0.72); }
}
function taxiSpr(th) {
  return a76('taxi' + th, 22, 9, (c) => {
    c.fillStyle = 'rgba(20,14,30,.3)'; ell(c, 11, 8, 10, 1.2); c.fill();
    const col = th === 'city' ? '#f2f2ee' : th === 'north' ? '#2b3a46' : '#e9edf0';
    rr(c, 1, 3, 20, 4.4, 1.6); c.fillStyle = lgrad(c, 0, 3, 0, 7.4, shade(col, 0.1), shade(col, -0.25)); c.fill();
    c.beginPath(); c.moveTo(5, 3.2); c.lineTo(7.4, 0.6); c.lineTo(14.6, 0.6); c.lineTo(17.4, 3.2); c.closePath(); c.fillStyle = shade(col, -0.05); c.fill();
    c.fillStyle = '#3c5566'; poly(c, [6.4, 3, 8, 1.2, 10.6, 1.2, 10.6, 3]); c.fill(); poly(c, [11.4, 3, 11.4, 1.2, 14.2, 1.2, 16, 3]); c.fill();
    c.fillStyle = '#f4c430'; c.fillRect(9.6, -0.2, 2.8, 0.9);
    c.fillStyle = '#ffe9a8'; c.fillRect(20, 4, 1, 1.2); c.fillStyle = '#c0392b'; c.fillRect(1, 4, 1, 1.2);
    for (const wx of [5, 17]) { c.fillStyle = '#1a1c20'; circ(c, wx, 7.4, 1.6); c.fill(); c.fillStyle = '#9aa2a8'; circ(c, wx, 7.4, 0.6); c.fill(); }
  });
}
function accEq(G, S, b) {
  let L = +b.acc || 0; if (!(L >= 0)) L = 0;
  return Math.floor(L / 10);
}
// niveau acheté : éclat de la cabine ; nouvel équipement : confettis
function accTrack(G, b, A) {
  const L = +b.acc || 0;
  if (ACCS.bk !== b.k) { ACCS.bk = b.k; ACCS.L = L; ACCS.eq = Math.floor(L / 10); return; }
  if (L > ACCS.L) { popT[11] = nowClock; const eq = Math.floor(L / 10); const cx = A.btn.x + A.btn.w / 2, cy = A.btn.y + A.btn.h / 2;
    if (eq > ACCS.eq) { tierT[11] = nowClock; burst(cx, cy, 'ring'); burst(A.x + 40, A.y + 30, 'confetti'); burst(A.x + 40, A.y + 30, 'sparkle'); } }
  ACCS.L = L; ACCS.eq = Math.floor(L / 10);
}
// cabine « Niv. » de l'accueil (passe interface : jamais assombrie)
function accUI(c, G, S, b, o, clock) {
  const A = AG.acc; if (!A || typeof G.accInfo !== 'function') return;
  const md = o.buyMode, n = md === 'max' ? 'max' : (+md === 10 || +md === 50 ? +md : 1);
  const I = gcall(G, 'accInfo', S, b, n); if (!I) return;
  const L = +I.lvl || 0, maxed = !I.next, nn = Math.max(1, +I.n || 1), nx = I.next && +I.next.lvl;
  const bi = { L, n: nn, cost: maxed ? Infinity : +I.cost, isMax: md === 'max', maxed, afford: !maxed && !!I.canPay, prog: (L % 10) / 10, cross: !!(nx && L + nn >= nx) };
  c.fillStyle = '#4a545c'; c.fillRect(A.btn.x + 6, A.btn.y + KSIGN - 2, 2, 22); c.fillRect(A.btn.x + A.btn.w - 8, A.btn.y + KSIGN - 2, 2, 22); // montants de la plaque sur le toit du terminal
  kioskLights(c, A.btn, false, clock);
  upBtn(c, A.btn, bi, clock, 11, +I.eqN || Math.floor(L / 10));
}
// ---------- terminal vertical : étages-portes, ascenseur, passerelles ----------
const WSPOT = [[30, 50], [40, 50.5], [56, 50], [48, 51], [25, 50.5], [63, 50]]; // voyageurs debout derrière la vitre (coordonnées de l'étage)
const SSEAT = [[29, 47.4], [37, 47.4], [57, 47.4], [65, 47.4]]; // voyageurs assis sur les banquettes
function waitDraw(c, row, G, b, P, th, clock) {
  const w = termGeo(row), i = row.i, R = WR[i], n = Math.min(3, R.n); // -51 : salle d'attente allégée
  const lv = AG.lv || termLv(b); lv.i = i; lv.code = lineCode(G.BASES[b.k].routes[i]);
  const bk = tintOf(waitBack(th, P, 80, lv)); c.drawImage(bk.cv, w.x - 1.4, w.y, bk.w * TERM_K, bk.h);
  c.fillStyle = 'rgba(238,244,248,.17)'; c.fillRect(w.x, w.y, w.w, 62); // -51 : intérieur du terminal calmé, les gens restent devant
  // voyageurs assis (banquettes) et debout, animés derrière la vitre ; agent de porte au comptoir
  for (let k = 0; k < SSEAT.length; k++) { if ((k + i) % 2 === 1 && !STOPF[i]) continue; // -51 : un siège sur deux, alterné par ligne
    seatedFig(c, paxOf((i * 3 + k * 7 + 4) % PAX.length), w.x + SSEAT[k][0] * TERM_K, w.y + SSEAT[k][1], clock, i * 0.37 + k * 0.61, 0.78); }
  for (let k = 0; k < n; k++) { const sp = WSPOT[k], pv = paxOf((i * 7 + k * 5 + 1) % PAX.length);
    drawFig(c, pv, 'idle', (clock * 0.8 + k * 0.31 + i * 0.13) % 1, 8, w.x + sp[0] * TERM_K, w.y + sp[1], PH, k % 2 ? -1 : 1, 0.74); }
  for (let k = 0; k < (i % 2 === 0 ? 1 : 0); k++) { const pp = pingPong(clock, 11 + k * 3, i * 0.27 + k * 0.53); // -51 : un passant, une ligne sur deux
    drawFig(c, paxOf((i * 4 + k * 6 + 3) % PAX.length), pp[2] ? 'walk' : 'idle', pp[2] ? (clock * 1.5 + k * 0.4) % 1 : (clock / 3.6 + k * 0.3) % 1, 8, w.x + lerp(28, 60, pp[0]) * TERM_K, w.y + 50.4, PH, pp[1], 0.72); }
  drawFig(c, STAFF.ramp2, 'marsh', (clock * 0.5 + i * 0.2) % 1, 8, w.x + 71 * TERM_K, w.y + 50, PH, -1, 0.7); // agent de porte (geste)
  const fr = tintOf(waitFront(th, P, 80, lv)); c.drawImage(fr.cv, w.x - 2.1, w.y, fr.w * TERM_K, fr.h);
  // décorations d'accueil sur le terminal vertical (visibles à chaque étage-porte)
  if (dh('jardin')) { planter(c, w.x + 14, w.y + 58, 20); planter(c, w.x + 36, w.y + 58, 18); }
  if (dh('guirlandes')) bulbStrand(c, w.x + 14, w.y + 8, w.x + 55, w.y + 8, 0, 8);
  if (dh('drapeaux')) bulbStrand(c, w.x + 14, w.y + 13, w.x + 55, w.y + 13, 1, 9);
  if (dh('lanternes')) bulbStrand(c, w.x + 17, w.y + 17, w.x + 52, w.y + 17, 2, 6);
  if (dh('terrasse')) { parasolDeco(c, w.x + 24, w.y + 58, 15, '#d1495b'); cafeTable(c, w.x + 24, w.y + 58); }
  if (lv.eq >= 5) { drawFig(c, paxOf((i * 3 + 8) % PAX.length), 'marsh', (clock * 0.8 + i * 0.37) % 1, 8, w.x + 21, w.y + 52, PH, 1, 0.6); // C2 : visiteurs de la terrasse (un fait signe, un est assis)
    if (lastW >= 360) seatedFig(c, paxOf((i * 5 + 1) % PAX.length), w.x + 32, w.y + 50.6, clock, i * 0.43, 0.72); }
  // porte ouverte quand ça embarque / revient, voyant vert (embarquement) ou rouge clignotant (ligne arrêtée)
  const boarding = clock - GATEAT[i] < 7, open = boarding || R.wk.length > 0 || (STOPF[i] && clock - STOPAT[i] < 6);
  if (open) { c.fillStyle = 'rgba(24,36,46,.88)'; c.fillRect(w.x + 47.6, w.y + 20, 8.4, 32);
    c.fillStyle = 'rgba(170,215,240,.45)'; c.fillRect(w.x + 46.5, w.y + 20, 2.1, 32); c.fillRect(w.x + 55, w.y + 20, 2.1, 32);
    c.strokeStyle = '#3d4652'; c.lineWidth = 0.7; c.strokeRect(w.x + 46.5, w.y + 20, 2.1, 32); c.strokeRect(w.x + 55, w.y + 20, 2.1, 32); }
  if (STOPF[i]) { if ((clock * 1.6) % 1 < 0.6) { c.fillStyle = 'rgba(255,70,60,.4)'; circ(c, w.x + 52, w.y + 17.6, 3.2); c.fill(); c.fillStyle = '#ff4d4d'; circ(c, w.x + 52, w.y + 17.6, 1.5); c.fill(); } }
  else if (boarding) { c.fillStyle = 'rgba(63,210,122,.4)'; circ(c, w.x + 52, w.y + 17.6, 3.2); c.fill(); c.fillStyle = '#3fd27a'; circ(c, w.x + 52, w.y + 17.6, 1.5); c.fill(); }
  if (lv.eq >= 9) { c.fillStyle = '#b3202a'; poly(c, [72, w.y + 88, 112, w.y + 88, 114, w.y + 93, 70, w.y + 93]); c.fill();
    c.fillStyle = '#c9a24a'; c.fillRect(71, w.y + 88.4, 42, 0.7); } // tapis rouge VIP, pied de passerelle -> aire
  // voyageurs qui sortent par la porte et descendent la passerelle vers l'hélicoptère de leur ligne
  for (let k = 0; k < R.wk.length; k++) { const t = clock - R.wk[k], p = wkPos(row, w, t); if (!p) continue;
    drawFig(c, paxFor(GKR[i] || 'tour', R.qs + R.q + k), 'walk', (clock * 1.7 + k * 0.37) % 1, 8, p[0], p[1], PH, p[2], p[3]); }
}
// trajet porte d'embarquement -> passerelle -> file au bord de l'aire : [x, y, dir, échelle] ou null (arrivé)
const WK_T = [1.1, 3.0, 4.6];
function wkPos(row, w, t) {
  const y = row.y;
  if (t < 0) return null;
  if (t < WK_T[0]) { const u = t / WK_T[0]; return [lerp(w.x + 29, w.x + 51, u), y + 50, 1, 0.74]; } // dans le hall de la porte, vers la porte coulissante
  if (t < WK_T[1]) { const u = (t - WK_T[0]) / (WK_T[1] - WK_T[0]); return [lerp(54, 72, u), lerp(y + 52, y + 89, u), 1, lerp(0.74, 0.95, u)]; } // descente de la passerelle
  if (t < WK_T[2]) { const u = (t - WK_T[1]) / (WK_T[2] - WK_T[1]); return [lerp(72, 100, u), y + 90, 1, 0.95]; } // pied de passerelle -> file
  return null;
}
const GKR = [];
function wrStep(Lo, clock, dt) {
  for (const row of Lo.rows) { if (row.locked) continue; const R = WR[row.i];
    for (let k = R.wk.length - 1; k >= 0; k--) if (clock - R.wk[k] >= WK_T[2]) { R.wk.splice(k, 1); R.q = Math.min(3, R.q + 1); }
    if (STOPF[row.i]) continue; // ligne arrêtée : personne ne sort vers l'aire
    if (R.q + R.wk.length < 3 && (!R.wk.length || clock - R.wk[R.wk.length - 1] > 1.3)) { R.wk.push(clock); R.n = Math.max(0, R.n - 1); } // quelqu'un se lève et sort par la porte
  }
}
function boardEvent(i, nP) { const R = WR[i]; R.bs = R.qs; R.qs += 7; R.q = Math.max(0, R.q - nP); GATEAT[i] = nowClock; }
function queueDraw(c, row, clock) { // voyageurs prêts au pied de la passerelle, derrière la ligne jaune
  if (STOPF[row.i]) return; // ligne arrêtée : pas de file sur l'aire
  const R = WR[row.i], n = Math.min(2, R.q); if (!n) return;
  for (let k = 0; k < n; k++) qFig(paxFor(GKR[row.i] || 'tour', R.qs + k), 100 - k * 6.5, row.y + 90 + (k % 2) * 1.4, 1, (clock / 3.4 + k * 0.3) % 1, 1, 0.95, 0, 'idle');
}
// ascenseur du terminal : machine d'état (0 rez-de-chaussée accueil, 1 descente, 2 arrêt à un étage-porte, 3 remontée) (0 quai de l'accueil, 1 descente, 2 arrêt à une salle, 3 remontée)
function movTarget(Lo, b) {
  let best = -1, bs = 1e9;
  for (const row of Lo.rows) { if (row.locked) continue; const R = WR[row.i], need = R.n + R.q + R.wk.length - (b.mr[row.i] || b.rr[row.i] ? 1.5 : 0) + (row.i === MOV.tgt ? 0.8 : 0) + row.i * 0.05; if (need < bs) { bs = need; best = row.i; } }
  return best;
}
function movStep(Lo, b, clock, dt) {
  const R = AG.rail, dock = R.y0 - 8;
  if (MOV.y < 0) { MOV.y = dock; MOV.st = 0; MOV.t = 0; }
  MOV.t += dt;
  if (MOV.st === 0) { MOV.y = dock; MOV.dir = 1; if (MOV.t > 2.6) { MOV.tgt = movTarget(Lo, b); if (MOV.tgt >= 0) { MOV.st = 1; MOV.t = 0; MOV.load = 3 + (Math.floor(clock * 7) % 3); MOV.seed = (MOV.seed * 7 + 3) % 97; MOV.y0 = dock; } else MOV.t = 0; } }
  else if (MOV.st === 1 || MOV.st === 3) {
    const row = Lo.rows[MOV.tgt]; if (!row || row.locked) { MOV.st = 3; }
    const ys = row ? row.y + 34 : dock, a = MOV.st === 1 ? dock : ys, z = MOV.st === 1 ? ys : dock, d = Math.abs(z - a), T = Math.max(1.2, d / 150 + 0.8);
    const u = clamp(MOV.t / T, 0, 1); MOV.y = lerp(a, z, glide(u)); MOV.dir = MOV.st === 1 ? 1 : -1;
    if (u >= 1) { if (MOV.st === 1) { MOV.st = 2; MOV.t = 0; } else { MOV.st = 0; MOV.t = 0; MOV.load = 0; } }
  } else if (MOV.st === 2) { if (MOV.t > 1.0 && MOV.load > 0) { const R2 = WR[MOV.tgt]; R2.n = Math.min(6, R2.n + MOV.load); MOV.load = 0; } if (MOV.t > 2.6) { MOV.st = 3; MOV.t = 0; } }
}
function movSpr(th, P, front, full) {
  return a76('liftcab' + th + full, 18, 32, (c) => {
    rr(c, 1, 1, 16, 29, 2); c.fillStyle = lgrad(c, 1, 0, 17, 0, '#fbfaf6', '#cfd4d8'); c.fill();
    c.fillStyle = P.accent; c.fillRect(1, 24.4, 16, 2);
    rr(c, 2.6, 3, 12.8, 20, 1.4); c.fillStyle = vgrad(c, 3, 23, ['#9fc7dd', '#3c5566']); c.fill(); // cabine vitrée
    c.strokeStyle = 'rgba(230,238,244,.8)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(9, 3); c.lineTo(9, 23); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.4)'; poly(c, [4, 22, 6, 22, 10, 3, 8, 3]); c.fill();
    c.fillStyle = '#3a4047'; c.fillRect(3, 30, 3, 1.6); c.fillRect(12, 30, 3, 1.6);
    c.fillStyle = '#ffd98a'; c.fillRect(7.8, 0.2, 2.4, 1.4);
  });
}
function movDraw(c, P, th, clock, y0, y1) {
  const x = AG.rail.x, y = MOV.y; if (y < y0 - 20 || y > y1 + 20) return;
  const front = MOV.dir > 0, full = MOV.load > 0 || MOV.st === 0 && MOV.t > 1.5;
  const o = tintOf(movSpr(th, P, front, full ? 1 : 0)); c.drawImage(o.cv, x - 9, y - 16, o.w, o.h);
  if (full) for (let k = 0; k < 2; k++) seatedFig(c, paxOf((MOV.seed + k * 5) % PAX.length), x - 3.4 + k * 6.8, y + 6.4, clock, k * 0.43, 0.62); // voyageurs dans la cabine
  if (MOV.st === 2 && MOV.t > 0.5 && MOV.t < 2.2) { const row = lastLo.rows[MOV.tgt]; if (row) {
    for (let k = 0; k < 3; k++) { const s = (MOV.t - 0.6 - k * 0.35) / 0.9; if (s <= 0 || s >= 1) continue; drawFig(c, paxOf((MOV.seed + k * 5) % PAX.length), 'walk', (clock * 1.6 + k * 0.3) % 1, 8, lerp(x + 6, 36, s), row.y + 50, PH, 1, 0.74); } } }
  if (NK > 0.05) LQ76.push(x, y, front ? 1 : 0);
}
const LQ76 = [];
function railDraw(c, th, y0, y1) {
  const R = AG.rail, t = tintOf(railTile(th)), a = Math.max(y0 - 2, R.y0 - 26), z = Math.min(y1 + 2, R.y1 + 4); if (z <= a) return;
  for (let yy = Math.floor((a - R.y0) / 128) * 128 + R.y0; yy < z; yy += 128) { const s0 = Math.max(yy, a), s1 = Math.min(yy + 128, z); if (s1 <= s0) continue;
    c.drawImage(t.cv, 0, (s0 - yy) * DPR, t.cv.width, (s1 - s0) * DPR, R.x - 10, s0, 20, s1 - s0); }
  if (R.y1 + 4 > y0 && R.y1 < y1) { c.fillStyle = '#59616a'; rr(c, R.x - 7, R.y1 + 2, 14, 3, 1); c.fill(); c.fillStyle = HONEY; c.fillRect(R.x - 6, R.y1 + 2.6, 12, 1); } // dalle du dernier palier
}
// ---------- destination vivante ----------
// catégorie de décor de la destination : plage, neige, pont offshore, belvédère
const DCAT = { beach: 'b', island: 'b', palm: 'b', marina: 'b', yacht: 'b', cruise: 'b', lagoon: 'b', oasis: 'v', rig: 'd', turbine: 'd', ship: 'd', tanker: 'd', polar: 's' };
function dCat(lk) { return DCAT[lk] || (SNOWY[lk] ? 's' : 'v'); }
const DL = [];
// état par ligne : groupes installés sur la destination (jamais ceux qu'on vient de déposer pour le vol suivant)
function dlOf(i) { let d = DL[i]; if (!d) d = DL[i] = { g: [{ s: i * 13 + 1, t: -99, st: 1 }, { s: i * 13 + 5, t: -99, st: 1 }, { s: i * 13 + 9, t: -99, st: 1 }], w: i * 13 + 17, wt: -99, cnt: i * 13 + 21, ph: new Int8Array(4).fill(-1), bs: i * 13 + 17, as: i * 13 + 1, bwait: 0, gT: 1.5 }; return d; }
function dlArrive(i, clock) { // un appareil se pose à destination : on embarque le groupe qui attendait, on dépose un nouveau groupe
  const d = dlOf(i); d.bs = d.w; // ceux qui attendaient au bord de l'aire montent à bord
  let o = 0; for (let k = 1; k < d.g.length; k++) if (d.g[k].t < d.g[o].t) o = k; // le groupe installé depuis le plus longtemps va attendre le vol suivant
  d.w = d.g[o].s; d.wt = clock; d.wfrom = o;
  d.cnt += 3; d.g[o] = { s: d.cnt, t: clock, st: 0 }; d.as = d.cnt; // nouveaux arrivants (marchent jusqu'à la place libérée)
}
const V5 = new Uint8Array(40), PH5 = new Uint8Array(40);
function life76(c, row, b, i, nv, Q, pd, clock) {
  const d = dlOf(i), kind = GK, pax = !(kind === 'cargo' || kind === 'fire' || kind === 'sar' || kind === 'med');
  let any5 = 0, appr = 0;
  for (let k = 0; k < nv; k++) { const V = VIS[k], id = i * 4 + (V.j & 3), on = V.ph === 5 && !V.air ? 1 : 0;
    if (on && !PH5[id] && pax) { dlArrive(i, clock); d.gT = V.gs > 0 ? V.gs : 1.5; }
    PH5[id] = on; if (on) any5 = 1; if (V.ph === 3 || V.ph === 4) appr = 1; if (V.ph === 8 || V.ph === 9) WR[i].wave = clock; }
  if (!any5) d.bwait = 0; RU76[i] = appr;
  destDraw(c, row, lastG, b, TH[curTh], curTh, (LMK[curTh] || LMK.sea)[i], pd, Q, clock, kind, pax);
  if (pax) queueDraw(c, row, clock);
}
// places sur la destination (coordonnées locales à la ligne, pieds) selon la largeur disponible
function dSlots(row, W, pd) {
  const D = destGeo(row, W), x0 = D.x + 8, x1 = Math.min(pd.x - pd.r - 16, W - 30), y = row.y;
  const span = Math.max(20, x1 - x0), n = span > 60 ? 3 : 2, out = [];
  for (let k = 0; k < n; k++) out.push([x0 + span * (k + 0.5) / n, GY - 4 + (k % 2) * 3]);
  return { out, n, D };
}
const DCMP = [];
function destDraw(c, row, G, b, P, th, lk, pd, Q, clock, kind, pax) {
  const i = row.i, y = row.y, W = lastW, d = dlOf(i), cat = dCat(lk), sl = dSlots(row, W, pd), sp = sl.out, sc = 0.74;
  const wx = pd.x - pd.r - 6, wy = y + pd.y + 1.5, gT = d.gT || 1.5, fl = cat === 's' ? 2 : 0; // attente au bord de l'aire de destination
  // calque des places installées (décor + vacanciers immobiles), reconstruit seulement quand un groupe change
  let key = (GQ * 2 + LT.eve) + '|' + W + '|' + cat + '|' + Math.round(sl.D.x);
  const arr = [];
  for (let k = 0; k < sl.n; k++) { const g = d.g[k] || d.g[0], a = pax && clock - g.t < gT * 0.6 + 3.2; arr.push(a); key += '|' + g.s + (a ? 'a' : 's'); }
  let C = DCMP[i]; const x0 = Math.floor(sl.D.x - 16), cw = W - x0, top = GY - 30, ch = 40;
  if (!C || C.key !== key) { if (!C || C.w !== cw) C = DCMP[i] = mk(cw, ch); C.key = key; const q = C.c; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, C.cv.width, C.cv.height); q.setTransform(DPR, 0, 0, DPR, -x0 * DPR, -top * DPR);
    for (let k = 0; k < sl.n; k++) { const g = d.g[k] || d.g[0], s = sp[k]; slotDecor(q, cat, s[0], s[1], g.s, 0, k); } }
  c.drawImage(C.cv, x0, y + top, cw, ch);
  for (let k = 0; k < sl.n; k++) if (!arr[k]) { const g = d.g[k] || d.g[0], s = sp[k]; slotLife(c, cat, s[0], y + s[1], g.s, k, sc, clock); }
  for (let k = 0; k < sl.n; k++) { const g = d.g[k] || d.g[0], s = sp[k], gx = s[0], gy = y + s[1], age = clock - g.t;
    if (arr[k]) for (let q = 0; q < 2; q++) { const st = gT * (0.48 + 0.12 * q); if (age < st) continue; const u = clamp((age - st) / 3, 0, 1); // arrivée : du bord de l'aire jusqu'à la place libérée
      qFig(destPax(cat, kind, g.s + q), lerp(wx - q * 5, gx + q * 7 - 4, u), lerp(wy, gy - (q ? 0 : 1), u), -1, (clock * 1.5 + q * 0.4) % 1, 1, sc, fl, u < 1 ? 'walk' : 'idle'); }
    else if (k !== 1 && (cat === 'b' || cat === 'v') && (clock * 0.9 + g.s * 1.7 + k * 3) % 7 < 0.1) glowAt(c, '#ffffff', gx + 2, gy - 10, 5, 0.9); // photographe : flash
  }
  if (!pax) return;
  // groupe qui embarque (attendait au bord de l'aire) : ceux qui ne sont pas encore montés
  for (let q = 1 - (d.bwait | 0); q < 1; q++) qFig(destPax(cat, kind, d.bs + q), wx - q * 5, wy, 1, (clock / 3.4 + q * 0.4) % 1, 1, sc, fl, 'idle'); // -51 : un seul en attente au bord de l'aire
  // groupe qui attend le vol suivant : range ses affaires, marche jusqu'au bord de l'aire, attend (un enfant fait coucou à l'approche)
  { const t = clock - d.wt, fromS = sp[d.wfrom == null ? 0 : Math.min(d.wfrom, sl.n - 1)], u = clamp((t - 2.6) / 3.2, 0, 1), appr = RU76[i] ? 1 : 0, old = d.wt < -50;
    for (let q = 0; q < 1; q++) { const pv = destPax(cat, kind, d.w + q), kid = pv.kid && appr && (old || u >= 1);
      const x = old ? wx - q * 5 : lerp(fromS[0] + q * 7 - 4, wx - q * 5, u), yy = old ? wy : lerp(y + fromS[1], wy, u), walk = !old && u > 0 && u < 1;
      qFig(pv, x, yy, walk || old || u >= 1 ? 1 : -1, (clock / (kid ? 0.8 : walk ? 0.66 : 3.4) + q * 0.4) % 1, 1, sc, fl, walk ? 'walk' : kid ? 'marsh' : 'idle'); } }
  if (cat === 'b') swimmers(c, row, W, sl.D, clock, i); // baignade : têtes qui flottent, ronds dans l'eau
  if (cat === 'b' && LT.eve && GQ > 0) { const f = bump(LT.u, 0.05, 0.75); if (f > 0.02) { // coucher de soleil sur l'île : halo orangé derrière la plage, scintillement sur l'eau
    const sx = sl.D.x + sl.D.w * 0.45, sy = y + GY - 16; c.globalCompositeOperation = LIGHT_OP; glowAt(c, '#ff9a4c', sx, sy, 46, 0.32 * f); glowAt(c, '#ffd08a', sx, sy + 4, 16, 0.35 * f);
    for (let q = 0; q < 6; q++) { const gx = sx - 20 + ((q * 13 + clock * 6) % 40), gy = y + GY + 3 + (q % 3) * 1.6; c.fillStyle = 'rgba(255,200,130,' + (0.55 * f * (0.5 + 0.5 * Math.sin(clock * 3 + q))).toFixed(3) + ')'; c.fillRect(gx, gy, 3.2, 0.7); }
    c.globalCompositeOperation = 'source-over'; } }
}
const RU76 = new Uint8Array(10), BOARDNOW = new Uint8Array(10);
function destPax(cat, kind, k) {
  k = k | 0;
  if (cat === 'd') return OFFP[((k % 3) + 3) % 3];
  if (cat === 's') return coldOf(PAX[[8, 2, 3, 10, 5, 9][((k % 6) + 6) % 6]]);
  if (cat === 'b') return beachOf(k);
  return paxOf(((k % PAX.length) + PAX.length) % PAX.length);
}
const BEACHP = new Map();
function beachOf(k) { // tenue de plage (t-shirt, short, robe légère, chapeau de paille)
  const base = PAX[[2, 3, 5, 4, 7, 11][((k % 6) + 6) % 6]], key = base.id + '~b'; let Q = BEACHP.get(key); if (Q) return Q;
  Q = Object.assign({}, base, { id: key, top: base.f ? 'dress' : 'tee', tc: ['#f4f6f8', '#de6656', '#3d7fd6', '#f2c230', '#2bb39a', '#ec5f9e'][((k % 6) + 6) % 6], bs: base.f ? undefined : 'shorts', bot: '#c7b089', shoe: '#e4c49a', hold: 'hand', bagc: '#d9b26a', hat: base.kid ? base.hat : 'sunhat', hatc: '#e6d3a1' });
  BEACHP.set(key, Q); return Q;
}
function slotDecor(c, cat, x, y, s, clock, k) {
  const o = tintOf(decSpr(cat, k, s % 4)); c.drawImage(o.cv, x - o.w / 2, y - o.h + 3, o.w, o.h);
}
function decSpr(cat, k, v) {
  return a76('dec' + cat + k + v, 28, 22, (c) => {
    const cx = 14, gy = 19;
    if (cat === 'b') { // serviettes rayées + parasol
      const cols = [['#e94f37', '#fbfaf6'], ['#2f6db0', '#f2c230'], ['#2bb39a', '#fbfaf6'], ['#ec5f9e', '#ffffff']][v];
      for (let q = 0; q < 2; q++) { const tx = cx - 11 + q * 10; c.fillStyle = cols[0]; poly(c, [tx, gy - 1, tx + 8, gy - 1, tx + 9.6, gy + 1.6, tx + 1.6, gy + 1.6]); c.fill(); c.fillStyle = cols[1]; for (let z = 0; z < 3; z++) c.fillRect(tx + 1.6 + z * 2.6, gy - 1, 1, 2.6); }
      if (k !== 1) { c.strokeStyle = '#7b5b3a'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(cx + 4, gy); c.lineTo(cx + 3, gy - 13); c.stroke();
        c.fillStyle = cols[0]; c.beginPath(); c.moveTo(cx - 6, gy - 11); c.quadraticCurveTo(cx + 3, gy - 20, cx + 12, gy - 12.4); c.closePath(); c.fill();
        c.fillStyle = cols[1]; c.beginPath(); c.moveTo(cx - 0.6, gy - 13.6); c.quadraticCurveTo(cx + 3, gy - 17.6, cx + 6.4, gy - 13.8); c.closePath(); c.fill();
        c.fillStyle = 'rgba(30,20,40,.12)'; ell(c, cx + 5, gy + 1, 9, 1.6); c.fill(); }
      else { c.fillStyle = '#d9b26a'; c.fillRect(cx + 6, gy - 4, 6, 3); c.fillStyle = '#e94f37'; circ(c, cx + 9, gy - 5, 1.4); c.fill(); } // panier, ballon
    } else if (cat === 's') { // transats dans la neige, bonhomme de neige ou skis plantés
      if (k === 1) { c.fillStyle = '#ffffff'; circ(c, cx + 6, gy - 3, 3.2); c.fill(); circ(c, cx + 6, gy - 8, 2.2); c.fill(); c.fillStyle = '#ff7a1a'; c.fillRect(cx + 7.6, gy - 8.4, 2, 0.8); c.fillStyle = '#1d2024'; circ(c, cx + 6.6, gy - 8.6, 0.4); c.fill(); }
      else { c.strokeStyle = ['#ffd23f', '#3fa7ff', '#ff4f6d', '#f4f6f8'][v]; c.lineWidth = 1; c.beginPath(); c.moveTo(cx + 8, gy); c.lineTo(cx + 9, gy - 13); c.moveTo(cx + 10.4, gy); c.lineTo(cx + 11, gy - 13); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.85)'; ell(c, cx, gy + 1, 12, 1.6); c.fill();
    } else if (cat === 'd') { // caisses et bollard sur le pont
      c.fillStyle = '#7a5634'; c.fillRect(cx + 4, gy - 5, 6, 5); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(cx + 4, gy - 2.6, 6, 0.6);
      c.fillStyle = '#2f6db0'; c.fillRect(cx + 10.4, gy - 4, 4, 4); c.fillStyle = '#e0a800'; for (let z = 0; z < 3; z++) c.fillRect(cx - 12 + z * 4, gy + 0.6, 2, 1);
    } else { // belvédère : banc et longue-vue / table de café
      if (k === 1) { c.fillStyle = '#59616a'; c.fillRect(cx + 7, gy - 7, 0.8, 7); c.fillRect(cx + 5.6, gy - 8, 4, 1.8); c.fillRect(cx + 5.4, gy, 4, 0.8); }
      else { c.fillStyle = '#7a5634'; c.fillRect(cx - 10, gy - 3.4, 10, 1.4); c.fillStyle = '#4b5560'; c.fillRect(cx - 9, gy - 2, 0.8, 2); c.fillRect(cx - 1.8, gy - 2, 0.8, 2);
        c.strokeStyle = '#7b5b3a'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(cx + 8, gy); c.lineTo(cx + 8, gy - 11); c.stroke(); c.fillStyle = ['#e0643f', '#2f6db0', '#2bb39a', '#d99a2a'][v]; c.beginPath(); c.moveTo(cx + 2, gy - 10); c.quadraticCurveTo(cx + 8, gy - 16, cx + 14, gy - 10); c.closePath(); c.fill(); }
    }
  });
}
// vie d'une place : allongés, assis, debout, photographe
function slotLife(c, cat, x, y, s, k, sc, clock) { // vacanciers installés, animés (idle / geste / allongés qui respirent)
  const fig = (P0, xx, yy, dir, m, fl) => { drawFig(c, P0, m || 'idle', ((clock || 0) * 0.8 + s * 0.37 + xx * 0.01) % 1, 8, xx, yy, PH, dir, sc);
    if (fl === 2) { const hy = yy - PH * sc * 0.9; c.strokeStyle = SKIC[((s % 4) + 4) % 4]; c.lineWidth = 0.9; c.beginPath(); c.moveTo(xx - dir * 5, hy + 4); c.lineTo(xx + dir * 4.4, hy - 5); c.stroke(); } };
  // -51 : un vacancier par place (deux sur la place centrale), la destination respire
  if (cat === 'b') {
    lyingFig(c, x - 5, y, s, clock || 0, 0);
    if (k === 1) fig(beachOf(s + 1), x + 5, y - 1, -1); // photographe
  } else if (cat === 's') {
    fig(coldOf(PAX[[8, 2, 3, 10][((s % 4) + 4) % 4]]), x - 3, y - 1, 1, 'idle', 2);
    if (k === 1) fig(coldOf(PAX[[5, 9, 4][((s % 3) + 3) % 3]]), x + 5, y, -1, 'idle');
  } else if (cat === 'd') {
    fig(OFFP[((s % 3) + 3) % 3], x - 3, y - 1, 1);
    if (k === 1) fig(OFFP[(((s + 1) % 3) + 3) % 3], x + 5, y, -1);
  } else {
    fig(paxOf(((s % PAX.length) + PAX.length) % PAX.length), x - 3, y - 1, 1);
    if (k === 1) fig(paxOf((((s + 3) % PAX.length) + PAX.length) % PAX.length), x + 5, y, -1);
  }
}
// personne allongée sur sa serviette (bain de soleil) ; respire, lève parfois la tête
function lyingFig(c, x, y, s, clock, v) {
  const o = tintOf(a76('lie' + (((s % 6) + 6) % 6), 14, 6, (q) => {
    const P0 = beachOf(s), sk = P0.sk;
    q.fillStyle = 'rgba(30,20,40,.18)'; ell(q, 7, 5.2, 6.4, 0.9); q.fill();
    q.fillStyle = sk; rr(q, 1.6, 2.6, 4.4, 1.6, 0.8); q.fill(); // jambes
    q.fillStyle = P0.tc; rr(q, 5.4, 2.1, 4.6, 2.4, 1); q.fill(); // maillot / haut
    q.fillStyle = sk; circ(q, 11.4, 2.9, 1.5); q.fill(); q.fillStyle = P0.hr || '#3a2a20'; q.beginPath(); q.arc(11.8, 2.7, 1.5, -PI * 0.6, PI * 0.4); q.fill();
  }));
  c.drawImage(o.cv, x - 7, y - 4.6 + Math.sin((clock || 0) * 1.6 + s) * 0.35, o.w, o.h); // respiration
}
function swimmers(c, row, W, D, clock, i) {
  const y = row.y, bt = row.btn, m = row.mgr;
  const spots = [];
  if (i % 2 === 0 && W - (bt.x + bt.w) > 30) spots.push([bt.x + bt.w + 14, y + 94]); // -51 : un baigneur, une ligne sur deux
  for (let k = 0; k < spots.length; k++) { const sx = spots[k][0] + Math.sin(clock * 0.5 + k * 2 + i) * 3, sy = spots[k][1] + Math.sin(clock * 1.3 + k) * 0.4, pv = beachOf(i * 3 + k);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.6; ell(c, sx, sy + 1, 3.6 + Math.sin(clock * 2 + k) * 0.6, 1); c.stroke();
    c.fillStyle = pv.sk; circ(c, sx, sy - 0.6, 1.4); c.fill(); c.fillStyle = k % 2 ? '#e94f37' : (pv.hr || '#3a2a20'); c.beginPath(); c.arc(sx, sy - 0.9, 1.45, PI, TAU); c.fill(); // bonnet / cheveux
    if ((clock * 0.7 + k) % 3 < 1) { c.strokeStyle = pv.sk; c.lineWidth = 0.7; c.beginPath(); c.moveTo(sx + 1.2, sy - 0.2); c.lineTo(sx + 3, sy - 2.6 + Math.sin(clock * 6) * 0.6); c.stroke(); } }
}
// agrandissement statique de la destination (dans le calque de la ligne, sous le décor du lieu)
function destStatic(c, W, P, th, lk, R, D) {
  const cat = dCat(lk), x0 = D.x - 2, x1 = W + 4, top = GY - 12;
  if (cat === 'b') { // longue plage de sable clair, bord de l'eau écumeux, palmiers
    sv(c); c.beginPath(); c.moveTo(x0, GY + 3); c.bezierCurveTo(x0 + 10, top + 2, x0 + 30, top - 2, x0 + 60, top - 1); c.lineTo(x1, top - 3); c.lineTo(x1, GY + 4); c.closePath();
    c.fillStyle = vgrad(c, top - 3, GY + 4, [shade(P.sand, 0.18), P.sand, shade(P.sand, -0.08)]); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x0, GY + 3); c.bezierCurveTo(x0 + 30, GY + 6, x0 + 60, GY + 3, x1, GY + 5); c.stroke();
    c.fillStyle = 'rgba(150,105,55,.14)'; for (let k = 0; k < 8; k++) { const xx = x0 + 10 + R() * (x1 - x0 - 20), yy = top + 3 + R() * 10; c.fillRect(xx, yy, 4 + R() * 6, 0.6); }
    rs(c); palm(c, x0 + 14, top + 4, 22, -5);
  } else if (cat === 's') { // plateau enneigé (damé), traces de pas
    sv(c); c.beginPath(); c.moveTo(x0, GY + 3); c.bezierCurveTo(x0 + 12, top + 1, x0 + 40, top - 2, x1, top - 2); c.lineTo(x1, GY + 4); c.closePath();
    c.fillStyle = vgrad(c, top - 2, GY + 4, ['#ffffff', '#e4eef7', '#c8d8e8']); c.fill();
    c.strokeStyle = 'rgba(120,150,190,.3)'; c.lineWidth = 0.6; c.beginPath(); for (let k = 0; k < 5; k++) { const xx = x0 + 14 + k * 16; c.moveTo(xx, top + 5 + (k % 2)); c.lineTo(xx + 10, top + 7 + (k % 2)); } c.stroke(); rs(c);
  } else if (cat === 'd') { // passerelle d'acier (caillebotis, bord jaune et noir)
    sv(c); c.fillStyle = 'rgba(10,20,30,.25)'; c.fillRect(x0, GY - 2, x1 - x0, 6);
    c.fillStyle = '#6a747d'; c.fillRect(x0, top + 2, x1 - x0, GY - 2 - top); c.fillStyle = 'rgba(20,26,32,.3)'; for (let x = x0; x < x1; x += 3) c.fillRect(x, top + 4, 0.5, GY - 6 - top);
    c.fillStyle = '#e0a800'; c.fillRect(x0, GY - 4, x1 - x0, 2.2); c.fillStyle = '#1d2228'; for (let x = x0; x < x1; x += 7) c.fillRect(x, GY - 4, 3.5, 2.2);
    c.strokeStyle = 'rgba(235,240,244,.9)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x0, top - 4); c.lineTo(x1, top - 4); for (let x = x0 + 2; x < x1; x += 10) { c.moveTo(x, top - 4); c.lineTo(x, top + 2); } c.stroke();
    c.fillStyle = '#4b555e'; for (const px of [x0 + 6, x0 + 40]) c.fillRect(px, GY - 2, 3, 12); rs(c);
  } else { // belvédère : terrasse de pierre, garde-corps
    sv(c); c.beginPath(); c.moveTo(x0, GY + 3); c.lineTo(x0 + 8, top); c.lineTo(x1, top); c.lineTo(x1, GY + 4); c.closePath();
    c.fillStyle = vgrad(c, top, GY + 4, [shade(P.ground, 0.2), shade(P.ground, -0.02)]); c.fill();
    c.fillStyle = 'rgba(90,70,50,.14)'; for (let x = x0 + 10; x < x1; x += 8) c.fillRect(x, top, 0.5, GY + 3 - top);
    c.fillStyle = '#efe7d6'; c.fillRect(x0 + 6, GY + 1, x1 - x0, 2.6); c.fillStyle = 'rgba(60,50,40,.25)'; c.fillRect(x0 + 6, GY + 3.6, x1 - x0, 1);
    c.strokeStyle = '#8a8378'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x0 + 8, top - 4); c.lineTo(x1, top - 4); for (let x = x0 + 10; x < x1; x += 6) { c.moveTo(x, top - 4); c.lineTo(x, top); } c.stroke(); rs(c);
  }
}
// ---------- lumières de nuit : salles d'attente, accueil, navette ----------
function night76(c, Lo, W, y0, y1, clock) {
  const k = NK; if (k <= 0.03) { LQ76.length = 0; return; }
  c.globalCompositeOperation = LIGHT_OP;
  for (const row of Lo.rows) { if (row.locked || row.y + RH < y0 || row.y > y1) continue; const w = termGeo(row);
    c.fillStyle = 'rgba(255,196,120,' + (0.32 * k).toFixed(3) + ')'; c.fillRect(w.x + 18, w.y + 6, w.w - 18, 46);
    c.fillStyle = 'rgba(255,210,150,' + (0.2 * k).toFixed(3) + ')'; c.fillRect(w.x + 20, w.y + 66, w.w - 24, 34);
    glowAt(c, '#ffc870', w.x + w.w / 2 + 8, w.y + 30, w.w * 0.75, 0.32 * k); glowAt(c, '#ffe2b0', 66, w.y + 72, 20, 0.22 * k); } // hall de porte + passerelle
  const A = AG.acc; if (A && A.y + A.h > y0) { const hx0 = A.x + 16, hx1 = A.x + 56, e = AG.b ? accEq(lastG, lastS, AG.b) : 0;
    c.fillStyle = 'rgba(255,200,130,' + (0.38 * k).toFixed(3) + ')'; c.fillRect(hx0, A.y + 18, hx1 - hx0, A.h - 25);
    glowAt(c, '#ffc870', (hx0 + hx1) / 2, A.y + A.h - 10, 34, 0.38 * k); glowAt(c, '#ffe9c0', A.x + 8, A.y - 16, 16, 0.34 * k); } // vigie de la tour
  for (let q = 0; q < LQ76.length; q += 3) { const x = LQ76[q], y = LQ76[q + 1], f = LQ76[q + 2];
    if (f) { glowAt(c, '#fff4d6', x - 5, y + 4, 5, k); glowAt(c, '#fff4d6', x + 5, y + 4, 5, k); } else { glowAt(c, '#ff3b30', x - 5, y + 4, 4, 0.8 * k); glowAt(c, '#ff3b30', x + 5, y + 4, 4, 0.8 * k); }
    glowAt(c, '#ffd9a0', x, y - 2, 7, 0.4 * k); }
  LQ76.length = 0; c.globalCompositeOperation = 'source-over';
}
let lastG = null;
const TCC = new Map(); let TCCk = -1;
function tintCol(col) { if (GQ <= 0 || !TINT) return col; const ek = GQ * 2 + LT.eve; if (ek !== TCCk) { TCC.clear(); TCCk = ek; } let v = TCC.get(col); if (!v) { const a = rgbOf(col), m = rgbOf(mix(gradeAt(GQ, LT.eve).mid, '#ffffff', 0.12)); v = 'rgb(' + Math.round(a[0] * m[0] / 255) + ',' + Math.round(a[1] * m[1] / 255) + ',' + Math.round(a[2] * m[2] / 255) + ')'; TCC.set(col, v); } return v; }
const ACCPK = { kind: 'acc', id: '', i: -1, bk: 0, allow: 'kioskAccueil' };


// ---------- v7.7 Boutique : vignettes d'articles, bâtiments qui grandissent, aperçu fantôme ----------
// Un bâtiment au niveau L : il grandit dans le cycle (1..10), puis matériau de prestige supérieur.
function buildingDraw(c, id, x, y, w, h, L, clock) {
  const F = FONT; // -51 : police locale (F n'était pas défini : frame plantée dès qu'un bâtiment boutique était acheté)
  const gy = y + h, step = prestStep(L), col = prestCol(L), k = Math.min(w / 104, h / 48);
  c.save(); c.translate(x + w / 2, gy); c.scale(k, k); c.translate(-52, 0);
  c.fillStyle = 'rgba(10,20,30,.22)'; ell(c, 52, 1, 50, 3.4); c.fill();
  const wall = lgrad(c, 6, 0, 98, 0, '#f1efe9', '#c9c3b4'), glass = vgrad(c, -30, 0, ['#bfe0ee', '#3f6c84', '#1d3a4c']);
  if (id === 'term') { const bw = 52 + step * 4.6, bx = 52 - bw / 2, bh = 20 + step * 1.7 + (step >= 6 ? 9 : 0);
    c.fillStyle = wall; c.fillRect(bx, -bh, bw, bh);
    c.fillStyle = glass; c.fillRect(bx + 3, -bh + 8, bw - 6, bh - 9);
    c.fillStyle = 'rgba(255,255,255,.3)'; poly(c, [bx + 8, -1, bx + 18, -bh + 8, bx + 25, -bh + 8, bx + 15, -1]); c.fill();
    c.fillStyle = '#46525e'; c.fillRect(bx - 2, -bh - 3, bw + 4, 3.4);
    c.fillStyle = col; rr(c, 52 - (12 + step * 2.6), -bh - 11 - step * 0.5, 24 + step * 5.2, 7 + step * 0.5, 2); c.fill();
    c.fillStyle = '#ffffff'; for (let q = 0; q < 4 + step; q++) c.fillRect(52 - (10 + step * 2.4) + q * 4.6, -bh - 8.6 - step * 0.5, 2.6, 2.2);
    c.fillStyle = col; c.fillRect(34, -12, 36, 2.2); // auvent
    for (let q = 0; q < Math.min(7, 2 + Math.floor(step / 2)); q++) { const px = bx + 8 + q * (bw - 16) / 6; // passagers en attente
      c.fillStyle = ['#2f4a6b', '#9a4a22', '#4b7a5f', '#6b4a6e', '#c9a227', '#2c6b75', '#d1495b'][q % 7];
      const bb = Math.sin((clock || 0) * 2 + px) * 0.5; rr(c, px - 1.7, -8.6 + bb, 3.4, 7.4, 1.4); c.fill(); c.fillStyle = '#eac0a0'; circ(c, px, -10.6 + bb, 1.7); c.fill(); }
    if (step >= 9) { c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; ell(c, 52, -bh - 3.4, 13, 2.6); c.stroke(); c.fillStyle = '#ffffff'; c.font = '700 5px ' + FONT; c.textAlign = 'center'; c.fillText('H', 52, -bh - 1.6); }
    lvlPips(c, bx + 4, -3.4, L, col);
  } else if (id === 'hang' || id === 'chf') { const bw = 58 + step * 4, bx = 52 - bw / 2;
    c.fillStyle = lgrad(c, bx, 0, bx + bw, 0, '#9fb3b8', '#64777e');
    c.beginPath(); c.moveTo(bx, 0); c.lineTo(bx, -20); c.quadraticCurveTo(52, -42 - step, bx + bw, -20); c.lineTo(bx + bw, 0); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(20,30,36,.4)'; c.lineWidth = 0.8; for (let q = 1; q < 6; q++) { c.beginPath(); c.moveTo(bx + q * bw / 6, 0); c.lineTo(bx + q * bw / 6, -24 - step * 0.6); c.stroke(); }
    c.fillStyle = '#39434c'; c.fillRect(52 - 16 - step, -24, 32 + step * 2, 24);
    c.fillStyle = 'rgba(255,240,200,.5)'; c.fillRect(52 - 16 - step, -24, 32 + step * 2, 1.6);
    { const hx = 52 - step * 0.4; // appareil en visite, porte ouverte
      c.fillStyle = '#f4f1ea'; ell(c, hx, -9, 13, 5.6); c.fill();
      c.fillStyle = col; c.fillRect(hx - 13, -8.4, 26, 2.2);
      c.fillStyle = '#27404f'; ell(c, hx + 8, -11.4, 4.4, 3.4); c.fill();
      c.strokeStyle = '#f4f1ea'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(hx - 12, -10); c.lineTo(hx - 24, -13); c.stroke();
      c.strokeStyle = '#22252a'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(hx - 15, -17.4); c.lineTo(hx + 15, -17.4); c.moveTo(hx, -17.4); c.lineTo(hx, -14.6); c.stroke();
      c.strokeStyle = '#39434c'; c.lineWidth = 1; c.beginPath(); c.moveTo(hx - 8, -2.4); c.lineTo(hx + 9, -2.4); c.stroke();
      const mech = (mx, tc) => { const bb = Math.sin((clock || 0) * 2.6 + mx) * 0.55; // mécanicien au travail (geste animé)
        c.fillStyle = tc; rr(c, mx - 1.8, -8.8 + bb, 3.6, 8.8, 1.4); c.fill();
        c.strokeStyle = tc; c.lineWidth = 1.3; c.lineCap = 'round'; c.beginPath(); c.moveTo(mx - 1.4, -7 + bb); c.lineTo(mx - 4.2, -4.6 + Math.sin((clock || 0) * 3.4 + mx) * 1.1); c.stroke();
        c.fillStyle = '#d39b74'; circ(c, mx, -10.8 + bb, 1.9); c.fill(); c.fillStyle = '#1f2b3a'; c.fillRect(mx - 2.1, -12.8 + bb, 4.2, 1.7); };
      mech(hx + 16 + step * 0.5, '#34495e'); if (step >= 3) mech(hx - 19 - step * 0.4, '#9a4a22');
      c.fillStyle = '#c62828'; c.fillRect(hx + 19 + step * 0.5, -6.4, 6.4, 6.4); // chariot à outils
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(hx + 19.8 + step * 0.5, -5, 4.8, 0.9); }
    c.fillStyle = col; c.fillRect(bx + 3, -33 - step * 0.7, 20 + step * 2.4, 4.4);
    if (id === 'chf' || step >= 4) for (let q = 0; q < Math.min(5, 1 + Math.floor(step / 2)); q++) { c.fillStyle = q % 2 ? '#c0392b' : '#2f6db0'; c.fillRect(16 + q * 7, -8, 6, 8); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(17 + q * 7, -6.4, 4, 0.8); }
    if (step >= 7) { c.strokeStyle = '#e8a33d'; c.lineWidth = 2; c.beginPath(); c.moveTo(84, 0); c.lineTo(84, -34); c.lineTo(58, -34); c.stroke(); c.beginPath(); c.moveTo(62, -34); c.lineTo(62, -27); c.stroke(); }
    lvlPips(c, bx + 4, -3.4, L, col);
  } else if (id === 'tour' || id === 'radio') { const th = id === 'tour' ? 26 + step * 3.4 : 22 + step * 2.6;
    if (id === 'tour') { c.fillStyle = wall; poly(c, [42, 0, 46, -th + 12, 58, -th + 12, 62, 0]); c.fill();
      c.fillStyle = glass; c.fillRect(40, -th, 24, 12); c.strokeStyle = col; c.lineWidth = 1.4; c.strokeRect(40, -th, 24, 12);
      c.fillStyle = '#46525e'; c.fillRect(38, -th - 3, 28, 3);
      c.fillStyle = '#1d2b44'; rr(c, 49.6, -th + 5.4 + Math.sin((clock || 0) * 1.9) * 0.4, 4.8, 6.6, 1.6); c.fill(); c.fillStyle = '#eac0a0'; circ(c, 52 + Math.sin((clock || 0) * 0.7) * 0.9, -th + 3.8 + Math.sin((clock || 0) * 1.9) * 0.4, 2.1); c.fill();
      c.strokeStyle = '#1d2b44'; c.lineWidth = 1; c.beginPath(); c.arc(52, -th + 3.8, 2.7, 3.4, 6); c.stroke(); // casque radio
      c.fillStyle = col; for (let q = 0; q < step; q++) c.fillRect(46, -8 - q * 3.6, 12, 1.7);
    } else { c.fillStyle = wall; c.fillRect(38, -14, 28, 14); c.fillStyle = glass; c.fillRect(41, -11, 22, 7); }
    c.strokeStyle = '#39434c'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(52, id === 'tour' ? -th - 3 : -14); c.lineTo(52, -th - 12 - step); c.stroke();
    c.fillStyle = '#e0342c'; circ(c, 52, -th - 13 - step, 1.8); c.fill();
    c.strokeStyle = col; c.lineWidth = 1.1; for (let q = 0; q < Math.min(4, 1 + Math.floor(step / 3)); q++) { c.beginPath(); c.arc(52, -th - 13 - step, 5 + q * 4.4, -0.9, 0.5); c.stroke(); }
    if (step >= 6) { c.save(); c.translate(52, -th - 8); c.rotate((clock || 0) * 0.9); c.strokeStyle = '#39434c'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.stroke(); c.restore(); }
    lvlPips(c, 42, -3.4, L, col);
  } else if (id === 'fuel') { const n = 1 + Math.floor(step / 3);
    for (let q = 0; q < n; q++) { const bx = 52 - n * 17 + q * 34;
      c.fillStyle = lgrad(c, bx, 0, bx + 30, 0, '#f4f6f8', '#aeb9c1'); rr(c, bx, -20 - step * 0.8, 30, 20 + step * 0.8, 5); c.fill();
      c.strokeStyle = 'rgba(20,30,36,.35)'; c.lineWidth = 0.7; c.stroke();
      c.fillStyle = col; c.fillRect(bx, -13, 30, 3.4); c.fillStyle = '#26303a'; c.font = '800 5.4px ' + FONT; c.textAlign = 'center'; c.fillText('JET A-1', bx + 15, -15.4); }
    c.strokeStyle = '#59636b'; c.lineWidth = 2; c.beginPath(); c.moveTo(14, -4); c.lineTo(92, -4); c.stroke();
    c.strokeStyle = '#26303a'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(88, -4); c.quadraticCurveTo(96, -2, 94, 0); c.stroke();
    for (const cx of [12, 90]) { c.fillStyle = '#e85d04'; poly(c, [cx - 2.6, 0, cx, -6.4, cx + 2.6, 0]); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(cx - 1.5, -3.6, 3, 1.3); }
    lvlPips(c, 16, -1.6, L, col);
  } else if (id === 'light') { // -51 : balisage = anneau de feux autour de l'aire existante, plus d'ellipse noire pleine sur le pad
    c.strokeStyle = 'rgba(244,242,236,.5)'; c.lineWidth = 1; ell(c, 52, -6, 42, 11.4); c.stroke();
    const n = 4 + step; for (let q = 0; q < n; q++) { const a = q / n * TAU;
      c.fillStyle = 'rgba(255,220,120,.4)'; circ(c, 52 + Math.cos(a) * 46, -6 + Math.sin(a) * 13, 3.4 + step * 0.16); c.fill();
      c.fillStyle = col; circ(c, 52 + Math.cos(a) * 46, -6 + Math.sin(a) * 13, 1.5); c.fill(); }
    if (step >= 6) { c.strokeStyle = col; c.lineWidth = 1.2; ell(c, 52, -6, 33, 8); c.stroke(); }
    lvlPips(c, 14, -17.4, L, col);
  } else if (id === 'park') { c.fillStyle = '#4a535a'; c.fillRect(6, -13, 92, 13);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1; for (let q = 0; q <= 6; q++) { c.beginPath(); c.moveTo(8 + q * 15, -13); c.lineTo(8 + q * 15, 0); c.stroke(); }
    const CC = ['#d1495b', '#2f6db0', '#f2c230', '#eef1f3', '#2f8f6d', col];
    for (let q = 0; q < Math.min(6, 1 + Math.floor(step / 2)); q++) { const bx = 11 + q * 15;
      c.fillStyle = CC[q % CC.length]; rr(c, bx, -10.4, 11, 5.4, 2); c.fill(); rr(c, bx + 2.4, -13.4, 6, 3.6, 1.4); c.fill();
      c.fillStyle = '#1b2530'; circ(c, bx + 2.6, -4.8, 1.5); c.fill(); circ(c, bx + 8.6, -4.8, 1.5); c.fill(); }
    lvlPips(c, 10, -16.4, L, col);
  } else if (id === 'secours') { const bw = 50 + step * 4, bx = 52 - bw / 2;
    c.fillStyle = wall; c.fillRect(bx, -26 - step, bw, 26 + step);
    c.fillStyle = '#c62828'; c.fillRect(bx, -26 - step, bw, 5);
    c.fillStyle = '#ffffff'; c.fillRect(49, -22 - step, 6, 16); c.fillRect(44, -17 - step, 16, 6);
    c.fillStyle = glass; c.fillRect(bx + 4, -14, 12, 12); c.fillRect(bx + bw - 16, -14, 12, 12);
    c.fillStyle = col; for (let q = 0; q < step; q++) c.fillRect(bx + 4 + q * 4.6, -3.6, 3, 2);
    if (step >= 7) { c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; ell(c, 52, -30 - step, 15, 3); c.stroke(); }
    lvlPips(c, bx + 4, -1.6, L, col);
  } else if (id === 'solaire') { const n = 2 + Math.floor(step / 2);
    for (let q = 0; q < n; q++) { const bx = 52 - n * 15 + q * 30;
      c.strokeStyle = '#59636b'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx + 12, 0); c.lineTo(bx + 12, -13); c.stroke();
      c.fillStyle = lgrad(c, bx, -24, bx + 27, -10, '#2b5f8a', '#16324a'); poly(c, [bx, -13, bx + 6, -24, bx + 33, -24, bx + 27, -13]); c.fill();
      c.strokeStyle = 'rgba(160,210,240,.55)'; c.lineWidth = 0.7; for (let t = 1; t < 4; t++) { c.beginPath(); c.moveTo(bx + t * 6.6, -13); c.lineTo(bx + 6 + t * 6.6, -24); c.stroke(); } }
    c.fillStyle = col; for (let q = 0; q < step; q++) { circ(c, 18 + q * 7.4, -27.4, 1.3); c.fill(); }
    lvlPips(c, 16, -1.6, L, col);
  } else if (id === 'slot') { c.fillStyle = wall; c.fillRect(22, -26, 60, 26);
    const n = 2 + Math.floor(step / 2);
    for (let q = 0; q < n; q++) { const bx = 52 - n * 10 + q * 20;
      c.fillStyle = '#14202c'; rr(c, bx, -23, 17, 12, 1.6); c.fill();
      c.strokeStyle = col; c.lineWidth = 0.8; c.beginPath(); c.moveTo(bx + 2, -15); c.lineTo(bx + 6, -19); c.lineTo(bx + 10, -16.4); c.lineTo(bx + 15, -20.4); c.stroke();
      c.fillStyle = '#ffd36a'; circ(c, bx + 13.6, -13.4, 1); c.fill(); }
    c.fillStyle = col; c.fillRect(30, -8, 44, 2.4); lvlPips(c, 30, -3.4, L, col);
  }
  c.restore();
}
const BUILD_IDS = ['term', 'hang', 'tour', 'fuel', 'light', 'park', 'secours', 'solaire', 'radio', 'slot', 'chf'];
function decoDrawBig(c, id, x, y, w, h) {
  const gy = y + h - 3, k = Math.min(w / 46, h / 34);
  c.save(); c.translate(x + w / 2, gy); c.scale(k, k); c.translate(-20, 0);
  if (id === 'chat') catOnBox(c, 8, 0);
  else if (id === 'fresque') mural(c, 0, -26, 40, 26);
  else if (id === 'musee') vitrine(c, 2, 0);
  else if (id === 'manche') windsock(c, 14, 0, 30, 1);
  else if (id === 'jardin') { planter(c, 2, 0, 17); planter(c, 22, 0, 15); }
  else if (id === 'terrasse') { parasolDeco(c, 14, 0, 17, '#d1495b'); cafeTable(c, 14, 0); cafeTable(c, 32, 0); }
  else if (id === 'guirlandes' || id === 'lanternes' || id === 'drapeaux' || id === 'fanions') {
    c.strokeStyle = '#6b4f35'; c.lineWidth = 1.4; for (const px of [2, 38]) { c.beginPath(); c.moveTo(px, 0); c.lineTo(px, -20); c.stroke(); }
    bulbStrand(c, 2, -20, 38, -20, id === 'lanternes' ? 2 : id === 'guirlandes' ? 0 : 1, 7); }
  else if (id === 'chalet' || id === 'refuge') chaletDeco(c, 4, 0, id === 'refuge');
  else gardItem(c, id, 0, 0, null, null);
  c.restore();
}
function moneyDraw(c, id, x, y, w, h) {
  const gy = y + h - 4, cx = x + w / 2, k = Math.min(w / 104, h / 48);
  c.save(); c.translate(cx, gy); c.scale(k, k);
  if (id === 'cash') { // affrètement express : billets + horloge (4 h tout de suite)
    for (let q = 0; q < 3; q++) { c.save(); c.translate(-22 + q * 7, -6 - q * 5); c.rotate(-0.14 + q * 0.12);
      c.fillStyle = lgrad(c, -24, -9, 24, 9, '#7fb069', '#4b7a5f'); rr(c, -24, -9, 48, 18, 2); c.fill();
      c.strokeStyle = 'rgba(20,50,30,.55)'; c.lineWidth = 1; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.85)'; circ(c, 0, 0, 6); c.fill(); c.fillStyle = '#2f5d3a'; c.font = '800 8px ' + FONT; c.textAlign = 'center'; c.fillText('€', 0, 2.8); c.restore(); }
    circ(c, 30, -20, 11); c.fillStyle = '#f4f1ea'; c.fill(); c.strokeStyle = '#39434c'; c.lineWidth = 2.2; c.stroke();
    c.strokeStyle = '#e85d04'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(30, -20); c.lineTo(30, -27.4); c.moveTo(30, -20); c.lineTo(35.4, -17.4); c.stroke();
  } else if (id === 'chg') { // lingots d'or + pièces
    const ing = (ix, iy) => { c.fillStyle = lgrad(c, ix, iy - 9, ix + 26, iy, '#ffe27a', '#c9971c');
      poly(c, [ix, iy, ix + 5, iy - 9, ix + 21, iy - 9, ix + 26, iy]); c.fill(); c.strokeStyle = 'rgba(120,80,10,.55)'; c.lineWidth = 0.8; c.stroke(); };
    ing(-34, 0); ing(-6, 0); ing(-20, -9);
    for (let q = 0; q < 4; q++) { circ(c, 24 + (q % 2) * 13, -5 - Math.floor(q / 2) * 11, 6.4); c.fillStyle = '#f2c230'; c.fill();
      c.strokeStyle = '#a87c10'; c.lineWidth = 1; c.stroke(); c.fillStyle = '#7a5808'; c.font = '800 7px ' + FONT; c.textAlign = 'center'; c.fillText('€', 24 + (q % 2) * 13, -2.6 - Math.floor(q / 2) * 11); }
    c.strokeStyle = '#2f7a4a'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-2, -24); c.quadraticCurveTo(12, -30, 24, -25); c.stroke();
    c.fillStyle = '#2f7a4a'; poly(c, [24, -29.4, 29, -24.6, 21.4, -22.4]); c.fill();
  }
  c.restore();
}
function heliThumbDraw(c, spec, x, y, w, h) {
  const oldP = window.HT_PARTS, oldL = window.HT_LVL, oldS = window.HT_LVLSIG;
  let ty = 'l', liv = spec.liv || null;
  if (spec.kind === 'model') ty = (MODEL[spec.id] || {}).g || 'l';
  /* -63 aperçu sur l'appareil réel : pièces déjà possédées + pièce visée au niveau visé,
     modèle/livrée/couleur de la ligne — plus d'hélico générique isolé. */
  const real = spec.kind === 'part' && spec.owned && typeof spec.owned === 'object';
  if (real) { const lv = Object.assign({}, spec.owned); lv[spec.id] = spec.lv == null ? 1 : spec.lv;
    let bits = 0; for (const id in PARTBIT) if (lv[id] > 0) bits |= PARTBIT[id];
    window.HT_PARTS = bits; window.HT_LVL = lv;
    window.HT_LVLSIG = Object.keys(lv).sort().map(id => id + lv[id]).join(',');
    ty = geoOf(spec.model) || ty; liv = spec.livObj || liv; }
  else if (spec.kind === 'part') { window.HT_PARTS = PARTBIT[spec.id] || 0;
    window.HT_LVL = {}; window.HT_LVL[spec.id] = spec.lv || 1; window.HT_LVLSIG = spec.id + (spec.lv || 1); }
  if (spec.kind === 'inst' && spec.id === 'turbo') { window.HT_PARTS = PARTBIT.rev; window.HT_LVL = { rev: 3 }; window.HT_LVLSIG = 'turbo3'; }
  const spr = heliSprite(real && spec.line != null ? HELI_COL[spec.line % 10] : '#e4580b',
    real && spec.tier != null ? spec.tier : 1, 2, false, true, ty, real ? (spec.reg || '') : '',
    (liv && typeof liv === 'object') ? liv : null, null, false, '*'); // -64 aperçu : pièce visée toujours visible
  window.HT_PARTS = oldP; window.HT_LVL = oldL; window.HT_LVLSIG = oldS;
  if (!spr || !spr.cv || !spr.cv.width) return;
  const sc = Math.min(w / spr.w, h / spr.h) * 0.96;
  c.fillStyle = 'rgba(10,20,30,.22)'; ell(c, x + w / 2, y + h - 5, w * 0.34, 4); c.fill();
  c.drawImage(spr.cv, x + w / 2 - spr.w * sc / 2, y + h / 2 - spr.h * sc / 2, spr.w * sc, spr.h * sc);
  if (spec.kind === 'part' && !spec.noBadge) partBadge(c, spec.id, spec.lv || 1, x + w - 21, y + h - 21, 17);
  if (spec.kind === 'inst' && spec.id === 'turbo') { c.fillStyle = '#ffd23f'; c.strokeStyle = '#c9971c'; c.lineWidth = 1.4;
    poly(c, [x + w * 0.8, y + 4, x + w * 0.66, y + h * 0.52, x + w * 0.78, y + h * 0.52, x + w * 0.68, y + h - 4, x + w * 0.9, y + h * 0.42, x + w * 0.78, y + h * 0.42]); c.fill(); c.stroke(); }
}
function partBadge(c, id, L, cx, cy, r) { // pièce en gros plan dans un médaillon riveté
  const col = prestCol(L);
  circ(c, cx, cy, r); c.fillStyle = '#26292e'; c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke();
  c.save(); c.beginPath(); c.arc(cx, cy, r - 2, 0, TAU); c.clip(); c.translate(cx, cy);
  const dk = '#39434c', lt = '#e9edf0';
  if (id === 'rev') { c.fillStyle = dk; rr(c, -11, -6, 22, 12, 3); c.fill(); c.fillStyle = 'rgba(255,140,40,.95)'; circ(c, -7, 0, 3.4); c.fill();
    c.strokeStyle = col; c.lineWidth = 1.6; for (let q = 0; q < 4; q++) { c.beginPath(); c.moveTo(0 + q * 3.4, -6); c.lineTo(0 + q * 3.4, 6); c.stroke(); } }
  else if (id === 'hq') { circ(c, 0, 0, 8); c.fillStyle = dk; c.fill(); c.strokeStyle = col; c.lineWidth = 3;
    for (let q = 0; q < 6; q++) { const a = q / 6 * TAU; c.beginPath(); c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); c.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); c.stroke(); }
    circ(c, 0, 0, 3); c.fillStyle = lt; c.fill(); }
  else if (id === 'spd') { c.strokeStyle = lt; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-13, -3); c.lineTo(13, -3); c.stroke();
    c.fillStyle = col; c.fillRect(-13, -4.6, 5, 3.2); c.fillRect(8, -4.6, 5, 3.2); c.fillStyle = dk; c.fillRect(-2.4, -3, 4.8, 8); }
  else if (id === 'bst') { ell(c, 0, -2, 11, 7); c.fillStyle = dk; c.fill(); c.strokeStyle = col; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = '#7fd1ff'; circ(c, 0, -2, 3.2); c.fill(); c.fillStyle = lt; c.fillRect(-8, 7, 16, 2.4); }
  else if (id === 'off') { rr(c, -13, -5.4, 26, 10.8, 5); c.fillStyle = '#565d64'; c.fill(); c.fillStyle = col; c.fillRect(-13, -1.4, 26, 2.8);
    c.fillStyle = lt; c.font = '800 6px ' + FONT; c.textAlign = 'center'; c.fillText('JET', 0, -7.6); }
  else if (id === 'vip') { c.fillStyle = dk; rr(c, -12, -4.4, 13, 8.8, 2.4); c.fill();
    c.fillStyle = 'rgba(255,243,196,.35)'; poly(c, [1, -4, 14, -10, 14, 10, 1, 4]); c.fill(); c.fillStyle = '#fff3c4'; circ(c, 2, 0, 3); c.fill(); }
  else if (id === 'winch') { c.fillStyle = dk; rr(c, -12, -11, 24, 6, 2); c.fill(); c.fillStyle = col; c.fillRect(-12, -7.4, 24, 2);
    c.strokeStyle = lt; c.lineWidth = 1.4; c.beginPath(); c.moveTo(6, -5); c.lineTo(6, 6); c.stroke();
    c.strokeStyle = '#ffb300'; c.lineWidth = 2.2; c.beginPath(); c.arc(6, 8.4, 3.4, 0.4, 5.4); c.stroke(); }
  else if (id === 'hook') { c.strokeStyle = lt; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -13); c.lineTo(0, -2); c.stroke();
    c.fillStyle = col; rr(c, -5, -3, 10, 6.4, 1.6); c.fill(); c.strokeStyle = '#ffb300'; c.lineWidth = 2.6;
    c.beginPath(); c.arc(0, 7.6, 4.6, 0.2, 5.2); c.stroke(); }
  else if (id === 'float') { ell(c, 0, 3, 14, 5); c.fillStyle = lt; c.fill(); c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-14, 3); c.lineTo(14, 3); c.stroke(); c.strokeStyle = dk; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-7, -1); c.lineTo(-5, -9); c.moveTo(7, -1); c.lineTo(5, -9); c.stroke(); }
  else if (id === 'ski') { c.strokeStyle = dk; c.lineWidth = 2; c.strokeRect(-12, -4, 24, 9);
    const SC = ['#ffd23f', '#3fa7ff', '#ff4f6d', '#ffffff']; for (let q = 0; q < 4; q++) { c.fillStyle = SC[q]; c.fillRect(-10.4 + q * 5.6, -2.4, 3.6, 5.8); } }
  else if (id === 'cam') { circ(c, 0, 1, 9.4); c.fillStyle = lt; c.fill(); circ(c, 2.6, 1, 4.6); c.fillStyle = '#1b2530'; c.fill();
    c.fillStyle = col; circ(c, 4.2, -0.6, 1.6); c.fill(); c.fillStyle = dk; c.fillRect(-3, -13, 6, 5); }
  else if (id === 'seat') { c.fillStyle = '#7a4a2b'; rr(c, -10, -11, 7, 15, 2.6); c.fill(); rr(c, -10, 3.4, 16, 5.4, 2.4); c.fill();
    c.strokeStyle = col; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-10, -5); c.lineTo(-3, -5); c.moveTo(-10, 1); c.lineTo(-3, 1); c.stroke(); }
  else if (id === 'radar') { ell(c, 0, -4, 11, 7.4); c.fillStyle = lt; c.fill(); c.strokeStyle = col; c.lineWidth = 1.8; c.stroke();
    c.fillStyle = col; circ(c, 0, -4, 2.4); c.fill(); c.strokeStyle = col; c.lineWidth = 1.4;
    for (let q = 0; q < 3; q++) { c.beginPath(); c.arc(0, -4, 6 + q * 4.4, -1.1, 0.2); c.stroke(); } c.fillStyle = dk; c.fillRect(-6, 4, 12, 4.4); }
  else if (id === 'filter') { rr(c, -11, -9, 22, 18, 2.6); c.fillStyle = dk; c.fill(); c.strokeStyle = col; c.lineWidth = 1.8; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.65)'; for (let q = 0; q < 5; q++) c.fillRect(-8 + q * 4, -6.4, 1.8, 12.8); }
  else { c.fillStyle = col; circ(c, 0, 0, 6); c.fill(); }
  c.restore(); lvlPips(c, cx - r + 3, cy + r - 3.4, L, col);
}
const thumbCache = new Map();
function shopThumb(cv, spec) { // vignette d'article, dessinée une fois puis copiée (cache)
  if (!cv || !spec) return;
  const W = cv.width || 168, H = cv.height || 104, key = spec.kind + ':' + spec.id + ':' + (spec.lv || 1) + ':' + (spec.liv || '') + ':' + (spec.sig || '') + ':' + W + 'x' + H; // -63 sig : appareil réel + pièces possédées
  let src = thumbCache.get(key);
  if (!src) { src = document.createElement('canvas'); src.width = W; src.height = H; const c = src.getContext('2d');
    c.fillStyle = vgrad(c, 0, H, ['#bfe3f2', '#eaf6fb', '#d9e8c8']); c.fillRect(0, 0, W, H);
    c.fillStyle = '#a9c98a'; c.fillRect(0, H - 16, W, 16);
    c.fillStyle = 'rgba(255,255,255,.8)'; ell(c, W * 0.22, 16, 22, 6); c.fill(); ell(c, W * 0.8, 24, 26, 7); c.fill();
    if (spec.kind === 'build') buildingDraw(c, spec.id, 6, 8, W - 12, H - 18, spec.lv || 1, 0);
    else if (spec.kind === 'deco') decoDrawBig(c, spec.id, 8, 10, W - 16, H - 20);
    else if (spec.kind === 'chg' || spec.id === 'cash') moneyDraw(c, spec.id, 6, 8, W - 12, H - 16);
    else heliThumbDraw(c, spec, 4, 4, W - 8, H - 12);
    if (thumbCache.size > 240) thumbCache.clear();
    thumbCache.set(key, src); }
  cv.getContext('2d').drawImage(src, 0, 0);
}
// emplacements réels dans la base (coordonnées monde) : bâtiments, décorations, lignes
function shopSpot(id, W, Lo) {
  const fy = Lo.head + Lo.rows.length * Lo.row;
  const SP = { term: [8, 42, 108, 36], radio: [104, 30, 26, 48], slot: [8, 80, 56, 48], tour: [126, 26, 52, 100],
    light: [74, Lo.head + 48, 104, 52], park: [4, fy + 92, 110, 46], hang: [W - 138, fy + 4, 124, 60], chf: [W - 78, fy + 30, 66, 34],
    fuel: [2, fy + 16, 84, 48], secours: [88, fy + 14, 84, 50], solaire: [116, fy + 94, 112, 44] };
  return SP[id] || [8, fy + 80, 110, 52];
}
function shopWorldDraw(c, W, Lo, b, clock, G, S) {
  const LV = window.HT_LVL || {};
  for (const id of BUILD_IDS) { const L = id === 'radio' || id === 'slot' || id === 'chf' ? (LV[id] | 0) : (b && b.bup ? (b.bup[id] | 0) : 0);
    if (ACCM && (id === 'term' || id === 'tour')) continue; // intégrés au terminal vertical (enseigne, tour plus haute, pastilles)
    if (L > 0) { const r = shopSpot(id, W, Lo);
      if (r[1] + r[3] < lastSY - 20 || r[1] > lastSY + lastH + 20) continue; // -50 culling vertical
      if (id !== 'light') { // dalle béton + marquages au sol sous le bâtiment
        c.fillStyle = 'rgba(58,63,70,.5)'; rr(c, r[0] - 3, r[1] + r[3] - 7, r[2] + 6, 9, 3); c.fill();
        c.strokeStyle = 'rgba(244,242,236,.75)'; c.lineWidth = 1.2; c.setLineDash([6, 5]);
        c.beginPath(); c.moveTo(r[0] - 1, r[1] + r[3] - 2.6); c.lineTo(r[0] + r[2] + 1, r[1] + r[3] - 2.6); c.stroke(); c.setLineDash([]);
        c.fillStyle = '#f2c230'; c.fillRect(r[0] + r[2] / 2 - 14, r[1] + r[3] - 1.4, 28, 1.8); }
      buildingDraw(c, id, r[0], r[1], r[2], r[3], L, clock); } }
  const gh = window.HT_GHOST; if (!gh) return;
  const t = clock || 0, pulse = 0.55 + 0.35 * Math.sin(t * 5);
  c.save();
  if (gh.kind === 'build') { const r = shopSpot(gh.id, W, Lo);
    c.globalAlpha = gh.done ? 0.95 : 0.72 + 0.2 * Math.sin(t * 5);
    buildingDraw(c, gh.id, r[0], r[1], r[2], r[3], gh.lv || 1, clock); c.globalAlpha = 1;
    ghostFrame(c, r[0], r[1], r[2], r[3], gh, pulse, t);
  } else if (gh.kind === 'deco') {
    c.globalAlpha = gh.done ? 0.95 : 0.72 + 0.2 * Math.sin(t * 5);
    decoDrawBig(c, gh.id, gh.x, gh.y, gh.w, gh.h); c.globalAlpha = 1;
    ghostFrame(c, gh.x, gh.y, gh.w, gh.h, gh, pulse, t);
  } else if (gh.kind === 'heli' || gh.kind === 'model' || gh.kind === 'part' || gh.kind === 'liv') {
    const spec = { kind: gh.kind === 'liv' ? 'liv' : gh.kind, id: gh.id, lv: gh.lv || 1, liv: gh.liv || null };
    if (gh.kind === 'part' && G && S) { // appareil réel de la ligne : possédées + visée
      const i = gh.i != null ? gh.i : 0, RM = rowModel(G, S, b, i);
      spec.owned = Object.assign({}, window.HT_LVL || {}); spec.model = RM.id; spec.line = i;
      spec.reg = RM.reg; spec.tier = b.rl[i] >= 400 ? 3 : b.rl[i] >= 100 ? 2 : b.rl[i] >= 25 ? 1 : 0;
      spec.livObj = RM.liv || livForRow(G, S, b, i); }
    c.globalAlpha = gh.done ? 0.97 : 0.78 + 0.16 * Math.sin(t * 5);
    if (gh.kind === 'part' && gh.future) c.globalAlpha = 0.94; // aire stable, seul l'hélico pulse
    if (gh.kind === 'part' && gh.future) { // -66 future aire de la ligne verrouillée, sous le fantôme
      const pcx = gh.x + gh.w / 2, pcy = gh.y + gh.h + 4;
      c.fillStyle = 'rgba(24,30,38,.88)'; c.fillRect(0, pcy - 34, W, 92);
      c.fillStyle = 'rgba(236,229,211,.16)'; c.fillRect(0, pcy - 34, W, 2);
      c.fillStyle = 'rgba(20,26,34,.55)'; ell(c, pcx, pcy, 64, 13); c.fill();
      c.strokeStyle = 'rgba(236,229,211,.85)'; c.lineWidth = 1.8; c.setLineDash([6, 5]);
      ell(c, pcx, pcy, 64, 13); c.stroke(); c.setLineDash([]);
      c.fillStyle = 'rgba(236,229,211,.9)'; c.font = '800 13px ' + FONT; c.textAlign = 'center';
      c.fillText('H', pcx, pcy + 4.5);
      for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#ece5d3' : '#d64545';
        c.fillRect(pcx - 75 + k * 15, pcy + 17, 15, 5); }
      c.globalAlpha = gh.done ? 0.97 : 0.78 + 0.16 * Math.sin(t * 5); }
    if (gh.kind === 'part') { spec.noBadge = 1; // -63 appareil réel en grand dans le cadre
      heliThumbDraw(c, spec, gh.x - 4, gh.y - 18, gh.w + 44, gh.h + 36); c.globalAlpha = 1;
      ghostFrame(c, gh.x + 2, gh.y - 12, gh.w + 32, gh.h + 24, gh, pulse, t); }
    else { heliThumbDraw(c, spec, gh.x, gh.y, gh.w, gh.h); c.globalAlpha = 1;
      ghostFrame(c, gh.x + 6, gh.y + 8, gh.w - 12, gh.h - 16, gh, pulse, t); }
  }
  c.restore();
}
function ghostFrame(c, x, y, w, h, gh, pulse, t) {
  c.strokeStyle = gh.done ? '#2f9e5f' : 'rgba(232,93,4,' + pulse.toFixed(2) + ')';
  c.lineWidth = 2.4; c.setLineDash(gh.done ? [] : [7, 5]); c.lineDashOffset = -(t * 26) % 12;
  rr(c, x - 3, y - 3, w + 6, h + 6, 10); c.stroke(); c.setLineDash([]);
  const ax = x + w / 2, ay = y - 16 + Math.sin(t * 4) * 2.4;
  c.fillStyle = gh.done ? '#2f9e5f' : '#e85d04';
  if (gh.done) { circ(c, ax, ay, 9); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ax - 4, ay); c.lineTo(ax - 1, ay + 3.4); c.lineTo(ax + 4.6, ay - 3.6); c.stroke(); }
  else { poly(c, [ax - 7, ay - 8, ax + 7, ay - 8, ax, ay + 2]); c.fill();
    c.fillRect(ax - 2.4, ay - 15, 4.8, 7.4); }
  // -66 libellé plaque du fantôme (ex. « Ligne secours · à ouvrir ») : aperçu honnête
  if (gh.tag) { let fs = 11; c.font = '800 ' + fs + 'px ' + FONT;
    while (c.measureText(gh.tag).width + 16 > 320 && fs > 8.5) { fs -= 0.5; c.font = '800 ' + fs + 'px ' + FONT; }
    const tw = c.measureText(gh.tag).width + 16, tx = x + 2, ty = y + h - 24;
    c.fillStyle = '#2b2f35'; rr(c, tx, ty, tw, 19, 5); c.fill();
    c.strokeStyle = '#131519'; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = '#ece5d3'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(gh.tag, tx + 8, ty + 10); c.textBaseline = 'alphabetic'; }
}

window.HTR = { mxVisible: () => !!MX.vis, vipDy: () => VIPAV.dy, draw, text, burst, fmt, eur, pct: pctFmt, mul: mulFmt, heliPreview, busPreview, sarHold, sarTarget, headGeo, toucheY: TOUCHE_Y,
  labelBoxes, pick, pickList, beacon, setQuality, brandLogo, record: recordBanner, portrait, season, snapshot, fx: fxIn, models: () => ({ heli: Object.keys(MODEL), exception: Object.keys(RSHAPE), bus: Object.keys(BUSM) }), version: 'art-v7.6-parcours', miniBase, setHalo, followStart, drawFollow, following: () => !!FOL.on, drawBlades,
  // bandes d'écran (px CSS) où le décor reste calme : aucun texte canvas (gains, bulles, pastilles de mission) ; l'UI y écrit l'argent (haut) et y pose ses objets (bas)
  safeTop: SAFE.top, safeBottom: SAFE.bottom, shopThumb }; // headGeo : géométrie de l'en-tête (tests de chevauchement)
})();
