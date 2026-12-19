/* Heli Tycoon - procedural ADAPTIVE audio engine (Web Audio API, no assets, no network, 100 % synthesised = royalty-free).

   v6 (full reference: heli-tycoon-studio/v6/audio-api.md). Every public function is a safe no-op before init(), when muted,
   or with odd arguments (never throws). New in v6:
     buy(n,{kind}) / buyRelease(total)      hold-to-buy: capped at ~8 sounds/s, chord arpeggio, resolution on release
     milestone(level,{kind}) combo(n) cashTier(log10) record(kind) achievement(rarity 0..3) offline(amount,secs)
     event(id, phase, {tone,lvl})           phase 'start'|'resolve'|'fail'|'end'|'loop'; family from the id, tone fallback
     HTAudio.alert(level 0..3) countdown(secLeft) daily(kind) crew(id,{lvl}) deco(kind)
     has(name) setVolume(0..1 | {master,music,sfx,amb}) getVolume() setProgress({base,prestige,era,hour})
     priority(name[,p]) duckFor(ms)
   New in v7 (full reference: heli-tycoon-studio/v7/audio-v7.md):
     season(id[,{base,cue}])  seasonal colour of the music + ambience (auto from the real date and hemisphere by
                              default; 'hiver'|'printemps'|'ete'|'automne' + 'noel'|'nouvel an'; 'off'; 'auto')
     story(kind) shutter() hangar(on) aircraft(rarity 0..3) mission(phase,{step}) regular(id) gift(size 1..4)
     cat() coffee() challenge(phase,{rank}) tutorial(step) livery(kind)
     Night music: softer nocturne (no hard drums, air pad, celesta stars, wider room, slower tempo).
   New in v7.1 (full reference: heli-tycoon-studio/v7/audio-v7.1.md):
     getMix() setMix({music, amb, sfx, on}) toggleMusic() musicOn()   separate faders, remembered (localStorage
                              'heliTycoon_audioVol'); music default 35 % for players who never touched it
     Calm arrangement of every piece (slower, soft piano / string pad / nylon guitar / harp, few notes, phrases
     decided afresh, the written tune only now and then, longer organised silences, no drums except a soft shaker
     in boost). load(kind) sling(phase) crewXp() levelUpCrew(id) recruit(id) qual(kind) fleetSwap(model)
     busSwap(model) mx(phase) actEvent(phase); winch(on) unchanged.
   Music v6: per-base eras (1-4), time-of-day variants (morning / day / evening mode change / night nocturne), key shift
   per prestige, a second piece per base (B-side), per-pass variations with anti-repetition memory, organised
   silences (coda + 45-120 s of ambience only), event moods (storm, lounge, pizzicato, percussion, festive, shimmer,
   tension), music voices capped at 24.

   Public API (all calls are safe at any time, even before init):
     HTAudio.init()                      call inside the first user gesture (iOS unlock)
     HTAudio.play(name)                  one-shot SFX (see SFX table; unknown names are ignored)
     HTAudio.setMuted(bool) / setMusic(bool) / setAmbience(bool) / rotor(level 0..1)
     HTAudio.setScene({theme, intensity, boost, menu, urgent})   game state, call a few times per second; smoothed here
         theme: 'sea'|'mount'|'city'|'north'|'south'|'peak'   intensity: 0..1   boost: bool   menu: 'none'|'sheet'|'map'
         urgent: bool (optional) - active rescue mission: adds a tense in-key pulse layer to the music (string ostinato
                 on the tonic + heartbeat + ticking clock); fades in ~0.5 s, out ~2 s. Omitted = unchanged.
     HTAudio.cue(name[, {theme}])        musical one-shots: 'prestige','unlock','rankup','offline','tier','contract','livery'
         cue('unlock', {theme}) = big new-base fanfare (music break). cue('unlock') WITHOUT a theme (or {small:true})
         = short livery-unlock reveal (same as cue('livery')); {big:true} forces the fanfare.
     HTAudio.winch(on)                   rescue winch motor loop (soft start / spin-down). Idempotent, safe before
                                         init; call winch(true) on hold start, winch(false) on release/complete/cancel
                                         (auto-stops after 30 s as a safety net, and on mute).
     Rescue (ALERTES SECOURS) SFX: play('sar_alert') = squelch + urgent two-tone + garbled radio call (supersedes a
         mission_alert fired in the same frame), play('sar_win') = radio "acknowledged" chirp + warm resolved chord in
         key + payout bell/coins (absorbs a mission_win / cue('contract') fired within 1.5 s, so calling the brief's
         play('mission_win') + cue('contract') alongside it never doubles up). play('spray') = paint can rattle + hiss.
     Airside minibus (middle production stage) SFX: play('bus_go') = brake release + diesel pull-away with a 1-2 upshift
         and tyre roll fading off; play('bus_door') = pneumatic door hiss + slide + end-stop clunk + soft in-key chime;
         play('bus_brake') = roll-to-stop + air-brake 'pssht'. Ambience also has a distant apron minibus (pass-bys and
         reversing with a back-up beeper) every ~30-70 s (not on 'peak').
     Cycle 5 SFX: play('ratchet') socket ratchet, play('airtool') pneumatic impact wrench, play('mx_done') turbine
         spool-up + in-key "back in service" chime, play('wx_clear') weather window opens (wind dies + light sting),
         play('ferry_go') radio clearance + distant departure, play('ferry_arrive') approach + radio + in-key chime.
     setScene({weather: kind|null})      weather front ambience layer, crossfaded (in 3 s / out 4 s). kind = the engine's
         label or id ('Mistral'|'Brouillard'|'Tempête de sable'|'Coup de vent'|'Williwaw'|'Mousson', or mistral|fog|sand|
         gale|williwaw|monsoon), true = the theme's kind, a G.wxState() object = its kind while phase==='front'.
         Fog also muffles the ambience and slightly the music, with a far foghorn on the tonic.
     setScene({night: 0..1})             night ambience (crickets on sea/south, rare owl, quieter traffic / fewer gulls,
         jets, fly-bys) + gentle music low-pass and -1 dB. Smoothed (~3 s).
     setScene({mx: bool})                optional: a maintenance check is visible -> quiet ratchet / air tool in the
         ambience every 5-12 s (also auto if window.HTR.mxVisible() exists and returns true).
     HTAudio.setTheme(theme)             legacy alias of setScene({theme})
     HTAudio.getState()                  debug snapshot

   Music: one original piece per base (6) + a travel theme for the map. Each piece = intro / A / B / C sections
   (horizontal re-sequencing, chosen at phrase boundaries from the game energy) with 4 vertical layers
   (base, melody, active, boost) whose gains follow the smoothed intensity / boost. Theme and menu changes are
   bar- (or beat-) quantised crossfades between "players". Stingers and UI tones are quantised to the current
   key (and to the beat for musical cues).
   Mix: music ~-20 dBFS RMS, SFX peaks <= -3 dBFS, glue compressor + limiter, phone-speaker EQ, ducking.
   CPU: one 25 ms lookahead scheduler, shared noise buffer, cached impulse response, voice caps, node clean-up,
   silent layers are not scheduled, everything suspended while the page is hidden. */
(function () {
  'use strict';
  var ctx = null, testMode = false;
  var master = null, limiter = null, comp = null, mixIn = null, sfxBus = null, stingBus = null, ambBus = null, ambMenu = null;
  var ambFog = null, musicBus = null, musicSum = null, musicLP = null, musicMenu = null, duckGain = null, musRev = null, fxRev = null, fxRevIn = null;
  var LPMAX = 18000, NYQ = 18000, noiseBuf = null, softCurve = null, radioCurve = null, pulseWave = null, pulseK = null, IRS = {};
  var muted = false, musicOn = true, ambOn = true;
  var vEnds = [], hEnds = [], lastPlay = {}, mVoices = 0;
  var rotorH = null, rotorLevel = 0, rotorOffTimer = null;
  var engineTimer = null, lastTick = 0, ambAcc = 0;
  var MAX_VOICES = 16, MAX_HELI = 3, MAX_MUSIC_VOICES = 24;
  // v6: per-priority voice reserve (0 UI, 1 gains, 2 events, 3 alerts): a burst of low-priority sounds can never
  // take the slots kept for events and alerts.
  var VOICE_CAP = [10, 13, 18, 24];
  var vol = { master: 1, music: 1, sfx: 1, amb: 1 }, sfxMain = null, stingMain = null, evBus = null;
  var inSched = false, sVoices = 0, mDrops = 0, mTight = 0, errLog = [], errCount = 0;
  var MUSIC_GAIN = 0.56, SFX_GAIN = 0.62, AMB_GAIN = 0.5, STING_GAIN = 0.55;
  var BP0 = 21;          // blade-pass frequency (Hz) at 100 % rotor RPM: 4 blades x 5.25 rev/s
  var SOUND_C = 343;     // speed of sound, m/s (Doppler)
  var MIN_GAP = { cash: 0.085, takeoff: 0.22, error: 0.15, tap: 0.045, buy: 0, levelup: 0.25, menu_open: 0.08, menu_close: 0.08,
    notify: 0.2, map_open: 0.3, map_close: 0.3, boost_on: 0.3, boost_off: 0.3, spray: 0.25, sar_alert: 0.8, sar_win: 0.8,
    mission_alert: 0.3, mission_win: 0.3 };
  var scene = { theme: 'sea', intensity: 0.25, boost: false, menu: 'none', urgent: false, night: 0, weather: null, mx: false };
  var sm = { I: 0.25, B: 0, U: 0, N: 0, F: 0, M: 0, S: 0, H: 0 };

  function safe(fn) {
    return function () {
      try { return fn.apply(null, arguments); } catch (e) { // never throw; keep a small log for diagnostics / tests
        errCount++; if (errLog.length < 20) errLog.push(String(e && e.stack || e).slice(0, 300));
      }
    };
  }
  function str(v) { if (typeof v === 'string') return v; if (v == null) return ''; try { return String(v); } catch (e) { return ''; } }
  function num(v, d) { if (typeof v !== 'number') { if (typeof v !== 'string' && typeof v !== 'boolean') return d; v = +v; } return isFinite(v) ? v : d; }
  function now() { return ctx.currentTime; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function ramp(param, value, time) {
    var t = now();
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(value, t + time);
  }
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function running() { return !!ctx && (testMode || ctx.state === 'running'); }
  function resumeCtx() {
    if (ctx && !testMode && ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) {
      try { var p = ctx.resume(); if (p && p.then) p.then(function () { try { flushPending(); } catch (e) { /* ignore */ } }, function () {}); } catch (e) { /* ignore */ }
    }
  }
  function countActive(arr) { var t = now(); for (var i = arr.length - 1; i >= 0; i--) if (arr[i] <= t) arr.splice(i, 1); return arr.length; }
  // Disconnect every node of a voice once its source has finished (keeps the graph small).
  // Music voices are counted only when scheduled by the music players (stingers use the same instruments but are
  // counted apart), so the < 25 music-voice budget really applies to the score.
  function cleanup(src, nodes, isMusic) {
    var mus = isMusic && inSched, st = isMusic && !inSched;
    if (mus) mVoices++; else if (st) sVoices++;
    src.onended = function () {
      if (mus) mVoices = Math.max(0, mVoices - 1); else if (st) sVoices = Math.max(0, sVoices - 1);
      for (var i = 0; i < nodes.length; i++) { try { nodes[i].disconnect(); } catch (e) { /* ignore */ } }
    };
  }
  function biq(type, f, q) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q == null ? 0.7 : q; return b; }
  function gainN(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function panner(v) {
    if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = v || 0; return p; }
    return null;
  }
  function noiseSrc(rate) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    s.playbackRate.value = rate || rnd(0.92, 1.08);
    return s;
  }
  function O(type, f, at) { var o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); return o; }

  // ---------- primitives (absolute time `at`) ----------
  // osc -> [lowpass] -> gain(env) -> bus
  function voice(freq, at, dur, o) {
    var bus = o.bus || sfxBus, vol = o.vol == null ? 0.25 : o.vol;
    var osc = ctx.createOscillator(), g = ctx.createGain(), nodes = [osc, g], head = osc;
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    if (o.detune) osc.detune.setValueAtTime(o.detune, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.glide || dur));
    if (o.lp) {
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = o.q || 0.7;
      f.frequency.setValueAtTime(o.lp, at);
      if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, at + dur);
      osc.connect(f); head = f; nodes.push(f);
    }
    var a = o.attack || 0.004;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + a);
    if (o.sustain) {
      g.gain.setTargetAtTime(vol * o.sustain, at + a, 0.08);
      g.gain.setValueAtTime(vol * o.sustain, at + Math.max(a + 0.01, dur - 0.06));
    }
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    head.connect(g); g.connect(bus);
    if (o.send) { g.connect(o.send); }
    osc.start(at); osc.stop(at + dur + 0.03);
    cleanup(osc, o.extra ? nodes.concat(o.extra) : nodes, !!o.music);
    return osc;
  }
  // noise -> filter -> gain -> bus
  function noiseAt(at, dur, o) {
    var bus = o.bus || sfxBus;
    var s = noiseSrc(o.rate), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = o.filter || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f1 || 800, at);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, at + dur);
    var a = o.attack == null ? dur * 0.4 : o.attack;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(o.vol || 0.15, at + Math.max(0.001, a));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    if (o.send) g.connect(o.send);
    s.start(at, Math.random() * 2.5); s.stop(at + dur + 0.03);
    var nodes = [s, f, g];
    cleanup(s, o.extra ? nodes.concat(o.extra) : nodes, !!o.music);
    return s;
  }
  // SFX helpers, relative start time (seconds from now)
  function tone(freq, start, dur, opts) { return voice(freq, now() + (start || 0), dur, opts || {}); }
  function noise(start, dur, opts) { return noiseAt(now() + (start || 0), dur, opts || {}); }
  // Briefly lower the music under big effects (also slightly the ambience).
  // B5: a duck already running is never restarted by a lighter / shorter one (no "pumping" on rapid taps):
  // the deepest level and the latest end win.
  var duckEnd = -1, duckAmt = 1;
  function duck(amount, len) {
    if (!duckGain) return;
    amount = clamp(num(amount, 1), 0.02, 1); len = clamp(num(len, 0.5), 0.05, 120);
    var t = now(), g = duckGain.gain, end = t + len;
    if (t < duckEnd) {
      if (amount >= duckAmt - 0.02 && end <= duckEnd + 0.05) return;
      amount = Math.min(amount, duckAmt); end = Math.max(end, duckEnd);
    }
    duckAmt = amount; duckEnd = end;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(amount, t + 0.05);
    g.setValueAtTime(amount, end);
    g.linearRampToValueAtTime(1, end + 0.6);
  }

  // =====================================================================================================
  // MUSIC THEORY / KEY AWARENESS
  // =====================================================================================================
  var MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10];
  function scName(sc) { return sc === MAJ ? 'maj' : sc === MIN ? 'min' : sc === DOR ? 'dor' : sc === MIX ? 'mix' : 'x'; }
  function degSemi(sc, d) { var n = sc.length, o = Math.floor(d / n); return 12 * o + sc[d - o * n]; }
  // chord token: "<degree><flags>"  flags: M major 3rd, m minor 3rd, s sus2, q sus4, 7 add 7th, 9 add 9th
  function parseChord(sc, tok) {
    var m = /^(\d)(.*)$/.exec(tok), d = +m[1], fl = m[2], r = degSemi(sc, d), third;
    if (fl.indexOf('M') >= 0) third = r + 4;
    else if (fl.indexOf('m') >= 0) third = r + 3;
    else if (fl.indexOf('s') >= 0) third = degSemi(sc, d + 1);
    else if (fl.indexOf('q') >= 0) third = degSemi(sc, d + 3);
    else third = degSemi(sc, d + 2);
    var t = [r, third, degSemi(sc, d + 4)];
    if (fl.indexOf('7') >= 0) t.push(degSemi(sc, d + 6));
    if (fl.indexOf('9') >= 0) t.push(degSemi(sc, d + 1) + 12);
    return { r: r, t: t };
  }
  var PARSE_WARN = [];
  // melody bar: "deg.len" tokens (deg may be negative and carry # or b), "-.len" = rest; each bar sums to spb
  function parseMel(sc, bars, spb, tag) {
    return bars.map(function (str, bi) {
      var ev = {}, p0 = 0;
      str.split(/\s+/).forEach(function (tok) {
        if (!tok) return;
        var p = tok.split('.'), len = +p[1] || 1;
        if (p[0] !== '-') {
          var m = /^(-?\d+)([#b]?)$/.exec(p[0]);
          if (m) { var ac = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0; ev[p0] = { s: degSemi(sc, +m[1]) + ac, l: len, d: +m[1], a: ac }; }
        }
        p0 += len;
      });
      if (p0 !== spb) PARSE_WARN.push(tag + ' bar ' + (bi + 1) + ' = ' + p0);
      return ev;
    });
  }
  // place chord tones (semitones from `base`) in the octave closest to `center`
  function voicing(base, tones, center) {
    var out = [];
    for (var i = 0; i < tones.length; i++) {
      var n = base + tones[i];
      while (n < center - 6) n += 12;
      while (n >= center + 6) n -= 12;
      if (out.indexOf(n) < 0) out.push(n);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  // =====================================================================================================
  // SYNTH INSTRUMENTS (music + stingers). L = {g: dry dest, w: reverb send, d: delay send}
  // =====================================================================================================
  function route(g, L, o) {
    g.connect(L.g);
    if (o && o.rv && L.w) g.connect(L.w);
    if (o && o.dl && L.d) g.connect(L.d);
  }
  // generic subtractive voice; P = preset
  function sv(L, at, f, dur, v, o, P) {
    var o1 = O(P.w1, f, at), srcs = [o1], nodes = [o1], g = ctx.createGain(), lp = biq('lowpass', P.lp0, P.q || 0.7);
    if (P.det) o1.detune.setValueAtTime(-P.det, at);
    if (P.scoop) { o1.frequency.setValueAtTime(f * 0.985, at); o1.frequency.exponentialRampToValueAtTime(f, at + P.scoop); }
    o1.connect(lp);
    var o2 = null;
    if (P.w2) {
      o2 = O(P.w2, f * (P.r2 || 1), at); if (P.det) o2.detune.setValueAtTime(P.det, at);
      var g2 = gainN(P.mix2 == null ? 1 : P.mix2); o2.connect(g2); g2.connect(lp); srcs.push(o2); nodes.push(o2, g2);
    }
    lp.frequency.setValueAtTime(P.lp0 * (P.vlp ? 0.6 + 0.6 * Math.min(1, v / P.vlp) : 1), at);
    if (P.lp1) lp.frequency.setTargetAtTime(P.lp1, at + (P.lpD || 0.002), P.lpT || 0.1);
    var a = P.a || 0.004, hold = Math.max(a, dur, P.minHold || 0), rel = P.rel || 0.1;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + a);
    if (P.sus != null) g.gain.setTargetAtTime(v * P.sus, at + a, P.dec || 0.2);
    g.gain.setTargetAtTime(0, at + hold, rel / 5);
    if (P.vib) {
      var lfo = O('sine', P.vibF || 5, at), lg = gainN(0);
      lg.gain.setValueAtTime(0, at); lg.gain.linearRampToValueAtTime(P.vib, at + Math.min(hold, 0.45));
      lfo.connect(lg); lg.connect(o1.detune); if (o2) lg.connect(o2.detune);
      srcs.push(lfo); nodes.push(lfo, lg);
    }
    lp.connect(g); route(g, L, o); nodes.push(lp, g);
    var end = at + hold + rel;
    for (var i = 0; i < srcs.length; i++) { srcs[i].start(at); srcs[i].stop(end); }
    cleanup(o1, nodes, true);
  }
  // chord version: every note shares one filter + one envelope
  function svc(L, at, notes, dur, v, o, P) {
    var g = ctx.createGain(), lp = biq(P.ft || 'lowpass', P.lp0, P.q || 0.7), nodes = [lp, g], last = null, k = v / Math.sqrt(notes.length);
    lp.frequency.setValueAtTime(P.lp0, at);
    if (P.lp1) lp.frequency.setTargetAtTime(P.lp1, at + (P.lpD || 0.002), P.lpT || 0.2);
    for (var i = 0; i < notes.length; i++) {
      var f = midi(notes[i]);
      var a1 = O(P.w1, f, at); a1.detune.setValueAtTime(-(P.det || 0) + (i % 2 ? 2 : -2), at); a1.connect(lp); nodes.push(a1); last = a1;
      if (P.w2) {
        var a2 = O(P.w2, f * (P.r2 || 1), at); a2.detune.setValueAtTime(P.det || 0, at);
        if (P.mix2 != null && P.mix2 !== 1) { var mg = gainN(P.mix2); a2.connect(mg); mg.connect(lp); nodes.push(mg); } else a2.connect(lp);
        nodes.push(a2);
      }
    }
    var a = P.a || 0.01, hold = Math.max(a, dur), rel = P.rel || 0.3;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(k, at + a);
    if (P.sus != null) g.gain.setTargetAtTime(k * P.sus, at + a, P.dec || 0.3);
    g.gain.setTargetAtTime(0, at + hold, rel / 5);
    lp.connect(g); route(g, L, o);
    var end = at + hold + rel;
    for (var j = 0; j < nodes.length; j++) if (nodes[j].start) { nodes[j].start(at); nodes[j].stop(end); }
    cleanup(last, nodes, true);
  }
  // struck/bell partials (sine), each partial with its own decay; beat = slow beating twin of the fundamental
  function partials(L, at, f0, ratios, amps, dur, v, o, beat) {
    var g = gainN(v), nodes = [g], last = null, longest = 0;
    for (var i = 0; i < ratios.length + (beat ? 1 : 0); i++) {
      var isB = i === ratios.length, r = isB ? beat : ratios[i], am = isB ? amps[0] * 0.7 : amps[i];
      if (f0 * r > NYQ) continue;
      var os = ctx.createOscillator(), e = ctx.createGain(), d = isB ? dur : dur / (1 + i * 0.6);
      os.type = 'sine'; os.frequency.value = f0 * r;
      e.gain.setValueAtTime(0, at);
      e.gain.linearRampToValueAtTime(am, at + 0.002);
      e.gain.setTargetAtTime(0, at + 0.002, d / 5);
      os.connect(e); e.connect(g); os.start(at); os.stop(at + d + 0.05);
      nodes.push(os, e);
      if (d >= longest) { longest = d; last = os; }
    }
    route(g, L, o);
    cleanup(last, nodes, true);
  }
  // bass with harmonics a phone speaker can play: sine -> soft clip -> lowpass
  function subBass(L, at, n, dur, v, o) {
    var f = midi(n), os = O('sine', f, at), pre = gainN(2.4), sh = ctx.createWaveShaper(), lp = biq('lowpass', 700, 0.7), g = ctx.createGain();
    sh.curve = softCurve;
    os.frequency.setValueAtTime(f * 1.04, at); os.frequency.exponentialRampToValueAtTime(f, at + 0.03);
    var hold = Math.max(0.05, dur);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.006);
    g.gain.setTargetAtTime(v * 0.75, at + 0.01, 0.15);
    g.gain.setTargetAtTime(0, at + hold, 0.03);
    os.connect(pre); pre.connect(sh); sh.connect(lp); lp.connect(g); route(g, L, o);
    os.start(at); os.stop(at + hold + 0.2);
    cleanup(os, [os, pre, sh, lp, g], true);
  }
  // breathy wooden flute (quena / bansuri): triangle + soft octave + filtered breath, scoop + delayed vibrato
  function flute(L, at, n, dur, v, o) {
    var f = midi(n), o1 = O('triangle', f, at), o2 = O('sine', f * 2, at), g2 = gainN(0.12), ns = noiseSrc(), bp = biq('bandpass', f * 2, 1.5), ng = gainN(0.35);
    var g = ctx.createGain(), lfo = O('sine', rnd(4.6, 5.4), at), lg = gainN(0);
    o1.frequency.setValueAtTime(f * 0.982, at); o1.frequency.exponentialRampToValueAtTime(f, at + 0.07);
    var hold = Math.max(0.12, dur);
    lg.gain.setValueAtTime(0, at); lg.gain.setValueAtTime(0, at + Math.min(0.25, hold * 0.4)); lg.gain.linearRampToValueAtTime(14, at + Math.min(hold, 0.7));
    lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.06);
    g.gain.setTargetAtTime(v * 0.82, at + 0.06, 0.2);
    g.gain.setTargetAtTime(0, at + hold, 0.04);
    o1.connect(g); o2.connect(g2); g2.connect(g); ns.connect(bp); bp.connect(ng); ng.connect(g); route(g, L, o);
    var end = at + hold + 0.25;
    o1.start(at); o2.start(at); lfo.start(at); ns.start(at, Math.random() * 2);
    o1.stop(end); o2.stop(end); lfo.stop(end); ns.stop(end);
    cleanup(o1, [o1, o2, g2, ns, bp, ng, g, lfo, lg], true);
  }

  var PRE = {
    nylon: { w1: 'triangle', w2: 'sawtooth', mix2: 0.22, det: 3, lp0: 3400, lp1: 650, lpT: 0.12, q: 1, a: 0.002, sus: 0, dec: 0.38, rel: 0.25, minHold: 0.9, vlp: 0.2 },
    nylonLead: { w1: 'triangle', w2: 'sawtooth', mix2: 0.3, det: 4, lp0: 4200, lp1: 900, lpT: 0.15, q: 1, a: 0.002, sus: 0.0, dec: 0.5, rel: 0.2, minHold: 0.45 },
    charango: { w1: 'sawtooth', w2: 'triangle', r2: 2, mix2: 0.5, det: 5, lp0: 4800, lp1: 1300, lpT: 0.07, q: 1, a: 0.002, sus: 0, dec: 0.28, rel: 0.2, minHold: 0.5 },
    harp: { w1: 'triangle', w2: 'sine', r2: 2, mix2: 0.3, lp0: 3000, lp1: 1500, lpT: 0.2, a: 0.002, sus: 0, dec: 0.6, rel: 0.4, minHold: 1.2 },
    pluck: { w1: 'sawtooth', w2: 'square', mix2: 0.5, det: 9, lp0: 3600, lp1: 420, lpT: 0.06, q: 3, a: 0.002, sus: 0, dec: 0.18, rel: 0.1, minHold: 0.22 },
    pbass: { w1: 'sawtooth', lp0: 1100, lp1: 280, lpT: 0.11, q: 3, a: 0.003, sus: 0.6, dec: 0.1, rel: 0.07 },
    tuba: { w1: 'sawtooth', w2: 'triangle', r2: 0.5, mix2: 0.6, lp0: 220, lp1: 650, lpT: 0.08, q: 0.8, a: 0.06, sus: 0.85, dec: 0.3, rel: 0.15 },
    horn: { w1: 'sawtooth', w2: 'sawtooth', det: 7, lp0: 320, lp1: 1500, lpT: 0.09, q: 0.9, a: 0.06, sus: 0.82, dec: 0.3, rel: 0.2 },
    alphorn: { w1: 'sawtooth', w2: 'triangle', det: 5, mix2: 0.8, lp0: 280, lp1: 1250, lpT: 0.11, q: 1.1, a: 0.08, sus: 0.85, dec: 0.4, rel: 0.25, vib: 11, vibF: 4.7 },
    lead: { w1: 'square', w2: 'sawtooth', mix2: 0.6, det: 10, lp0: 3200, lp1: 1700, lpT: 0.15, q: 2, a: 0.006, sus: 0.7, dec: 0.2, rel: 0.08 },
    pulse: { w1: 'sawtooth', w2: 'square', mix2: 0.5, det: 6, lp0: 1900, lp1: 480, lpT: 0.05, q: 4, a: 0.003, sus: 0, dec: 0.12, rel: 0.05, minHold: 0.12 },
    spic: { w1: 'sawtooth', w2: 'sawtooth', det: 8, lp0: 2300, lp1: 900, lpT: 0.05, a: 0.008, sus: 0, dec: 0.09, rel: 0.06, minHold: 0.1 },
    cello: { w1: 'sawtooth', w2: 'sawtooth', det: 6, lp0: 950, lp1: 700, lpT: 0.2, a: 0.03, sus: 0.8, dec: 0.2, rel: 0.12 },
    // chord presets
    pad: { w1: 'sawtooth', w2: 'sawtooth', det: 10, lp0: 1300, a: 0.5, sus: 1, rel: 0.9 },
    hornPad: { w1: 'sawtooth', w2: 'sawtooth', det: 7, lp0: 380, lp1: 1250, lpT: 0.25, a: 0.25, sus: 0.85, dec: 0.5, rel: 0.6 },
    brass: { w1: 'sawtooth', w2: 'sawtooth', det: 8, lp0: 500, lp1: 2400, lpT: 0.06, q: 1, a: 0.03, sus: 0.7, dec: 0.25, rel: 0.35 },
    accordion: { w1: 'square', w2: 'square', det: 14, lp0: 2000, a: 0.05, sus: 0.9, rel: 0.12 },
    strings: { w1: 'sawtooth', w2: 'sawtooth', det: 9, lp0: 1500, a: 0.35, sus: 0.9, rel: 0.7 },
    stab: { w1: 'sawtooth', w2: 'sawtooth', det: 8, lp0: 3200, lp1: 600, lpT: 0.06, q: 2, a: 0.003, sus: 0, dec: 0.12, rel: 0.06 },
    glassPad: { w1: 'triangle', w2: 'sine', r2: 2, mix2: 0.5, lp0: 2400, a: 0.8, sus: 1, rel: 1.2 },
    airPad: { w1: 'triangle', w2: 'triangle', det: 6, lp0: 2200, a: 1.4, sus: 1, rel: 1.8 },
    drone: { w1: 'sine', w2: 'triangle', det: 4, mix2: 0.25, lp0: 900, a: 2, sus: 1, rel: 2.5 }
  };
  var INST = {
    nylon: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.nylon); },
    nylonLead: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.nylonLead); },
    charango: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.charango); },
    harp: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.harp); },
    pluck: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.pluck); },
    pbass: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.pbass); },
    tuba: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.tuba); },
    horn: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.horn); },
    alphorn: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.alphorn); },
    lead: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.lead); },
    pulse: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.pulse); },
    spic: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.spic); },
    cello: function (L, at, n, d, v, o) { sv(L, at, midi(n), d, v, o, PRE.cello); },
    sub: subBass,
    flute: flute,
    celesta: function (L, at, n, d, v, o) { partials(L, at, midi(n), [1, 4, 10], [1, 0.16, 0.05], 0.9, v, o); },
    glass: function (L, at, n, d, v, o) { partials(L, at, midi(n), [1, 2, 3.98, 5.95], [1, 0.32, 0.14, 0.05], Math.max(0.8, d * 1.6), v, o); },
    bowl: function (L, at, n, d, v, o) { partials(L, at, midi(n), [1, 2.71, 5.15], [1, 0.45, 0.16], 4.5, v, o, 1.0045); },
    bell: function (L, at, n, d, v, o) { partials(L, at, midi(n), [1, 2, 3, 4.2], [1, 0.33, 0.12, 0.06], 1.2, v, o); }
  };
  // v7.1 soft (felt) piano: slightly stretched sine partials, each with its own decay, slow beating twin
  INST.piano = function (L, at, n, d, v, o) { var f = midi(n); partials(L, at, f, [1, 2.002, 3.007, 4.016], [1, 0.32, 0.11, 0.04], clamp(d * 1.4, 1.2, f < 160 ? 3.2 : 2.6), v, o, 1.0013); };
  PRE.softStr = { w1: 'sawtooth', w2: 'triangle', det: 7, mix2: 0.7, lp0: 820, a: 0.7, sus: 1, rel: 1.4 };
  var INSTC = {};
  ['pad', 'hornPad', 'brass', 'accordion', 'strings', 'stab', 'glassPad', 'airPad', 'drone', 'softStr'].forEach(function (k) {
    INSTC[k] = function (L, at, notes, d, v, o) { svc(L, at, notes, d, v, o, PRE[k]); };
  });
  // v6 instruments. Electric piano (2-op FM "tine" piano: warm lounge / chalet colour)
  function epiano(L, at, n, dur, v, o) {
    var f = midi(n), car = O('sine', f, at), mod = O('sine', f, at), mg = gainN(0), tine = O('sine', f * 7.02, at), tg = gainN(0), g = ctx.createGain();
    var hold = Math.max(0.15, dur), end = at + hold + 0.5, vv = Math.min(1, v / 0.08);
    mg.gain.setValueAtTime(f * (1.1 + 1.4 * vv), at); mg.gain.setTargetAtTime(f * 0.25, at + 0.005, 0.18);
    tg.gain.setValueAtTime(v * 0.18, at); tg.gain.setTargetAtTime(0, at + 0.002, 0.03);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.004);
    g.gain.setTargetAtTime(v * 0.35, at + 0.01, 0.45); g.gain.setTargetAtTime(0, at + hold, 0.09);
    mod.connect(mg); mg.connect(car.frequency); car.connect(g); tine.connect(tg); tg.connect(g); route(g, L, o);
    car.start(at); mod.start(at); tine.start(at); car.stop(end); mod.stop(end); tine.stop(at + 0.25);
    cleanup(car, [car, mod, mg, tine, tg, g], true);
  }
  INST.ep = epiano;
  INST.vibes = function (L, at, n, d, v, o) { partials(L, at, midi(n), [1, 3.93, 9.6], [1, 0.22, 0.05], Math.max(1.2, d * 1.4), v, o, 1.006); };
  INST.marimba = function (L, at, n, d, v, o) { partials(L, at, midi(n), [1, 3.99, 10.1], [1, 0.32, 0.07], 0.45, v, o); };
  INSTC.ep = function (L, at, notes, d, v, o) {
    var k = v / Math.sqrt(Math.max(1, notes.length));
    for (var i = 0; i < notes.length && i < 4; i++) epiano(L, at + i * 0.006, notes[i], d, k, o);
  };
  // soft synthetic choir ("aah" formants) for the very big moments
  INSTC.choir = function (L, at, notes, d, v, o) {
    var sum = gainN(1), g = ctx.createGain(), f1 = biq('bandpass', 760, 4), f2 = biq('bandpass', 1180, 5), f3 = biq('bandpass', 2650, 6), g3 = gainN(0.35);
    var nodes = [sum, g, f1, f2, f3, g3], last = null, hold = Math.max(0.4, d), end = at + hold + 1.0, k = v * 2.2 / Math.sqrt(Math.max(1, notes.length));
    for (var i = 0; i < notes.length && i < 4; i++) {
      for (var j = 0; j < 2; j++) {
        var os = O('sawtooth', midi(notes[i]), at); os.detune.setValueAtTime(j ? 7 : -7, at);
        os.connect(sum); os.start(at); os.stop(end); nodes.push(os); last = os;
      }
    }
    var lfo = O('sine', 5.2, at), lg = gainN(8); lfo.connect(lg); nodes.push(lfo, lg); lfo.start(at); lfo.stop(end);
    for (var q = 6; q < nodes.length - 2; q++) lg.connect(nodes[q].detune);
    sum.connect(f1); sum.connect(f2); sum.connect(f3); f3.connect(g3); f1.connect(g); f2.connect(g); g3.connect(g);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(k, at + 0.35); g.gain.setTargetAtTime(0, at + hold, 0.25);
    route(g, L, o);
    if (last) cleanup(last, nodes, true);
  };

  // ---------- drums: (L, at, vel, char, rootMidi, o) ----------
  function nz(L, at, dur, o, opt) {
    var s = noiseSrc(opt.rate), f = biq(opt.ft || 'bandpass', opt.f || 1000, opt.q || 1), g = ctx.createGain();
    if (opt.f2) f.frequency.exponentialRampToValueAtTime(opt.f2, at + dur);
    var a = opt.a == null ? 0.001 : opt.a;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(opt.v, at + a);
    if (opt.lin) g.gain.linearRampToValueAtTime(0, at + dur); else g.gain.setTargetAtTime(0, at + a, (dur - a) / 5);
    s.connect(f); f.connect(g); route(g, L, o);
    s.start(at, Math.random() * 2.5); s.stop(at + dur + 0.02);
    cleanup(s, [s, f, g], true);
  }
  function drop(L, at, f1, f2, glide, dur, v, o, clip) {
    var os = O('sine', f1, at), g = ctx.createGain(), nodes = [os, g], head = os;
    os.frequency.exponentialRampToValueAtTime(f2, at + glide);
    if (clip) { var pre = gainN(clip), sh = ctx.createWaveShaper(); sh.curve = softCurve; os.connect(pre); pre.connect(sh); head = sh; nodes.push(pre, sh); }
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.002);
    g.gain.setTargetAtTime(0, at + 0.002, dur / 5);
    head.connect(g); route(g, L, o);
    os.start(at); os.stop(at + dur + 0.02);
    cleanup(os, nodes, true);
  }
  var DRUM = {
    kick: function (L, at, v, c, r, o) { drop(L, at, 165, 50, 0.09, 0.34, v, o, 2.2); nz(L, at, 0.012, null, { ft: 'highpass', f: 3500, v: v * 0.12 }); },
    snare: function (L, at, v, c, r, o) { nz(L, at, 0.17, o, { ft: 'highpass', f: 1400, v: v * 0.8 }); drop(L, at, 210, 160, 0.05, 0.1, v * 0.55, null); },
    clap: function (L, at, v, c, r, o) {
      var s = noiseSrc(), f = biq('bandpass', 1150, 1.3), g = ctx.createGain(), p = g.gain;
      p.setValueAtTime(0, at);
      for (var i = 0; i < 3; i++) { var t = at + i * 0.011; p.setValueAtTime(v, t); p.setTargetAtTime(0, t + 0.001, 0.004); }
      p.setValueAtTime(v * 0.8, at + 0.034); p.setTargetAtTime(0, at + 0.035, 0.035);
      s.connect(f); f.connect(g); route(g, L, o || { rv: 1 });
      s.start(at, Math.random() * 2); s.stop(at + 0.25);
      cleanup(s, [s, f, g], true);
    },
    hat: function (L, at, v, c, r, o) { var open = c === 'X'; nz(L, at, open ? 0.22 : 0.04, o, { ft: 'highpass', f: 7800, v: v * (open ? 0.6 : 1) }); },
    shaker: function (L, at, v, c, r, o) { nz(L, at, 0.08, o, { ft: 'bandpass', f: 6000, q: 0.9, v: v, a: 0.018, lin: 1 }); },
    tamb: function (L, at, v, c, r, o) { nz(L, at, 0.13, o, { ft: 'bandpass', f: 8200, q: 1.6, v: v, a: 0.003 }); nz(L, at + 0.012, 0.08, null, { ft: 'highpass', f: 10000, v: v * 0.5 }); },
    rim: function (L, at, v, c, r, o) { drop(L, at, 2350, 2200, 0.02, 0.05, v * 0.9, o); nz(L, at, 0.012, null, { ft: 'bandpass', f: 3000, q: 2, v: v * 0.4 }); },
    wood: function (L, at, v, c, r, o) { drop(L, at, 950, 880, 0.03, 0.07, v, o); nz(L, at, 0.01, null, { ft: 'bandpass', f: 1800, q: 3, v: v * 0.5 }); },
    conga: function (L, at, v, c, r, o) { var hi = c !== 'X'; drop(L, at, hi ? 360 : 250, hi ? 320 : 215, 0.04, 0.22, v, o); nz(L, at, 0.015, null, { ft: 'bandpass', f: 1500, q: 1.5, v: v * 0.25 }); },
    tom: function (L, at, v, c, r, o) { var f = midi(r - 12); drop(L, at, f * 1.5, f, 0.08, 0.45, v, o || { rv: 1 }, 1.6); },
    timp: function (L, at, v, c, r, o) {
      var f = midi(r - 12); while (f < 70) f *= 2; while (f > 150) f /= 2;
      drop(L, at, f * 1.06, f, 0.05, 1.3, v * 0.8, o || { rv: 1 }, 1.4);
      partials(L, at, f, [1.5, 1.98], [0.35, 0.2], 0.8, v * 0.3, null);
      nz(L, at, 0.05, null, { ft: 'lowpass', f: 900, v: v * 0.25 });
    },
    bombo: function (L, at, v, c, r, o) { drop(L, at, 95, 62, 0.07, 0.55, v, o, 1.8); nz(L, at, 0.03, null, { ft: 'bandpass', f: 600, q: 1, v: v * 0.2 }); },
    frame: function (L, at, v, c, r, o) { drop(L, at, 118, 92, 0.06, 0.4, v, o, 1.5); nz(L, at, 0.04, o, { ft: 'bandpass', f: 700, q: 1.2, v: v * 0.25 }); },
    taiko: function (L, at, v, c, r, o) { drop(L, at, 82, 50, 0.12, 0.95, v, o || { rv: 1 }, 2); nz(L, at, 0.12, null, { ft: 'lowpass', f: 380, v: v * 0.4 }); },
    tingsha: function (L, at, v, c, r, o) { partials(L, at, 2280, [1, 1.006, 2.62], [1, 0.8, 0.25], 2.6, v, o || { rv: 1 }); },
    crash: function (L, at, v, c, r, o) { nz(L, at, 1.6, o, { ft: 'highpass', f: 5200, v: v, a: 0.002 }); nz(L, at, 0.9, null, { ft: 'bandpass', f: 3400, q: 0.6, v: v * 0.4 }); },
    brush: function (L, at, v, c, r, o) { nz(L, at, c === 'X' ? 0.22 : 0.12, o, { ft: 'bandpass', f: 4200, q: 0.7, v: v, a: c === 'X' ? 0.04 : 0.012, lin: 1 }); },
    riser: function (L, at, v, c, r, o, len) { nz(L, at, len || 1.8, o, { ft: 'bandpass', f: 400, f2: 6500, q: 2, v: v, a: (len || 1.8) * 0.95 }); }
  };
  var VEL = { X: 1, x: 0.7, o: 0.42, D: 1, d: 0.6, U: 0.7, u: 0.45, R: 1, '5': 0.85, '8': 0.85, '3': 0.8, '7': 0.75 };

  // =====================================================================================================
  // THE SCORE: one original piece per base + the travel theme. Degrees are scale degrees (0 = tonic).
  // part kinds: arp (digits index the chord voicing), bass (R/3/5/7/8), chord, strum (D d U u), mel,
  //             drum, drone (tonic pedal), sprinkle (random chord tones)
  // layers: base (always), mel (melody, 55-100 %), act (rises with intensity), boost (x2 / turbo)
  // sections: I intro, A verse (calm), B chorus (energy), C bridge
  // =====================================================================================================
  var TRACKS = {
    // Côte d'Azur: sunny Mediterranean nylon guitar, bossa-ish lilt, clave, accordion colour on the chorus
    sea: {
      bpm: 100, spb: 16, spbeat: 4, swing: 0.1, root: 50, scale: MAJ, rev: 0.2, dly: 0.16, dlyBeats: 0.75, gain: 0.97, sting: 'nylonLead', fill: 'conga',
      sec: {
        I: { bars: 4, ch: ['0', '3', '0', '4'] },
        A: { bars: 8, ch: ['0', '2', '3', '4', '5', '3', '1', '4'], mel: [
          '4.3 2.1 4.2 7.4 -.2 5.2 4.2', '2.6 1.2 2.2 4.2 2.4', '3.3 5.1 7.2 5.2 3.2 5.2 4.4', '4.8 -.4 6.2 7.2',
          '8.3 7.1 5.2 7.4 -.2 5.2 4.2', '3.6 5.2 4.2 3.2 2.2 1.2', '1.3 3.1 5.2 8.4 7.2 5.2 4.2', '4.6 5.2 6.4 -.4'] },
        B: { bars: 8, ch: ['3', '4', '2', '5', '3', '4', '0', '0'], mel: [
          '7.4 7.2 8.2 9.4 7.4', '8.6 7.2 6.4 4.4', '6.4 6.2 7.2 8.4 6.4', '5.8 -.4 4.2 5.2',
          '7.4 7.2 8.2 9.4 10.4', '11.6 10.2 9.4 8.4', '9.4 8.2 7.2 8.4 4.4', '7.12 -.4'] },
        C: { bars: 4, ch: ['5', '3', '1', '4'], mel: ['5.8 4.8', '3.8 2.8', '1.8 3.8', '4.12 -.4'] }
      },
      parts: [
        { k: 'arp', i: 'nylon', l: 'base', in: 'IABC', p: '0.2.1.2.3.2.1.2.', c: 60, v: 0.15, rv: 1 },
        { k: 'bass', i: 'pbass', l: 'base', in: 'IABC', p: 'R.....5.R.....5.', o: -1, v: 0.128 },
        { k: 'drum', i: 'shaker', l: 'base', in: 'ABC', p: 'o.x.o.xoo.x.o.xo', v: 0.07 },
        { k: 'mel', i: 'nylonLead', l: 'mel', in: 'ABC', o: 1, v: 0.2, rv: 1, dl: 1, dbl: 1 },
        { k: 'drum', i: 'rim', l: 'act', in: 'AB', p: 'x..x..x...x.x...', v: 0.12 },
        { k: 'drum', i: 'conga', l: 'act', in: 'ABC', p: '......o.X.....oo', v: 0.22 },
        { k: 'chord', i: 'accordion', l: 'act', in: 'B', p: 'X.......x.......', c: 64, v: 0.05 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'ABC', p: 'X.....x.X.......', v: 0.4 },
        { k: 'drum', i: 'clap', l: 'boost', in: 'AB', p: '....X.......X...', v: 0.2 },
        { k: 'drum', i: 'tamb', l: 'boost', in: 'ABC', p: '..x...x...x...xo', v: 0.1 }
      ]
    },
    // Alpes: alphorn melody with the "alphorn fa", warm horn pads, music-box celesta, timpani, mountain echo
    mount: {
      bpm: 84, spb: 16, spbeat: 4, swing: 0, root: 53, scale: MAJ, rev: 0.42, dly: 0.2, dlyBeats: 2, gain: 0.8, sting: 'alphorn', fill: 'snare',
      sec: {
        I: { bars: 4, ch: ['0', '3', '0q', '0'] },
        A: { bars: 8, ch: ['0', '3', '0', '4', '5', '3', '4', '0'], mel: [
          '4.4 7.4 9.6 7.2', '8.8 7.4 5.4', '4.4 7.4 9.4 11.4', '11.6 10.2 9.4 8.4',
          '9.8 8.4 7.4', '7.4 8.4 10.8', '11.4 10.2 9.2 8.4 6.4', '7.12 -.4'] },
        B: { bars: 8, ch: ['3', '0', '4', '5', '3', '0', '1', '4'], mel: [
          '10.6 9.2 8.4 7.4', '9.12 7.4', '8.6 9.2 10#.4 11.4', '12.12 -.4',
          '10.6 9.2 8.4 10.4', '11.8 9.4 7.4', '8.4 10.4 9.4 8.4', '8.8 -.4 6.4'] },
        C: { bars: 4, ch: ['5', '1', '3', '4'], mel: ['4.4 7.12', '-.16', '4.4 7.4 9.8', '-.16'] }
      },
      parts: [
        { k: 'chord', i: 'hornPad', l: 'base', in: 'IABC', p: 'X...............', c: 60, v: 0.075, rv: 1 },
        { k: 'bass', i: 'tuba', l: 'base', in: 'IABC', p: 'R.......5.......', o: -1, v: 0.128 },
        { k: 'mel', i: 'alphorn', l: 'mel', in: 'ABC', o: 0, v: 0.17, rv: 1, dl: 1 },
        { k: 'arp', i: 'celesta', l: 'act', in: 'ABC', p: '0...2...1...3...', c: 76, v: 0.06, rv: 1, dl: 1 },
        { k: 'drum', i: 'timp', l: 'act', in: 'ABC', p: 'X.......o.......', v: 0.256 },
        { k: 'chord', i: 'strings', l: 'act', in: 'B', p: 'X.......X.......', c: 67, v: 0.045, rv: 1 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'ABC', p: 'X.......X.......', v: 0.36 },
        { k: 'drum', i: 'snare', l: 'boost', in: 'ABC', p: 'x.oox.o.x.oox.oo', v: 0.12 }
      ]
    },
    // Dubaï: modern deep-house groove, sidechained pad, offbeat sub bass, stabs, plucked arp, glossy lead
    city: {
      bpm: 122, spb: 16, spbeat: 4, swing: 0.05, root: 45, scale: DOR, rev: 0.12, dly: 0.2, dlyBeats: 0.75, gain: 0.95, sting: 'lead', fill: 'snare', pump: 1,
      sec: {
        I: { bars: 4, ch: ['07', '07', '3', '3'] },
        A: { bars: 8, ch: ['07', '07', '3', '3', '27', '27', '6', '6'], mel: [
          '7.2 -.2 7.2 9.2 -.2 7.2 6.2 4.2', '-.4 4.2 6.2 7.4 -.4', '8.2 -.2 8.2 10.2 -.2 8.2 7.2 5.2', '-.4 5.2 7.2 8.4 -.4',
          '9.2 -.2 9.2 11.2 -.2 9.2 8.2 7.2', '-.4 6.2 8.2 9.4 -.4', '10.2 -.2 10.2 8.2 -.2 6.2 8.2 10.2', '11.6 -.2 4.2 6.2 7.4'] },
        B: { bars: 8, ch: ['27', '6', '07', '4', '27', '6', '3', '3'], mel: [
          '9.1 -.1 9.1 -.1 11.2 9.2 14.2 -.2 11.2 9.2', '10.4 -.2 8.2 10.2 11.2 10.4', '7.1 -.1 7.1 -.1 9.2 7.2 11.2 -.2 9.2 7.2', '8.4 -.2 6.2 4.2 6.2 7.4',
          '9.1 -.1 9.1 -.1 11.2 9.2 14.2 -.2 11.2 9.2', '10.4 -.2 11.2 12.2 11.2 10.4', '8.2 -.2 8.2 10.2 12.2 10.2 8.4', '7.8 -.8'] },
        C: { bars: 4, ch: ['27', '6', '07', '07'] }
      },
      parts: [
        { k: 'chord', i: 'pad', l: 'base', in: 'IABC', p: 'X...............', c: 60, v: 0.06, pump: 1, rv: 1 },
        { k: 'bass', i: 'sub', l: 'base', in: 'ABC', p: '..R...R...R...R.', o: 0, v: 0.105 },
        { k: 'drum', i: 'hat', l: 'base', in: 'ABC', p: '..o...o...o...o.', v: 0.06 },
        { k: 'drum', i: 'kick', l: 'act', in: 'AB', p: 'X...X...X...X...', v: 0.38 },
        { k: 'chord', i: 'stab', l: 'act', in: 'AB', p: '..X..X....X..X..', c: 64, v: 0.05, len: 1.5, dl: 1 },
        { k: 'arp', i: 'pluck', l: 'act', in: 'BC', p: '0213021302130213', c: 72, v: 0.05, dl: 1 },
        { k: 'mel', i: 'lead', l: 'mel', in: 'AB', o: 2, v: 0.085, dl: 1, rv: 1 },
        { k: 'drum', i: 'clap', l: 'boost', in: 'AB', p: '....X.......X...', v: 0.24 },
        { k: 'drum', i: 'hat', l: 'boost', in: 'ABC', p: 'oxoXoxoXoxoXoxoX', v: 0.06 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'C', p: 'X...X...X...X...', v: 0.4 }
      ]
    },
    // Mer du Nord: cold, driving D minor; pulsing saw ostinato, drone, tom pulse, glassy lead
    north: {
      bpm: 132, spb: 16, spbeat: 4, swing: 0, root: 50, scale: MIN, rev: 0.22, dly: 0.14, dlyBeats: 0.75, gain: 1.1, sting: 'glass', fill: 'tom',
      sec: {
        I: { bars: 4, ch: ['0', '0', '5', '6'] },
        A: { bars: 8, ch: ['0', '0', '5', '5', '2', '2', '6', '6'], mel: [
          '7.4 6.2 7.2 9.4 7.4', '4.6 3.2 2.4 -.4', '5.4 4.2 5.2 7.4 5.4', '3.6 2.2 0.4 -.4',
          '2.4 4.2 7.2 9.4 7.4', '8.6 7.2 6.4 -.4', '6.4 8.2 9.2 11.4 9.4', '8.8 6.4 4.4'] },
        B: { bars: 8, ch: ['0', '5', '2', '6', '0', '5', '3', '4M'], mel: [
          '7.2 7.2 9.2 7.2 11.4 9.2 7.2', '12.4 11.2 9.2 10.4 9.4', '9.2 9.2 11.2 9.2 14.4 11.4', '13.6 11.2 8.8',
          '7.2 7.2 9.2 7.2 11.4 9.2 7.2', '12.4 11.2 12.2 14.8', '10.4 9.2 10.2 12.4 10.4', '8.4 7.2 6#.2 8.8'] },
        C: { bars: 4, ch: ['5', '2', '6', '4M'] }
      },
      parts: [
        { k: 'arp', i: 'pulse', l: 'base', in: 'IABC', p: '0.0.1.0.0.1.0.2.', c: 57, v: 0.085 },
        { k: 'bass', i: 'sub', l: 'base', in: 'IABC', p: 'R...............', len: 16, o: -1, v: 0.09 },
        { k: 'chord', i: 'glassPad', l: 'base', in: 'ABC', p: 'X...............', c: 62, v: 0.045, rv: 1 },
        { k: 'drum', i: 'tom', l: 'act', in: 'ABC', p: 'X..x..X...X..x..', v: 0.208 },
        { k: 'bass', i: 'pbass', l: 'act', in: 'AB', p: 'R.R.R.R.R.R.R.R.', o: -1, v: 0.066 },
        { k: 'mel', i: 'glass', l: 'mel', in: 'AB', o: 1, v: 0.15, dl: 1, rv: 1 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'ABC', p: 'X...X...X...X...', v: 0.44 },
        { k: 'drum', i: 'snare', l: 'boost', in: 'AB', p: '....X.......X...', v: 0.24 },
        { k: 'drum', i: 'hat', l: 'boost', in: 'ABC', p: 'o.x.o.x.o.x.o.xX', v: 0.06 }
      ]
    },
    // Patagonie: 6/8 folk, charango strums, bombo, wooden flute (quena-like) over E minor
    south: {
      bpm: 70, spb: 12, spbeat: 6, swing: 0, root: 52, scale: MIN, rev: 0.2, dly: 0.12, dlyBeats: 0.3333, gain: 1.19, sting: 'flute', fill: 'bombo',
      sec: {
        I: { bars: 4, ch: ['0', '6', '5', '4M'] },
        A: { bars: 8, ch: ['0', '6', '5', '4M', '0', '6', '5', '4M7'], mel: [
          '4.3 3.1 4.2 7.6', '6.3 4.1 3.2 4.6', '2.3 3.1 4.2 5.4 4.2', '4.9 -.3',
          '7.3 6.1 7.2 9.6', '8.3 7.1 6.2 4.6', '5.3 4.1 2.2 4.2 3.2 2.2', '1.6 -1#.3 -.3'] },
        B: { bars: 8, ch: ['2', '6', '0', '0', '2', '6', '3', '4M'], mel: [
          '9.3 8.1 9.2 11.6', '8.3 7.1 8.2 11.6', '7.6 9.3 11.3', '11.9 -.3',
          '9.3 11.1 12.2 11.6', '10.3 9.1 8.2 6.6', '7.3 8.1 9.2 10.2 9.2 7.2', '8.6 -.6'] },
        C: { bars: 4, ch: ['5', '6', '0', '0'], mel: ['4.12', '6.12', '7.12', '-.12'] }
      },
      parts: [
        { k: 'strum', i: 'charango', l: 'base', in: 'IABC', p: 'D.....d.....', c: 62, v: 0.075 },
        { k: 'bass', i: 'pbass', l: 'base', in: 'IABC', p: 'R.....5.....', o: -1, v: 0.12 },
        { k: 'mel', i: 'flute', l: 'mel', in: 'ABC', o: 1, v: 0.15, rv: 1, dl: 1 },
        { k: 'strum', i: 'charango', l: 'act', in: 'ABC', p: '..d.u...d.u.', c: 62, v: 0.06 },
        { k: 'drum', i: 'bombo', l: 'act', in: 'ABC', p: 'X.....x..x..', v: 0.288 },
        { k: 'drum', i: 'wood', l: 'act', in: 'AB', p: '..x..x..x..x', v: 0.08 },
        { k: 'drum', i: 'shaker', l: 'boost', in: 'ABC', p: 'x.ox.ox.ox.o', v: 0.1 },
        { k: 'drum', i: 'bombo', l: 'boost', in: 'ABC', p: '...x..X....x', v: 0.24 },
        { k: 'drum', i: 'clap', l: 'boost', in: 'AB', p: '...X.....X..', v: 0.16 }
      ]
    },
    // Himalaya: slow and airy, tonic drone, singing-bowl bells, breathy flute, frame drum, tingsha
    peak: {
      bpm: 66, spb: 16, spbeat: 4, swing: 0, root: 50, scale: MAJ, rev: 0.5, dly: 0.18, dlyBeats: 1.5, gain: 1.06, sting: 'bowl', fill: 'frame',
      sec: {
        I: { bars: 4, ch: ['0s', '0s', '4q', '0s'] },
        A: { bars: 8, ch: ['0s', '0s', '4q', '4q', '5s', '5s', '3s', '3s'], mel: [
          '4.8 5.4 4.4', '2.12 1.4', '1.6 2.2 4.8', '-.16', '5.8 7.4 8.4', '9.12 8.4', '7.8 5.4 4.4', '4.12 -.4'] },
        B: { bars: 8, ch: ['3s7', '3s', '0s', '0s', '5s', '5s', '4q', '4'], mel: [
          '11.8 9.4 8.4', '7.8 8.4 9.4', '8.12 7.4', '4.16', '9.6 11.2 12.8', '11.8 9.8', '8.6 7.2 5.4 4.4', '1.8 2.4 4.4'] },
        C: { bars: 4, ch: ['5s', '3s', '0s', '0s'] }
      },
      parts: [
        { k: 'drone', i: 'drone', l: 'base', in: 'IABC', p: 'X...............................', v: 0.07 },
        { k: 'chord', i: 'airPad', l: 'base', in: 'IABC', p: 'X...............', c: 64, v: 0.05, rv: 1 },
        { k: 'sprinkle', i: 'bowl', l: 'base', in: 'IABC', every: 4, prob: 0.16, c: 74, v: 0.055, rv: 1 },
        { k: 'mel', i: 'flute', l: 'mel', in: 'ABC', o: 1, v: 0.14, rv: 1, dl: 1 },
        { k: 'arp', i: 'harp', l: 'act', in: 'ABC', p: '0.1.2.3.4.3.2.1.', c: 62, v: 0.06, rv: 1 },
        { k: 'drum', i: 'frame', l: 'act', in: 'ABC', p: 'X.......o...o...', v: 0.28, rv: 1 },
        { k: 'drum', i: 'tingsha', l: 'act', in: 'AB', p: 'X...............................', v: 0.035 },
        { k: 'drum', i: 'taiko', l: 'boost', in: 'ABC', p: 'X.....x.X.......', v: 0.36 },
        { k: 'drum', i: 'shaker', l: 'boost', in: 'ABC', p: 'o.x.o.x.o.x.o.x.', v: 0.07 },
        { k: 'drum', i: 'frame', l: 'boost', in: 'ABC', p: '..o...o...o...o.', v: 0.2 }
      ]
    },
    // Map / travel theme: adventurous G major (lydian II), spiccato strings, horn melody, timpani
    map: {
      bpm: 112, spb: 16, spbeat: 4, swing: 0, root: 55, scale: MAJ, rev: 0.28, dly: 0.1, dlyBeats: 0.75, gain: 1.1, sting: 'horn', fill: 'timp',
      sec: {
        I: { bars: 2, ch: ['0', '1M'] },
        A: { bars: 8, ch: ['0', '1M', '0', '1M', '5', '3', '4', '4'], mel: [
          '0.2 4.2 7.8 4.2 7.2', '8.8 7.2 8.2 9.4', '7.2 4.2 7.4 9.6 -.2', '8.12 -.4',
          '9.4 8.2 7.2 9.4 11.4', '10.6 9.2 7.8', '8.4 9.2 10.2 11.4 8.4', '11.8 -.4 4.2 6.2'] },
        B: { bars: 8, ch: ['3', '4', '5', '2', '3', '4', '0', '0'], mel: [
          '10.6 11.2 12.8', '11.6 10.2 9.4 8.4', '9.6 10.2 11.4 14.4', '11.12 -.4',
          '10.6 11.2 12.8', '13.6 12.2 11.4 13.4', '14.12 11.4', '14.8 -.8'] }
      },
      parts: [
        { k: 'arp', i: 'spic', l: 'base', in: 'IAB', p: '0121012101210121', c: 62, v: 0.05 },
        { k: 'bass', i: 'cello', l: 'base', in: 'IAB', p: 'R...R...R...R.R.', o: -1, v: 0.0975 },
        { k: 'mel', i: 'horn', l: 'mel', in: 'AB', o: 0, v: 0.15, rv: 1 },
        { k: 'drum', i: 'timp', l: 'act', in: 'AB', p: 'X.......X...o.o.', v: 0.24 },
        { k: 'chord', i: 'strings', l: 'act', in: 'B', p: 'X.......X.......', c: 67, v: 0.045, rv: 1 },
        { k: 'drum', i: 'snare', l: 'boost', in: 'AB', p: 'x.oox.o.x.oox.oo', v: 0.11 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'AB', p: 'X.......X.......', v: 0.36 }
      ]
    }
  };
  // ---- v6: B-sides (a second, calmer piece per base, drawn 1 time in 3 when the music comes back after a silence) ----
  var BSIDE = {
    // "Promenade": slow bossa on the Croisette, electric piano + brushes, vibraphone melody
    sea: { bpm: 92, spb: 16, spbeat: 4, swing: 0.12, root: 53, scale: MAJ, rev: 0.22, dly: 0.18, dlyBeats: 0.75, gain: 0.95, sting: 'vibes', fill: 'conga',
      sec: {
        I: { bars: 2, ch: ['0', '4'] },
        A: { bars: 8, ch: ['0', '5', '1', '4', '0', '5', '3', '4'], mel: ['4.6 2.2 0.4 2.4', '5.8 4.4 -.4', '3.6 1.2 3.4 5.4', '4.12 -.4', '7.6 6.2 4.4 2.4', '5.4 7.4 9.8', '8.6 7.2 5.4 3.4', '4.12 -.4'] },
        B: { bars: 8, ch: ['3', '4', '2', '5', '3', '4', '0', '0'], mel: ['7.4 8.4 9.8', '8.6 7.2 6.8', '9.4 8.4 7.4 6.4', '7.12 -.4', '10.4 9.4 8.8', '11.6 10.2 8.8', '9.4 7.4 4.4 7.4', '7.12 -.4'] }
      },
      parts: [
        { k: 'chord', i: 'ep', l: 'base', in: 'IAB', p: 'X.....x...X.....', c: 60, v: 0.07, rv: 1 },
        { k: 'bass', i: 'pbass', l: 'base', in: 'IAB', p: 'R......5R.....3.', o: -1, v: 0.12 },
        { k: 'drum', i: 'brush', l: 'base', in: 'AB', p: 'X.o.x.o.X.o.x.oo', v: 0.05 },
        { k: 'mel', i: 'vibes', l: 'mel', in: 'AB', o: 1, v: 0.17, rv: 1, dl: 1 },
        { k: 'arp', i: 'nylon', l: 'act', in: 'AB', p: '..1...2...1...3.', c: 64, v: 0.1, rv: 1 },
        { k: 'drum', i: 'rim', l: 'act', in: 'AB', p: '...x..x....x..x.', v: 0.09 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'AB', p: 'X.......X.......', v: 0.34 },
        { k: 'drum', i: 'shaker', l: 'boost', in: 'AB', p: 'o.x.o.x.o.x.o.x.', v: 0.08 }
      ] },
    // "Chalet": a slow waltz by the fire, music-box celesta, pizzicato, harp
    mount: { bpm: 88, spb: 12, spbeat: 4, swing: 0, root: 55, scale: MAJ, rev: 0.4, dly: 0.18, dlyBeats: 1.5, gain: 0.85, sting: 'celesta', fill: 'snare',
      sec: {
        I: { bars: 2, ch: ['0', '4'] },
        A: { bars: 8, ch: ['0', '3', '4', '0', '5', '1', '4', '0'], mel: ['4.8 2.4', '5.8 3.4', '4.4 6.4 8.4', '7.12', '9.8 7.4', '8.4 6.4 5.4', '4.6 6.2 8.4', '7.12'] },
        B: { bars: 8, ch: ['3', '0', '1', '4', '3', '0', '4', '0'], mel: ['10.8 9.4', '9.4 7.4 4.4', '8.6 6.2 5.4', '4.12', '12.6 10.2 9.4', '11.4 9.4 7.4', '8.4 11.4 8.4', '7.12'] }
      },
      parts: [
        { k: 'chord', i: 'strings', l: 'base', in: 'IAB', p: 'X...........', c: 62, v: 0.04, rv: 1 },
        { k: 'bass', i: 'pbass', l: 'base', in: 'IAB', p: 'R...........', o: -1, v: 0.11 },
        { k: 'arp', i: 'spic', l: 'base', in: 'AB', p: '....0...1...', c: 62, v: 0.05 },
        { k: 'mel', i: 'celesta', l: 'mel', in: 'AB', o: 1, v: 0.12, rv: 1, dl: 1 },
        { k: 'arp', i: 'harp', l: 'act', in: 'AB', p: '0.1.2.3.2.1.', c: 67, v: 0.05, rv: 1 },
        { k: 'drum', i: 'tamb', l: 'act', in: 'AB', p: '....x...x...', v: 0.05 },
        { k: 'drum', i: 'timp', l: 'boost', in: 'AB', p: 'X...........', v: 0.22 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'AB', p: 'X.....x.....', v: 0.3 }
      ] },
    // "Rooftop": neo-soul at golden hour, dorian vamp, electric piano, vibraphone
    city: { bpm: 94, spb: 16, spbeat: 4, swing: 0.12, root: 45, scale: DOR, rev: 0.16, dly: 0.22, dlyBeats: 0.75, gain: 0.95, sting: 'vibes', fill: 'snare',
      sec: {
        I: { bars: 2, ch: ['07', '37'] },
        A: { bars: 8, ch: ['07', '37', '07', '37', '6', '27', '37', '47'], mel: ['4.4 2.4 0.8', '5.6 3.2 5.8', '7.4 6.4 4.8', '5.12 -.4', '6.6 8.2 6.8', '9.6 7.2 4.8', '10.4 8.4 7.8', '6.4 7.4 8.8'] },
        B: { bars: 8, ch: ['37', '27', '07', '6', '37', '27', '47', '47'], mel: ['10.6 9.2 7.8', '9.4 11.4 9.8', '7.4 6.4 4.4 2.4', '6.12 -.4', '12.6 10.2 9.8', '11.4 9.4 8.8', '8.6 10.2 11.8', '7.12 -.4'] }
      },
      parts: [
        { k: 'chord', i: 'ep', l: 'base', in: 'IAB', p: 'X.......X.....x.', c: 60, v: 0.065, rv: 1 },
        { k: 'bass', i: 'sub', l: 'base', in: 'AB', p: 'R.....R...5.....', o: 0, v: 0.1 },
        { k: 'drum', i: 'hat', l: 'base', in: 'AB', p: 'x.o.x.o.x.o.x.oo', v: 0.045 },
        { k: 'mel', i: 'vibes', l: 'mel', in: 'AB', o: 1, v: 0.14, rv: 1, dl: 1 },
        { k: 'drum', i: 'kick', l: 'act', in: 'AB', p: 'X.....x...X.....', v: 0.3 },
        { k: 'drum', i: 'rim', l: 'act', in: 'AB', p: '....x.......x...', v: 0.1 },
        { k: 'drum', i: 'clap', l: 'boost', in: 'AB', p: '....X.......X...', v: 0.18 },
        { k: 'drum', i: 'shaker', l: 'boost', in: 'AB', p: 'o.x.o.x.o.x.o.x.', v: 0.07 }
      ] },
    // "Phare": the lighthouse, slow cello line over harp and glass
    north: { bpm: 104, spb: 16, spbeat: 4, swing: 0, root: 50, scale: MIN, rev: 0.35, dly: 0.2, dlyBeats: 1.5, gain: 1.05, sting: 'glass', fill: 'tom',
      sec: {
        I: { bars: 2, ch: ['0', '6'] },
        A: { bars: 8, ch: ['0', '5', '2', '6', '0', '5', '3', '4M'], mel: ['4.8 2.4 0.4', '5.8 7.8', '6.6 4.2 2.8', '6.12 -.4', '7.6 9.2 7.8', '7.8 5.8', '5.4 3.4 5.8', '4.8 6#.8'] },
        B: { bars: 8, ch: ['5', '6', '0', '0', '5', '6', '3', '4M'], mel: ['9.6 7.2 5.8', '8.6 6.2 3.8', '7.8 9.4 11.4', '11.12 -.4', '12.6 11.2 9.8', '10.6 8.2 6.8', '10.4 8.4 7.8', '6#.8 4.8'] }
      },
      parts: [
        { k: 'chord', i: 'glassPad', l: 'base', in: 'IAB', p: 'X...............', c: 62, v: 0.045, rv: 1 },
        { k: 'arp', i: 'harp', l: 'base', in: 'IAB', p: '0...1...2...1...', c: 62, v: 0.07, rv: 1, dl: 1 },
        { k: 'bass', i: 'sub', l: 'base', in: 'IAB', p: 'R...............', len: 16, o: -1, v: 0.085 },
        { k: 'mel', i: 'cello', l: 'mel', in: 'AB', o: 0, v: 0.12, rv: 1 },
        { k: 'arp', i: 'pulse', l: 'act', in: 'AB', p: '0.0.1.0.0.1.0.2.', c: 57, v: 0.06 },
        { k: 'drum', i: 'tom', l: 'act', in: 'AB', p: 'X.......X.....x.', v: 0.17 },
        { k: 'drum', i: 'kick', l: 'boost', in: 'AB', p: 'X...X...X...X...', v: 0.4 },
        { k: 'drum', i: 'hat', l: 'boost', in: 'AB', p: 'o.x.o.x.o.x.o.xX', v: 0.05 }
      ] },
    // "Estancia": 6/8 guitar ballad at the end of the day, nylon lead, charango colour
    south: { bpm: 62, spb: 12, spbeat: 6, swing: 0, root: 50, scale: MIN, rev: 0.24, dly: 0.14, dlyBeats: 0.3333, gain: 1.15, sting: 'nylonLead', fill: 'bombo',
      sec: {
        I: { bars: 2, ch: ['0', '4M'] },
        A: { bars: 8, ch: ['0', '3', '6', '2', '5', '3', '4M', '0'], mel: ['4.6 2.3 0.3', '5.6 3.6', '6.3 8.3 6.6', '4.9 -.3', '7.6 5.3 7.3', '10.3 7.3 5.6', '6#.6 4.6', '7.9 -.3'] },
        B: { bars: 8, ch: ['5', '6', '2', '0', '5', '6', '4M', '4M'], mel: ['9.6 7.3 5.3', '8.6 10.6', '9.3 11.3 13.6', '11.9 -.3', '12.6 9.3 7.3', '13.3 10.3 8.6', '11.6 8.6', '6#.6 4.6'] }
      },
      parts: [
        { k: 'arp', i: 'nylon', l: 'base', in: 'IAB', p: '0.1.2.3.2.1.', c: 60, v: 0.12, rv: 1 },
        { k: 'bass', i: 'pbass', l: 'base', in: 'IAB', p: 'R.....5.....', o: -1, v: 0.11 },
        { k: 'mel', i: 'nylonLead', l: 'mel', in: 'AB', o: 1, v: 0.17, rv: 1, dl: 1 },
        { k: 'strum', i: 'charango', l: 'act', in: 'AB', p: 'D.....d..u..', c: 62, v: 0.05 },
        { k: 'drum', i: 'bombo', l: 'act', in: 'AB', p: 'X........x..', v: 0.24 },
        { k: 'drum', i: 'shaker', l: 'boost', in: 'AB', p: 'x.ox.ox.ox.o', v: 0.09 },
        { k: 'drum', i: 'bombo', l: 'boost', in: 'AB', p: '...x..X.....', v: 0.2 }
      ] },
    // "Monastère": very slow, pentatonic glass melody over a drone, rare singing bowls
    peak: { bpm: 58, spb: 16, spbeat: 4, swing: 0, root: 52, scale: MAJ, rev: 0.55, dly: 0.2, dlyBeats: 1.5, gain: 1.05, sting: 'bowl', fill: 'frame',
      sec: {
        I: { bars: 2, ch: ['0s', '0s'] },
        A: { bars: 8, ch: ['0s', '4q', '5s', '3s', '0s', '4q', '3s', '0s'], mel: ['4.8 1.8', '1.12 -.4', '5.8 7.8', '4.12 -.4', '7.8 8.4 9.4', '8.16', '7.6 5.2 4.8', '4.4 2.4 0.8'] },
        B: { bars: 8, ch: ['5s', '3s', '0s', '4q', '5s', '3s', '4q', '0s'], mel: ['9.8 8.8', '7.12 -.4', '8.4 9.4 11.8', '11.12 -.4', '12.8 11.8', '11.6 9.2 8.8', '8.12 -.4', '7.16'] }
      },
      parts: [
        { k: 'drone', i: 'drone', l: 'base', in: 'IAB', p: 'X...............................', v: 0.06 },
        { k: 'chord', i: 'airPad', l: 'base', in: 'IAB', p: 'X...............', c: 64, v: 0.045, rv: 1 },
        { k: 'sprinkle', i: 'bowl', l: 'base', in: 'IAB', every: 8, prob: 0.12, c: 76, v: 0.045, rv: 1 },
        { k: 'mel', i: 'glass', l: 'mel', in: 'AB', o: 1, v: 0.13, rv: 1, dl: 1 },
        { k: 'arp', i: 'harp', l: 'act', in: 'AB', p: '0...2...1...3...', c: 64, v: 0.05, rv: 1 },
        { k: 'drum', i: 'frame', l: 'act', in: 'AB', p: 'X.......o.......', v: 0.22, rv: 1 },
        { k: 'drum', i: 'taiko', l: 'boost', in: 'AB', p: 'X.......X.......', v: 0.32 }
      ] }
  };
  // alternative lead instruments ("instrument:octave shift") and the soft night lead of every piece
  var TR_ALT = { sea: ['harp:0', 'vibes:0'], mount: ['horn:0', 'celesta:1'], city: ['ep:0', 'vibes:-1'], north: ['cello:-1', 'harp:0'],
    south: ['nylonLead:0', 'harp:0'], peak: ['glass:0', 'harp:0'], map: ['horn:0'] };
  var TR_SOFT = { sea: 'harp:0', mount: 'celesta:1', city: 'vibes:-1', north: 'glass:0', south: 'harp:0', peak: 'glass:0', map: 'horn:0' };
  var PIECE_NAMES = { sea: 'Riviera', mount: 'Alpage', city: 'Horizon', north: 'Plateforme', south: 'Pampa', peak: 'Sommet', map: 'Carte',
    sea_b: 'Promenade', mount_b: 'Chalet', city_b: 'Terrasse', north_b: 'Phare', south_b: 'Estancia', peak_b: 'Monastère' };
  (function () {
    for (var k in BSIDE) { BSIDE[k].of = k; TRACKS[k + '_b'] = BSIDE[k]; }
    // -58 : pièces des bases 7-12, dérivées des pièces existantes avec leur propre tonalité/tempo/mode/couleur
    // (avant, ces bases retombaient sur le thème mer). Même écriture, identité distincte à l'oreille.
    var DERIVE = {
      ice:    { of: 'north', root: 55, bpm: 92,  scale: DOR, rev: 0.5,  sting: 'glass',     name: 'Aurore' },
      japan:  { of: 'peak',  root: 57, bpm: 72,  scale: MAJ, rev: 0.42, sting: 'bowl',      name: 'Sakura' },
      canyon: { of: 'south', root: 45, bpm: 76,  scale: MIX, rev: 0.38, sting: 'nylonLead', name: 'Colorado' },
      safari: { of: 'sea',   root: 48, bpm: 112, scale: MIX, rev: 0.14, sting: 'nylonLead', name: 'Savane' },
      carib:  { of: 'sea',   root: 53, bpm: 108, scale: MAJ, rev: 0.24, sting: 'vibes', swing: 0.16, name: 'Alizés' },
      aus:    { of: 'mount', root: 50, bpm: 96,  scale: MIX, rev: 0.3,  sting: 'celesta',   name: 'Outback' }
    };
    for (var dk in DERIVE) {
      var d = DERIVE[dk], src = TRACKS[d.of], tr = JSON.parse(JSON.stringify(src));
      tr.root = d.root; tr.bpm = d.bpm; tr.scale = d.scale; tr.rev = d.rev; tr.sting = d.sting;
      if (d.swing != null) tr.swing = d.swing;
      tr.of = d.of; tr.name = d.name; TRACKS[dk] = tr; PIECE_NAMES[dk] = d.name;
      TR_ALT[dk] = TR_ALT[d.of]; TR_SOFT[dk] = TR_SOFT[d.of];
    }
  })();
  function parseSecs(tr, sc, tag) {
    var out = {};
    for (var s in tr.sec) {
      var S0 = tr.sec[s], S = { bars: S0.bars, ch: S0.ch, mel: S0.mel };
      S.chP = S.ch.map(function (tok) { return tok.split('|').map(function (x) { return parseChord(sc, x); }); });
      if (S.ch.length !== S.bars) PARSE_WARN.push(tag + '.' + s + ' chords ' + S.ch.length);
      if (S.mel) { S.melP = parseMel(sc, S.mel, tr.spb, tag + '.' + s); if (S.mel.length !== S.bars) PARSE_WARN.push(tag + '.' + s + ' mel bars'); }
      out[s] = S;
    }
    // era 4: heroic "D" section (chorus harmony and tune, re-orchestrated tutti)
    if (out.B && tag.indexOf('map') !== 0) out.D = { bars: out.B.bars, ch: out.B.ch, mel: out.B.mel, chP: out.B.chP, melP: out.B.melP, heroic: true };
    // coda before an organised silence: two bars on the tonic
    out.Z = { bars: 2, ch: ['0', '0'], chP: [[parseChord(sc, '0')], [parseChord(sc, '0')]] };
    return out;
  }
  // pre-parse the score
  (function () {
    for (var name in TRACKS) {
      var tr = TRACKS[name];
      tr.name = name; tr.sd = 60 / tr.bpm / tr.spbeat;
      tr.sec = parseSecs(tr, tr.scale, name);
      tr.parsed = {}; tr.parsed[scName(tr.scale)] = tr.sec;
      tr.parts.forEach(function (p) {
        if (p.p && (p.p.length % tr.spb)) PARSE_WARN.push(name + ' pattern ' + p.i + ' len ' + p.p.length);
        if (p.k === 'drum' && !DRUM[p.i]) PARSE_WARN.push(name + ' drum ' + p.i);
        if ((p.k === 'chord' || p.k === 'drone') && !INSTC[p.i]) PARSE_WARN.push(name + ' chord inst ' + p.i);
        if ((p.k === 'arp' || p.k === 'mel' || p.k === 'bass' || p.k === 'strum' || p.k === 'sprinkle') && !INST[p.i]) PARSE_WARN.push(name + ' inst ' + p.i);
      });
    }
  })();
  function secsFor(tr, sc) {
    var k = scName(sc);
    if (!tr.parsed[k]) tr.parsed[k] = parseSecs(tr, sc, tr.name + ':' + k);
    return tr.parsed[k];
  }
  var THEMES = ['sea', 'mount', 'city', 'north', 'south', 'peak', 'ice', 'japan', 'canyon', 'safari', 'carib', 'aus']; // -58 : bases 7-12

  // =====================================================================================================
  // ADAPTIVE MUSIC ENGINE
  // =====================================================================================================
  var players = [], main = null, restart = null, lastTheme = 'sea', LOOK = 0.16, lastView = null;
  // v6 progression / variety state
  var silence = null, musHist = [], SEED = (Math.random() * 1000) | 0, MO = { rv: 1 };
  var prog = { era: 0, eraBy: {}, prestige: 0, hour: null, base: null };
  var alertLvl = 0, alertUntil = 0, mood = null, moodUntil = 0, moodId = null;
  var ERA_CAP = [1, 0.45, 0.8, 1, 1], TOD_CAP = { morning: 0.6, day: 1, evening: 0.9, night: 0.7 };
  function energy() { return sm.B > 0.5 ? 2 : sm.I > 0.55 ? 1 : 0; }
  function curTrack() {
    if (main && main.tr) return main.tr;
    var w = scene.menu === 'map' ? 'map' : scene.theme;
    if (lastView && lastView.name === w) return lastView;
    return TRACKS[w] || TRACKS.sea;
  }
  // key-aware helpers for SFX / stingers
  function kn(deg, oct, tr) { tr = tr || curTrack(); return tr.root + 12 * (oct || 0) + degSemi(tr.scale, deg); }
  function kq(f) {
    var tr = curTrack(), n = 69 + 12 * Math.log(f / 440) / Math.LN2, r = Math.round(n), best = r, bd = 99;
    for (var c = r - 2; c <= r + 2; c++) {
      var pc = ((c - tr.root) % 12 + 12) % 12;
      if (tr.scale.indexOf(pc) >= 0 && Math.abs(c - n) < bd) { bd = Math.abs(c - n); best = c; }
    }
    return midi(best);
  }
  function curChord(tr) {
    tr = tr || curTrack();
    if (main && main.tr === tr && main.chord) return main.chord;
    return tr.sec.A.chP[0][0];
  }
  function alertLevel() { return Math.max(scene.urgent ? 3 : 0, alertLvl); }
  function hourNow() {
    var h = prog.hour;
    if (h == null || !isFinite(h)) { var d = new Date(); h = d.getHours() + d.getMinutes() / 60; }
    return ((h % 24) + 24) % 24;
  }
  function todPhase() {
    if (sm.N > 0.6) return 'night';
    var h = hourNow();
    return h >= 6 && h < 10 ? 'morning' : h >= 10 && h < 18 ? 'day' : h >= 18 && h < 22 ? 'evening' : 'night';
  }
  function keyShift() { return [0, 2, -1, 1][((prog.prestige | 0) % 4 + 4) % 4]; }
  function eraFor(name) {
    var e = prog.eraBy[name] || prog.era;
    // derived from the prestige count when the game gives it; unknown progression -> era 3 (the full v5 arrangement)
    if (!e) e = !prog.known ? 3 : prog.prestige <= 0 ? 1 : prog.prestige < 3 ? 2 : prog.prestige < 6 ? 3 : 4;
    return clamp(Math.round(e), 1, 4);
  }
  // A "view" of a piece: same score, with this session's key, mode, tempo, era and time of day
  function makeView(name, bside) {
    var base = bside && TRACKS[name + '_b'] ? TRACKS[name + '_b'] : (TRACKS[name] || TRACKS.sea);
    var v = Object.create(base), tod = name === 'map' ? 'day' : todPhase(), sc = base.scale, tk = 1;
    if (tod === 'evening') { tk = 0.94; sc = sc === MAJ ? MIX : sc === MIN ? DOR : sc === DOR ? MIN : sc; }
    else if (tod === 'night') tk = 0.92; else if (tod === 'morning') tk = 0.97;
    if (name !== 'map' && tod !== 'night') { var sc7 = seasCur(name); if (sc7) tk *= sc7.fest === 'noel' ? 0.97 : ({ winter: 0.98, spring: 1, summer: 1.02, autumn: 0.97 })[sc7.id] || 1; } // v7 season tempo
    if (calm) tk *= calmTempo(base);                                  // v7.1: slower, bars of ~3 s
    v.scale = sc; v.sec = secsFor(base, sc); v.bpm = base.bpm * tk; v.sd = base.sd / tk;
    v.root = base.root + (name === 'map' ? 0 : keyShift());
    v.tod = tod; v.era = name === 'map' ? 3 : eraFor(name); v.bside = base !== TRACKS[name]; v.piece = base.name; v.name = name;
    return v;
  }

  function newPlayer(name, at, sec, fadeIn, view) {
    var tr = view || makeView(name, false), p = { tr: tr, name: name, sd: tr.sd, nodes: [], lv: {}, step: 0, bar: 0, sec: sec || 'I', pass: {},
      nextTime: at, stopAt: Infinity, leaving: false, done: false, crash: false, melRest: false, chord: null, total: 0, vr: 0, lastVar: {}, actCap: 1 };
    p.actCap = name === 'map' ? 1 : ERA_CAP[tr.era] * (TOD_CAP[tr.tod] || 1);
    p.out = gainN(0); p.out.connect(musicSum);
    p.out.gain.setValueAtTime(0, Math.max(now(), at - 0.01));
    var og = tr.gain * (calm ? 1.45 : 1);                             // v7.1: the calm arrangement is sparser, a little more gain
    if (fadeIn) p.out.gain.setTargetAtTime(og, at, fadeIn / 3); else p.out.gain.setValueAtTime(og, at);
    var nite = tr.tod === 'night' && name !== 'map';                 // v7 nocturne: wider room, longer echoes
    p.rIn = gainN(tr.rev * (nite ? 1.4 : 1)); p.rIn.connect(musRev);
    p.dIn = gainN(1); var dl = ctx.createDelay(4), dlp = biq('lowpass', nite ? 2000 : 2600, 0.6), fb = gainN(nite ? 0.38 : 0.32), dRet = gainN(tr.dly * (nite ? 1.3 : 1));
    dl.delayTime.value = Math.min(3.9, tr.dlyBeats * 60 / tr.bpm);
    p.dIn.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(dRet); dRet.connect(p.out);
    p.nodes.push(p.out, p.rIn, p.dIn, dl, dlp, fb, dRet);
    ['base', 'mel', 'act', 'boost', 'urg', 'mood'].forEach(function (k) {
      var v = layerTarget(k, p), L = { g: gainN(v), w: gainN(v), d: gainN(v), v: v };
      L.g.connect(p.out); L.w.connect(p.rIn); L.d.connect(p.dIn);
      p.lv[k] = L; p.nodes.push(L.g, L.w, L.d);
    });
    p.pump = gainN(1); p.pump.connect(p.lv.base.g); p.nodes.push(p.pump);
    p.pumpL = { g: p.pump, w: p.lv.base.w, d: p.lv.base.d };
    var cyc = 0; ['I', 'A', 'A', 'B', 'C'].forEach(function (s) { if (tr.sec[s]) cyc += tr.sec[s].bars; });
    p.silAfter = calm ? Math.max(12, Math.round(cyc * rnd(1.0, 1.6))) : Math.max(16, Math.round(cyc * rnd(2, 3)));
    p.rh = parseChord(tr.scale, '5');
    if (name !== 'map') lastView = tr;
    startSection(p, p.sec);
    players.push(p);
    return p;
  }
  function layerTarget(k, p) {
    var a = sstep(0.12, 0.62, sm.I);
    if (k === 'base') return 1;
    if (k === 'mel') return 0.55 + 0.45 * a;
    if (k === 'act') return a * (p ? p.actCap : 1);
    if (k === 'urg') return sm.U;
    if (k === 'mood') return sm.M;
    return sm.B;
  }
  function fadeOut(p, at, len) {
    if (p.leaving) return;
    p.leaving = true;
    p.out.gain.setTargetAtTime(0, Math.max(now(), at), len / 4);
    p.stopAt = Math.max(now(), at) + len;
  }
  function killPlayer(p) {
    for (var i = 0; i < p.nodes.length; i++) { try { p.nodes[i].disconnect(); } catch (e) { /* ignore */ } }
  }
  function canRest() { return (calm ? energy() < 2 : energy() === 0) && !scene.boost && alertLevel() === 0 && !mood && scene.menu !== 'map'; }
  function wakeMusic() { return sm.B > 0.3 || scene.boost || alertLevel() >= 2 || !!mood; }
  // variation for this pass of a section, never the same twice in a row (anti-repetition memory, see getState().history)
  function pickVar(p, name) {
    if (name === 'I' || name === 'Z') return 0;
    var pass = p.pass[name] || 1, v = pass <= 1 ? 0 : (pass + SEED) % 4, prev = p.lastVar[name];
    if (pass > 1 && v === prev) v = (v + 1) % 4;
    var h = musHist.length ? musHist[musHist.length - 1] : null;
    if (h && h.piece === p.tr.piece && h.sec === name && h.v === v) v = (v + 1) % 4;
    if (pass > 1 && v === prev) v = (v + 2) % 4;
    p.lastVar[name] = v;
    musHist.push({ piece: p.tr.piece, sec: name, v: v, pass: pass, era: p.tr.era, tod: p.tr.tod });
    if (musHist.length > 24) musHist.shift();
    return v;
  }
  function startSection(p, name) {
    // organised silence: after 2-3 full cycles of calm play, a 2-bar coda then 45-120 s of ambience only
    if ((name === 'A' || name === 'B') && p === main && p.name !== 'map' && p.total >= p.silAfter && canRest()) name = 'Z';
    if (!p.tr.sec[name]) name = 'A';
    p.sec = name; p.bar = 0;
    p.pass[name] = (p.pass[name] || 0) + 1;
    var e = energy();
    // calm play: every second verse lets the melody breathe (accompaniment only, re-harmonised)
    p.melRest = e === 0 && name === 'A' && p.pass.A % 2 === 0;
    p.vr = pickVar(p, name);
    p.cb = null; if (name === 'I' || name === 'Z') p.cph = null;
    if ((name === 'B' || name === 'D') && (p.lv.act.v > 0.3 || p.lv.boost.v > 0.3)) p.crash = true;
  }
  function nextSection(p) {
    var cur = p.sec, e = energy(), hasC = !!p.tr.sec.C, hasD = p.tr.era >= 4 && !!p.tr.sec.D && p.name !== 'map';
    if (cur === 'I') return e === 2 ? 'B' : 'A';
    if (cur === 'B' && hasD && e >= 1 && p.pass.B % 2 === 1) return 'D';
    if (cur === 'D') return hasC && e === 1 ? 'C' : 'A';
    if (e === 2) return 'B';
    if (e === 1) {
      if (cur === 'A') return 'B';
      if (cur === 'B' && hasC && (p.pass.B % 2 === 0)) return 'C';
      return 'A';
    }
    if (cur === 'B') return 'A';
    if (cur === 'C') return 'A';
    return hasC && p.pass.A >= 2 && Math.random() < 0.45 ? 'C' : 'A';
  }
  function restAfterCoda(p) {
    fadeOut(p, now(), 2.5);
    p.stopAt = Math.min(p.stopAt, p.nextTime);
    if (main === p) { main = null; silence = { until: now() + (calm ? rnd(50, 120) : rnd(45, 120)), theme: p.name, at: now() }; }
  }
  function onBar(p) {
    var S = p.tr.sec[p.sec];
    if (p.sec === 'Z') { if (p.bar >= S.bars) restAfterCoda(p); return; }
    if (p.bar >= S.bars) { startSection(p, nextSection(p)); return; }
    // horizontal re-sequencing at the half-section phrase boundary
    if (p === main && p.bar === 4 && S.bars === 8) {
      var e = energy();
      if (e === 2 && p.sec === 'A') startSection(p, 'B');
      else if (e === 0 && p.sec === 'B') startSection(p, 'A');
    }
  }
  function advance(p) {
    p.step++; p.nextTime += p.sd;
    if (p.step >= p.tr.spb) { p.step = 0; p.bar++; p.total++; onBar(p); }
  }
  function patChar(pat, p) { return pat.charAt((p.bar * p.tr.spb + p.step) % pat.length); }
  function hitLen(pat, p) { // steps until the next hit of a pattern
    var spb = p.tr.spb, i0 = p.bar * spb + p.step;
    for (var k = 1; k < pat.length; k++) if (pat.charAt((i0 + k) % pat.length) !== '.') return k;
    return pat.length;
  }
  function room(n) { return mVoices + (n || 1) <= MAX_MUSIC_VOICES; }
  // lead instrument for this pass: original, alternative (variation 1) or the soft nocturne lead
  function leadFor(p, pt) {
    var spec = null;
    if (p.tr.tod === 'night' || sm.N > 0.6) spec = TR_SOFT[p.name];
    else if ((p.vr === 2 || p.sec === 'C') && p.name !== 'map' && seasonLead(p, pt)) return seasonLead(p, pt); // v7 seasonal lead
    else if (p.vr === 1 && !p.tr.bside) { var al = TR_ALT[p.name]; if (al) spec = al[((p.pass[p.sec] || 1) + SEED) % al.length]; }
    if (!spec) return { f: INST[pt.i], o: 0, k: 1 };
    var s = spec.split(':'), f = INST[s[0]];
    return f ? { f: f, o: +s[1] || 0, k: spec === TR_SOFT[p.name] ? 0.85 : 1 } : { f: INST[pt.i], o: 0, k: 1 };
  }
  function schedStep(p, t) {
    inSched = true;
    try { schedStepIn(p, t); } finally { inSched = false; }
  }
  function schedStepIn(p, t) {
    var tr = p.tr, S = tr.sec[p.sec], spb = tr.spb, st = p.step, bar = p.bar, sd = p.sd, sc = tr.scale;
    var at = t + (tr.swing && (st & 1) ? tr.swing * sd * 2 : 0);
    var chs = S.chP[bar % S.chP.length], ch = chs.length > 1 && st >= spb / 2 ? chs[1] : chs[0];
    if (p.melRest && p.sec === 'A' && ch.r === 0 && bar % 4 === 2) ch = p.rh;           // re-harmonisation (I -> vi)
    p.chord = ch;
    var base = tr.root, act = p.lv.act.v, bst = p.lv.boost.v, lastBar = bar === S.bars - 1, sk = p.sec === 'D' ? 'B' : p.sec;
    var nt = p.name !== 'map' && (tr.tod === 'night' || sm.N > 0.6);                         // v7 nocturne
    if (tr.pump && st % tr.spbeat === 0) { p.pump.gain.setValueAtTime(0.35, t); p.pump.gain.setTargetAtTime(1, t + 0.015, 0.075); }
    if (!room(1)) { mDrops++; return; }                                                    // music voice budget (< 25)
    if (p.sec === 'Z') { codaStep(p, at, st, bar, ch); return; }
    if (calm) p.crash = false;
    if (st === 0 && bar === 0 && p.crash && room(3)) { p.crash = false; DRUM.crash(p.lv.act.v > 0.3 ? p.lv.act : p.lv.boost, at, 0.11, 'X', base, { rv: 1 }); }
    // fills / risers at the end of a section when the energy is up
    if (!calm && lastBar && act > 0.3 && (!nt || bst > 0.5) && room(4)) {
      var fd = DRUM[tr.fill];
      if (st >= spb - 4 && fd) fd(p.lv.act, at, 0.12 + 0.05 * (st - (spb - 4)), 'x', ch.r + base, null);
      if (p.sec === 'C' && st === 0) DRUM.riser(p.lv.act, at, 0.07, 'x', base, { rv: 1 }, sd * spb);
    }
    var tight = mVoices >= MAX_MUSIC_VOICES - 6;
    if (tight) mTight++;
    if (!tight && p.lv.urg.v >= 0.02) urgentStep(p, at, st, bar, alertLevel() || 3);
    if (!tight && p.lv.mood.v >= 0.02 && mood) moodStep(p, at, st, bar, ch);
    if (!tight && !mood && p.name !== 'map' && p.lv.urg.v < 0.3 && (!calm || (p.total >> 2) % 2 === 0)) seasonStep(p, at, st, bar, ch);   // v7 seasonal colour (v7.1: one phrase in two)
    if (calm) { if (nt && !tight && st > 0 && st % tr.spbeat === 0 && Math.random() < 0.05 && room(2)) INST.celesta(p.lv.mel, at, pick(voicing(base, ch.t, 86)), 1.2, 0.012, MO); calmStep(p, at, st, bar, ch); return; }
    // v7 nocturne: a soft air pad under every bar and a few distant celesta "stars"
    if (nt && !tight) {
      if (st === 0 && room(3)) INSTC.airPad(p.lv.base, at, voicing(base, ch.t, 64), spb * sd, 0.024, MO);
      if (st > 0 && st % tr.spbeat === 0 && Math.random() < 0.1 && room(2)) INST.celesta(p.lv.mel, at, pick(voicing(base, ch.t, 86)), 1.2, 0.015, MO);
    }
    // era 3+: string pad on the chorus / bridge; era 4 heroic D section: brass + timpani
    if (!tight && st === 0 && p.name !== 'map' && act > 0.25) {
      if (tr.era >= 3 && (sk === 'B' || sk === 'C')) INSTC.strings(p.lv.act, at, voicing(base, ch.t, 67), spb * sd * 0.98, 0.028, MO);
      if (p.sec === 'D') { INSTC.brass(p.lv.act, at, voicing(base, ch.t, 62), spb * sd * 0.5, 0.05, MO); if (bar % 4 === 0) DRUM.timp(p.lv.act, at, 0.3, 'X', base + ch.r, MO); }
    }
    for (var i = 0; i < tr.parts.length; i++) {
      var pt = tr.parts[i];
      if (pt.in.indexOf(sk) < 0) continue;
      var L = p.lv[pt.l];
      if (L.v < 0.02) continue; // silent layer: don't spend CPU
      if (pt.l !== 'base' && pt.l !== 'mel' && tight) continue;
      if (!room(pt.k === 'drum' ? 3 : 1)) break;
      var c, v;
      if (pt.k === 'mel') {
        if (p.melRest || !S.melP) continue;
        if (p.vr === 3 && bar >= 4 && S.bars === 8 && p.sec !== 'D') {            // call & response: a counter-line answers
          if (st % (spb / 2) === 0) {
            var vcc = voicing(base, ch.t, 74), li3 = leadFor(p, pt);
            li3.f(L, at, vcc[(bar + st) % vcc.length], (spb / 2) * sd * 0.9, pt.v * 0.55, pt);
          }
          continue;
        }
        var e = S.melP[bar][st];
        if (!e) continue;
        var li = leadFor(p, pt), oc = base + 12 * (pt.o + li.o), n = oc + e.s, d = e.l * sd * 0.95;
        li.f(L, at, n, d, pt.v * rnd(0.92, 1.05) * li.k, pt);
        if ((p.vr === 2 || p.sec === 'D') && room(2)) li.f(L, at, oc + degSemi(sc, e.d - 2) + e.a, d, pt.v * 0.4 * li.k, pt); // third below
        if (p.sec === 'D' && room(2)) INST.horn(L, at, n - 12, d, pt.v * 0.45, pt);
        if (pt.dbl && bst > 0.5 && room(2)) li.f(L, at, n + 12, d, pt.v * 0.45, pt);
        continue;
      }
      if (pt.k === 'sprinkle') {
        if (st % pt.every || Math.random() > pt.prob) continue;
        var vs = voicing(base, ch.t, pt.c);
        INST[pt.i](L, at, pick(vs) + (Math.random() < 0.3 ? 12 : 0), 1, pt.v * rnd(0.6, 1.1), pt);
        continue;
      }
      c = patChar(pt.p, p);
      if (c === '.') continue;
      v = pt.v * (VEL[c] || 0.7) * rnd(0.9, 1.06);
      if (pt.k === 'drum') {
        if (nt) { if (NIGHT_HARD[pt.i] && bst < 0.5) continue; v *= 0.6; }
        DRUM[pt.i](L, at + rnd(-0.003, 0.003), v, c, base + ch.r, pt.rv ? pt : null); continue; }
      if (pt.k === 'bass') {
        if (nt) v *= 0.85;
        var bn = base + 12 * pt.o + ch.r, bt = ch.t;
        if (c === '5') bn += bt[2] - bt[0]; else if (c === '3') bn += bt[1] - bt[0]; else if (c === '8') bn += 12; else if (c === '7') bn += (bt[3] || bt[2]) - bt[0];
        INST[pt.i](L, at, bn, (pt.len || hitLen(pt.p, p)) * sd * 0.92, v, pt);
        continue;
      }
      var vc = voicing(base, ch.t, pt.c);
      if (pt.k === 'arp') {
        if (nt && bar % 2 === 1 && st % 4 === 2) continue;                              // the arpeggio breathes at night
        var idx = +c, nn = vc[idx % vc.length] + 12 * Math.floor(idx / vc.length);
        INST[pt.i](L, at, nn, hitLen(pt.p, p) * sd, v, pt);
      } else if (pt.k === 'chord') {
        INSTC[pt.i](pt.pump && tr.pump ? p.pumpL : L, at, vc, (pt.len || hitLen(pt.p, p)) * sd * 0.98, v, pt);
      } else if (pt.k === 'drone') {
        INSTC[pt.i](L, at, [base - 12, base - 5, base], (pt.len || hitLen(pt.p, p)) * sd, v, pt);
      } else if (pt.k === 'strum') {
        var up = c === 'U' || c === 'u', notes = vc.concat([vc[0] + 12, vc[1] + 12]);
        if (up) notes = notes.slice(2).reverse();
        for (var k = 0; k < notes.length && room(1); k++) INST[pt.i](L, at + k * (up ? 0.009 : 0.013), notes[k], 0.5, v * (1 - k * 0.06), pt);
      }
    }
  }
  // coda (2 bars) before an organised silence: the tonic chord rings out on the piece's own colours
  function codaStep(p, at, st, bar, ch) {
    if (st !== 0) return;
    var tr = p.tr, base = tr.root, bl = tr.spb * p.sd;
    if (bar === 0) {
      INSTC.airPad(p.lv.base, at, voicing(base, ch.t, 62), bl * 1.6, 0.055, MO);
      INST.sub(p.lv.base, at, base - 12, bl * 1.4, 0.07, null);
      var si = calm ? INST.piano : (INST[tr.sting] || INST.harp);
      si(p.lv.mel, at, base + 12, bl * 0.9, 0.09, MO);
      INST.celesta(p.lv.mel, at + bl * 0.5, base + 24 + degSemi(tr.scale, 4), 1, 0.04, MO);
    } else if (bar === 1) INST.celesta(p.lv.mel, at, base + 24, 1.2, 0.035, MO);
  }
  // =====================================================================================================
  // v7.1 (A2) CALM ARRANGEMENT: same harmony and key as each piece, re-orchestrated soft and airy.
  // Slower tempo (bars of ~3 s), no drums (a soft shaker only in boost), felted instruments (soft piano,
  // string pad, nylon guitar, harp), few notes, phrases of 4 bars that are each decided afresh (accompaniment
  // cell, instrument, melody or not). The written tune comes back only now and then, thinned to its long notes;
  // otherwise short generated motifs (2 bars, then 2 bars of rest) or no melody at all. Whole "breath" phrases
  // (pad only) and longer organised silences (ambience only). Music voices stay far under the 24 cap.
  // =====================================================================================================
  var calm = true;
  var CALM_ACC = { sea: ['nylon', 'harp', 'piano'], mount: ['harp', 'piano', 'nylon'], city: ['piano', 'nylon', 'harp'], north: ['piano', 'harp', 'nylon'],
    south: ['nylon', 'harp', 'piano'], peak: ['harp', 'piano', 'nylon'], map: ['piano', 'nylon', 'harp'] };
  // accompaniment cells: [fraction of the bar, index in the chord voicing]; the last one only when the game is busy
  var CALM_CELLS = [[[0, 0], [0.5, 2]], [[0, 0], [0.375, 1], [0.625, 2]], [[0, 1], [0.5, 0]], [[0.125, 1], [0.5, 2], [0.875, 0]], [[0, 0], [0.5, 1]],
    [[0, 0], [0.25, 1], [0.5, 2], [0.75, 1]]];
  // motif rhythms: [bar offset, fraction, length in bars]
  var CALM_RH = [[[0, 0, 0.5], [0, 0.5, 0.5], [1, 0, 1]], [[0, 0.25, 0.25], [0, 0.5, 0.5], [1, 0, 0.75]], [[0, 0, 0.75], [0, 0.75, 0.25], [1, 0, 0.5], [1, 0.5, 0.5]],
    [[0, 0.5, 0.5], [1, 0, 1.5]], [[0, 0, 0.375], [0, 0.375, 0.625], [1, 0.25, 1]]];
  var CALM_V = { nylon: 0.085, harp: 0.07, piano: 0.075 };
  var CO_PAD = { rv: 1 }, CO_ACC = { rv: 1 }, CO_MEL = { rv: 1, dl: 1 };
  function calmTempo(base) { return clamp(base.spb * base.sd / 3.0, 0.55, 0.85); }
  function melPart(tr) {
    if (tr.melPt !== undefined) return tr.melPt;
    var m = null; for (var i = 0; i < tr.parts.length; i++) if (tr.parts[i].k === 'mel') { m = tr.parts[i]; break; }
    try { tr.melPt = m; } catch (e) { /* frozen view */ }
    return m;
  }
  function calmMelInst(p) {
    var mp = melPart(p.tr), nt = p.tr.tod === 'night' || sm.N > 0.6, r = Math.random();
    if (!nt && r < 0.2 && p.name !== 'map') { var sl = seasonLead(p, { i: 'piano', o: mp ? mp.o : 1 }); if (sl) return { f: sl.f, o: sl.o, k: sl.k * 0.8 }; }
    if (r < 0.72 || !TR_SOFT[p.name]) return { f: INST.piano, o: 0, k: 1 };
    var s = TR_SOFT[p.name].split(':'), f = INST[s[0]];
    return f && s[0] !== 'horn' ? { f: f, o: +s[1] || 0, k: 0.75 } : { f: INST.piano, o: 0, k: 1 };
  }
  function calmPhrase(p, prev) {
    prev = prev || { n: 0, inst: -1, cell: -1, mel: 'none', tuneAgo: 9, melRun: 0 };
    var e = energy(), act = p.lv.act.v, ph = { n: prev.n + 1, tuneAgo: prev.tuneAgo + 1, melRun: 0 };
    var list = CALM_ACC[p.name] || CALM_ACC.sea;
    ph.inst = prev.inst < 0 ? 0 : (prev.n % 2 === 0 && Math.random() < 0.7 ? (prev.inst + 1 + ((Math.random() * 2) | 0)) % list.length : prev.inst);
    ph.instName = list[ph.inst];
    var nc = act > 0.45 ? CALM_CELLS.length : CALM_CELLS.length - 1;
    do { ph.cell = (Math.random() * nc) | 0; } while (ph.cell === prev.cell && nc > 1);
    ph.breath = prev.n >= 2 && !prev.breath && e < 2 && !p.lv.boost.v && Math.random() < 0.2;
    ph.pad = ph.breath || Math.random() < (sm.N > 0.5 ? 0.85 : 0.65);
    ph.mel = 'none';
    if (!ph.breath && p.sec !== 'I' && p.sec !== 'Z') {
      var want = prev.mel !== 'none' ? 0.3 : 0.55 + 0.15 * act;
      if (prev.melRun >= 2) want = 0;
      if (Math.random() < want) {
        var S = p.tr.sec[p.sec];
        ph.mel = S && S.melP && melPart(p.tr) && ph.tuneAgo >= 3 && Math.random() < 0.4 ? 'tune' : 'motif';
        ph.melRun = prev.melRun + 1;
        ph.mi = calmMelInst(p);
        if (ph.mel === 'tune') ph.tuneAgo = 0;
        else { ph.rh = CALM_RH[(Math.random() * CALM_RH.length) | 0]; ph.m0 = Math.random() < 0.6 ? 0 : 1; ph.dir = Math.random() < 0.5 ? 1 : -1; ph.prevN = null; }
      }
    }
    return ph;
  }
  function fracStep(f, spb) { return clamp(Math.round(f * spb), 0, spb - 1); }
  // the bar's events, decided at its downbeat
  function calmBar(p) {
    var tr = p.tr, spb = tr.spb, S = tr.sec[p.sec], pb = p.bar % 4, ev = {}, i;
    if (pb === 0 || !p.cph) p.cph = calmPhrase(p, p.cph);
    var ph = p.cph, last = pb === 3 || p.bar === S.bars - 1;
    function add(st, e) { (ev[st] || (ev[st] = [])).push(e); }
    if (ph.pad && (!ph.breath || pb % 2 === 0)) add(0, { k: 'pad', len: ph.breath ? 2 : 1 });
    if (!ph.breath || pb === 0) add(0, { k: 'bass' });
    if (!ph.breath) {
      var cell = CALM_CELLS[ph.cell];
      for (i = 0; i < cell.length; i++) {
        if (cell[i][0] > 0 && (last || Math.random() < 0.15)) continue;
        add(fracStep(cell[i][0], spb), { k: 'acc', i: cell[i][1] });
      }
      if (p.lv.act.v > 0.5 && !last && Math.random() < 0.5) add(fracStep(0.5, spb), { k: 'bass2' });
      if (ph.mel === 'tune' && S.melP && S.melP[p.bar]) {
        var row = S.melP[p.bar], cnt = 0, sb = tr.spbeat;
        for (i = 0; i < spb && cnt < (last ? 1 : 2); i++) { var me = row[i]; if (me && (i % sb === 0 || me.l >= sb)) { add(i, { k: 'tune', e: me }); cnt++; } }
      } else if (ph.mel === 'motif') {
        for (i = 0; i < ph.rh.length; i++) if (ph.m0 + ph.rh[i][0] === pb) add(fracStep(ph.rh[i][1], spb), { k: 'motif', len: ph.rh[i][2], first: i === 0, strong: ph.rh[i][1] === 0 });
      }
    }
    if (p.lv.boost.v > 0.3) for (i = 0; i < spb; i += Math.max(1, tr.spbeat / 2)) if (i % tr.spbeat) add(i, { k: 'shaker' });
    p.cb = ev;
  }
  function scaleMove(tr, n, steps) {
    var dir = steps > 0 ? 1 : -1, k = Math.abs(steps), m = n, g = 0;
    while (k > 0 && g++ < 24) { m += dir; if (tr.scale.indexOf(((m - tr.root) % 12 + 12) % 12) >= 0) k--; }
    return m;
  }
  function nearestTone(vc, n) { var b = vc[0], bd = 99; for (var i = 0; i < vc.length; i++) { var d = Math.abs(vc[i] - n); if (d < bd) { bd = d; b = vc[i]; } } return b; }
  function calmStep(p, at, st, bar, ch) {
    if (st === 0 || !p.cb) calmBar(p);
    var evs = p.cb[st];
    if (!evs) return;
    var tr = p.tr, base = tr.root, sd = p.sd, bl = tr.spb * sd, ph = p.cph, nt = tr.tod === 'night' || sm.N > 0.6, nk = nt ? 0.85 : 1;
    for (var j = 0; j < evs.length; j++) {
      var e = evs[j];
      if (!room(1)) { mDrops++; return; }
      if (e.k === 'pad') { (nt ? INSTC.airPad : INSTC.softStr)(p.lv.base, at, voicing(base, ch.t, 62), bl * e.len * 0.98, nt ? 0.032 : 0.036, CO_PAD); continue; }
      if (e.k === 'bass' || e.k === 'bass2') {
        var bn = base + ch.r; while (bn > 55) bn -= 12; while (bn < 43) bn += 12;
        if (e.k === 'bass2') bn += ch.t[2] - ch.t[0];
        INST.piano(e.k === 'bass' ? p.lv.base : p.lv.act, at, bn, bl * 0.9, (e.k === 'bass' ? 0.085 : 0.05) * nk, null);
        continue;
      }
      if (e.k === 'acc') {
        var nm = ph.instName, vc = voicing(base, ch.t, nm === 'harp' ? 69 : 64), n = vc[e.i % vc.length] + 12 * Math.floor(e.i / vc.length);
        INST[nm](p.lv.base, at + rnd(0, 0.012), n, sd * tr.spbeat * 1.5, (CALM_V[nm] || 0.07) * nk * rnd(0.85, 1.05), CO_ACC);
        continue;
      }
      if (e.k === 'tune') {
        var mp = melPart(tr), oc = base + 12 * ((mp ? mp.o : 1) + ph.mi.o), tn = oc + e.e.s;
        while (tn > 84) tn -= 12; while (tn < 60) tn += 12;
        ph.mi.f(p.lv.mel, at, tn, Math.max(e.e.l * sd * 0.95, sd * 2), 0.11 * ph.mi.k * nk, CO_MEL);
        continue;
      }
      if (e.k === 'motif') {
        var vm = voicing(base, ch.t, 74), mn;
        if (e.first || ph.prevN == null) mn = vm[vm.length - 1 - ((Math.random() * 2) | 0)] || vm[0];
        else {
          mn = scaleMove(tr, ph.prevN, ph.dir * (Math.random() < 0.7 ? 1 : 2));
          if (mn > 81 || mn < 64) { ph.dir = -ph.dir; mn = scaleMove(tr, ph.prevN, ph.dir); }
          if (e.strong) mn = nearestTone(voicing(base, ch.t, mn), mn);
          if (Math.random() < 0.3) ph.dir = -ph.dir;
        }
        ph.prevN = mn;
        ph.mi.f(p.lv.mel, at, mn, e.len * bl * 0.95, 0.1 * ph.mi.k * nk, CO_MEL);
        continue;
      }
      if (e.k === 'shaker') DRUM.shaker(p.lv.boost, at, 0.028, 'o', base, null);
    }
  }
  // ALERT / URGENT layer, locked to the track's grid and key. Level 3 (active rescue): tonic pedal in 8ths
  // (staccato strings, octave doubled) + 5th / flat-6th push every 2nd bar + "lub-dub" heartbeat + clock tick.
  // Level 2: heartbeat + quarter-note pulse. Level 1: discreet tick-tock clock on the beats.
  function urgentStep(p, at, st, bar, lvl) {
    var tr = p.tr, L = p.lv.urg, half = Math.max(1, tr.spbeat / 2), base = tr.root;
    if (lvl <= 1) {
      if (st % tr.spbeat) return;
      var b = st / tr.spbeat;
      if (b % 2) DRUM.rim(L, at, 0.045, 'x', base, null); else DRUM.wood(L, at, 0.06, 'x', base, null);
      return;
    }
    if (lvl === 2) {
      if (st % tr.spbeat) return;
      INST.spic(L, at, base, tr.spbeat * p.sd * 0.35, 0.09, null);
      if (st === 0) { DRUM.tom(L, at, 0.24, 'x', base, null); DRUM.tom(L, at + Math.min(0.2, p.sd * 1.6), 0.14, 'x', base, null); }
      return;
    }
    if (st % half) return;
    var k = st / half, nk = tr.spb / half, n = base, acc = k === 0 ? 1 : (k % 2 ? 0.62 : 0.78);
    if ((bar & 1) && k >= nk - 2) n = base + (k === nk - 2 ? 7 : degSemi(tr.scale, 5));
    INST.spic(L, at, n, half * p.sd * 0.6, 0.17 * acc, null);
    INST.spic(L, at, n + 12, half * p.sd * 0.5, 0.08 * acc, null);
    if (st === 0) { DRUM.tom(L, at, 0.3, 'x', base, null); DRUM.tom(L, at + Math.min(0.2, p.sd * 1.6), 0.18, 'x', base, null); }
    if (k % 2) DRUM.rim(L, at, 0.05, 'x', base, null);
  }
  // EVENT MOOD layer (layers, not new pieces): storm, lounge (VIP), pizzicato (inspection), percussion (strike),
  // festive (crowds, gala), shimmer (aurora), tension (breakdown / fire)
  var PERC_PAT = 'X..o..x.X..o.x..';
  var NIGHT_HARD = { kick: 1, snare: 1, clap: 1, tamb: 1, crash: 1, taiko: 1, bombo: 1, timp: 1, tom: 1 };
  function moodStep(p, at, st, bar, ch) {
    var tr = p.tr, L = p.lv.mood, spb = tr.spb, sb = tr.spbeat, base = tr.root, beat = st % sb === 0 ? st / sb : -1;
    switch (mood) {
      case 'storm':
        if (st === 0) { INST.cello(L, at, base - 12 + ch.r, spb * p.sd * 0.95, 0.06, null); if (bar % 2 === 0) DRUM.timp(L, at, 0.22, 'X', base + ch.r, MO); }
        if (bar % 2 === 1 && st >= spb - 3) DRUM.timp(L, at, 0.08 + 0.04 * (st - (spb - 3)), 'x', base, MO);
        break;
      case 'lounge':
        if (beat === 1 || beat === 3) INSTC.ep(L, at, voicing(base, ch.t, 64), p.sd * sb * 0.8, 0.045, MO);
        if (beat >= 0) DRUM.brush(L, at, 0.045, beat % 2 ? 'x' : 'X', base, null);
        break;
      case 'pizz':
        if (beat >= 0) INST.spic(L, at, base + ch.r + (beat % 2 ? ch.t[2] - ch.t[0] : 0), p.sd * sb * 0.35, 0.065, null);
        break;
      case 'perc':
        var c = PERC_PAT.charAt(st % PERC_PAT.length);
        if (c === 'X') DRUM.frame(L, at, 0.2, c, base, null); else if (c !== '.') DRUM.conga(L, at, 0.14, c, base, null);
        break;
      case 'festive':
        if (st % 2 === 0 && Math.random() < 0.28) INST.celesta(L, at, pick(voicing(base, ch.t, 79)), 0.5, 0.035, MO);
        if (beat >= 0 && beat % 2 === 1) DRUM.tamb(L, at, 0.045, 'x', base, null);
        break;
      case 'shimmer':
        if (st % 4 === 0 && Math.random() < 0.4) INST.glass(L, at, pick(voicing(base, ch.t, 84)), 1, 0.03, MO);
        break;
      case 'tension':
        if (st % Math.max(1, sb / 2) === 0) INST.spic(L, at, base - 12 + (bar % 4 === 3 && st >= spb / 2 ? 7 : 0), p.sd * 1.2, st % sb === 0 ? 0.06 : 0.035, null);
        break;
    }
  }
  function updateLayers(t) {
    if (!main) return;
    for (var k in main.lv) {
      var L = main.lv[k], tg = layerTarget(k, main);
      if (Math.abs(tg - L.v) > 0.01 || (tg === 0 && L.v !== 0)) {
        var tc = k === 'boost' ? 0.12 : k === 'urg' ? 0.25 : k === 'mood' ? 0.8 : 0.6;
        L.g.gain.setTargetAtTime(tg, t, tc); L.w.gain.setTargetAtTime(tg, t, tc); L.d.gain.setTargetAtTime(tg, t, tc);
        L.v = tg < 0.005 ? 0 : tg;
      }
    }
  }
  function wantTrack() { return scene.menu === 'map' ? 'map' : (THEMES.indexOf(scene.theme) >= 0 ? scene.theme : 'sea'); }
  function switchTo(want, t) {
    var p = main, spb = p.tr.spb, left = (spb - p.step) % spb, at = p.nextTime + left * p.sd;
    var quick = want === 'map' || p.name === 'map';
    if (at - t > (quick ? 0.6 : 2.2)) { var sb = p.tr.spbeat, sl = (sb - p.step % sb) % sb; at = p.nextTime + sl * p.sd; }
    var sec = (p.name === 'map' && want === lastTheme) ? 'A' : 'I';
    fadeOut(p, at, quick ? 0.9 : 1.6);
    main = newPlayer(want, at, sec, quick ? 0.25 : 0.5);
    if (want !== 'map') lastTheme = want;
  }
  // stop all music now and restart (want track) at `at`, used by the big cues
  function musicBreak(fadeLen, at, sec, crash) {
    for (var i = 0; i < players.length; i++) fadeOut(players[i], now(), fadeLen);
    main = null; silence = null;
    restart = { at: at, sec: sec, crash: crash };
  }
  function musicTick(t) {
    var want = wantTrack();
    if (restart) {
      if (t >= restart.at - LOOK - 0.05) {
        main = newPlayer(want, Math.max(restart.at, t + 0.02), restart.sec, 0);
        if (restart.crash) main.crash = true;
        if (want !== 'map') lastTheme = want;
        restart = null;
      }
    } else if (!main) {
      if (!silence || t >= silence.until || want !== silence.theme || wakeMusic()) {
        var bs = !!(silence && silence.theme === want && TRACKS[want + '_b'] && Math.random() < 1 / 3);
        silence = null;
        main = newPlayer(want, t + 0.08, 'I', 0.4, makeView(want, bs));
        if (want !== 'map') lastTheme = want;
      }
    } else if (main.name !== want) switchTo(want, t);
    updateLayers(t);
    for (var i = players.length - 1; i >= 0; i--) {
      var p = players[i];
      if (!p.done) {
        // B9: after a stall, jump to the next grid step instead of drifting off the bar
        if (p.nextTime < t - 0.1) {
          var k = Math.ceil((t + 0.02 - p.nextTime) / p.sd), n = Math.min(k, 4096);
          for (var j = 0; j < n; j++) { if (p.nextTime >= p.stopAt) { p.done = true; break; } advance(p); }
          if (k > n) p.nextTime += (k - n) * p.sd;
        }
        while (!p.done && p.nextTime < t + LOOK) {
          if (p.nextTime >= p.stopAt) { p.done = true; break; }
          schedStep(p, p.nextTime); advance(p);
        }
      }
      if (p.done && t > p.stopAt + 4) { killPlayer(p); players.splice(i, 1); }
    }
  }
  function stopAllMusic() {
    for (var i = 0; i < players.length; i++) fadeOut(players[i], now(), 0.3);
    main = null; restart = null; silence = null;
  }
  // next musical grid point (beat or 8th) of the current music, or `now` if no music / too far away
  function qTime(div) {
    var t = now() + 0.02;
    if (!musicOn || !main || main.leaving) return t;
    var p = main, d = div === '8th' ? Math.max(1, p.tr.spbeat / 2) : p.tr.spbeat, b = p.nextTime - (p.step % d) * p.sd;
    while (b < t) b += d * p.sd;
    return b - t > 0.4 ? t : b;
  }

  // =====================================================================================================
  // MUSICAL CUES (stingers in the key of the current music)
  // =====================================================================================================
  var STL = null, RV = { rv: 1 };
  function chordNotes(tr, tok, center) { var c = parseChord(tr.scale, tok); return voicing(tr.root, c.t, center); }
  function stingInst(tr) { return INST[tr.sting] || INST.horn; }
  var CUE = {
    // v7.5 blade balancing done: torque-wrench click on the balance weights, two soft vibraphone notes (third -> octave)
    balance_ok: function (tr) {
      var t = now() + 0.01, R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.14, '8th', 0.25);
      duck(0.85, 0.9);
      click(t, { f: 1900, q: 5, vol: 0.08, thock: 0 }); click(t + 0.012, { f: 2700, q: 6, vol: 0.05, thock: 0 });
      INST.vibes(STL, t0, R + 24 + degSemi(sc, 2), 0.5, 0.045, RV);
      INST.vibes(STL, t0 + 0.15, R + 24 + degSemi(sc, 7), 0.9, 0.05, RV);
    },
    rankup: function (tr) {
      var t = qTime('beat'), d = Math.min(0.11, tr.sd * 1.2), R = tr.root, li = stingInst(tr);
      duck(0.45, 1.3);
      [0, 2, 4].forEach(function (dg, i) { li(STL, t + i * d, R + 12 + degSemi(tr.scale, dg), d * 1.1, 0.2, RV); });
      li(STL, t + 3 * d, R + 24, 0.9, 0.24, RV);
      INSTC.brass(STL, t + 3 * d, chordNotes(tr, '0', 62), 0.8, 0.16, RV);
      DRUM.timp(STL, t + 3 * d, 0.5, 'X', R, RV);
      DRUM.crash(STL, t + 3 * d, 0.06, 'X', R, RV);
      INST.celesta(STL, t + 3 * d + 0.05, R + 36, 1, 0.08, RV);
      busy(t + 3 * d + 0.6);
    },
    tier: function (tr) {
      var t = qTime('8th'), R = tr.root, dg = [0, 2, 4, 7, 9, 11, 14];
      duck(0.65, 0.9);
      for (var i = 0; i < dg.length; i++) INST.celesta(STL, t + i * 0.045, R + 12 + degSemi(tr.scale, dg[i]), 0.6, 0.07 + i * 0.01, RV);
      stingInst(tr)(STL, t + dg.length * 0.045, R + 24, 0.5, 0.16, RV);
      nz(STL, t, 0.45, RV, { ft: 'highpass', f: 6000, v: 0.05, a: 0.3 });
    },
    contract: function (tr) {
      // a rescue success (sar_win) already carries its own resolved chord + payout: don't stack a second stinger
      if (ctx && now() - sarWinLast < 1.5) return;
      var t = qTime('beat'), R = tr.root, minor = tr.scale[2] === 3;
      lastContract = grouped(2.8, function () { contractBody(tr, t, R, minor); });
      busy(t + 1.0);
    },
    livery: function (tr) { liveryCue(tr); },
    unlock: function (tr, opts) {
      // livery unlocks (no base theme given) get a short reveal; the big fanfare is reserved for new bases
      if (!opts || opts.small || (!opts.theme && !opts.big)) { liveryCue(tr); return; }
      unlockBig(tr);
    }
  };
  function contractBody(tr, t, R, minor) {
    duck(0.5, 1.3);
    click(t, { f: 900, q: 1.5, vol: 0.35, thock: 130 });              // rubber stamp
    INSTC.brass(STL, t, chordNotes(tr, minor ? '4M' : '4', 60), 0.24, 0.15, RV);
    stingInst(tr)(STL, t, R + 12 + degSemi(tr.scale, 4), 0.22, 0.17, RV);
    INSTC.brass(STL, t + 0.27, chordNotes(tr, '0', 62), 0.9, 0.17, RV);
    stingInst(tr)(STL, t + 0.27, R + 24, 0.85, 0.2, RV);
    DRUM.timp(STL, t + 0.27, 0.45, 'X', R, RV);
    payout(t + 0.3, 0.16);
  }
  function unlockBig(tr) {
    var t = now() + 0.04, R = tr.root, sc = tr.scale, h = INST.horn, tri = 0.11;
    if (musicOn) musicBreak(0.35, t + 2.75, 'I', false); else duck(0.3, 2.4);
    [4, 4, 4].forEach(function (dg, i) { h(STL, t + i * tri, R + degSemi(sc, dg), tri * 0.8, 0.2, RV); h(STL, t + i * tri, R + 12 + degSemi(sc, dg), tri * 0.8, 0.12, RV); });
    var t1 = t + 3 * tri;
    h(STL, t1, R + 7 + 5, 0.42, 0.22, RV); h(STL, t1, R + 12, 0.42, 0.24, RV);
    INSTC.brass(STL, t1, chordNotes(tr, '0', 60), 0.42, 0.16, RV);
    DRUM.timp(STL, t1, 0.5, 'X', R, RV);
    INSTC.brass(STL, t1 + 0.48, chordNotes(tr, '3', 62), 0.22, 0.15, RV);
    h(STL, t1 + 0.48, R + 12 + degSemi(sc, 5), 0.22, 0.2, RV);
    INSTC.brass(STL, t1 + 0.74, chordNotes(tr, tr.scale[2] === 3 ? '4M' : '4', 62), 0.22, 0.15, RV);
    h(STL, t1 + 0.74, R + 12 + degSemi(sc, 6) + (tr.scale[2] === 3 ? 1 : 0), 0.22, 0.2, RV);
    for (var i = 0; i < 8; i++) DRUM.timp(STL, t1 + 0.48 + i * 0.065, 0.12 + i * 0.03, 'x', R, RV);
    var t2 = t1 + 1.0;
    INSTC.brass(STL, t2, chordNotes(tr, '0', 64), 1.3, 0.2, RV);
    INSTC.strings(STL, t2, chordNotes(tr, '0', 72), 1.4, 0.08, RV);
    h(STL, t2, R + 24, 1.2, 0.22, RV); h(STL, t2, R + 12, 1.2, 0.18, RV);
    DRUM.timp(STL, t2, 0.6, 'X', R, RV); DRUM.crash(STL, t2, 0.1, 'X', R, RV);
    [0, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t2 + 0.08 + i * 0.06, R + 24 + degSemi(sc, dg), 0.8, 0.06, RV); });
    busy(t2 + 0.8);
  }
  CUE.prestige = function (tr) {
    var t = now() + 0.04, L = 2.4, R = tr.root, sc = tr.scale, minor = sc[2] === 3;
    busy(t + L + 0.6);
    if (musicOn) musicBreak(0.6, t + L, 'B', true); else duck(0.3, L + 1.5);
    SFX.flyby();
    // swell: strings + low brass crescendo on IV -> V, timpani roll, reverse cymbal
    swellChord(chordNotes(tr, '3', 60).concat([R - 12 + degSemi(sc, 3)]), t, L * 0.5, 0.02, 0.1, 300, 1400);
    swellChord(chordNotes(tr, minor ? '4M' : '4', 62).concat([R - 12 + degSemi(sc, 4)]), t + L * 0.5, L * 0.5, 0.1, 0.2, 1400, 3800);
    for (var i = 0, tt = t + L * 0.35; tt < t + L - 0.03; i++) { DRUM.timp(STL, tt, 0.08 + 0.4 * (tt - t) / L, 'x', R + degSemi(sc, 4), RV); tt += Math.max(0.05, 0.16 - i * 0.008); }
    nz(STL, t + 0.3, L - 0.3, RV, { ft: 'highpass', f: 4500, v: 0.12, a: L - 0.35, lin: 1 });
    // hit
    var h = t + L;
    INSTC.brass(STL, h, chordNotes(tr, '0', 62).concat([R + 24]), 1.6, 0.24, RV);
    INSTC.strings(STL, h, chordNotes(tr, '0', 74), 1.8, 0.1, RV);
    INST.horn(STL, h, R, 1.4, 0.2, RV); INST.horn(STL, h, R + 12, 1.4, 0.2, RV);
    DRUM.taiko(STL, h, 0.6, 'X', R, RV); DRUM.timp(STL, h, 0.6, 'X', R, RV); DRUM.crash(STL, h, 0.14, 'X', R, RV);
    [0, 2, 4, 7, 9, 11, 14].forEach(function (dg, i) { INST.celesta(STL, h + 0.1 + i * 0.05, R + 24 + degSemi(sc, dg), 0.9, 0.06, RV); });
  };
  CUE.offline = function (tr) {
    var t = now() + 0.05, R = tr.root, sc = tr.scale;
    if (musicOn) musicBreak(0.6, t + 2.5, 'I', false);
    INSTC.airPad(STL, t, chordNotes(tr, '0', 62), 2.0, 0.1, RV);
    INST.sub(STL, t, R - 12, 2.0, 0.12, null);
    [4, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t + 0.35 + i * 0.26, R + 24 + degSemi(sc, dg), 1.2, 0.09, RV); });
    stingInst(tr)(STL, t + 0.35 + 3 * 0.26, R + 24 + degSemi(sc, 7) - 12, 1.0, 0.12, RV);
    noiseAt(t, 1.2, { filter: 'bandpass', f1: 300, f2: 2400, q: 0.8, vol: 0.04, attack: 1.0, bus: stingBus });
  };
  CUE.contract_claim = CUE.contract;
  function swellChord(notes, at, len, v0, v1, f0, f1) {
    var g = ctx.createGain(), lp = biq('lowpass', f0, 0.9), nodes = [g, lp], last = null;
    lp.frequency.setValueAtTime(f0, at); lp.frequency.exponentialRampToValueAtTime(f1, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v0 + 0.001, at + 0.05); g.gain.exponentialRampToValueAtTime(v1, at + len);
    g.gain.setTargetAtTime(0, at + len, 0.03);
    for (var i = 0; i < notes.length; i++) for (var j = 0; j < 2; j++) {
      var o = O('sawtooth', midi(notes[i]), at); o.detune.value = j ? 9 : -9; o.connect(lp); o.start(at); o.stop(at + len + 0.2); nodes.push(o); last = o;
    }
    lp.connect(g); g.connect(stingBus); g.connect(fxRevIn);
    cleanup(last, nodes, false);
  }

  // =====================================================================================================
  // REALISTIC SFX BUILDING BLOCKS
  // =====================================================================================================
  // Struck metal (coin, bell, gold bar): inharmonic sine partials, higher ones decay faster.
  function metal(at, f0, ratios, amps, dur, vol, bus) {
    var g = ctx.createGain(), nodes = [g], last = null;
    g.gain.value = vol; g.connect(bus || sfxBus);
    for (var i = 0; i < ratios.length; i++) {
      if (i && f0 * ratios[i] > NYQ) continue;
      var o = ctx.createOscillator(), e = ctx.createGain(), d = dur / (1 + i * 0.7);
      o.type = 'sine'; o.frequency.value = f0 * ratios[i];
      e.gain.setValueAtTime(0.0001, at);
      e.gain.linearRampToValueAtTime(amps[i], at + 0.0015);
      e.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(e); e.connect(g); o.start(at); o.stop(at + d + 0.02);
      nodes.push(o, e);
      if (!last || d >= dur) last = o;
    }
    cleanup(last, nodes, false);
  }
  var COIN_R = [1, 1.59, 2.14, 2.65], COIN_A = [0.5, 0.35, 0.25, 0.15];
  function coin(at, vol, bus) {
    var f = rnd(2300, 3400);
    metal(at, f, COIN_R, COIN_A, rnd(0.14, 0.24), vol, bus);
    noiseAt(at, 0.012, { filter: 'highpass', f1: 4500, vol: vol * 0.6, attack: 0.0008, bus: bus });
  }
  // Cash-register bell "ching" (tuned to the current key) + drawer.
  function registerBell(at, vol) {
    metal(at, kq(rnd(1560, 1640)), [1, 2.0, 2.76, 4.1, 5.4], [0.5, 0.25, 0.3, 0.12, 0.08], 0.75, vol);
  }
  // Mechanical click (toggle switch, relay, nozzle): resonant noise tick + small body "thock".
  function click(at, o) {
    o = o || {};
    var v = o.vol || 0.3;
    noiseAt(at, o.len || 0.014, { filter: 'bandpass', f1: o.f || 3200, q: o.q || 4, vol: v, attack: 0.0006 });
    noiseAt(at, 0.006, { filter: 'highpass', f1: 6000, vol: v * 0.35, attack: 0.0004 });
    if (o.thock !== 0) voice(o.thock || 380, at, 0.035, { type: 'sine', vol: v * 0.7, to: (o.thock || 380) * 0.6, attack: 0.001 });
  }
  // Electronic cockpit / cabin chime (pitch snapped to the current key): sine + soft harmonics.
  function chime(at, f, dur, vol, bus) {
    metal(at, kq(f), [1, 2, 3, 4.2], [0.55, 0.18, 0.06, 0.03], dur, vol, bus);
  }
  function chimeN(at, n, dur, vol) { metal(at, midi(n), [1, 2, 3, 4.2], [0.55, 0.18, 0.06, 0.03], dur, vol, sfxBus); }
  // Turbine whine chirp (start-up / spool sweep) with a little vibrato via detune.
  function whine(at, dur, f1, f2, vol, bus) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = gainN(0.45), lfo = ctx.createOscillator(), ld = gainN(14);
    o.type = 'sine'; o2.type = 'sine';
    o.frequency.setValueAtTime(f1, at); o.frequency.exponentialRampToValueAtTime(f2, at + dur * 0.85);
    o2.frequency.setValueAtTime(f1 * 0.63, at); o2.frequency.exponentialRampToValueAtTime(f2 * 0.63, at + dur * 0.85);
    lfo.frequency.value = rnd(5, 7); lfo.connect(ld); ld.connect(o.detune); ld.connect(o2.detune);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + dur * 0.35);
    g.gain.setValueAtTime(vol, at + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(bus || sfxBus);
    [o, o2, lfo].forEach(function (x) { x.start(at); x.stop(at + dur + 0.02); });
    cleanup(o, [o, o2, g, g2, lfo, ld], false);
  }
  // Low "thump" with harmonics (audible on phone speakers): sine drop into a soft clipper.
  function thump(at, f, vol, bus) {
    var o = ctx.createOscillator(), sh = ctx.createWaveShaper(), g = ctx.createGain();
    sh.curve = softCurve;
    o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.4, at + 0.18);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    var pre = gainN(2.2);
    o.connect(pre); pre.connect(sh); sh.connect(g); g.connect(bus || sfxBus);
    o.start(at); o.stop(at + 0.37);
    cleanup(o, [o, pre, sh, g], false);
  }
  // Air swoosh (menus): band-passed noise sweep
  function swoosh(at, f1, f2, dur, vol, pan) {
    var p = pan != null ? panner(pan) : null, extra = [];
    var bus = sfxBus;
    if (p) { p.connect(sfxBus); bus = p; extra.push(p); }
    noiseAt(at, dur, { filter: 'bandpass', f1: f1, f2: f2, q: 1.1, vol: vol, attack: dur * 0.55, bus: bus, extra: extra });
  }
  // Paper map rustle: a few short crinkles
  function paper(at, n, vol) {
    for (var i = 0; i < n; i++) noiseAt(at + i * rnd(0.018, 0.045), rnd(0.02, 0.05), { filter: 'bandpass', f1: rnd(2500, 5500), q: 2.5, vol: vol * rnd(0.5, 1), attack: 0.002 });
  }

  // ---------- radio (VHF airband imitation, no words) ----------
  function radioChain(at, len, vol, bus, pan) {
    var inp = ctx.createGain(), hp = biq('highpass', 380, 0.8), lp = biq('lowpass', 2900, 1.2), sh = ctx.createWaveShaper(), out = gainN(vol);
    sh.curve = radioCurve;
    inp.connect(hp); hp.connect(lp); lp.connect(sh); sh.connect(out);
    var p = pan != null ? panner(pan) : null, nodes = [inp, hp, lp, sh, out];
    if (p) { out.connect(p); p.connect(bus || sfxBus); nodes.push(p); } else out.connect(bus || sfxBus);
    return { inp: inp, nodes: nodes };
  }
  function squelch(at, len, vol, dest, extra) {
    return noiseAt(at, len, { filter: 'bandpass', f1: rnd(1700, 2400), q: 0.6, vol: vol, attack: 0.002, bus: dest, extra: extra });
  }
  // Garbled speech: buzz (voice pitch) + hiss through two moving formant filters, gated in syllables.
  function babble(at, len, dest, pk) {
    var buzz = ctx.createOscillator(), n = noiseSrc(), nG = gainN(0.35), f1 = biq('bandpass', 700, 5), f2 = biq('bandpass', 1700, 6);
    var mixG = gainN(0), env = mixG.gain, f2g = gainN(0.7);
    buzz.type = 'sawtooth';
    var p0 = rnd(105, 150) * (pk || 1);
    buzz.frequency.setValueAtTime(p0, at);
    n.connect(nG); nG.connect(f1); nG.connect(f2); buzz.connect(f1); buzz.connect(f2);
    f1.connect(mixG); f2.connect(f2g); f2g.connect(mixG); mixG.connect(dest);
    env.setValueAtTime(0, at);
    var t = at + 0.02;
    while (t < at + len - 0.12) {
      var sl = rnd(0.07, 0.19);
      f1.frequency.setValueAtTime(rnd(450, 950), t); f2.frequency.setValueAtTime(rnd(1100, 2500), t);
      f1.frequency.linearRampToValueAtTime(rnd(450, 950), t + sl);
      f2.frequency.linearRampToValueAtTime(rnd(1100, 2500), t + sl);
      buzz.frequency.setValueAtTime(p0 * rnd(0.9, 1.15), t);
      env.setValueAtTime(0, t);
      env.linearRampToValueAtTime(rnd(0.6, 1), t + 0.015);
      env.setValueAtTime(rnd(0.5, 0.9), t + sl - 0.02);
      env.linearRampToValueAtTime(0, t + sl);
      t += sl + (Math.random() < 0.15 ? rnd(0.12, 0.25) : rnd(0.015, 0.06));
    }
    env.setValueAtTime(0, t);
    buzz.start(at); n.start(at, Math.random() * 2); buzz.stop(at + len); n.stop(at + len);
    cleanup(buzz, [buzz, n, nG, f1, f2, f2g, mixG], false);
  }
  // A radio transmission: squelch open, [talk], [beeps], squelch tail.
  function radio(at, o) {
    var talk = o.talk || 0, beeps = o.beeps || 0, total = 0.09 + talk + beeps * 0.11 + 0.2;
    var ch = radioChain(at, total, o.vol || 0.5, o.bus, o.pan);
    var t = at;
    squelch(t, 0.07, 0.4, ch.inp); t += 0.07;
    noiseAt(t, talk + beeps * 0.11 + 0.04, { filter: 'bandpass', f1: 2200, q: 0.5, vol: 0.05, attack: 0.01, bus: ch.inp });
    if (talk) { babble(t, talk, ch.inp); t += talk; }
    for (var i = 0; i < beeps; i++) {
      var bf = o.beepF ? o.beepF[i % o.beepF.length] : 1150;
      voice(bf, t + 0.01, 0.085, { type: 'sine', vol: 0.4, attack: 0.003, sustain: 0.95, bus: ch.inp });
      t += 0.11;
    }
    squelch(t + 0.01, rnd(0.13, 0.18), 0.45, ch.inp, ch.nodes); // tail "kshhk" also cleans the chain up
  }

  // ---------- helicopter engine ----------
  // Rotor pulse waveform, built once: 4 Gaussian blade pulses per revolution with slight
  // amplitude / timing differences (blade-to-blade variation -> realistic 1/rev "lope").
  function buildPulse() {
    var N = 1024, H = 96, w = new Float32Array(N), amp = [1, 0.86, 0.95, 0.8], off = [0, 0.004, -0.003, 0.002], sig = 0.0075;
    for (var i = 0; i < N; i++) {
      var x = i / N, v = 0;
      for (var b = 0; b < 4; b++) {
        var c = b / 4 + off[b];
        for (var k = -1; k <= 1; k++) { var d = x - c - k; v += amp[b] * Math.exp(-d * d / (2 * sig * sig)); }
      }
      w[i] = v;
    }
    var re = new Float32Array(H + 1), im = new Float32Array(H + 1);
    for (var h = 1; h <= H; h++) {
      var a = 0, s = 0;
      for (var j = 0; j < N; j++) { var ph = 2 * Math.PI * h * j / N; a += w[j] * Math.cos(ph); s += w[j] * Math.sin(ph); }
      re[h] = 2 * a / N; im[h] = 2 * s / N;
    }
    var lo = 1e9, hi = -1e9;
    for (var q = 0; q < 512; q++) {
      var y = 0, xx = q / 512;
      for (var m = 1; m <= H; m++) y += re[m] * Math.cos(2 * Math.PI * m * xx) + im[m] * Math.sin(2 * Math.PI * m * xx);
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    var pk = Math.max(Math.abs(lo), Math.abs(hi));
    pulseWave = ctx.createPeriodicWave(re, im);
    pulseK = { lo: lo / pk, hi: hi / pk };
  }
  function amNode(pulse, base, depth) {
    var g = ctx.createGain(), d = ctx.createGain(), k = depth / (pulseK.hi - pulseK.lo);
    g.gain.value = base - pulseK.lo * k; d.gain.value = k;
    pulse.connect(d); d.connect(g.gain);
    return { g: g, d: d };
  }
  function makeHeli(bus, startPan) {
    var h = {}, src = noiseSrc();
    var pulse = ctx.createOscillator(); pulse.setPeriodicWave(pulseWave); pulse.frequency.value = BP0 / 4;
    var slapBP = biq('bandpass', 800, 0.8), bodyLP = biq('lowpass', 200, 0.9), exLP = biq('lowpass', 500, 0.7);
    var slapAM = amNode(pulse, 0.1, 1), bodyAM = amNode(pulse, 0.3, 1);
    var slapG = gainN(0), bodyG = gainN(0), exG = gainN(0), thumpG = gainN(0), tailG = gainN(0), whineG = gainN(0);
    var thLP = biq('lowpass', 460, 0.7), thPre = gainN(3), thSh = ctx.createWaveShaper(); thSh.curve = softCurve;
    var tail = ctx.createOscillator(), tailLP = biq('lowpass', 1100, 0.8); tail.type = 'sawtooth'; tail.frequency.value = 96;
    var w1 = ctx.createOscillator(), w2 = ctx.createOscillator(), w2g = gainN(0.5), vib = ctx.createOscillator(), vibD = gainN(9);
    w1.type = 'sine'; w2.type = 'sine'; vib.frequency.value = rnd(4.5, 6.5);
    var mix = ctx.createGain(), lp = biq('lowpass', 9000, 0.6), out = gainN(0), pan = panner(startPan || 0);
    var shelf = biq('lowshelf', 130, 0.7), body = biq('peaking', 320, 1.1); shelf.gain.value = -7; body.gain.value = 5;
    src.connect(slapBP); slapBP.connect(slapAM.g); slapAM.g.connect(slapG); slapG.connect(mix);
    src.connect(bodyLP); bodyLP.connect(bodyAM.g); bodyAM.g.connect(bodyG); bodyG.connect(mix);
    src.connect(exLP); exLP.connect(exG); exG.connect(mix);
    pulse.connect(thLP); thLP.connect(thPre); thPre.connect(thSh); thSh.connect(thumpG); thumpG.connect(mix);
    tail.connect(tailLP); tailLP.connect(tailG); tailG.connect(mix);
    vib.connect(vibD); vibD.connect(w1.detune); vibD.connect(w2.detune);
    w1.connect(whineG); w2.connect(w2g); w2g.connect(whineG); whineG.connect(mix);
    mix.connect(shelf); shelf.connect(body); body.connect(lp); lp.connect(out);
    if (pan) { out.connect(pan); pan.connect(bus); } else out.connect(bus);
    h.srcs = [src, pulse, tail, w1, w2, vib];
    h.nodes = h.srcs.concat([slapBP, bodyLP, exLP, slapAM.g, slapAM.d, bodyAM.g, bodyAM.d, slapG, bodyG, exG, thumpG, tailG, whineG,
      thLP, thPre, thSh, tailLP, w2g, vibD, mix, shelf, body, lp, out]);
    if (pan) h.nodes.push(pan);
    h.p = { pulse: pulse.frequency, slapF: slapBP.frequency, slap: slapG.gain, body: bodyG.gain, thump: thumpG.gain, tail: tailG.gain,
      tailF: tail.frequency, w1: w1.frequency, w2: w2.frequency, whine: whineG.gain, ex: exG.gain, exF: exLP.frequency,
      lp: lp.frequency, vol: out.gain, pan: pan ? pan.pan : null };
    h.start = function (at) { src.start(at, Math.random() * 2.5); for (var i = 1; i < h.srcs.length; i++) h.srcs[i].start(at); };
    h.stop = function (at) {
      for (var i = 0; i < h.srcs.length; i++) { try { h.srcs[i].stop(at); } catch (e) { /* ignore */ } }
      src.onended = function () { for (var j = 0; j < h.nodes.length; j++) { try { h.nodes[j].disconnect(); } catch (e) { /* ignore */ } } };
    };
    return h;
  }
  function setP(param, v, at, how) {
    if (!param) return;
    if (how === 0) param.setValueAtTime(v, at);
    else if (how === 1) param.linearRampToValueAtTime(v, at);
    else { param.cancelScheduledValues(at); param.setTargetAtTime(v, at, how); }
  }
  function applyHeli(h, s, at, how) {
    var p = h.p, dop = s.dop || 1, rpm = Math.max(0.02, s.rpm), n1 = s.n1, load = s.load == null ? 0.4 : s.load;
    var wf = (1400 + 4600 * n1) * dop;
    setP(p.pulse, rpm * BP0 / 4 * dop, at, how);
    setP(p.slapF, (520 + 700 * load) * dop, at, how);
    setP(p.slap, 0.85 * (0.15 + load) * rpm * rpm, at, how);
    setP(p.body, 0.45 * rpm, at, how);
    setP(p.thump, 0.32 * rpm * (0.45 + load * 0.6), at, how);
    setP(p.tail, 0.05 * rpm * rpm, at, how);
    setP(p.tailF, 96 * rpm * dop, at, how);
    setP(p.w1, wf, at, how);
    setP(p.w2, wf * 0.63, at, how);
    setP(p.whine, 0.018 * n1 * n1, at, how);
    setP(p.ex, 0.16 * n1, at, how);
    setP(p.exF, (280 + 420 * n1) * dop, at, how);
    setP(p.lp, s.lp || 9000, at, how);
    setP(p.vol, s.vol, at, how);
    setP(p.pan, clamp(s.pan || 0, -1, 1), at, how);
  }
  function heliShot(at, dur, fn, step, bus) {
    if (countActive(hEnds) >= MAX_HELI) return false;
    hEnds.push(at + dur + 0.1);
    var h = makeHeli(bus || sfxBus, 0), n = Math.max(2, Math.ceil(dur / (step || 0.05)));
    for (var i = 0; i <= n; i++) { var t = dur * i / n; applyHeli(h, fn(i / n, t), at + t, i ? 1 : 0); }
    h.start(at); h.stop(at + dur + 0.05);
    return true;
  }
  function flyState(t, tc, v, d, dir) {
    var x = v * (t - tc) * dir, r = Math.sqrt(x * x + d * d), cosA = v * (t - tc) / r;
    return { dop: SOUND_C / (SOUND_C + v * cosA), near: d / r, pan: clamp(x / r, -1, 1) * 0.85 };
  }
  var env3 = function (u, a, b) { return u < a ? u / a : u > b ? Math.max(0, (1 - u) / (1 - b)) : 1; };

  // =====================================================================================================
  // SOUND EFFECTS (realistic aviation flavour, pitched elements in the current key)
  // =====================================================================================================
  var cashLast = -9, bellLast = -9;
  var SFX = {
    // cockpit toggle switch: lever snap + spring-back click
    tap: function () {
      var t = now() + 0.003, p = rnd(0.92, 1.08);
      click(t, { f: 3300 * p, q: 5, vol: 0.55, thock: 420 * p });
      click(t + rnd(0.016, 0.024), { f: 2500 * p, q: 3, vol: 0.2, thock: 0 });
    },
    // coins dropping into the till; a register bell "ching" now and then
    cash: function () {
      var t = now() + 0.003, n = t - cashLast < 0.6 ? 1 : 2;
      cashLast = t;
      for (var i = 0; i < n; i++) coin(t + i * rnd(0.05, 0.08), 0.3);
      if (t - bellLast > 4.5) { bellLast = t; registerBell(t + 0.04, 0.16); }
    },
    tip: function () { coin(now() + 0.003, 0.32); },
    coin: function () { coin(now() + 0.003, 0.3); },
    // hold-to-buy: see buyApi (rate-capped chord arpeggio, B4)
    buy: function () { buyApi(1); },
    // rising turbine spool + light chime at the top
    levelup: function () {
      var t = now() + 0.003;
      duck(0.6, 0.6);
      click(t, { f: 3000, q: 4, vol: 0.22, thock: 320 });
      whine(t + 0.01, 0.75, 1300, 6200, 0.11);
      noiseAt(t, 0.75, { filter: 'lowpass', f1: 250, f2: 900, q: 0.7, vol: 0.22, attack: 0.5 });
      thump(t + 0.55, 110, 0.35);
      chimeN(t + 0.58, kn(4, 2), 0.6, 0.12);
    },
    // big spool-up: rotor comes up to speed, collective pull = heavy blade slap, then a thump + bright chime
    milestone: function () {
      var t = now() + 0.003;
      duck(0.35, 1.4);
      heliShot(t, 1.6, function (u) {
        var sp = Math.min(1, u / 0.6);
        return { rpm: 0.45 + 0.6 * sp, n1: 0.3 + 0.7 * sp, load: 0.2 + 1.2 * Math.max(0, (u - 0.35) / 0.4), vol: 0.75 * env3(u, 0.2, 0.75), lp: 4000 + 5000 * sp };
      });
      whine(t, 1.1, 1500, 6000, 0.08);
      thump(t + 1.0, 120, 0.55);
      chimeN(t + 1.02, kn(4, 2), 0.8, 0.1); chimeN(t + 1.14, kn(7, 2), 0.9, 0.09);
    },
    // cabin/PA chime, three rising bells (tonic arpeggio of the current key)
    achievement: function () {
      var t = now() + 0.003;
      duck(0.5, 0.9);
      chimeN(t, kn(0, 2), 0.9, 0.24); chimeN(t + 0.14, kn(2, 2), 0.9, 0.22); chimeN(t + 0.28, kn(4, 2), 1.2, 0.24);
      coin(t + 0.32, 0.12);
    },
    // incoming radio call: squelch "kshhk" + two-tone call beep (tuned to the key)
    mission_alert: function () {
      radio(now() + 0.003, { beeps: 2, beepF: [midi(kn(4, 2)), midi(kn(7, 2))], vol: 0.3 });
    },
    contract_ready: function () {
      var t = now() + 0.003;
      radio(t, { beeps: 2, beepF: [midi(kn(4, 2)), midi(kn(7, 2))], vol: 0.28 });
      chimeN(t + 0.36, kn(9, 2), 0.6, 0.08);
    },
    // radio acknowledgement + cash register
    mission_win: function () {
      var t = now() + 0.003;
      duck(0.5, 0.9);
      radio(t, { beeps: 2, beepF: [midi(kn(7, 2)), midi(kn(9, 2))], vol: 0.25 });
      registerBell(t + 0.42, 0.2); bellLast = t;
      coin(t + 0.47, 0.18); coin(t + 0.55, 0.15); coin(t + 0.66, 0.12);
    },
    // aircraft on ground: engine spool-down + low warning tones
    aog: function () {
      var t = now() + 0.003;
      heliShot(t, 1.5, function (u) {
        return { rpm: 1 - 0.75 * u, n1: Math.max(0, 1 - 1.3 * u), load: 0.3 - 0.25 * u, vol: 0.55 * (1 - u * 0.7), lp: 7000 - 4500 * u };
      });
      chime(t + 0.1, 523, 0.35, 0.2); chime(t + 0.5, 523, 0.35, 0.2);
    },
    // fuel nozzle clunk, pump motor hum, liquid flow, shut-off click
    refuel: function () {
      var t = now() + 0.003, d = 0.85;
      click(t, { f: 1600, q: 3, vol: 0.3, thock: 220 });
      voice(85, t + 0.03, d, { type: 'sawtooth', vol: 0.11, to: 118, glide: 0.25, lp: 700, attack: 0.06, sustain: 0.9 });
      voice(170, t + 0.03, d, { type: 'square', vol: 0.035, to: 236, glide: 0.25, lp: 1500, attack: 0.06, sustain: 0.9 });
      noiseAt(t + 0.05, d - 0.05, { filter: 'bandpass', f1: 650, q: 4, vol: 0.14, attack: 0.08 });
      noiseAt(t + 0.05, d - 0.05, { filter: 'bandpass', f1: 1400, f2: 900, q: 6, vol: 0.12, attack: 0.1 });
      click(t + d + 0.02, { f: 2200, q: 4, vol: 0.2, thock: 260 });
    },
    // close-up take-off: turbine to flight power, collective pull (blade slap), climbs away to the side
    takeoff: function () {
      var t = now() + 0.003, dir = Math.random() < 0.5 ? -1 : 1;
      var ok = heliShot(t, 1.9, function (u) {
        var sp = Math.min(1, u / 0.3), away = Math.max(0, (u - 0.35) / 0.65);
        return { rpm: 0.85 + 0.17 * sp, n1: 0.65 + 0.35 * sp, load: 0.25 + 1.1 * Math.min(1, u / 0.35) - 0.4 * away,
          vol: 0.8 * Math.min(1, u / 0.12) * (1 - 0.85 * away), lp: 9000 - 6500 * away, pan: dir * 0.7 * away, dop: 1 - 0.06 * away };
      });
      if (!ok) whine(t, 0.5, 2500, 5200, 0.06);
    },
    // VIP gold bar: heavy metal "ting" + coins
    gold: function () {
      var t = now() + 0.003;
      metal(t, kq(1180), [1, 1.51, 2.42, 3.27, 4.4], [0.5, 0.35, 0.25, 0.15, 0.1], 1.0, 0.22);
      coin(t + 0.08, 0.16); coin(t + 0.15, 0.14); coin(t + 0.24, 0.12);
      chimeN(t + 0.1, kn(7, 3), 0.6, 0.07);
    },
    flyby: function () {
      var t = now() + 0.003, dir = Math.random() < 0.5 ? -1 : 1, dur = 2.6;
      heliShot(t, dur, function (u, tt) {
        var f = flyState(tt, dur * 0.5, 62, 22, dir), nr = f.near;
        return { rpm: 1, n1: 0.95, load: 0.6 + 0.6 * nr, dop: f.dop, pan: f.pan, vol: 1.1 * nr * env3(u, 0.1, 0.9), lp: 1200 + 8000 * nr * nr };
      }, 0.04);
    },
    // full helicopter fly-by with Doppler shift and pan, plus a rising bell chord in key
    prestige: function () {
      var t = now() + 0.003;
      duck(0.3, 2.2);
      SFX.flyby();
      [0, 2, 4, 7].forEach(function (d, i) { chimeN(t + 1.0 + i * 0.12, kn(d, 2), 1.3, 0.11); });
    },
    // shop upgrade: ratchet + sparkle chord
    upgrade: function () {
      var t = now() + 0.003;
      duck(0.6, 0.8);
      for (var i = 0; i < 5; i++) click(t + i * 0.035, { f: 2400 + i * 300, q: 6, vol: 0.18, thock: 0 });
      thump(t + 0.18, 150, 0.25);
      [0, 2, 4, 7].forEach(function (d, i) { chimeN(t + 0.2 + i * 0.07, kn(d, 2), 0.9, 0.1); });
      noiseAt(t + 0.2, 0.5, { filter: 'highpass', f1: 7000, vol: 0.04, attack: 0.05 });
    },
    // "not yet": a soft wooden knock + a muted two-note chime stepping down in key (informative, never alarming)
    error: function () {
      var t = now() + 0.003;
      noiseAt(t, 0.012, { filter: 'bandpass', f1: 1300, q: 4, vol: 0.12, attack: 0.0006 });
      voice(330, t, 0.05, { type: 'sine', to: 240, vol: 0.12, attack: 0.001 });
      chimeN(t + 0.01, kn(4, 1) + 12, 0.28, 0.17); chimeN(t + 0.15, kn(3, 1) + 12, 0.34, 0.15);
    },
    // cash register: lever thud, drawer slide, bell, coins
    reward: function () {
      var t = now() + 0.003;
      duck(0.5, 0.9);
      click(t, { f: 1400, q: 2, vol: 0.3, thock: 160 });
      thump(t + 0.01, 140, 0.3);
      noiseAt(t + 0.06, 0.22, { filter: 'bandpass', f1: 900, f2: 2200, q: 1.2, vol: 0.12, attack: 0.05 });
      registerBell(t + 0.12, 0.26); bellLast = t;
      for (var i = 0; i < 5; i++) coin(t + 0.2 + i * rnd(0.05, 0.08), 0.18 - i * 0.02);
    },
    // cabin PA "ding-dong"
    event: function () {
      var t = now() + 0.003;
      chimeN(t, kn(9, 1), 1.0, 0.24); chimeN(t + 0.42, kn(7, 1), 1.3, 0.24);
    },
    notify: function () {
      var t = now() + 0.003;
      chimeN(t, kn(4, 2), 0.5, 0.2); chimeN(t + 0.09, kn(7, 2), 0.7, 0.2);
    },
    // new crew chief: radio "copy" + clipboard + rising 3 notes
    hire: function () {
      var t = now() + 0.003;
      duck(0.55, 0.9);
      radio(t, { beeps: 1, beepF: [midi(kn(7, 2))], vol: 0.22 });
      click(t + 0.25, { f: 1800, q: 2, vol: 0.25, thock: 200 });
      chimeN(t + 0.3, kn(0, 2), 0.6, 0.12); chimeN(t + 0.4, kn(4, 2), 0.6, 0.12); chimeN(t + 0.5, kn(7, 2), 0.9, 0.13);
    },
    // x2 boost: turbine spool-up + air riser + in-key brass hit
    boost_on: function () {
      var t = now() + 0.003, tr = curTrack();
      whine(t, 0.6, 1400, 6400, 0.1);
      noiseAt(t, 0.55, { filter: 'bandpass', f1: 500, f2: 5000, q: 1.5, vol: 0.12, attack: 0.5 });
      thump(t + 0.52, 130, 0.35);
      INSTC.brass(STL, t + 0.52, chordNotes(tr, '0', 64), 0.35, 0.13, RV);
    },
    boost_off: function () {
      var t = now() + 0.003;
      whine(t, 0.6, 5200, 1300, 0.1);
      noiseAt(t, 0.5, { filter: 'bandpass', f1: 3000, f2: 400, q: 1.2, vol: 0.06, attack: 0.05 });
      chimeN(t + 0.05, kn(4, 1), 0.5, 0.12);
    },
    menu_open: function () { var t = now() + 0.003; swoosh(t, 450, 2600, 0.2, 0.32); click(t + 0.01, { f: 2600, q: 3, vol: 0.22, thock: 0 }); },
    menu_close: function () { var t = now() + 0.003; swoosh(t, 2400, 450, 0.18, 0.26); click(t + 0.12, { f: 2000, q: 3, vol: 0.18, thock: 0 }); },
    map_open: function () { var t = now() + 0.003; swoosh(t, 300, 2200, 0.4, 0.34); paper(t + 0.12, 7, 0.16); },
    map_close: function () { var t = now() + 0.003; paper(t, 5, 0.14); swoosh(t + 0.08, 2200, 300, 0.32, 0.28); }
  };
  SFX.swoosh = SFX.menu_open;

  // =====================================================================================================
  // CYCLE 3: LIVERIES (spray) + RESCUE MISSIONS (sar_alert, winch, sar_win, urgent layer)
  // =====================================================================================================
  var sarWinLast = -9, sarAlertLast = -9, lastContract = null, lastMAlert = null, lastMWin = null, payLast = -9, busyUntil = 0;
  function busy(t) { if (t > busyUntil) busyUntil = t; }
  // Run fn() with the SFX bus and the stinger bus temporarily routed through one group gain, so that a whole
  // composite sound can be silenced later (used when a richer rescue sound supersedes it in the same frame).
  function grouped(len, fn) {
    var gS = gainN(1), gF = gainN(1), gW = gainN(1), oS = sfxBus, oL = STL;
    gS.connect(sfxBus); gF.connect(stingBus); gW.connect(fxRevIn);
    var tail = ctx.createBufferSource(), z = gainN(0), t = now();
    tail.buffer = noiseBuf; tail.connect(z); z.connect(gS);
    tail.start(t); tail.stop(t + len);
    cleanup(tail, [tail, z, gS, gF, gW], false);
    sfxBus = gS; STL = { g: gF, w: gW, d: null };
    try { fn(); } finally { sfxBus = oS; STL = oL; }
    return { t: t, g: [gS, gF, gW] };
  }
  function silence(grp) {
    if (!grp) return;
    var t = now();
    payLast = -9; // its payout never sounded: let the replacing sound pay out
    for (var i = 0; i < grp.g.length; i++) { var p = grp.g[i].gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + 0.004); }
  }
  // cash-register bell + coins, never twice within 0.8 s (mission_win and cue('contract') both pay out)
  function payout(at, vol) {
    if (Math.abs(at - payLast) < 0.8) return;
    payLast = at; bellLast = at;
    registerBell(at, vol);
    coin(at + 0.06, vol * 0.9); coin(at + 0.15, vol * 0.75); coin(at + 0.26, vol * 0.62);
  }

  // ---- paint spray can: shake rattle (mixing ball), valve click, aerosol hiss with flutter, spit-off ----
  SFX.spray = function () {
    var t = now() + 0.003, pan = rnd(-0.25, 0.25), p = panner(pan), bus = gainN(2.1), ex = [bus];
    if (p) { bus.connect(p); p.connect(sfxBus); ex.push(p); } else bus.connect(sfxBus);
    var shakes = 4, sp = 0.085;
    for (var i = 0; i < shakes; i++) {
      var ts = t + i * sp + rnd(-0.006, 0.006), up = i % 2 === 0;
      // the ball hits both ends of the can: two metallic clacks per shake + can body thock
      metal(ts, rnd(3300, 3900) * (up ? 1 : 0.9), [1, 1.48, 2.31], [0.5, 0.3, 0.15], 0.05, 0.16, bus);
      metal(ts + 0.012, rnd(2600, 3100), [1, 1.62], [0.4, 0.2], 0.035, 0.09, bus);
      noiseAt(ts, 0.02, { filter: 'bandpass', f1: up ? 4200 : 3400, q: 3, vol: 0.14, attack: 0.001, bus: bus });
      voice(up ? 340 : 290, ts, 0.04, { type: 'sine', vol: 0.12, to: 200, attack: 0.002, bus: bus });
    }
    var tv = t + shakes * sp + 0.07;
    click(tv, { f: 2300, q: 3, vol: 0.18, thock: 260 });                       // nozzle press
    var d = 0.62;
    // main hiss: bright broadband aerosol, a slow fall of the band as the pressure drops
    noiseAt(tv + 0.01, d, { filter: 'bandpass', f1: 7200, f2: 5200, q: 0.7, vol: 0.2, attack: 0.03, bus: bus });
    noiseAt(tv + 0.01, d * 0.9, { filter: 'highpass', f1: 9000, vol: 0.06, attack: 0.04, bus: bus });
    // spit / flutter: a few short paint "spits" + low body of the jet
    noiseAt(tv + 0.02, d * 0.85, { filter: 'bandpass', f1: 1600, f2: 1200, q: 1.2, vol: 0.045, attack: 0.05, bus: bus });
    for (var k = 0; k < 4; k++) noiseAt(tv + 0.08 + k * rnd(0.11, 0.15), 0.03, { filter: 'bandpass', f1: rnd(2500, 4000), q: 2, vol: 0.06, attack: 0.004, bus: bus });
    noiseAt(tv + d - 0.02, 0.09, { filter: 'bandpass', f1: 4800, f2: 2600, q: 1.5, vol: 0.07, attack: 0.005, bus: bus, extra: ex }); // release spit
  };

  // ---- rescue alert: squelch + urgent two-tone (in key) + short garbled radio call, dominant tension stab ----
  SFX.sar_alert = function () {
    var t = now() + 0.003, tr = curTrack();
    if (lastMAlert && t - lastMAlert.t < 0.15) silence(lastMAlert); // same frame: this richer alert replaces it
    lastMAlert = null; sarAlertLast = t;
    duck(0.45, 1.7);
    var hi = midi(kn(7, 2)), lo = midi(kn(4, 2)), pairs = 3, tl = 0.085, talk = rnd(0.7, 0.85);
    var total = 0.07 + pairs * 2 * tl + 0.06 + talk + 0.2;
    var ch = radioChain(t, total, 0.29, sfxBus, -0.15), x = t;
    squelch(x, 0.07, 0.45, ch.inp); x += 0.07;
    noiseAt(x, total - 0.25, { filter: 'bandpass', f1: 2200, q: 0.5, vol: 0.05, attack: 0.01, bus: ch.inp }); // carrier hiss
    for (var i = 0; i < pairs * 2; i++) {
      voice(i % 2 ? lo : hi, x, tl - 0.006, { type: 'square', vol: 0.12, attack: 0.003, sustain: 0.95, lp: 2600, bus: ch.inp });
      x += tl;
    }
    x += 0.06;
    babble(x, talk, ch.inp); x += talk;
    squelch(x + 0.01, rnd(0.14, 0.18), 0.45, ch.inp, ch.nodes);
    // musical tension under it: low dominant (V) brass stab + timpani, resolved later by sar_win
    var tq = t + 0.07, R = tr.root, minor = tr.scale[2] === 3;
    INSTC.brass(STL, tq, chordNotes(tr, minor ? '4M' : '4', 55), 0.5, 0.09, RV);
    DRUM.timp(STL, tq, 0.2, 'X', R + degSemi(tr.scale, 4), RV);
    busy(t + 1.6);
  };
  // the plain mission_alert / mission_win keep their sound, but step aside for a rescue sound fired around them
  var mAlertBase = SFX.mission_alert;
  SFX.mission_alert = function () {
    if (now() - sarAlertLast < 1.5) return;
    lastMAlert = grouped(1.3, mAlertBase);
  };
  SFX.mission_win = function () {
    if (now() - sarWinLast < 1.5) return;
    lastMWin = grouped(2.0, function () {
      var t = now() + 0.003;
      duck(0.5, 0.9);
      radio(t, { beeps: 2, beepF: [midi(kn(7, 2)), midi(kn(9, 2))], vol: 0.25 });
      payout(t + 0.42, 0.2);
    });
  };

  // ---- rescue success: radio "acknowledged" (short garble + rising roger chirp), then a warm resolved chord ----
  SFX.sar_win = function () {
    var t = now() + 0.003, tr = curTrack(), R = tr.root, sc = tr.scale;
    if (lastMWin && t - lastMWin.t < 0.15) silence(lastMWin);
    if (lastContract && t - lastContract.t < 0.15) silence(lastContract);
    lastMWin = null; lastContract = null; sarWinLast = t;
    duck(0.4, 2.1);
    var talk = rnd(0.32, 0.4), total = 0.06 + talk + 0.05 + 0.16 + 0.18;
    var ch = radioChain(t, total, 0.27, sfxBus, 0.15), x = t;
    squelch(x, 0.06, 0.4, ch.inp); x += 0.06;
    noiseAt(x, talk + 0.2, { filter: 'bandpass', f1: 2200, q: 0.5, vol: 0.045, attack: 0.01, bus: ch.inp });
    babble(x, talk, ch.inp); x += talk + 0.05;
    voice(midi(kn(4, 2)), x, 0.06, { type: 'sine', vol: 0.38, attack: 0.003, sustain: 0.95, bus: ch.inp });           // roger beep:
    voice(midi(kn(7, 2)), x + 0.075, 0.08, { type: 'sine', vol: 0.38, attack: 0.003, sustain: 0.95, bus: ch.inp });   // up a third
    squelch(x + 0.17, rnd(0.12, 0.15), 0.4, ch.inp, ch.nodes);
    // warm resolution, on the beat if the music grid is close: sus4 lean -> tonic add9 (diatonic, any mode)
    var t1 = Math.max(x + 0.2, qTime('8th')); if (t1 - x > 0.45) t1 = x + 0.2;
    INSTC.hornPad(STL, t1, chordNotes(tr, '0q', 60), 0.3, 0.09, RV);
    var t2 = t1 + 0.3;
    INSTC.hornPad(STL, t2, chordNotes(tr, '09', 60), 1.4, 0.085, RV);
    INSTC.strings(STL, t2, chordNotes(tr, '0', 72), 1.5, 0.045, RV);
    INST.horn(STL, t2, R + 12, 1.2, 0.08, RV);
    INST.sub(STL, t2, R - 12, 1.3, 0.06, null);
    DRUM.timp(STL, t2, 0.2, 'x', R, RV);
    [0, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t2 + 0.1 + i * 0.07, R + 24 + degSemi(sc, dg), 0.9, 0.05, RV); });
    payout(t2 + 0.05, 0.13);
    busy(t2 + 1.0);
  };

  // ---- livery unlock: short "psst" + in-key sparkle reveal (no music break), waits for a running big cue ----
  function liveryCue(tr) {
    var t = Math.max(qTime('8th'), Math.min(busyUntil, now() + 3)), R = tr.root, sc = tr.scale;
    duck(0.6, Math.max(0.4, t - now()) + 0.9);
    noiseAt(t - 0.16, 0.2, { filter: 'bandpass', f1: 6500, f2: 8000, q: 0.8, vol: 0.08, attack: 0.02, bus: stingBus });
    nz(STL, t - 0.2, 0.3, RV, { ft: 'highpass', f: 6000, v: 0.04, a: 0.25 });
    INSTC.brass(STL, t, chordNotes(tr, '0', 64), 0.5, 0.1, RV);
    stingInst(tr)(STL, t, R + 24, 0.5, 0.13, RV);
    [0, 2, 4, 7, 9].forEach(function (dg, i) { INST.celesta(STL, t + 0.04 + i * 0.055, R + 24 + degSemi(sc, dg), 0.8, 0.06 + i * 0.006, RV); });
    INST.glass(STL, t + 0.3, R + 36, 0.6, 0.04, RV);
    busy(t + 0.8);
  }

  // ---- rescue winch: electric motor + gear whine + cable ratchet, soft start / spin-down, looped while held ----
  var winchWant = false, winchH = null;
  function t0Winch() { return winchH ? now() - winchH.t0 : 0; }
  function winchStart() {
    var t = now() + 0.005, f0 = 96;
    var m1 = O('sawtooth', f0 * 0.35, t), m2 = O('square', f0 * 1.4 * 0.35, t), gw = O('sine', f0 * 8.5 * 0.35, t), gw2 = O('sine', f0 * 17 * 0.35, t);
    var am = O('square', 31, t), amD = gainN(0.22), amG = gainN(0.78);
    var lp = biq('lowpass', 2600, 0.8), m2g = gainN(0.35), gwg = gainN(0.32), gw2g = gainN(0.07), mix = gainN(1), out = gainN(0), pan = panner(0.1);
    var ns = noiseSrc(1), nbp = biq('bandpass', 1900, 1.4), ng = gainN(0.32);
    var lfo = O('sine', 5.3, t), lfoD = gainN(9);
    lfo.connect(lfoD); lfoD.connect(m1.detune); lfoD.connect(m2.detune); lfoD.connect(gw.detune);
    m1.connect(lp); m2.connect(m2g); m2g.connect(lp); lp.connect(amG); ns.connect(nbp); nbp.connect(ng); ng.connect(amG);
    am.connect(amD); amD.connect(amG.gain);
    amG.connect(mix); gw.connect(gwg); gwg.connect(mix); gw2.connect(gw2g); gw2g.connect(mix);
    mix.connect(out); if (pan) { out.connect(pan); pan.connect(sfxBus); } else out.connect(sfxBus);
    // soft start: speed up from 35 % to 100 % in ~0.35 s, then a very slow climb as the cable load changes
    var spin = function (o, k) { o.frequency.setValueAtTime(f0 * k * 0.35, t); o.frequency.setTargetAtTime(f0 * k, t, 0.12); o.frequency.setTargetAtTime(f0 * k * 1.07, t + 0.6, 6); };
    spin(m1, 1); spin(m2, 1.4); spin(gw, 8.5); spin(gw2, 17);
    am.frequency.setValueAtTime(11, t); am.frequency.setTargetAtTime(31, t, 0.12);
    out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(0.19, t, 0.09);
    var srcs = [m1, m2, gw, gw2, am, ns, lfo];
    for (var i = 0; i < srcs.length; i++) srcs[i].start(t, srcs[i] === ns ? Math.random() * 2 : undefined);
    click(t, { f: 1900, q: 3, vol: 0.22, thock: 210 }); // relay / clutch engage
    var nodes = srcs.concat([amD, amG, lp, m2g, gwg, gw2g, mix, out, nbp, ng, lfoD]);
    if (pan) nodes.push(pan);
    cleanup(m1, nodes, false);
    winchH = { t0: t, srcs: srcs, out: out, osc: [[m1, 1], [m2, 1.4], [gw, 8.5], [gw2, 17]], am: am, f0: f0 };
  }
  function winchStop() {
    var h = winchH; winchH = null;
    if (!h) return;
    var t = now() + 0.005, i;
    for (i = 0; i < h.osc.length; i++) { var f = h.osc[i][0].frequency; f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(h.f0 * h.osc[i][1] * 0.3, t + 0.32); }
    h.am.frequency.cancelScheduledValues(t); h.am.frequency.setValueAtTime(h.am.frequency.value, t); h.am.frequency.exponentialRampToValueAtTime(9, t + 0.32);
    var g = h.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0, t + 0.05, 0.09);
    for (i = 0; i < h.srcs.length; i++) h.srcs[i].stop(t + 0.7);
    click(t + 0.24, { f: 1500, q: 2.5, vol: 0.16, thock: 180 }); // brake
  }
  function winchSet(on) {
    winchWant = !!on;
    if (!ctx) return;
    if (winchWant && !winchH && !muted && running()) winchStart();
    else if (!winchWant && winchH) winchStop();
  }
  var VOICE_LEN = { spray: 1.15, sar_alert: 1.7, sar_win: 2.2, prestige: 2.7, flyby: 2.7, takeoff: 1.9, refuel: 0.9, milestone: 1.7, levelup: 1.2, aog: 1.5, reward: 1.0, mission_win: 1.0,
    achievement: 1.0, event: 1.2, gold: 0.9, upgrade: 0.9, hire: 1.0, boost_on: 0.9, contract_ready: 0.8, buy: 0.25, map_open: 0.5 };

  // =====================================================================================================
  // CYCLE 4: AIRSIDE PASSENGER MINIBUS (bus_go, bus_door, bus_brake) + distant apron ground-vehicle ambience
  // =====================================================================================================
  // Diesel(-hybrid) minibus engine. keys: [{t, rpm, load 0..1, spd 0..1, vol}], linearly interpolated.
  // 4-cyl 4-stroke: firing frequency = rpm / 30 Hz. Layers: firing buzz (saw + half-order roughness, low-passed,
  // soft-clipped so phones hear its harmonics), injector/valve clatter (noise gated at firing rate), exhaust/intake
  // rush, tyre roll on tarmac, faint electric-drive whine. o: {bus, pan, panTo, lp, send, extra}
  function busEngine(at, dur, keys, o) {
    o = o || {};
    var k0 = keys[0], f0 = k0.rpm / 30;
    var fire = O('sawtooth', f0, at), half = O('sawtooth', f0 * 0.5, at), sq = O('square', f0, at), ew = O('sine', 300, at), n = noiseSrc(rnd(0.9, 1.1));
    var halfG = gainN(0.3), bodyLP = biq('lowpass', 300, 1.3), pre = gainN(2.4), sh = ctx.createWaveShaper(), bodyG = gainN(0);
    sh.curve = softCurve;
    var clBP = biq('bandpass', 1300, 1.3), clAM = gainN(0.5), sqG = gainN(0.5), clG = gainN(0);
    var exLP = biq('lowpass', 500, 0.8), exG = gainN(0), tyBP = biq('bandpass', 260, 0.9), tyG = gainN(0), hsHP = biq('highpass', 2600, 0.7), hsG = gainN(0), ewG = gainN(0);
    var mix = gainN(1), hp = biq('highpass', 42, 0.7), lp = biq('lowpass', o.lp || 9000, 0.6), out = gainN(0), p = panner(o.pan || 0);
    fire.connect(bodyLP); half.connect(halfG); halfG.connect(bodyLP); bodyLP.connect(pre); pre.connect(sh); sh.connect(bodyG); bodyG.connect(mix);
    n.connect(clBP); clBP.connect(clAM); sq.connect(sqG); sqG.connect(clAM.gain); clAM.connect(clG); clG.connect(mix);
    n.connect(exLP); exLP.connect(exG); exG.connect(mix);
    n.connect(tyBP); tyBP.connect(tyG); tyG.connect(mix); n.connect(hsHP); hsHP.connect(hsG); hsG.connect(mix);
    ew.connect(ewG); ewG.connect(mix);
    mix.connect(hp); hp.connect(lp); lp.connect(out);
    var dest = o.bus || sfxBus;
    if (p) { out.connect(p); p.connect(dest); } else out.connect(dest);
    if (o.send) out.connect(o.send);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], tt = at + k.t, f = k.rpm / 30, ld = k.load, sp = k.spd || 0, how = i ? 'linearRampToValueAtTime' : 'setValueAtTime';
      fire.frequency[how](f, tt); half.frequency[how](f * 0.5, tt); sq.frequency[how](f, tt);
      bodyLP.frequency[how](170 + 520 * ld + f * 2, tt);
      bodyG.gain[how](0.32 + 0.3 * ld, tt);
      clG.gain[how](0.05 + 0.1 * ld, tt);
      exLP.frequency[how](380 + 900 * ld, tt); exG.gain[how](0.05 + 0.16 * ld * ld, tt);
      tyBP.frequency[how](200 + 500 * sp, tt); tyG.gain[how](0.2 * sp, tt); hsG.gain[how](0.022 * sp * sp, tt);
      ew.frequency[how](260 + 1700 * sp, tt); ewG.gain[how](0.01 * sp * (0.4 + ld), tt);
      out.gain[how](k.vol, tt);
    }
    if (p && o.panTo != null) p.pan.linearRampToValueAtTime(clamp(o.panTo, -1, 1), at + dur);
    var srcs = [fire, half, sq, ew];
    for (var j = 0; j < srcs.length; j++) { srcs[j].start(at); srcs[j].stop(at + dur + 0.05); }
    n.start(at, Math.random() * 2.5); n.stop(at + dur + 0.05);
    var nodes = [fire, half, sq, ew, n, halfG, bodyLP, pre, sh, bodyG, clBP, clAM, sqG, clG, exLP, exG, tyBP, tyG, hsHP, hsG, ewG, mix, hp, lp, out];
    if (p) nodes.push(p);
    cleanup(n, o.extra ? nodes.concat(o.extra) : nodes, false);
  }
  // Compressed-air release ("pssht"): bright hiss + body, fast attack, exponential bleed-off.
  function airHiss(at, len, vol, o) {
    o = o || {};
    noiseAt(at, len, { filter: 'highpass', f1: o.hf || 3200, f2: (o.hf || 3200) * 0.8, q: 0.7, vol: vol, attack: o.a || 0.008 });
    noiseAt(at, len * 0.8, { filter: 'bandpass', f1: o.bf || 1500, f2: (o.bf || 1500) * 0.6, q: 0.9, vol: vol * 0.55, attack: (o.a || 0.008) * 1.5 });
    noiseAt(at, len * 0.35, { filter: 'bandpass', f1: 6500, q: 1.2, vol: vol * 0.4, attack: 0.003 });
  }
  SFX.bus_go = function () {
    var t = now() + 0.005, pan = rnd(-0.15, 0.15);
    duck(0.7, 1.4);
    airHiss(t, 0.32, 0.16, { hf: 2800, bf: 1100 });                       // parking-brake release puff
    click(t + 0.22, { f: 1500, q: 2.5, vol: 0.16, thock: 170 });          // gear selector into drive
    busEngine(t + 0.05, 2.75, [
      { t: 0, rpm: 780, load: 0.12, spd: 0, vol: 0.20 },
      { t: 0.3, rpm: 800, load: 0.2, spd: 0, vol: 0.21 },
      { t: 0.55, rpm: 1350, load: 0.9, spd: 0.08, vol: 0.25 },                // throttle on, bus starts creeping
      { t: 1.2, rpm: 2150, load: 0.95, spd: 0.35, vol: 0.26 },
      { t: 1.3, rpm: 2100, load: 0.15, spd: 0.38, vol: 0.24 },               // lift for the 1-2 upshift
      { t: 1.45, rpm: 1450, load: 0.25, spd: 0.4, vol: 0.23 },
      { t: 1.6, rpm: 1500, load: 0.85, spd: 0.45, vol: 0.25 },               // back on the throttle in 2nd
      { t: 2.2, rpm: 1900, load: 0.8, spd: 0.62, vol: 0.19 },
      { t: 2.75, rpm: 2000, load: 0.7, spd: 0.7, vol: 0.0001 }               // drives off / fades into the distance
    ], { pan: pan, panTo: pan + rnd(0.35, 0.55) * (Math.random() < 0.5 ? -1 : 1) });
    click(t + 0.05 + 1.33, { f: 900, q: 2, vol: 0.08, thock: 120 });          // driveline clunk on the shift
    thump(t + 0.05 + 1.34, 90, 0.07);
  };
  SFX.bus_door = function () {
    var t = now() + 0.005;
    airHiss(t, 0.5, 0.12, { hf: 3600, bf: 1800, a: 0.006 });               // pneumatic valve
    noiseAt(t + 0.08, 0.4, { filter: 'bandpass', f1: 520, f2: 380, q: 1.4, vol: 0.12, attack: 0.15 }); // leaves sliding in the rail
    noiseAt(t + 0.08, 0.38, { filter: 'bandpass', f1: 2400, f2: 1700, q: 3, vol: 0.025, attack: 0.12 }); // rubber seal rub
    thump(t + 0.5, 115, 0.2);                                             // door hits the end stop
    click(t + 0.5, { f: 1200, q: 3, vol: 0.18, thock: 230 });
    noiseAt(t + 0.52, 0.18, { filter: 'highpass', f1: 4000, vol: 0.03, attack: 0.004 }); // exhaust air puff after latch
    chime(t + 0.68, 1320, 0.9, 0.06); chime(t + 0.9, 1050, 1.1, 0.06);      // soft two-tone cabin chime, in key
  };
  SFX.bus_brake = function () {
    var t = now() + 0.005, sq = ctx.createOscillator(), sg = gainN(0), lfo = ctx.createOscillator(), lg = gainN(18), f = rnd(2300, 2800);
    // faint pad squeal as the minibus rolls to a stop
    sq.type = 'sine'; sq.frequency.setValueAtTime(f, t); sq.frequency.linearRampToValueAtTime(f * 0.96, t + 0.45);
    lfo.frequency.value = rnd(6, 9); lfo.connect(lg); lg.connect(sq.detune);
    sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.014, t + 0.12); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
    sq.connect(sg); sg.connect(sfxBus); sq.start(t); lfo.start(t); sq.stop(t + 0.5); lfo.stop(t + 0.5);
    cleanup(sq, [sq, sg, lfo, lg], false);
    noiseAt(t, 0.45, { filter: 'lowpass', f1: 520, f2: 240, q: 0.7, vol: 0.09, attack: 0.02 }); // last tyre roll
    thump(t + 0.44, 80, 0.14);                                             // body settles on the suspension
    airHiss(t + 0.47, 0.75, 0.15, { hf: 3000, bf: 1400, a: 0.005 });      // air-brake "pssht"
  };
  VOICE_LEN.bus_go = 2.9; VOICE_LEN.bus_door = 1.6; VOICE_LEN.bus_brake = 1.25;
  MIN_GAP.bus_go = 0.6; MIN_GAP.bus_door = 0.35; MIN_GAP.bus_brake = 0.4;

  // Ambience: a distant airside minibus on the apron - either driving past, or reversing to a stand with its
  // ~1 kHz back-up alarm. Low-passed + reverb send (distance), very low level, randomised.
  function apronBus(at, reversing) {
    var bus = ambBus, side = rnd(0.35, 0.8) * (Math.random() < 0.5 ? -1 : 1);
    if (!reversing) {
      var d = rnd(7, 10), v = rnd(0.035, 0.055), r = rnd(1300, 1700);
      busEngine(at, d, [
        { t: 0, rpm: r, load: 0.4, spd: 0.45, vol: 0.0001 },
        { t: d * 0.5, rpm: r * rnd(0.95, 1.08), load: 0.45, spd: 0.5, vol: v },
        { t: d, rpm: r, load: 0.35, spd: 0.45, vol: 0.0001 }
      ], { bus: bus, pan: -side, panTo: side, lp: rnd(650, 950), send: fxRevIn });
      return;
    }
    var n = 5 + ((Math.random() * 5) | 0), per = rnd(0.85, 1.0), len = 0.6 + n * per + 0.8, bf = rnd(1000, 1150), bv = rnd(0.018, 0.028);
    var bp = panner(side), bg = gainN(1), blp = biq('lowpass', 2200, 0.6), extra = [bg, blp];
    bg.connect(blp);
    if (bp) { blp.connect(bp); bp.connect(bus); extra.push(bp); } else blp.connect(bus);
    blp.connect(fxRevIn);
    busEngine(at, len, [
      { t: 0, rpm: 820, load: 0.15, spd: 0, vol: 0.0001 },
      { t: 0.5, rpm: 1050, load: 0.35, spd: 0.15, vol: 0.05 },
      { t: len - 0.9, rpm: 950, load: 0.3, spd: 0.12, vol: 0.045 },
      { t: len, rpm: 800, load: 0.1, spd: 0, vol: 0.0001 }
    ], { bus: bus, pan: side, lp: 700, send: fxRevIn, extra: extra });
    for (var i = 0; i < n; i++) {
      voice(bf, at + 0.6 + i * per, per * 0.5, { type: 'square', lp: 1800, vol: bv, attack: 0.008, sustain: 0.95, bus: bg });
    }
  }

  // =====================================================================================================
  // ROTOR (continuous, game-controlled level 0..1)
  // =====================================================================================================
  function applyRotor() {
    if (!ctx) return;
    var l = rotorLevel;
    if (!rotorH) {
      if (l <= 0) return;
      rotorH = makeHeli(sfxBus, 0);
      applyHeli(rotorH, { rpm: 0.6, n1: 0.5, load: 0.2, vol: 0, lp: 3000 }, now(), 0);
      rotorH.start(now());
    }
    if (rotorOffTimer) { clearTimeout(rotorOffTimer); rotorOffTimer = null; }
    applyHeli(rotorH, { rpm: 0.6 + 0.4 * l, n1: 0.45 + 0.55 * l, load: 0.2 + 0.6 * l, vol: 0.3 * l, lp: 2500 + 6000 * l }, now(), 0.25);
    if (l <= 0) {
      rotorOffTimer = setTimeout(function () {
        rotorOffTimer = null;
        if (rotorH && rotorLevel <= 0) { rotorH.stop(now() + 0.05); rotorH = null; }
      }, 2000);
    }
  }

  // =====================================================================================================
  // AMBIENCE: heliport bed (wind, distant idling heli, VHF chatter, fly-bys, airliners, apron minibus)
  //           + one layer per base, crossfaded on theme change. Everything is randomised.
  // =====================================================================================================
  var amb = null, TA = null;
  var WIND_K = { sea: 0.8, mount: 0.9, city: 0.45, north: 1.25, south: 1.25, peak: 0.85, ice: 1.3, japan: 0.6, canyon: 1.1, safari: 0.7, carib: 0.95, aus: 1.0 }; // -58
  function jet(at, bus) {
    var d = rnd(8, 11), dir = Math.random() < 0.5 ? -1 : 1;
    var s = noiseSrc(0.7), bp = biq('bandpass', 1000, 0.5), lp = biq('lowpass', 1500, 0.5), g = gainN(0), p = panner(-0.7 * dir);
    var o = ctx.createOscillator(), og = gainN(0.012);
    o.type = 'sine';
    o.frequency.setValueAtTime(2900, at); o.frequency.linearRampToValueAtTime(2900, at + d * 0.4); o.frequency.linearRampToValueAtTime(2300, at + d * 0.6);
    bp.frequency.setValueAtTime(1100, at); bp.frequency.linearRampToValueAtTime(950, at + d * 0.45); bp.frequency.linearRampToValueAtTime(520, at + d * 0.65);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.12, at + d * 0.45); g.gain.linearRampToValueAtTime(0.09, at + d * 0.6); g.gain.linearRampToValueAtTime(0, at + d);
    if (p) { p.pan.setValueAtTime(-0.7 * dir, at); p.pan.linearRampToValueAtTime(0.7 * dir, at + d); }
    s.connect(bp); bp.connect(lp); o.connect(og); og.connect(lp); lp.connect(g);
    if (p) { g.connect(p); p.connect(bus); } else g.connect(bus);
    s.start(at, Math.random() * 2); o.start(at); s.stop(at + d); o.stop(at + d);
    cleanup(s, [s, o, og, bp, lp, g].concat(p ? [p] : []), false);
  }
  function gulls(at, bus, vol) {
    var n = 1 + ((Math.random() * 3) | 0), pan = rnd(-0.7, 0.7), t = at;
    for (var i = 0; i < n; i++) {
      var o = ctx.createOscillator(), bp = biq('bandpass', 2200, 1.4), g = ctx.createGain(), p = panner(pan), d = rnd(0.25, 0.4), f = rnd(1150, 1450);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.55, t + 0.05); o.frequency.exponentialRampToValueAtTime(f * 1.05, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.05, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(bp); bp.connect(g);
      if (p) { g.connect(p); p.connect(bus); } else g.connect(bus);
      o.start(t); o.stop(t + d + 0.02);
      cleanup(o, [o, bp, g].concat(p ? [p] : []), false);
      t += d + rnd(0.05, 0.2);
    }
  }
  function ambStart() {
    if (amb || !ctx || !ambOn || muted) return;
    var t = now();
    var w = noiseSrc(0.45), wl = biq('lowpass', 400, 0.5), wg = gainN(0), wh = biq('bandpass', 1400, 0.5), whg = gainN(0);
    w.connect(wl); wl.connect(wg); wg.connect(ambBus); w.connect(wh); wh.connect(whg); whg.connect(ambBus);
    w.start(t, Math.random() * 2.5);
    var h = makeHeli(ambBus, rnd(-0.5, 0.5));
    applyHeli(h, { rpm: 1, n1: 0.7, load: 0.25, vol: 0, lp: 600, pan: rnd(-0.5, 0.5) }, t, 0);
    h.start(t);
    amb = { w: w, wl: wl, wg: wg, whg: whg, nodes: [w, wl, wg, wh, whg], h: h, heliOn: false,
      heliT: rnd(2, 6), radioT: rnd(5, 10), flyT: rnd(22, 40), jetT: rnd(35, 70), busT: rnd(12, 30) };
    wg.gain.setTargetAtTime(0.06, t, 1); wl.frequency.value = 380; whg.gain.setTargetAtTime(0.006, t, 1);
    ramp(ambBus.gain, AMB_GAIN, 1.5);
    ambTheme(scene.theme);
    wxApply();
  }
  function ambStop() {
    if (TA) { taStop(TA, 0.3); TA = null; }
    if (WXL) { taStop(WXL, 0.3); WXL = null; }
    if (NL) { taStop(NL, 0.3); NL = null; }
    if (SL) { taStop(SL, 0.3); SL = null; }
    if (HL) { taStop(HL, 0.3); HL = null; }
    if (!amb || !ctx) { amb = null; return; }
    var a = amb; amb = null;
    ramp(ambBus.gain, 0, 0.3);
    try { a.w.stop(now() + 0.4); } catch (e) { /* ignore */ }
    a.w.onended = function () { for (var i = 0; i < a.nodes.length; i++) { try { a.nodes[i].disconnect(); } catch (e) { /* ignore */ } } };
    a.h.stop(now() + 0.4);
  }
  function ambTick(dt) {
    var a = amb;
    if (!a || !ctx || muted) return;
    var t = now(), wk = WIND_K[scene.theme] || 1;
    if (Math.random() < 0.4 * dt) {
      var gust = Math.pow(Math.random(), 1.6), tc = rnd(0.7, 2.5);
      a.wg.gain.setTargetAtTime((0.04 + 0.1 * gust) * wk, t, tc);
      a.wl.frequency.setTargetAtTime(220 + 650 * gust, t, tc);
      a.whg.gain.setTargetAtTime((0.003 + 0.01 * gust * gust) * wk, t, tc);
    }
    if ((a.heliT -= dt) <= 0) {
      a.heliOn = !a.heliOn;
      a.heliT = a.heliOn ? rnd(15, 45) : rnd(8, 25);
      applyHeli(a.h, { rpm: rnd(0.97, 1.02), n1: rnd(0.6, 0.8), load: rnd(0.15, 0.35), vol: a.heliOn ? rnd(0.03, 0.06) : 0,
        lp: rnd(450, 800), pan: rnd(-0.6, 0.6) }, t, 2.5);
    }
    if ((a.radioT -= dt) <= 0) {
      a.radioT = rnd(14, 36);
      radio(t + 0.05, { talk: rnd(0.7, 2.2), beeps: Math.random() < 0.35 ? 1 : 0, vol: 0.1, bus: ambBus, pan: rnd(-0.5, 0.5) });
    }
    if ((a.flyT -= dt) <= 0 && dayOk(0.5)) {
      a.flyT = rnd(35, 80);
      var dir = Math.random() < 0.5 ? -1 : 1, d = rnd(90, 160), v = rnd(45, 65), dur = rnd(7, 10);
      heliShot(t + 0.05, dur, function (u, tt) {
        var f = flyState(tt, dur * 0.5, v, d, dir), nr = f.near;
        return { rpm: 1, n1: 0.9, load: 0.7, dop: f.dop, pan: f.pan, vol: 0.2 * nr * nr * env3(u, 0.15, 0.85), lp: 500 + 2200 * nr * nr };
      }, 0.1, ambBus);
    }
    if ((a.jetT -= dt) <= 0) { a.jetT = rnd(50, 120); if (scene.theme !== 'peak' && dayOk(0.6)) jet(t + 0.05, ambBus); }
    if ((a.busT -= dt) <= 0) { a.busT = rnd(30, 70); if (scene.theme !== 'peak' && dayOk(0.5)) apronBus(t + 0.05, Math.random() < 0.45); }
    if (TA) taTick(TA, t, dt);
    wxTick(t, dt);
    nightTick(t, dt);
    mxTick(t, dt);
    seasonTick(t, dt);
    hangarTick(t, dt);
  }

  // ---------- per-base ambience layer ----------
  function taNew(theme, dest) {
    var o = { theme: theme, out: gainN(0), srcs: [], nodes: [], b: {}, tm: {} };
    o.out.connect(dest || ambBus);
    o.far = biq('lowpass', 1900, 0.5); o.farRev = gainN(0.7);
    o.far.connect(o.out); o.far.connect(o.farRev); o.farRev.connect(fxRevIn);
    o.L = panner(-0.65); o.R = panner(0.65);
    if (o.L) { o.L.connect(o.far); o.R.connect(o.far); o.nodes.push(o.L, o.R); } else { o.L = o.far; o.R = o.far; }
    o.nodes.push(o.out, o.far, o.farRev);
    o.side = function () { return Math.random() < 0.5 ? o.L : o.R; };
    return o;
  }
  function bed(o, key, type, f, q, vol, rate, pan) {
    var s = noiseSrc(rate), fl = biq(type, f, q), g = gainN(vol), pn = pan != null ? panner(pan) : null;
    s.connect(fl); fl.connect(g);
    if (pn) { g.connect(pn); pn.connect(o.out); o.nodes.push(pn); } else g.connect(o.out);
    s.start(now(), Math.random() * 2.5);
    o.srcs.push(s); o.nodes.push(s, fl, g);
    o.b[key] = { f: fl.frequency, g: g.gain, q: fl.Q, base: vol, f0: f };
    return o.b[key];
  }
  function oscBed(o, type, f, vol, lp) {
    var s = O(type, f, now()), fl = biq('lowpass', lp || 800, 0.7), g = gainN(vol);
    s.connect(fl); fl.connect(g); g.connect(o.out); s.start(now());
    o.srcs.push(s); o.nodes.push(s, fl, g);
    return { g: g.gain, f: s.frequency };
  }
  function taStop(o, len) {
    var t = now();
    o.out.gain.cancelScheduledValues(t); o.out.gain.setValueAtTime(o.out.gain.value, t); o.out.gain.linearRampToValueAtTime(0, t + len);
    for (var i = 0; i < o.srcs.length; i++) { try { o.srcs[i].stop(t + len + 0.05); } catch (e) { /* ignore */ } }
    if (o.srcs.length) o.srcs[0].onended = function () { for (var j = 0; j < o.nodes.length; j++) { try { o.nodes[j].disconnect(); } catch (e) { /* ignore */ } } };
    else setTimeout(function () { for (var j = 0; j < o.nodes.length; j++) { try { o.nodes[j].disconnect(); } catch (e) { /* ignore */ } } }, (len + 0.2) * 1000);
  }
  function ambTheme(theme) {
    if (!amb || !ctx) return;
    if (TA && TA.theme === theme) return;
    if (TA) taStop(TA, 2.5);
    var o = TA = taNew(theme), b = AMB[theme] || AMB[{ ice: 'north', japan: 'peak', canyon: 'south', safari: 'sea', carib: 'sea', aus: 'mount' }[theme]]; // -58
    if (b) b.build(o);
    o.out.gain.setValueAtTime(0, now()); o.out.gain.linearRampToValueAtTime(1, now() + 3);
  }
  function timer(o, key, dt, lo, hi) { // countdown helper: returns true when the event should fire
    if (o.tm[key] == null) o.tm[key] = rnd(lo * 0.3, hi * 0.6);
    if ((o.tm[key] -= dt) > 0) return false;
    o.tm[key] = rnd(lo, hi);
    return true;
  }
  function gusts(o, t, dt, keys, amt, fr) {
    if (Math.random() > 0.45 * dt * 2) return;
    var g = Math.pow(Math.random(), 1.4), tc = rnd(0.8, 2.6);
    keys.forEach(function (k) {
      var B = o.b[k]; if (!B) return;
      B.g.setTargetAtTime(B.base * (0.35 + amt * g), t, tc);
      if (fr) B.f.setTargetAtTime(B.f0 * rnd(fr[0], fr[1]) * (0.8 + 0.5 * g), t, tc);
    });
  }
  function hornFar(at, bus, f, dur, vol, wave) { // ship horn / foghorn / car horn core
    var o1 = O(wave || 'sawtooth', f, at), o2 = O(wave || 'sawtooth', f * 1.006, at), lp = biq('lowpass', Math.min(1400, f * 4), 0.8), g = ctx.createGain();
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.3, dur * 0.25));
    g.gain.setValueAtTime(vol, at + dur * 0.8); g.gain.linearRampToValueAtTime(0, at + dur);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bus);
    o1.start(at); o2.start(at); o1.stop(at + dur + 0.02); o2.stop(at + dur + 0.02);
    cleanup(o1, [o1, o2, lp, g], false);
  }
  function chirp(at, bus, f1, f2, dur, vol) { voice(f1, at, dur, { type: 'sine', to: f2, glide: dur * 0.8, vol: vol, attack: 0.01, bus: bus }); }
  var AMB = {
    sea: {
      build: function (o) {
        bed(o, 'rumble', 'lowpass', 260, 0.5, 0.03, 0.4);
        bed(o, 'wash', 'lowpass', 450, 0.6, 0.01, 0.55);
        bed(o, 'foam', 'highpass', 2600, 0.5, 0.0, 1);
      },
      tick: function (o, t, dt) {
        if (timer(o, 'wave', dt, 4, 8.5)) {
          var t0 = t + rnd(0, 0.6), sw = rnd(1.2, 2.3), pk = rnd(0.05, 0.1), W = o.b.wash, F = o.b.foam;
          W.g.setTargetAtTime(pk, t0, sw / 3); W.f.setTargetAtTime(rnd(900, 1500), t0, sw / 3);
          W.g.setTargetAtTime(0.01, t0 + sw, rnd(0.8, 1.5)); W.f.setTargetAtTime(380, t0 + sw, 1.2);
          F.g.setTargetAtTime(pk * 0.3, t0 + sw * 0.8, 0.25); F.g.setTargetAtTime(0, t0 + sw + 0.4, 0.9);
        }
        if (timer(o, 'gull', dt, 7, 22) && dayOk(0.85)) gulls(t + rnd(0, 0.8), o.out, rnd(0.025, 0.045));
        if (timer(o, 'horn', dt, 45, 110)) hornFar(t + 0.1, o.side(), rnd(120, 175), rnd(1.4, 2.4), 0.05);
        if (timer(o, 'motor', dt, 30, 70) && dayOk(0.6)) boatMotor(t + 0.1, o);
        if (timer(o, 'clink', dt, 6, 16)) { var bus = o.side(), n = 1 + (Math.random() * 3 | 0), f = rnd(2300, 3200); for (var i = 0; i < n; i++) metal(t + i * rnd(0.15, 0.5), f * rnd(0.97, 1.03), [1, 2.32, 4.1], [0.5, 0.25, 0.1], 0.5, 0.025, bus); }
      }
    },
    mount: {
      build: function (o) {
        bed(o, 'low', 'lowpass', 340, 0.5, 0.05, 0.45);
        bed(o, 'whistle', 'bandpass', 820, 7, 0.012, 0.6);
        bed(o, 'air', 'bandpass', 2400, 0.8, 0.006, 0.9);
      },
      tick: function (o, t, dt) {
        gusts(o, t, dt, ['low', 'whistle', 'air'], 1.3, [0.75, 1.5]);
        if (timer(o, 'cow', dt, 9, 22) && dayOk(0.7)) {
          var bus = o.side(), n = 2 + (Math.random() * 4 | 0), f0 = rnd(470, 820), tt = t + rnd(0, 0.5);
          for (var i = 0; i < n; i++) { metal(tt, f0 * rnd(0.985, 1.015), [1, 1.48, 2.27, 2.93], [0.5, 0.35, 0.22, 0.1], 0.7, rnd(0.02, 0.04), bus); tt += rnd(0.25, 0.9); }
        }
        if (timer(o, 'crunch', dt, 22, 45) && dayOk(0.6)) {
          var b2 = o.side(), steps = 3 + (Math.random() * 4 | 0), st = t + 0.1;
          for (var k = 0; k < steps; k++) { for (var j = 0; j < 3; j++) noiseAt(st + j * rnd(0.015, 0.035), 0.03, { filter: 'bandpass', f1: rnd(1200, 2800), q: 1.5, vol: 0.03, attack: 0.002, bus: b2 }); st += rnd(0.48, 0.6); }
        }
        if (timer(o, 'bird', dt, 14, 35) && dayOk(0.9)) { var b3 = o.side(); chirp(t, b3, 2300, 3500, 0.09, 0.02); chirp(t + 0.16, b3, 2400, 3600, 0.08, 0.016); }
      }
    },
    city: {
      build: function (o) {
        bed(o, 'hum', 'lowpass', 220, 0.5, 0.06, 0.5);
        bed(o, 'traffic', 'bandpass', 700, 0.6, 0.02, 0.7);
        oscBed(o, 'sine', 100, 0.007, 400);
        oscBed(o, 'sawtooth', 50, 0.004, 300);
        var fan = bed(o, 'fan', 'bandpass', 1150, 1.8, 0.006, 0.8, 0.4);
        var lfo = O('sine', 0.35, now()), lg = gainN(0.003); lfo.connect(lg); lg.connect(fan.g); lfo.start(now());
        o.srcs.push(lfo); o.nodes.push(lfo, lg);
      },
      tick: function (o, t, dt) {
        o.b.traffic.base = 0.02 * (1 - 0.6 * sm.N);           // quieter traffic at night
        o.b.hum.g.setTargetAtTime(0.06 * (1 - 0.35 * sm.N), t, 2);
        gusts(o, t, dt, ['traffic'], 1.2, [0.8, 1.3]);
        if (timer(o, 'car', dt, 4, 11) && dayOk(0.6)) carPass(t + rnd(0, 0.5), o);
        if (timer(o, 'horn', dt, 12, 32) && dayOk(0.8)) {
          var bus = o.side(), f = rnd(360, 440), n = 1 + (Math.random() * 2 | 0), tt = t;
          for (var i = 0; i < n; i++) { var d = rnd(0.12, 0.45); hornFar(tt, bus, f, d, 0.02, 'square'); hornFar(tt, bus, f * 1.26, d, 0.015, 'square'); tt += d + rnd(0.08, 0.2); }
        }
      }
    },
    north: {
      build: function (o) {
        bed(o, 'storm', 'lowpass', 320, 0.5, 0.06, 0.45);
        bed(o, 'howl', 'bandpass', 520, 9, 0.02, 0.6);
        bed(o, 'howl2', 'bandpass', 930, 11, 0.012, 0.7);
        bed(o, 'spray', 'highpass', 3600, 0.5, 0.008, 1);
      },
      tick: function (o, t, dt) {
        gusts(o, t, dt, ['storm', 'howl', 'howl2', 'spray'], 1.6, [0.7, 1.6]);
        if (timer(o, 'wave', dt, 2.5, 6)) {
          var bus = o.side(), at = t + rnd(0, 0.6);
          thump(at, rnd(48, 62), rnd(0.07, 0.12), bus);
          noiseAt(at + 0.03, rnd(0.8, 1.5), { filter: 'lowpass', f1: 1400, f2: 300, vol: rnd(0.04, 0.07), attack: 0.05, bus: bus });
        }
        if (timer(o, 'creak', dt, 9, 24)) creak(t + 0.05, o.side());
        if (timer(o, 'fog', dt, 30, 60)) hornFar(t + 0.1, o.side(), rnd(88, 100), rnd(2.4, 3.2), 0.07);
      }
    },
    south: {
      build: function (o) {
        bed(o, 'low', 'lowpass', 420, 0.5, 0.075, 0.5);
        bed(o, 'mid', 'bandpass', 1200, 1, 0.02, 0.7);
        bed(o, 'grass', 'highpass', 4200, 0.5, 0.007, 1);
      },
      tick: function (o, t, dt) {
        gusts(o, t, dt, ['low', 'mid', 'grass'], 1.7, [0.7, 1.5]);
        if (timer(o, 'sheep', dt, 12, 30) && dayOk(0.7)) { var bus = o.side(); baa(t + 0.1, bus); if (Math.random() < 0.5) baa(t + rnd(1.2, 2.5), bus); }
      }
    },
    peak: {
      build: function (o) {
        bed(o, 'thin', 'bandpass', 2200, 2, 0.012, 0.7);
        bed(o, 'low', 'lowpass', 240, 0.5, 0.035, 0.4);
        // prayer flags: band-passed noise, amplitude-modulated by a fast square "flutter"
        var s = noiseSrc(1), bp = biq('bandpass', 2600, 0.8), am = gainN(0.5), fg = gainN(0), lfo = O('square', rnd(10, 14), now()), lg = gainN(0.5);
        lfo.connect(lg); lg.connect(am.gain); s.connect(bp); bp.connect(am); am.connect(fg); fg.connect(o.out);
        s.start(now(), Math.random() * 2); lfo.start(now());
        o.srcs.push(s, lfo); o.nodes.push(s, bp, am, fg, lfo, lg);
        o.b.flag = { g: fg.gain, f: lfo.frequency, base: 0.012, f0: 12 };
      },
      tick: function (o, t, dt) {
        gusts(o, t, dt, ['thin', 'low', 'flag'], 1.5, null);
        if (Math.random() < 0.3 * dt) o.b.flag.f.setTargetAtTime(rnd(9, 15), t, 0.8);
        if (timer(o, 'bell', dt, 10, 28)) {
          var bus = o.side(), n = 1 + (Math.random() * 3 | 0), f0 = rnd(650, 1100), tt = t;
          for (var i = 0; i < n; i++) { metal(tt, f0, [1, 2.0, 3.0, 4.16, 5.4], [0.5, 0.25, 0.15, 0.1, 0.05], 2.6, 0.018, bus); tt += rnd(0.9, 2.2); }
        }
      }
    }
  };
  function taTick(o, t, dt) { var b = AMB[o.theme]; if (b && b.tick) b.tick(o, t, dt); }
  function boatMotor(at, o) {
    var d = rnd(8, 12), s = noiseSrc(0.6), lp = biq('lowpass', 260, 1.5), am = gainN(0.5), lfo = O('square', rnd(7, 11), at), lg = gainN(0.5), g = gainN(0), p = panner(0);
    lfo.connect(lg); lg.connect(am.gain);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.06, at + d * 0.5); g.gain.linearRampToValueAtTime(0, at + d);
    s.connect(lp); lp.connect(am); am.connect(g);
    var dir = Math.random() < 0.5 ? -1 : 1;
    if (p) { p.pan.setValueAtTime(-0.8 * dir, at); p.pan.linearRampToValueAtTime(0.8 * dir, at + d); g.connect(p); p.connect(o.far); } else g.connect(o.far);
    s.start(at, Math.random() * 2); lfo.start(at); s.stop(at + d); lfo.stop(at + d);
    cleanup(s, [s, lp, am, lfo, lg, g].concat(p ? [p] : []), false);
  }
  function carPass(at, o) {
    var d = rnd(2.5, 4.5), s = noiseSrc(rnd(0.7, 1)), bp = biq('bandpass', 500, 0.9), g = gainN(0), p = panner(0), dir = Math.random() < 0.5 ? -1 : 1, v = rnd(0.02, 0.045);
    bp.frequency.setValueAtTime(450, at); bp.frequency.linearRampToValueAtTime(rnd(800, 1100), at + d * 0.5); bp.frequency.linearRampToValueAtTime(420, at + d);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + d * 0.5); g.gain.linearRampToValueAtTime(0, at + d);
    s.connect(bp); bp.connect(g);
    if (p) { p.pan.setValueAtTime(-0.8 * dir, at); p.pan.linearRampToValueAtTime(0.8 * dir, at + d); g.connect(p); p.connect(o.out); } else g.connect(o.out);
    s.start(at, Math.random() * 2); s.stop(at + d);
    cleanup(s, [s, bp, g].concat(p ? [p] : []), false);
  }
  function creak(at, bus) { // stick-slip metal creak: saw buzz through a resonant band-pass, chopped by a fast square
    var d = rnd(0.8, 1.8), f = rnd(70, 130), o = O('sawtooth', f, at), bp = biq('bandpass', rnd(700, 1300), 9), am = gainN(0.5), lfo = O('square', rnd(14, 30), at), lg = gainN(0.5), g = gainN(0);
    o.frequency.linearRampToValueAtTime(f * rnd(0.85, 1.15), at + d);
    bp.frequency.linearRampToValueAtTime(rnd(600, 1400), at + d);
    lfo.frequency.linearRampToValueAtTime(rnd(10, 34), at + d);
    lfo.connect(lg); lg.connect(am.gain);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.05, at + d * 0.3); g.gain.linearRampToValueAtTime(0.035, at + d * 0.7); g.gain.linearRampToValueAtTime(0, at + d);
    o.connect(bp); bp.connect(am); am.connect(g); g.connect(bus);
    o.start(at); lfo.start(at); o.stop(at + d); lfo.stop(at + d);
    cleanup(o, [o, bp, am, lfo, lg, g], false);
  }
  function baa(at, bus) { // distant sheep: buzzy voice through two formants, vibrato, falling pitch
    var d = rnd(0.55, 0.9), f = rnd(240, 330), o = O('sawtooth', f, at), b1 = biq('bandpass', 750, 4), b2 = biq('bandpass', 1500, 5), g = gainN(0), lfo = O('sine', rnd(6, 8), at), lg = gainN(30);
    o.frequency.linearRampToValueAtTime(f * 0.9, at + d);
    lfo.connect(lg); lg.connect(o.detune);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.03, at + 0.06); g.gain.linearRampToValueAtTime(0.022, at + d * 0.7); g.gain.linearRampToValueAtTime(0, at + d);
    o.connect(b1); o.connect(b2); b1.connect(g); b2.connect(g); g.connect(bus);
    o.start(at); lfo.start(at); o.stop(at + d); lfo.stop(at + d);
    cleanup(o, [o, b1, b2, g, lfo, lg], false);
  }

  // =====================================================================================================
  // CYCLE 5: CARNET TECHNIQUE (ratchet, airtool, mx_done) + METEO VIVANTE (per-kind weather layer, wx_clear)
  //          + JOUR/NUIT (night ambience, darker music) + CONVOYAGES (ferry_go, ferry_arrive)
  // =====================================================================================================
  // Socket ratchet: the clicks are the pawl skipping over the teeth on the back-swing (fast train, slowing at
  // the end of the swing), the torque stroke itself is almost silent. 1-3 strokes.
  function ratchetAt(at, vol, bus, pan) {
    var g = gainN(1), p = panner(pan || 0), ex = [g], dest = bus || sfxBus;
    if (p) { g.connect(p); p.connect(dest); ex.push(p); } else g.connect(dest);
    var strokes = 1 + (Math.random() * 3 | 0), t = at, f = rnd(3600, 4600), ring = rnd(1900, 2400);
    for (var s = 0; s < strokes; s++) {
      var n = 5 + (Math.random() * 6 | 0), per = rnd(0.026, 0.036);
      for (var i = 0; i < n; i++) {
        var v = vol * rnd(0.75, 1) * (1 - 0.35 * i / n);
        noiseAt(t, 0.01, { filter: 'bandpass', f1: f * rnd(0.96, 1.04), q: 2.2, vol: v, attack: 0.0005, bus: g });
        noiseAt(t, 0.004, { filter: 'highpass', f1: 6500, vol: v * 0.5, attack: 0.0004, bus: g });
        metal(t, ring * rnd(0.99, 1.01), [1, 2.76], [0.5, 0.2], 0.04, v * 0.5, g);
        t += per * (1 + i * 0.045);
      }
      if (s < strokes - 1) {
        noiseAt(t + 0.05, 0.22, { filter: 'bandpass', f1: 900, q: 1.5, vol: vol * 0.05, attack: 0.1, bus: g }); // torque stroke: faint creak
        t += rnd(0.3, 0.42);
      }
    }
    noiseAt(t + 0.02, 0.01, { filter: 'highpass', f1: 5000, vol: 0.0001, attack: 0.001, bus: g, extra: ex }); // cleans the group up
    return t - at;
  }
  // Pneumatic impact wrench: free spin-up of the air motor, then the hammer "brrrt" (noise chopped at the impact
  // rate), exhaust air, release with a spin-down and a little hiss. bursts: [len, ...]
  function airtoolAt(at, vol, bus, pan, bursts) {
    var dest = bus || sfxBus, t = at;
    bursts = bursts || [rnd(0.6, 1.0)];
    for (var b = 0; b < bursts.length; b++) {
      var len = bursts[b], g = gainN(0), p = panner(pan || 0), m = O('sawtooth', 160, t), mBP = biq('bandpass', 1300, 1.4), mG = gainN(0.35);
      var n = noiseSrc(rnd(0.9, 1.1)), hBP = biq('bandpass', rnd(1900, 2500), 1.3), am = gainN(0.5), lfo = O('square', rnd(20, 24), t), lg = gainN(0.5), hG = gainN(1);
      var xHP = biq('highpass', 5200, 0.7), xG = gainN(0.12), sh = ctx.createWaveShaper();
      sh.curve = softCurve;
      m.frequency.setValueAtTime(160, t); m.frequency.exponentialRampToValueAtTime(rnd(430, 480), t + 0.12);  // free spin
      m.frequency.exponentialRampToValueAtTime(rnd(300, 340), t + 0.2);                                         // bites: hammering
      m.frequency.setValueAtTime(320, t + len - 0.02); m.frequency.exponentialRampToValueAtTime(120, t + len + 0.18); // spin-down
      lfo.frequency.setValueAtTime(rnd(19, 22), t + 0.15); lfo.frequency.linearRampToValueAtTime(rnd(25, 29), t + len);
      hG.gain.setValueAtTime(0, t); hG.gain.setValueAtTime(0, t + 0.14); hG.gain.linearRampToValueAtTime(1, t + 0.2); hG.gain.setValueAtTime(1, t + len - 0.03); hG.gain.linearRampToValueAtTime(0, t + len);
      m.connect(mBP); mBP.connect(mG); mG.connect(sh);
      n.connect(hBP); hBP.connect(am); lfo.connect(lg); lg.connect(am.gain); am.connect(hG); hG.connect(sh);
      n.connect(xHP); xHP.connect(xG); xG.connect(g);
      sh.connect(g);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03);
      g.gain.setValueAtTime(vol, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.2);
      var nodes = [m, mBP, mG, n, hBP, am, lfo, lg, hG, xHP, xG, sh, g];
      if (p) { g.connect(p); p.connect(dest); nodes.push(p); } else g.connect(dest);
      m.start(t); lfo.start(t); n.start(t, Math.random() * 2.5);
      m.stop(t + len + 0.22); lfo.stop(t + len + 0.22); n.stop(t + len + 0.22);
      cleanup(n, nodes, false);
      noiseAt(t + len, 0.22, { filter: 'highpass', f1: 3800, f2: 3000, vol: vol * 0.28, attack: 0.004, bus: dest }); // trigger release puff
      t += len + rnd(0.18, 0.3);
    }
    return t - at;
  }
  SFX.ratchet = function () { ratchetAt(now() + 0.004, 0.55, sfxBus, rnd(-0.3, 0.3)); };
  SFX.airtool = function () { var r = Math.random() < 0.5; airtoolAt(now() + 0.004, 0.2, sfxBus, rnd(-0.3, 0.3), r ? [rnd(0.25, 0.35), rnd(0.6, 0.9)] : [rnd(0.7, 1.0)]); };
  // Check completed ("Remis en service"): start switch, turbine spool-up (whine + light-off + combustion rumble),
  // then a bright in-key two-note "ready" chime with a small celesta sparkle.
  SFX.mx_done = function () {
    var t = now() + 0.003, tr = curTrack(), R = tr.root, sc = tr.scale;
    duck(0.6, 1.6);
    click(t, { f: 2600, q: 4, vol: 0.24, thock: 300 });
    whine(t + 0.06, 1.45, 700, 3900, 0.075);
    noiseAt(t + 0.1, 1.4, { filter: 'bandpass', f1: 260, f2: 1100, q: 0.7, vol: 0.075, attack: 1.0 });
    thump(t + 0.5, 72, 0.07);
    noiseAt(t + 0.5, 0.5, { filter: 'lowpass', f1: 900, f2: 300, vol: 0.05, attack: 0.02 }); // light-off "whoomp"
    var t1 = Math.max(t + 1.0, qTime('8th')); if (t1 - t > 1.4) t1 = t + 1.0;
    chimeN(t1, kn(4, 2), 0.9, 0.1); chimeN(t1 + 0.16, kn(7, 2), 1.3, 0.11);
    [0, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t1 + 0.2 + i * 0.06, R + 24 + degSemi(sc, dg), 0.8, 0.045, RV); });
    busy(t1 + 1.0);
  };
  // Weather window opens: the wind dies away, light breaks through (airy pad swell + rising glass arpeggio, in key).
  SFX.wx_clear = function () {
    var t = now() + 0.003, tr = curTrack(), R = tr.root, sc = tr.scale;
    duck(0.65, 1.6);
    noiseAt(t, 1.3, { filter: 'bandpass', f1: 1600, f2: 260, q: 0.8, vol: 0.07, attack: 0.04 });
    noiseAt(t, 0.9, { filter: 'highpass', f1: 5000, f2: 2500, vol: 0.02, attack: 0.02 });
    var t1 = Math.max(t + 0.22, qTime('8th')); if (t1 - t > 0.6) t1 = t + 0.22;
    INSTC.airPad(STL, t1, chordNotes(tr, '09', 64), 1.6, 0.06, RV);
    [0, 2, 4, 7, 9].forEach(function (dg, i) { INST.glass(STL, t1 + 0.1 + i * 0.09, R + 24 + degSemi(sc, dg), 0.5, 0.05 + i * 0.006, RV); });
    INST.celesta(STL, t1 + 0.6, R + 36, 1.0, 0.05, RV);
    busy(t1 + 1.2);
  };
  // Ferry flight departs: short clearance call on the radio, then a helicopter lifting off in the distance and
  // flying away (low-passed, reverb, Doppler down).
  SFX.ferry_go = function () {
    var t = now() + 0.003, dir = Math.random() < 0.5 ? -1 : 1;
    radio(t, { talk: rnd(0.45, 0.6), vol: 0.22, pan: -0.2 * dir });
    var ok = heliShot(t + 0.2, 3.4, function (u) {
      var sp = Math.min(1, u / 0.25), away = Math.max(0, (u - 0.3) / 0.7);
      return { rpm: 0.9 + 0.1 * sp, n1: 0.7 + 0.3 * sp, load: 0.3 + 0.6 * sp - 0.3 * away, vol: 0.34 * Math.min(1, u / 0.15) * (1 - 0.95 * away * away),
        lp: 2400 - 1900 * away, pan: dir * (0.15 + 0.7 * away), dop: 1 - 0.05 * away };
    }, 0.08);
    if (!ok) whine(t + 0.3, 1.2, 1200, 2600, 0.04);
    noiseAt(t + 0.3, 2.6, { filter: 'bandpass', f1: 700, f2: 300, q: 0.6, vol: 0.03, attack: 0.8, send: fxRevIn });
  };
  // Ferry flight arrived: faint approach in the background, radio call with roger beeps, then an in-key chime.
  SFX.ferry_arrive = function () {
    var t = now() + 0.003;
    duck(0.6, 1.6);
    heliShot(t, 2.4, function (u) {
      return { rpm: 1, n1: 0.85 - 0.2 * u, load: 0.5 - 0.25 * u, vol: 0.22 * Math.min(1, u / 0.3) * Math.min(1, (1 - u) / 0.25), lp: 700 + 900 * u, pan: 0.5 - 0.4 * u, dop: 1.03 - 0.03 * u };
    }, 0.1);
    radio(t + 0.05, { talk: rnd(0.55, 0.75), beeps: 2, beepF: [midi(kn(4, 2)), midi(kn(7, 2))], vol: 0.28, pan: 0.1 });
    var t1 = t + 1.35;
    chimeN(t1, kn(7, 2), 0.8, 0.1); chimeN(t1 + 0.18, kn(9, 2), 0.8, 0.09); chimeN(t1 + 0.36, kn(11, 2), 1.4, 0.1);
    busy(t1 + 1.0);
  };
  VOICE_LEN.ratchet = 1.4; VOICE_LEN.airtool = 1.6; VOICE_LEN.mx_done = 2.6; VOICE_LEN.wx_clear = 2.0; VOICE_LEN.ferry_go = 3.8; VOICE_LEN.ferry_arrive = 2.8;
  MIN_GAP.ratchet = 0.35; MIN_GAP.airtool = 0.5; MIN_GAP.mx_done = 0.6; MIN_GAP.wx_clear = 1.0; MIN_GAP.ferry_go = 1.0; MIN_GAP.ferry_arrive = 1.0;

  // ---------- weather layer: one per front kind, crossfaded (smooth fade in 3 s / out 4 s) ----------
  var WXL = null;
  var WX_DEF = { sea: 'mistral', mount: 'fog', city: 'sand', north: 'gale', south: 'williwaw', peak: 'monsoon' };
  var WX_ALIAS = [['williwaw', 'williwaw'], ['mistral', 'mistral'], ['sable', 'sand'], ['sand', 'sand'], ['dust', 'sand'], ['brouill', 'fog'],
    ['fog', 'fog'], ['brume', 'fog'], ['mist', 'fog'], ['mousson', 'monsoon'], ['monsoon', 'monsoon'], ['pluie', 'monsoon'], ['rain', 'monsoon'],
    ['coup', 'gale'], ['gale', 'gale'], ['vent', 'gale'], ['wind', 'gale'], ['storm', 'gale'], ['tempete', 'gale']];
  function wxKind(v) {
    if (v == null || v === false || v === 0) return null;
    if (typeof v === 'object') { if (v.phase != null && v.phase !== 'front') return null; v = v.kind; if (v == null) return null; }
    if (v === true) return WX_DEF[scene.theme] || 'gale';
    var s = str(v).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!s || s === 'none' || s === 'null' || s === 'clear') return null;
    for (var i = 0; i < WX_ALIAS.length; i++) if (s.indexOf(WX_ALIAS[i][0]) >= 0) return WX_ALIAS[i][1];
    return WX_DEF[scene.theme] || 'gale';
  }
  function wxApply() {
    if (!amb || !ctx) { return; }
    var k = scene.weather;
    if (WXL && WXL.kind === k) return;
    if (WXL) { taStop(WXL, 4); WXL = null; }
    if (!k || !WXK[k]) return;
    var o = WXL = taNew('wx');
    o.kind = k;
    WXK[k].build(o);
    o.out.gain.setValueAtTime(0, now()); o.out.gain.linearRampToValueAtTime(1, now() + 3);
  }
  // strong gusts on a set of beds (prob per second, attack time-constant range, amount)
  function wxGust(o, t, dt, keys, amt, fr, prob, tc0, tc1) {
    if (Math.random() > prob * dt) return;
    var g = Math.pow(Math.random(), 1.2), tc = rnd(tc0, tc1);
    for (var i = 0; i < keys.length; i++) {
      var B = o.b[keys[i]]; if (!B) continue;
      B.g.setTargetAtTime(B.base * (0.4 + amt * g), t, tc);
      if (fr && B.f) B.f.setTargetAtTime(B.f0 * rnd(fr[0], fr[1]) * (0.8 + 0.5 * g), t, tc);
    }
  }
  function flutterBed(o, key, f, rate, vol) { // flapping fabric / windsock: band-passed noise chopped by a fast square
    var s = noiseSrc(1), bp = biq('bandpass', f, 0.8), am = gainN(0.5), fg = gainN(vol), lfo = O('square', rate, now()), lg = gainN(0.5);
    lfo.connect(lg); lg.connect(am.gain); s.connect(bp); bp.connect(am); am.connect(fg); fg.connect(o.out);
    s.start(now(), Math.random() * 2); lfo.start(now());
    o.srcs.push(s, lfo); o.nodes.push(s, bp, am, fg, lfo, lg);
    o.b[key] = { g: fg.gain, f: lfo.frequency, base: vol, f0: rate };
  }
  function tapBurst(at, bus, n, f0, f1, vol, gap) { // grains / drops hitting surfaces
    for (var i = 0; i < n; i++) { noiseAt(at, rnd(0.003, 0.007), { filter: 'bandpass', f1: rnd(f0, f1), q: 2.5, vol: vol * rnd(0.4, 1), attack: 0.0006, bus: bus }); at += rnd(gap * 0.3, gap); }
  }
  function foghornNote() { var r = curTrack().root % 12; return r + 48 + (r > 7 ? -12 : 0); } // tonic, ~130-200 Hz (audible on phones)
  var WXK = {
    mistral: { // cold dry gusty wind: rigging whistle, flapping windsock, halyards slapping masts
      build: function (o) {
        bed(o, 'low', 'lowpass', 380, 0.5, 0.075, 0.5);
        bed(o, 'whis', 'bandpass', 1150, 9, 0.02, 0.7, -0.3);
        bed(o, 'hi', 'bandpass', 3200, 0.8, 0.01, 0.9);
        flutterBed(o, 'flag', 1100, 9, 0.012);
      },
      tick: function (o, t, dt) {
        wxGust(o, t, dt, ['low', 'whis', 'hi', 'flag'], 1.9, [0.7, 1.7], 1.1, 0.4, 1.6);
        if (timer(o, 'hal', dt, 1.5, 5)) { var bus = o.side(), n = 2 + (Math.random() * 4 | 0), f = rnd(1700, 2600), tt = t; for (var i = 0; i < n; i++) { metal(tt, f * rnd(0.97, 1.03), [1, 2.32, 4.1], [0.5, 0.25, 0.1], 0.45, 0.04, bus); tt += rnd(0.08, 0.35); } }
      }
    },
    fog: { // muffled, damp, almost still: drips, a far foghorn on the tonic (the ambience bus is low-passed too)
      build: function (o) {
        bed(o, 'damp', 'lowpass', 230, 0.5, 0.05, 0.35);
        bed(o, 'mist', 'bandpass', 1500, 0.6, 0.004, 0.6);
      },
      tick: function (o, t, dt) {
        wxGust(o, t, dt, ['damp', 'mist'], 1.0, [0.85, 1.2], 0.3, 2, 4);
        if (timer(o, 'drip', dt, 1.2, 4)) { var f = rnd(1300, 2500); voice(f, t + rnd(0, 0.4), 0.07, { type: 'sine', to: f * 0.62, glide: 0.04, vol: 0.022, attack: 0.002, bus: o.side() }); }
        if (timer(o, 'horn', dt, 12, 24)) { var b = o.side(), f0 = midi(foghornNote()), d = rnd(2.8, 3.6); hornFar(t + 0.1, b, f0, d, 0.065); hornFar(t + 0.1, b, f0 * 1.5, d, 0.018); }
      }
    },
    sand: { // sandstorm: grainy hiss, gritty mid band, low wind, grains pelting metal
      build: function (o) {
        bed(o, 'hiss', 'highpass', 5200, 0.6, 0.028, 1);
        bed(o, 'grit', 'bandpass', 3000, 1.2, 0.02, 0.9);
        bed(o, 'low', 'lowpass', 320, 0.5, 0.065, 0.45);
      },
      tick: function (o, t, dt) {
        wxGust(o, t, dt, ['hiss', 'grit', 'low'], 1.8, [0.8, 1.4], 1.4, 0.25, 1.2);
        if (timer(o, 'grain', dt, 0.6, 2.2)) tapBurst(t + rnd(0, 0.3), o.side(), 6 + (Math.random() * 9 | 0), 4500, 9000, 0.035, 0.035);
      }
    },
    gale: { // North Sea gale: howling wind, waves crashing with spray
      build: function (o) {
        bed(o, 'storm', 'lowpass', 300, 0.5, 0.09, 0.45);
        bed(o, 'howl', 'bandpass', 480, 10, 0.03, 0.6, -0.4);
        bed(o, 'howl2', 'bandpass', 860, 12, 0.02, 0.7, 0.4);
        bed(o, 'spray', 'highpass', 3800, 0.5, 0.012, 1);
      },
      tick: function (o, t, dt) {
        wxGust(o, t, dt, ['storm', 'howl', 'howl2', 'spray'], 2.0, [0.7, 1.6], 1.0, 0.5, 2.0);
        if (timer(o, 'wave', dt, 2, 4.5)) {
          var bus = o.side(), at = t + rnd(0, 0.5);
          thump(at, rnd(46, 60), rnd(0.08, 0.12), bus);
          noiseAt(at + 0.03, rnd(0.9, 1.5), { filter: 'lowpass', f1: 1500, f2: 300, vol: rnd(0.05, 0.08), attack: 0.05, bus: bus });
          noiseAt(at + 0.25, rnd(1.0, 1.6), { filter: 'highpass', f1: 3200, f2: 2000, vol: rnd(0.03, 0.05), attack: 0.2, bus: bus }); // spray
        }
      }
    },
    williwaw: { // calm-ish base slammed by sudden violent katabatic gusts
      build: function (o) {
        bed(o, 'low', 'lowpass', 340, 0.5, 0.04, 0.45);
        bed(o, 'mid', 'bandpass', 1000, 1, 0.01, 0.7);
        bed(o, 'howl', 'bandpass', 640, 8, 0.008, 0.6, 0.3);
        bed(o, 'grass', 'highpass', 4000, 0.5, 0.004, 1);
        o.slam = 0;
      },
      tick: function (o, t, dt) {
        if (t > o.slam) wxGust(o, t, dt, ['low', 'mid'], 1.0, [0.85, 1.2], 0.5, 1, 2.5);
        if (timer(o, 'slam', dt, 4, 9)) {
          var t0 = t + rnd(0, 0.3), hold = rnd(1.2, 3), k = rnd(2.6, 3.6), keys = ['low', 'mid', 'howl', 'grass'], mul = [1, 1.3, 2.2, 1.6];
          o.slam = t0 + hold + 2;
          for (var i = 0; i < keys.length; i++) {
            var B = o.b[keys[i]];
            B.g.setTargetAtTime(B.base * k * mul[i], t0, 0.1); B.f.setTargetAtTime(B.f0 * rnd(1.2, 1.7), t0, 0.15);
            B.g.setTargetAtTime(B.base * 0.6, t0 + hold, rnd(0.7, 1.3)); B.f.setTargetAtTime(B.f0, t0 + hold, 1);
          }
          var bus = o.side();
          thump(t0 + 0.05, rnd(55, 70), 0.06, bus);                                    // structure buffeted
          tapBurst(t0 + 0.08, bus, 5, 1500, 3500, 0.03, 0.05);                          // things rattle
        }
      }
    },
    monsoon: { // heavy rain: hiss, roar, patter, drops on the roof, distant thunder
      build: function (o) {
        bed(o, 'rain', 'bandpass', 4200, 0.5, 0.042, 1);
        bed(o, 'roar', 'lowpass', 700, 0.6, 0.065, 0.6);
        bed(o, 'patter', 'bandpass', 1800, 0.8, 0.014, 0.85);
      },
      tick: function (o, t, dt) {
        wxGust(o, t, dt, ['rain', 'roar', 'patter'], 1.3, [0.85, 1.2], 0.6, 0.8, 2.5);
        if (timer(o, 'drop', dt, 0.2, 0.6)) tapBurst(t + rnd(0, 0.3), o.side(), 2 + (Math.random() * 4 | 0), 1200, 4500, 0.03, 0.12);
        if (timer(o, 'thunder', dt, 18, 40)) {
          var bus = o.side(), at = t + 0.1, d = rnd(3.5, 5.5);
          noiseAt(at, d, { filter: 'lowpass', f1: 420, f2: 110, vol: rnd(0.09, 0.13), attack: d * 0.18, bus: bus, rate: 0.5 });
          thump(at + d * 0.12, rnd(42, 52), 0.06, bus);
        }
      }
    }
  };
  function wxTick(t, dt) {
    if (!WXL) return;
    var b = WXK[WXL.kind]; if (b && b.tick) b.tick(WXL, t, dt);
  }

  // ---------- night: crickets (sea / south), a rare owl, quieter traffic, darker music ----------
  var NL = null, CRICKET = { sea: 1, south: 1 };
  function dayOk(p) { return Math.random() >= p * sm.N; } // rarer daytime events at night
  // one cricket: sine carrier, pulses (~30/s) gated into short chirps (25 % duty: product of two locked squares)
  function cricket(o, f, rate, pulse, pan, vol) {
    var t = now(), c = O('sine', f, t), am = gainN(0.5), pl = O('square', pulse, t), plg = gainN(0.5);
    var g1 = gainN(0.5), s1 = O('square', rate, t), s1g = gainN(0.5), g2 = gainN(0.5), s2 = O('square', rate * 2, t), s2g = gainN(0.5), out = gainN(vol), p = panner(pan);
    pl.connect(plg); plg.connect(am.gain); s1.connect(s1g); s1g.connect(g1.gain); s2.connect(s2g); s2g.connect(g2.gain);
    c.connect(am); am.connect(g1); g1.connect(g2); g2.connect(out);
    if (p) { out.connect(p); p.connect(o.out); o.nodes.push(p); } else out.connect(o.out);
    [c, pl, s1, s2].forEach(function (x) { x.start(t); o.srcs.push(x); });
    o.nodes.push(c, am, pl, plg, g1, s1, s1g, g2, s2, s2g, out);
    return { g: out.gain, base: vol };
  }
  function nightBuild() {
    var o = taNew('night');
    o.cr = [cricket(o, rnd(4200, 4700), rnd(2.2, 2.8), rnd(28, 34), rnd(-0.6, -0.2), 0.016),
      cricket(o, rnd(4800, 5300), rnd(1.6, 2.1), rnd(36, 42), rnd(0.2, 0.6), 0.011)];
    var ch = bed(o, 'chorus', 'bandpass', 4600, 5, 0.006, 1); // distant chorus of many crickets
    var lfo = O('sine', 0.13, now()), lg = gainN(0.003); lfo.connect(lg); lg.connect(ch.g); lfo.start(now());
    o.srcs.push(lfo); o.nodes.push(lfo, lg);
    o.out.gain.setValueAtTime(0, now());
    o.th = scene.theme;
    return o;
  }
  function owl(at, bus) { // tawny owl: "hooo ... hu-hu-hu-hooooo" (soft sine, slight downward glide, through the far chain)
    var f = rnd(360, 420), v = 0.028;
    voice(f, at, 0.6, { type: 'sine', to: f * 0.93, glide: 0.55, vol: v, attack: 0.06, sustain: 0.9, bus: bus });
    var t = at + rnd(2.2, 3.2);
    voice(f * 0.95, t, 0.12, { type: 'sine', vol: v * 0.7, attack: 0.02, bus: bus }); t += 0.22;
    voice(f * 0.98, t, 0.1, { type: 'sine', vol: v * 0.6, attack: 0.02, bus: bus }); t += 0.16;
    voice(f, t, 0.9, { type: 'sine', to: f * 0.88, glide: 0.85, vol: v, attack: 0.05, sustain: 0.85, bus: bus, lp: 900 });
  }
  function nightTick(t, dt) {
    var a = amb, want = sm.N > 0.04 && CRICKET[scene.theme];
    if (NL && (!want || NL.th !== scene.theme)) { taStop(NL, 3); NL = null; }
    if (!NL && want) NL = nightBuild();
    if (NL) {
      var wxk = WXL ? 0.3 : 1;
      NL.out.gain.setTargetAtTime(sstep(0.05, 0.85, sm.N) * wxk * outK(), t, 1.5);
      for (var i = 0; i < NL.cr.length; i++) { // crickets stop and start again now and then
        var c = NL.cr[i];
        if (Math.random() < 0.06 * dt) c.g.setTargetAtTime(Math.random() < 0.5 ? 0 : c.base * rnd(0.6, 1), t, 0.3);
      }
    }
    if (a.owlT == null) a.owlT = rnd(25, 50);
    if ((a.owlT -= dt) <= 0) {
      a.owlT = rnd(45, 100);
      if (sm.N > 0.6 && !WXL && scene.theme !== 'city' && Math.random() < 0.7 && TA) owl(t + 0.1, TA.side());
    }
  }
  function mxOn() {
    if (scene.mx) return true;
    try { return !!(window.HTR && typeof window.HTR.mxVisible === 'function' && window.HTR.mxVisible()); } catch (e) { return false; }
  }
  function mxTick(t, dt) { // a visible maintenance check: quiet ratchet / air tool from the hangar now and then
    var a = amb;
    if (a.mxT == null) a.mxT = rnd(2, 5);
    if ((a.mxT -= dt) > 0) return;
    a.mxT = rnd(5, 12);
    if (!mxOn()) return;
    if (Math.random() < 0.6) ratchetAt(t + 0.05, 0.25, ambBus, rnd(-0.5, 0.5));
    else airtoolAt(t + 0.05, 0.075, ambBus, rnd(-0.5, 0.5));
  }
  // music: gentle low-pass + slightly lower level at night, more muffled in fog; ambience low-passed in fog
  var NIGHT_LP = 5500, FOG_LP = 4500, FOG_AMB_LP = 1000, mixN = -1, mixF = -1;
  function logLerp(a, b, k) { return Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * k); }
  var STORM_LP = 2600, mixS = -1;
  var HANGAR_LP = 6500, mixH = -1;
  function musicLPTarget() { return Math.min(logLerp(LPMAX, NIGHT_LP, sm.N), logLerp(LPMAX, FOG_LP, sm.F), logLerp(LPMAX, STORM_LP, sm.S), logLerp(LPMAX, HANGAR_LP, sm.H)); }
  function mixTick() {
    if (Math.abs(sm.N - mixN) < 0.015 && Math.abs(sm.F - mixF) < 0.015 && Math.abs(sm.S - mixS) < 0.015 && Math.abs(sm.H - mixH) < 0.015) return;
    mixN = sm.N; mixF = sm.F; mixS = sm.S; mixH = sm.H;
    applyMenu();
  }


  // =====================================================================================================
  // V6: VOICE PRIORITIES, iOS UNLOCK HELPERS, SATISFACTION API, EVENTS, ALERTS, CREW, DECORATION
  // =====================================================================================================
  // 0 = UI, 1 = gains, 2 = events, 3 = alerts. Each priority has its own reserve of simultaneous voices (VOICE_CAP).
  var PRIO = { tap: 0, menu_open: 0, menu_close: 0, map_open: 0, map_close: 0, swoosh: 0, bus_go: 0, bus_door: 0, bus_brake: 0,
    spray: 1, cash: 1, coin: 1, tip: 1, buy: 1, levelup: 1, upgrade: 1, reward: 1, gold: 1, hire: 1, notify: 1, takeoff: 1, flyby: 1,
    refuel: 1, ratchet: 1, airtool: 1, ferry_go: 1, ferry_arrive: 1, boost_off: 1, error: 2, event: 2, aog: 2, mission_alert: 2,
    contract_ready: 2, mission_win: 2, milestone: 2, achievement: 2, boost_on: 2, mx_done: 2, wx_clear: 2,
    prestige: 3, sar_alert: 3, sar_win: 3 };
  function prioOf(name) { var p = PRIO[name]; return p == null ? 1 : p; }
  var lastSoundAt = -9, apiLast = {}, pending = null, selfSusp = false;
  function takeVoice(len, prio) {
    var t = now();
    for (var i = vEnds.length - 1; i >= 0; i--) if (vEnds[i].e <= t) vEnds.splice(i, 1);
    if (vEnds.length >= VOICE_CAP[clamp(prio | 0, 0, 3)]) return false;
    vEnds.push({ e: t + clamp(num(len, 0.4), 0.05, 8), p: prio }); lastSoundAt = t;
    return true;
  }
  function wake() { selfSusp = false; resumeCtx(); startEngine(); }
  // can we schedule now? (B1/B8) wakes an idle-suspended context; a locked iOS context keeps the sound pending
  function ready() {
    if (!ctx) return false;
    if (testMode || ctx.state === 'running') return true;
    if (selfSusp && !muted) { wake(); return true; }
    return false;
  }
  function pend(fn) { pending = { fn: fn, w: Date.now() }; resumeCtx(); }
  function flushPending() {
    if (!pending || !ctx) return;
    if (!testMode && ctx.state !== 'running') return;
    var p = pending; pending = null;
    if (Date.now() - p.w < 900) { try { p.fn(); } catch (e) { errCount++; } }
  }
  // common gate of the v6 sound calls: min gap per key + voice reserve per priority
  function gate(key, prio, len, gap, fn) {
    if (!ctx || muted) return false;
    if (!ready()) { pend(function () { gate(key, prio, len, gap, fn); }); return false; }
    var t = now();
    if (apiLast[key] != null && t - apiLast[key] < gap) return false;
    if (!takeVoice(len, prio)) return false;
    apiLast[key] = t;
    fn(t + 0.004);
    return true;
  }

  // ---------- cheap building blocks ----------
  // many short grains on ONE noise source (applause, coin bag, rain, crackle, counter clicks): 3 nodes whatever n
  function grains(at, dur, n, f, q, vol, bus, o) {
    o = o || {};
    n = clamp(Math.round(num(n, 10)), 1, 400);
    var s = noiseSrc(o.rate || rnd(0.9, 1.1)), bp = biq(o.ft || 'bandpass', f, q), g = gainN(0), p = g.gain, gap = dur / n, dk = o.dk || 0.006, last = at;
    p.setValueAtTime(0, at);
    for (var i = 0; i < n; i++) {
      var tt = at + i * gap + rnd(0, gap * 0.85), a = vol * (o.env ? clamp(o.env(i / n), 0, 1) : 1) * rnd(0.35, 1);
      if (tt < last) tt = last;
      p.setValueAtTime(0.0001, tt); p.linearRampToValueAtTime(Math.max(0.0001, a), tt + 0.0008); p.setTargetAtTime(0, tt + 0.001, dk);
      last = tt + 0.001;
    }
    s.connect(bp); bp.connect(g); g.connect(bus || sfxBus);
    if (o.send) g.connect(o.send);
    s.start(at, Math.random() * 2); s.stop(at + dur + dk * 6 + 0.05);
    cleanup(s, [s, bp, g], false);
  }
  function heartbeat(at, v, bus) { thump(at, 64, v, bus); thump(at + 0.17, 56, v * 0.62, bus); }
  function caution(at, v) { chimeN(at, kn(4, 1) + 12, 0.45, v); chimeN(at + 0.2, kn(2, 1) + 12, 0.55, v * 0.9); }
  function whistle(at, dur, v) { // referee pea whistle: sine with the fast "pea" trill + breath
    var o = O('sine', rnd(2750, 3050), at), lfo = O('sine', rnd(28, 34), at), lg = gainN(150), g = gainN(0), ns = noiseSrc(), bp = biq('bandpass', 3000, 2), ng = gainN(0.25);
    lfo.connect(lg); lg.connect(o.frequency); o.connect(g); ns.connect(bp); bp.connect(ng); ng.connect(g); g.connect(sfxBus); g.connect(fxRevIn);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.02); g.gain.setValueAtTime(v, at + Math.max(0.03, dur - 0.05)); g.gain.linearRampToValueAtTime(0, at + dur);
    o.start(at); lfo.start(at); ns.start(at, Math.random() * 2); o.stop(at + dur + 0.02); lfo.stop(at + dur + 0.02); ns.stop(at + dur + 0.02);
    cleanup(o, [o, lfo, lg, g, ns, bp, ng], false);
  }
  // distant crowd: a few garbled voices of different pitches + murmur bed, low-passed (distance)
  function crowd(at, dur, v, bus) {
    var g = gainN(v), lp = biq('lowpass', 1700, 0.6), dest = bus || sfxBus;
    g.connect(lp); lp.connect(dest); lp.connect(fxRevIn);
    for (var i = 0; i < 3; i++) babble(at + rnd(0, 0.4), dur * rnd(0.5, 0.85), g, [1, 1.45, 1.75][i]);
    noiseAt(at, dur + 0.5, { filter: 'bandpass', f1: 480, q: 0.7, vol: 0.5, attack: dur * 0.3, bus: g, extra: [g, lp] });
  }
  function applause(at, dur, v, bus) {
    var env = function (u) { return u < 0.12 ? u / 0.12 : 1 - 0.75 * (u - 0.12); };
    grains(at, dur, Math.round(dur * 95), 1500, 0.9, v, bus, { dk: 0.008, env: env, send: fxRevIn });
    grains(at + 0.02, dur, Math.round(dur * 70), 2900, 1.2, v * 0.6, bus, { dk: 0.005, env: env });
  }
  function corkPop(at, v) {
    voice(560, at, 0.08, { type: 'sine', to: 240, glide: 0.06, vol: v, attack: 0.001 });
    noiseAt(at, 0.02, { filter: 'bandpass', f1: 1800, q: 1.5, vol: v * 0.8, attack: 0.0005 });
    grains(at + 0.12, 1.4, 70, 7000, 2, v * 0.12, sfxBus, { dk: 0.004, ft: 'highpass' });          // the fizz
  }
  function clapper(at, v) {
    click(at - 0.16, { f: 1400, q: 3, vol: v * 0.3, thock: 0 });                                    // hinge lifted
    noiseAt(at, 0.03, { filter: 'bandpass', f1: 2100, q: 1.1, vol: v, attack: 0.0005 });             // the slap
    voice(200, at, 0.06, { type: 'sine', to: 120, vol: v * 0.6, attack: 0.001 });
  }
  function shutter(at, v) {
    click(at, { f: 3800, q: 5, vol: v, thock: 0 });
    noiseAt(at + 0.025, 0.05, { filter: 'bandpass', f1: 1800, q: 1.5, vol: v * 0.45, attack: 0.002 });
    click(at + 0.07, { f: 2600, q: 4, vol: v * 0.55, thock: 0 });
  }
  function flashCharge(at, v) { voice(2800, at, 0.5, { type: 'sine', to: 7800, glide: 0.45, vol: v, attack: 0.05 }); }
  function stamp(at, v) { thump(at, 105, v); noiseAt(at, 0.03, { filter: 'bandpass', f1: 900, q: 1, vol: v * 0.6, attack: 0.001 }); }
  function hmm(at, v) { // a thoughtful "hmm" (nasal formants, no words)
    var f0 = rnd(115, 140), o = O('sawtooth', f0, at), f1 = biq('bandpass', 280, 3), f2 = biq('bandpass', 2400, 4), g2 = gainN(0.18), g = gainN(0);
    o.frequency.linearRampToValueAtTime(f0 * 1.06, at + 0.25); o.frequency.linearRampToValueAtTime(f0 * 0.88, at + 0.62);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.08); g.gain.linearRampToValueAtTime(v * 0.8, at + 0.45); g.gain.linearRampToValueAtTime(0, at + 0.66);
    o.connect(f1); o.connect(f2); f2.connect(g2); f1.connect(g); g2.connect(g); g.connect(sfxBus);
    o.start(at); o.stop(at + 0.7);
    cleanup(o, [o, f1, f2, g2, g], false);
  }
  function thunder(at, v, bus, near) {
    var d = rnd(2.8, 4.5);
    if (near) noiseAt(at, 0.18, { filter: 'highpass', f1: 2200, vol: v * 0.45, attack: 0.003, bus: bus });
    noiseAt(at + (near ? 0.05 : 0.3), d, { filter: 'lowpass', f1: 520, f2: 90, vol: v, attack: d * 0.12, bus: bus, rate: 0.5 });
    thump(at + 0.35, 46, v * 0.6, bus);
  }
  function droneBuzz(at, dur, v, p0, p1, away, bus) { // small quadcopter: two detuned props, band-limited, panning
    var o1 = O('sawtooth', rnd(176, 190), at), o2 = O('sawtooth', rnd(197, 212), at), bp = biq('bandpass', 1150, 0.9), g = gainN(0), pn = panner(p0), nodes = [o1, o2, bp, g];
    var f1 = o1.frequency.value, f2 = o2.frequency.value;
    if (away) { o1.frequency.linearRampToValueAtTime(f1 * 0.86, at + dur); o2.frequency.linearRampToValueAtTime(f2 * 0.86, at + dur); }
    else { o1.frequency.linearRampToValueAtTime(f1 * rnd(1.02, 1.08), at + dur * 0.5); o2.frequency.linearRampToValueAtTime(f2 * rnd(0.95, 1.03), at + dur); }
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + dur * 0.3); g.gain.setValueAtTime(v, at + dur * 0.65); g.gain.linearRampToValueAtTime(0, at + dur);
    o1.connect(bp); o2.connect(bp); bp.connect(g);
    if (pn) { pn.pan.setValueAtTime(p0, at); pn.pan.linearRampToValueAtTime(clamp(p1, -1, 1), at + dur); g.connect(pn); pn.connect(bus || sfxBus); nodes.push(pn); } else g.connect(bus || sfxBus);
    o1.start(at); o2.start(at); o1.stop(at + dur + 0.02); o2.stop(at + dur + 0.02);
    cleanup(o1, nodes, false);
  }
  function wingFlaps(at, n, v, bus) { grains(at, n * 0.085, n, 650, 0.7, v, bus, { dk: 0.025 }); }
  function chirps(at, n, v, bus) { for (var i = 0, t = at; i < n; i++) { var f = rnd(2800, 4000); chirp(t, bus || sfxBus, f, f * rnd(1.2, 1.45), rnd(0.05, 0.09), v); t += rnd(0.08, 0.22); } }
  function revBell(at, v) { // a till bell played backwards: the money flies away (swells then cuts)
    var f = kq(rnd(1500, 1650)), g = gainN(v), nodes = [g], last = null;
    [[1, 0.5], [2, 0.22], [2.76, 0.25]].forEach(function (pp) {
      var o = O('sine', f * pp[0], at), e = gainN(0.0001);
      o.frequency.linearRampToValueAtTime(f * pp[0] * 0.97, at + 0.55);
      e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(pp[1], at + 0.5); e.gain.linearRampToValueAtTime(0, at + 0.53);
      o.connect(e); e.connect(g); o.start(at); o.stop(at + 0.56); nodes.push(o, e); last = o;
    });
    g.connect(sfxBus);
    cleanup(last, nodes, false);
  }
  function pumpCough(at, v) { // fuel pump that sputters and dies
    var o = O('sawtooth', 72, at), lp = biq('lowpass', 520, 1.2), g = gainN(0), p = g.gain, t = at;
    p.setValueAtTime(0, at);
    for (var i = 0; i < 4; i++) { var on = rnd(0.12, 0.22); p.linearRampToValueAtTime(v, t + 0.02); p.setValueAtTime(v * rnd(0.6, 1), t + on); p.linearRampToValueAtTime(0, t + on + 0.04); t += on + rnd(0.08, 0.16); }
    o.frequency.setValueAtTime(72, at); o.frequency.linearRampToValueAtTime(48, t);
    o.connect(lp); lp.connect(g); g.connect(sfxBus); o.start(at); o.stop(t + 0.1);
    cleanup(o, [o, lp, g], false);
    click(at, { f: 1500, q: 3, vol: 0.18, thock: 200 });
  }
  function siren(at, dur, v) { // fire brigade two-tone, far away
    var o = O('triangle', 435, at), lp = biq('lowpass', 1300, 0.7), g = gainN(0), pn = panner(rnd(-0.7, 0.7)), nodes = [o, lp, g];
    for (var tt = at, k = 0; tt < at + dur; tt += 0.55, k++) o.frequency.setValueAtTime(k % 2 ? 488 : 435, tt);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + dur * 0.4); g.gain.linearRampToValueAtTime(0, at + dur);
    o.connect(lp); lp.connect(g); g.connect(fxRevIn);
    if (pn) { g.connect(pn); pn.connect(sfxBus); nodes.push(pn); } else g.connect(sfxBus);
    o.start(at); o.stop(at + dur + 0.02);
    cleanup(o, nodes, false);
  }
  function splash(at, v) { // a bucket of water dumped (water bomber) + droplets
    noiseAt(at, 0.9, { filter: 'lowpass', f1: 3200, f2: 500, vol: v, attack: 0.06 });
    noiseAt(at + 0.02, 1.4, { filter: 'highpass', f1: 3000, f2: 1800, vol: v * 0.3, attack: 0.2 });
    thump(at, 70, v * 0.5);
    grains(at + 0.3, 1.0, 40, 2500, 3, v * 0.25, sfxBus, { dk: 0.01 });
  }
  function gateBeep(at, v, bus) { var f = kq(1760); voice(f, at, 0.09, { type: 'square', lp: 2600, vol: v, attack: 0.003, sustain: 0.9, bus: bus }); voice(f, at + 0.13, 0.09, { type: 'square', lp: 2600, vol: v, attack: 0.003, sustain: 0.9, bus: bus }); }
  function suitcase(at, dur, v, bus) { // wheels on terminal tiles
    var s = noiseSrc(), bp = biq('bandpass', rnd(450, 700), 1.2), am = gainN(0.5), lfo = O('square', rnd(11, 15), at), lg = gainN(0.5), g = gainN(0), pn = panner(rnd(-0.8, 0.8)), nodes = [s, bp, am, lfo, lg, g];
    lfo.connect(lg); lg.connect(am.gain); s.connect(bp); bp.connect(am); am.connect(g);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + dur * 0.3); g.gain.linearRampToValueAtTime(0, at + dur);
    if (pn) { pn.pan.linearRampToValueAtTime(rnd(-0.8, 0.8), at + dur); g.connect(pn); pn.connect(bus || sfxBus); nodes.push(pn); } else g.connect(bus || sfxBus);
    s.start(at, Math.random() * 2); lfo.start(at); s.stop(at + dur + 0.02); lfo.stop(at + dur + 0.02);
    cleanup(s, nodes, false);
  }
  function megaphone(at, len, v) { // distorted talk through a horn speaker (no words)
    var ch = radioChain(at, len + 0.1, v, sfxBus, rnd(-0.4, 0.4));
    babble(at + 0.02, len - 0.04, ch.inp, 1.3);
    noiseAt(at, len + 0.05, { filter: 'bandpass', f1: 1500, q: 0.6, vol: 0.03, attack: 0.02, bus: ch.inp, extra: ch.nodes });
  }
  function harpGliss(at, tr, v) { var R = tr.root, sc = tr.scale; for (var i = 0; i < 12; i++) INST.harp(STL, at + i * 0.035, R + degSemi(sc, i), 0.8, v * (0.6 + i * 0.03), RV); }
  function sweep(at, n, v) { for (var i = 0; i < n; i++) noiseAt(at + i * rnd(0.28, 0.36), 0.24, { filter: 'bandpass', f1: rnd(2200, 3200), f2: rnd(1200, 1800), q: 0.9, vol: v, attack: 0.15 }); }
  function bells(at, tr, dgs, v, gap) { for (var i = 0; i < dgs.length; i++) INST.bell(STL, at + i * (gap || 0.2), tr.root + 24 + degSemi(tr.scale, dgs[i]), 1, v, RV); }
  function onBeat(t, div, max) { var q = qTime(div || '8th'); return q - t > (max || 0.35) ? t : Math.max(t, q); }

  // generic phrases (any event, any tone)
  function resolveWarm(t, tr, big) {
    var R = tr.root, sc = tr.scale, t1 = onBeat(t + 0.04, '8th', 0.4);
    duck(0.55, 1.6);
    INSTC.hornPad(STL, t1, chordNotes(tr, '0q', 60), 0.28, 0.07, RV);
    var t2 = t1 + 0.28;
    INSTC.hornPad(STL, t2, chordNotes(tr, '09', 60), 1.3, 0.07, RV);
    INSTC.strings(STL, t2, chordNotes(tr, '0', 72), 1.4, 0.04, RV);
    [0, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t2 + 0.08 + i * 0.07, R + 24 + degSemi(sc, dg), 0.9, 0.05, RV); });
    if (big) { INST.horn(STL, t2, R + 12, 1.1, 0.09, RV); DRUM.timp(STL, t2, 0.25, 'x', R, RV); }
    busy(t2 + 1.0);
  }
  function softFail(t, tr) { // a little melancholy, never punishing
    var R = tr.root, sc = tr.scale;
    duck(0.7, 1.2);
    INST.vibes(STL, t, R + 12 + degSemi(sc, 4), 0.5, 0.08, RV); INST.vibes(STL, t + 0.22, R + 12 + degSemi(sc, 2), 0.9, 0.08, RV);
    INSTC.hornPad(STL, t + 0.22, chordNotes(tr, '5', 57), 1.2, 0.045, RV);
  }
  function posStart(t, tr) {
    var t0 = onBeat(t, '8th');
    duck(0.6, 1.0);
    chimeN(t0, kn(4, 2), 0.6, 0.16); chimeN(t0 + 0.13, kn(7, 2), 0.9, 0.16);
    [0, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.26 + i * 0.05, kn(dg, 3), 0.7, 0.04, RV); });
  }
  function negStart(t, tr) {
    duck(0.65, 1.2);
    INST.vibes(STL, t, kn(4, 1), 0.5, 0.09, RV); INST.vibes(STL, t + 0.2, kn(1, 1), 0.8, 0.08, RV);
    INSTC.airPad(STL, t, chordNotes(tr, '4q', 60), 1.3, 0.04, RV);
  }
  function choiceStart(t, tr) {
    duck(0.6, 1.4);
    chimeN(t, kn(9, 1), 1.0, 0.2); chimeN(t + 0.42, kn(7, 1), 1.2, 0.2);
    INST.vibes(STL, t + 0.84, kn(4, 1), 0.8, 0.06, RV);                                          // ends open, on the dominant
  }

  // ---------- event families ----------
  // start / ok / fail / end: function (t, tr, opts); loop: {build(o), tick(o, t, dt)} ambient layer while active
  function every(o, key, t, per, fn) { if (o.tm[key] == null || o.tm[key] < t) o.tm[key] = t + 0.05; while (o.tm[key] < t + 0.5) { fn(o.tm[key]); o.tm[key] += per; } }
  var EVF = {
    g_pos: { tone: 'pos', start: posStart, ok: function (t, tr, o) { resolveWarm(t, tr, (o && o.lvl) >= 3); } },
    g_neg: { tone: 'neg', start: negStart, ok: function (t, tr) { resolveWarm(t, tr, false); }, fail: softFail },
    g_choice: { tone: 'choice', start: choiceStart, ok: function (t, tr, o) { stamp(t, 0.16); resolveWarm(t + 0.08, tr, (o && o.lvl) >= 3); }, fail: softFail },
    breakdown: { tone: 'neg', mood: 'tension',
      start: function (t, tr) {
        caution(t, 0.13);
        heliShot(t + 0.1, 1.4, function (u) { return { rpm: 1 - 0.75 * u, n1: Math.max(0, 1 - 1.3 * u), load: 0.3 - 0.25 * u, vol: 0.45 * (1 - u * 0.7), lp: 6000 - 4000 * u }; });
        metal(t + 0.7, 1450, [1, 2.7, 5.2], [0.5, 0.3, 0.15], 0.35, 0.11); metal(t + 0.86, 1490, [1, 2.7, 5.2], [0.5, 0.3, 0.15], 0.25, 0.06); metal(t + 0.95, 1470, [1, 2.7], [0.5, 0.3], 0.15, 0.03); // wrench dropped
      },
      ok: function () { SFX.mx_done(); },
      loop: { build: function (o) { bed(o, 'room', 'lowpass', 300, 0.5, 0.012, 0.4); },
        tick: function (o, t, dt) { if (timer(o, 'tool', dt, 4, 9)) { if (Math.random() < 0.6) ratchetAt(t + 0.05, 0.18, o.out, rnd(-0.5, 0.5)); else airtoolAt(t + 0.05, 0.05, o.out, rnd(-0.5, 0.5)); } } } },
    parts: { tone: 'pos',
      start: function (t, tr) { airHiss(t, 0.3, 0.1, { hf: 2800, bf: 1100 }); thump(t + 0.35, 90, 0.2); click(t + 0.36, { f: 1100, q: 2, vol: 0.15, thock: 0 }); paper(t + 0.5, 4, 0.1); posStart(t + 0.6, tr); },
      ok: function (t, tr) { ratchetAt(t, 0.3, sfxBus, 0.2); chimeN(t + 0.4, kn(4, 2), 0.6, 0.12); chimeN(t + 0.52, kn(7, 2), 0.9, 0.12); } },
    storm: { tone: 'neg', mood: 'storm',
      start: function (t, tr) { duck(0.7, 2); thunder(t, 0.12, sfxBus, Math.random() < 0.4); noiseAt(t + 0.1, 1.6, { filter: 'bandpass', f1: 300, f2: 1400, q: 0.8, vol: 0.06, attack: 0.6 }); },
      end: function () { SFX.wx_clear(); }, ok: function () { SFX.wx_clear(); },
      loop: { build: function (o) { bed(o, 'rain', 'bandpass', 4200, 0.5, 0.03, 1); bed(o, 'roar', 'lowpass', 700, 0.6, 0.04, 0.6); },
        tick: function (o, t, dt) {
          if (timer(o, 'drop', dt, 0.25, 0.7)) tapBurst(t + rnd(0, 0.3), o.side(), 2 + (Math.random() * 4 | 0), 1800, 5200, 0.025, 0.1); // rain on the hangar roof
          if (timer(o, 'thunder', dt, 14, 32)) thunder(t + 0.1, rnd(0.07, 0.11), o.side(), false);
        } } },
    wind: { tone: 'pos',
      start: function (t, tr) {
        noiseAt(t, 1.6, { filter: 'bandpass', f1: 350, f2: 2600, q: 0.7, vol: 0.06, attack: 0.9, send: fxRevIn });
        var t0 = onBeat(t + 0.2); INSTC.airPad(STL, t0, chordNotes(tr, '09', 64), 1.6, 0.05, RV);
        [0, 2, 4, 7, 9].forEach(function (dg, i) { INST.glass(STL, t0 + 0.08 + i * 0.09, kn(dg, 2), 0.5, 0.05 + i * 0.005, RV); });
      } },
    heat: { tone: 'neg',
      start: function (t, tr) { negStart(t, tr); grains(t, 1.6, 120, 6200, 6, 0.04, sfxBus, { dk: 0.004 }); },
      loop: { build: function (o) { flutterBed(o, 'cicada', 6200, 38, 0.012); bed(o, 'air', 'highpass', 5000, 0.5, 0.004, 1); },
        tick: function (o, t, dt) { if (Math.random() < 0.15 * dt) o.b.cicada.g.setTargetAtTime(o.b.cicada.base * rnd(0.2, 1.4), t, 1.5); } } },
    ice: { tone: 'neg',
      start: function (t, tr) { negStart(t, tr); tapBurst(t + 0.1, sfxBus, 9, 5000, 9000, 0.05, 0.05); creak(t + 0.3, sfxBus); },
      ok: function (t, tr) { airHiss(t, 0.8, 0.08, { hf: 2400, bf: 900 }); resolveWarm(t + 0.5, tr, false); } },
    vip: { tone: 'pos', mood: 'lounge',
      start: function (t, tr) {
        thump(t, 85, 0.2); click(t + 0.01, { f: 1100, q: 2, vol: 0.18, thock: 150 });                   // sedan door
        for (var i = 0; i < 4; i++) noiseAt(t + 0.45 + i * 0.42, 0.04, { filter: 'bandpass', f1: rnd(1500, 2300), q: 1.6, vol: 0.06, attack: 0.002 }); // steps on the tarmac
        var t0 = onBeat(t + 0.25); INSTC.ep(STL, t0, chordNotes(tr, '07', 62), 1.3, 0.06, RV);
        [0, 2, 4, 6].forEach(function (dg, i) { INST.vibes(STL, t0 + i * 0.09, kn(dg, 2), 0.8, 0.07, RV); });
      },
      ok: function (t, tr) { corkPop(t, 0.18); [4, 7, 9].forEach(function (dg, i) { INST.glass(STL, t + 0.3 + i * 0.12, kn(dg, 2), 0.6, 0.06, RV); }); resolveWarm(t + 0.5, tr, false); } },
    press: { tone: 'pos', mood: 'festive',
      start: function (t, tr) { flashCharge(t, 0.012); for (var i = 0; i < 4; i++) shutter(t + 0.35 + i * rnd(0.12, 0.3), 0.14); posStart(t + 0.4, tr); },
      ok: function (t, tr) { for (var i = 0; i < 6; i++) shutter(t + i * rnd(0.07, 0.16), 0.12); resolveWarm(t + 0.5, tr, false); } },
    film: { tone: 'pos', mood: 'festive',
      start: function (t, tr) { clapper(t + 0.2, 0.25); megaphone(t + 0.45, 0.5, 0.16); posStart(t + 1.0, tr); },
      ok: function (t, tr) { clapper(t + 0.2, 0.22); applause(t + 0.4, 1.4, 0.1); resolveWarm(t + 0.5, tr, false); } },
    inspection: { tone: 'neg', mood: 'pizz',
      start: function (t, tr) { paper(t, 5, 0.12); stamp(t + 0.35, 0.18); hmm(t + 0.6, 0.06); chimeN(t + 0.5, kn(4, 1) + 12, 0.6, 0.1); },
      ok: function (t, tr) { stamp(t, 0.22); paper(t + 0.15, 3, 0.08); var t0 = onBeat(t + 0.3); INSTC.brass(STL, t0, chordNotes(tr, '0', 62), 0.8, 0.09, RV); chimeN(t0, kn(4, 2), 0.7, 0.12); chimeN(t0 + 0.14, kn(7, 2), 1.0, 0.12); },
      fail: function (t, tr) { voice(110, t, 0.35, { type: 'square', lp: 600, vol: 0.05, attack: 0.01, sustain: 0.9 }); INSTC.hornPad(STL, t + 0.1, chordNotes(tr, '4q', 57), 1.2, 0.045, RV); },
      loop: { build: function (o) { bed(o, 'room', 'lowpass', 260, 0.5, 0.01, 0.4); },
        tick: function (o, t, dt) { every(o, 'clock', t, 1, function (at) { o.k = (o.k || 0) + 1; noiseAt(at, 0.012, { filter: 'bandpass', f1: o.k % 2 ? 2600 : 2000, q: 4, vol: 0.05, attack: 0.0006, bus: o.out }); }); } } },
    strike: { tone: 'neg', mood: 'perc',
      start: function (t, tr) { whistle(t, 0.18, 0.05); whistle(t + 0.28, 0.5, 0.05); megaphone(t + 0.9, 0.9, 0.15); crowd(t + 0.4, 2.2, 0.06); },
      ok: function (t, tr) { applause(t, 1.6, 0.12); resolveWarm(t + 0.4, tr, false); },
      end: function (t, tr) { applause(t, 1.2, 0.08); },
      loop: { build: function (o) { bed(o, 'murmur', 'bandpass', 480, 0.7, 0.018, 0.6); bed(o, 'hi', 'bandpass', 1300, 1.2, 0.005, 0.8); },
        tick: function (o, t, dt) {
          gusts(o, t, dt, ['murmur', 'hi'], 1.4, [0.85, 1.2]);
          if (timer(o, 'whistle', dt, 8, 20)) whistle(t + 0.05, rnd(0.2, 0.45), 0.018);
          if (timer(o, 'drum', dt, 6, 14)) { var b = o.side(); for (var i = 0; i < 3; i++) thump(t + 0.1 + i * 0.32, 95, 0.05, b); }
        } } },
    sar: { tone: 'choice',
      start: function () { playName('sar_alert'); }, ok: function () { playName('sar_win'); },
      fail: function (t, tr) { radio(t, { talk: 0.45, beeps: 2, beepF: [midi(kn(4, 2)), midi(kn(2, 2))], vol: 0.24 }); softFail(t + 0.75, tr); } },
    organ: { tone: 'pos',
      start: function (t, tr) { duck(0.6, 1.8); for (var i = 0; i < 3; i++) voice(kq(988), t + i * 0.42, 0.09, { type: 'sine', vol: 0.12, attack: 0.003, sustain: 0.9 }); heartbeat(t + 0.2, 0.2); whine(t + 0.5, 1.2, 900, 4200, 0.06); },
      ok: function (t, tr) { heartbeat(t, 0.12); resolveWarm(t + 0.3, tr, true); },
      loop: { build: function (o) { bed(o, 'air', 'lowpass', 400, 0.5, 0.008, 0.5); },
        tick: function (o, t, dt) { every(o, 'beep', t, 0.86, function (at) { voice(kq(988), at, 0.07, { type: 'sine', vol: 0.035, attack: 0.003, sustain: 0.9, bus: o.out }); }); } } },
    record: { tone: 'pos', start: function () { recordApi('evenement'); }, ok: function (t, tr) { resolveWarm(t, tr, true); } },
    fuel: { tone: 'neg',
      start: function (t, tr) { pumpCough(t, 0.09); revBell(t + 0.55, 0.16); },
      ok: function (t, tr) { SFX.refuel(); chimeN(t + 1.0, kn(4, 2), 0.6, 0.1); chimeN(t + 1.12, kn(7, 2), 0.9, 0.1); } },
    crowd: { tone: 'pos', mood: 'festive',
      start: function (t, tr) { crowd(t, 1.8, 0.05); gateBeep(t + 0.3, 0.04, sfxBus); chimeN(t + 0.6, kn(9, 1), 1.0, 0.18); chimeN(t + 1.02, kn(7, 1), 1.2, 0.18); },
      end: function (t, tr) { bells(t, tr, [7, 4, 2, 0], 0.06, 0.22); },
      ok: function (t, tr) { bells(t, tr, [0, 2, 4, 7], 0.06, 0.16); resolveWarm(t + 0.5, tr, false); },
      loop: { build: function (o) { bed(o, 'murmur', 'bandpass', 520, 0.7, 0.014, 0.6); bed(o, 'clatter', 'bandpass', 2400, 1, 0.003, 0.9); },
        tick: function (o, t, dt) {
          gusts(o, t, dt, ['murmur'], 1.2, [0.9, 1.15]);
          if (timer(o, 'case', dt, 4, 10)) suitcase(t + 0.05, rnd(1.5, 3), 0.02, o.out);
          if (timer(o, 'gate', dt, 9, 22)) gateBeep(t + 0.05, 0.012, o.out);
          if (timer(o, 'pa', dt, 25, 50)) metal(t + 0.1, kq(rnd(900, 1300)), [1, 2, 3, 4.2], [0.55, 0.18, 0.06, 0.03], 1.0, 0.03, o.side());
        } } },
    drone: { tone: 'neg',
      start: function (t, tr) { droneBuzz(t, 2.4, 0.08, -0.7, 0.4, false); caution(t + 0.3, 0.15); },
      ok: function (t, tr) { droneBuzz(t, 1.6, 0.05, 0.2, 0.9, true); posStart(t + 0.6, tr); },
      loop: { build: function (o) { bed(o, 'air', 'highpass', 3000, 0.5, 0.002, 1); },
        tick: function (o, t, dt) { if (timer(o, 'pass', dt, 3, 6)) { var p0 = rnd(-0.9, 0.9); droneBuzz(t + 0.05, rnd(1.5, 2.6), rnd(0.012, 0.022), p0, -p0 * 0.6, false, o.out); } } } },
    bird: { tone: 'neg',
      start: function (t, tr) { chirps(t, 5, 0.025, sfxBus); wingFlaps(t + 0.1, 9, 0.12, sfxBus); metal(t + 0.75, 3800, [1, 2.3, 3.9], [0.5, 0.25, 0.1], 0.12, 0.07); thump(t + 0.75, 140, 0.1); negStart(t + 1.0, tr); },
      ok: function (t, tr) { ratchetAt(t, 0.25, sfxBus, -0.2); resolveWarm(t + 0.5, tr, false); } },
    aurora: { tone: 'pos', mood: 'shimmer',
      start: function (t, tr) {
        duck(0.6, 2.4);
        INSTC.glassPad(STL, t, chordNotes(tr, '09', 72), 2.4, 0.06, RV);
        [0, 4, 7, 9, 11, 14].forEach(function (dg, i) { INST.glass(STL, t + 0.2 + i * 0.22, kn(dg, 2), 0.8, 0.045, RV); });
        noiseAt(t, 2.2, { filter: 'bandpass', f1: 5000, f2: 9000, q: 1.5, vol: 0.02, attack: 1.4, send: fxRevIn });
      },
      ok: function (t, tr) { [0, 2, 4, 7, 9].forEach(function (dg, i) { INST.celesta(STL, t + i * 0.08, kn(dg, 3), 0.9, 0.05, RV); }); resolveWarm(t + 0.4, tr, false); },
      loop: { build: function (o) { bed(o, 'air', 'bandpass', 6000, 1.2, 0.003, 0.8); },
        tick: function (o, t, dt) { if (timer(o, 'spark', dt, 1.2, 3)) INST.glass({ g: o.out, w: fxRevIn, d: null }, t + 0.05, kn(pick([0, 2, 4, 7, 9]), 3), 1, 0.02, RV); } } },
    fire: { tone: 'choice', mood: 'tension',
      start: function (t, tr) { siren(t, 2.6, 0.06); grains(t + 0.2, 1.4, 60, 2400, 1.5, 0.14, sfxBus, { dk: 0.004 }); noiseAt(t + 0.1, 1.8, { filter: 'lowpass', f1: 380, vol: 0.08, attack: 0.8 }); choiceStart(t + 0.5, tr); },
      ok: function (t, tr) { splash(t, 0.16); airHiss(t + 0.5, 1.0, 0.05, { hf: 3500, bf: 1500 }); resolveWarm(t + 0.8, tr, true); },
      loop: { build: function (o) { bed(o, 'roar', 'lowpass', 380, 0.6, 0.02, 0.5); bed(o, 'hiss', 'highpass', 4000, 0.5, 0.003, 1); },
        tick: function (o, t, dt) { if (timer(o, 'crk', dt, 0.4, 1.2)) grains(t + 0.02, rnd(0.2, 0.5), 6 + (Math.random() * 10 | 0), rnd(1800, 3200), 1.5, 0.03, o.side(), { dk: 0.003 }); } } },
    fod: { tone: 'neg',
      start: function (t, tr) { for (var i = 0; i < 4; i++) metal(t + i * rnd(0.12, 0.3), rnd(1200, 2600), [1, 2.4, 4.3], [0.5, 0.25, 0.1], 0.18, 0.12); tapBurst(t + 0.2, sfxBus, 5, 1500, 3500, 0.06, 0.06); caution(t + 0.8, 0.15); },
      ok: function (t, tr) { sweep(t, 4, 0.05); resolveWarm(t + 1.2, tr, false); } },
    wedding: { tone: 'pos', mood: 'lounge',
      start: function (t, tr) { duck(0.55, 2); harpGliss(t, tr, 0.08); bells(t + 0.5, tr, [4, 2], 0.05, 0.4); INSTC.strings(STL, t + 0.4, chordNotes(tr, '0', 67), 1.8, 0.035, RV); },
      ok: function (t, tr) { corkPop(t, 0.18); applause(t + 0.2, 1.6, 0.1); var t0 = onBeat(t + 0.4); INSTC.ep(STL, t0, chordNotes(tr, '07', 62), 0.8, 0.06, RV); INSTC.ep(STL, t0 + 0.6, chordNotes(tr, '37', 62), 1.2, 0.06, RV); [4, 6, 7].forEach(function (dg, i) { INST.celesta(STL, t0 + i * 0.2, kn(dg, 2), 0.9, 0.06, RV); }); } },
    intern: { tone: 'pos',
      start: function (t, tr) { radio(t, { talk: 0.6, beeps: 1, beepF: [midi(kn(7, 2))], vol: 0.2 }); [0, 2, 4].forEach(function (dg, i) { INST.vibes(STL, t + 0.85 + i * 0.13, kn(dg, 2), 0.7, 0.08, RV); }); },
      ok: function (t, tr) { applause(t, 1.3, 0.1); var t0 = onBeat(t + 0.2); [0, 2, 4, 7].forEach(function (dg, i) { INST.horn(STL, t0 + i * 0.11, kn(dg, 1), i === 3 ? 0.8 : 0.12, 0.13, RV); }); INSTC.brass(STL, t0 + 0.33, chordNotes(tr, '0', 62), 0.8, 0.1, RV); } },
    snow: { tone: 'choice',
      start: function (t, tr) { noiseAt(t, 3, { filter: 'lowpass', f1: 220, f2: 120, vol: 0.07, attack: 1.2, rate: 0.5 }); thump(t + 0.8, 44, 0.06); choiceStart(t + 0.3, tr); } },
    tyre: { tone: 'neg',
      start: function (t, tr) { noiseAt(t, 0.07, { filter: 'highpass', f1: 1200, vol: 0.12, attack: 0.002 }); airHiss(t + 0.05, 0.9, 0.08, { hf: 2600, bf: 900 }); grains(t + 0.5, 0.7, 8, 400, 0.8, 0.08, sfxBus, { dk: 0.02 }); },
      ok: function (t, tr) { airtoolAt(t, 0.12, sfxBus, 0.2, [0.3, 0.3]); resolveWarm(t + 0.9, tr, false); } },
    belt: { tone: 'neg',
      start: function (t, tr) { whine(t, 1.1, 900, 180, 0.05); thump(t + 1.0, 80, 0.14); click(t + 1.0, { f: 900, q: 2, vol: 0.12, thock: 0 }); },
      ok: function (t, tr) { whine(t, 0.9, 200, 900, 0.05); resolveWarm(t + 0.6, tr, false); } },
    radio: { tone: 'neg',
      start: function (t, tr) { var ch = radioChain(t, 1.1, 0.25, sfxBus, 0); squelch(t, 0.08, 0.5, ch.inp); noiseAt(t + 0.08, 0.8, { filter: 'bandpass', f1: 2200, q: 0.5, vol: 0.18, attack: 0.01, bus: ch.inp }); squelch(t + 0.9, 0.15, 0.4, ch.inp, ch.nodes); negStart(t + 0.5, tr); },
      ok: function (t, tr) { radio(t, { beeps: 2, beepF: [midi(kn(4, 2)), midi(kn(7, 2))], vol: 0.26 }); resolveWarm(t + 0.5, tr, false); },
      loop: { build: function (o) { bed(o, 'hiss', 'bandpass', 2400, 0.6, 0.002, 1); },
        tick: function (o, t, dt) { if (timer(o, 'st', dt, 5, 12)) squelch(t + 0.05, rnd(0.1, 0.3), 0.04, o.side()); } } },
    overbook: { tone: 'neg',
      start: function (t, tr) { crowd(t, 1.4, 0.04); negStart(t + 0.3, tr); },
      ok: function (t, tr) { registerBell(t, 0.14); bellLast = t; resolveWarm(t + 0.3, tr, false); } },
    expedition: { tone: 'choice',
      start: function (t, tr) { radio(t, { talk: 0.5, vol: 0.18 }); noiseAt(t, 2, { filter: 'bandpass', f1: 700, q: 0.8, vol: 0.04, attack: 0.8 }); [0, 4, 7].forEach(function (dg, i) { INST.glass(STL, t + 0.7 + i * 0.18, kn(dg, 2), 0.8, 0.05, RV); }); } }
  };
  // id keywords (lower case, accents stripped) -> family. Unknown ids fall back to the tone (opts.tone or the family's).
  var EV_KEYS = [
    [/greffon|organe|transplant|hopital/, 'organ'], [/(^|[^a-z])sar([^a-z]|$)|secours|rescue|sauvet|treuil|evasan/, 'sar'],
    [/radio/, 'radio'], [/pieces|arrivage|livraison|parts/, 'parts'], [/limaille|chip|voyant|panne|breakdown|aog|moteur|engine/, 'breakdown'],
    [/tempete|storm|orage|thunder|mousson|monsoon|grele/, 'storm'],
    [/givr|verglas|degiv|(^|[^a-z])ice([^a-z]|$)|(^|[^a-z])gel([^a-z]|$)/, 'ice'], [/chaleur|canicule|heat|refroid/, 'heat'],
    [/ventarr|vent arr|tailwind|ciel|beau temps|fenetre/, 'wind'],
    [/mariage|wedding|fianc|demande/, 'wedding'], [/tournage|film|cinema|clap|movie/, 'film'], [/presse|reportage|tele|camera|photo|journal/, 'press'],
    [/vip|celeb|star|cortege|prince|ministre|officiel/, 'vip'], [/inspect|audit|dgac|osac|controle|surprise/, 'inspection'],
    [/greve|strike|manif|syndic/, 'strike'], [/record/, 'record'], [/kero|fuel|carbur|jet ?a|petrol|citerne/, 'fuel'],
    [/touris|paquebot|croisiere|cruise|afflux|rush|salon|gala|coupe|grand ?prix|festival|car de|foule|monaco/, 'crowd'],
    [/drone/, 'drone'], [/oiseau|bird|cigogne|volatile|goeland/, 'bird'], [/aurore|aurora|boreal/, 'aurora'],
    [/feu|fire|incendie|bombard|canadair/, 'fire'], [/fod|debris|dechet/, 'fod'], [/stagiaire|intern|solo|eleve|apprenti/, 'intern'],
    [/avalanche|neige|snow|ski|bulletin/, 'snow'], [/creve|crevaison|pneu|tyre|(^|[^a-z])tire|minibus/, 'tyre'], [/tapis|bagage|luggage|convoy/, 'belt'],
    [/surres|surbook|overbook|mecontent|reclam/, 'overbook'], [/expedition|science|carott|glacio|antarct/, 'expedition'],
    [/fidele|renfort|aide|ponct|collec|prime|bonus|cadeau/, 'g_pos'], [/charter|hsup|heures|horspiste|hors-piste|assur|rachat|choix/, 'g_choice']
  ];
  function normId(id) {
    var s = str(id).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.slice(0, 80);
  }
  function evFamily(id) {
    var s = normId(id);
    if (!s) return null;
    if (EVF.hasOwnProperty(s)) return s;
    for (var i = 0; i < EV_KEYS.length; i++) if (EV_KEYS[i][0].test(s)) return EV_KEYS[i][1];
    return null;
  }
  function toneOf(v) { var s = str(v).toLowerCase(); return /neg|bad|mauvais|-/.test(s) ? 'neg' : /pos|good|bon|\+/.test(s) ? 'pos' : /choi|ask|\?/.test(s) ? 'choice' : null; }
  function phaseOf(v) {
    var s = (v == null ? 'start' : str(v)).toLowerCase();
    if (/^(start|begin|show|open|debut|on)$/.test(s)) return 'start';
    if (/^(resolve|resolved|ok|success|accept|accepted|done|win|won|solve|solved|good)$/.test(s)) return 'ok';
    if (/^(fail|failed|ko|lose|lost|miss|missed|timeout|expire|expired|bad)$/.test(s)) return 'fail';
    if (/^(end|stop|close|off|fin|finish)$/.test(s)) return 'end';
    if (s === 'loop') return 'loop';
    return 'start';
  }
  var evActive = {}, evLoops = [], EV_MAX = 24;
  function setMood(m, key) { mood = m; moodId = key; moodUntil = Date.now() + 300000; }
  function evClear(key) {
    if (moodId === key) { mood = null; moodId = null; }
    evLoopStop(key, 2);
    delete evActive[key];
  }
  function eventApi(id, phase, o) {
    if (o != null && typeof o !== 'object') o = { tone: o };
    o = o || {};
    var key = normId(id) || 'evenement', ph = phaseOf(phase), fam = evFamily(key), tone = toneOf(o.tone);
    var F = fam ? EVF[fam] : null;
    if (!tone) tone = F ? F.tone : 'choice';
    var G = EVF['g_' + tone] || EVF.g_choice;
    if (!F) F = G;
    // state first (kept even while muted / before init, so moods and loops stay consistent)
    if (ph === 'start' || ph === 'loop') {
      var n = 0; for (var k in evActive) n++;
      if (!evActive[key] && n >= EV_MAX) return;
      evActive[key] = { F: F, at: Date.now() };
      if (F.mood) setMood(F.mood, key);
    } else evClear(key);
    if (!ctx || muted) return;
    if ((ph === 'start' || ph === 'loop') && F.loop) evLoopStart(key, F);
    if (ph === 'loop') return;
    var fn = ph === 'start' ? F.start : ph === 'ok' ? (F.ok || G.ok) : ph === 'fail' ? (F.fail || G.fail || softFail) : F.end;
    if (!fn) return;
    gate('ev:' + key + ':' + ph, fam === 'sar' ? 3 : 2, 2.5, 0.8, function (t) { fn(t, curTrack(), o); });
  }
  function evLoopStart(key, F) {
    for (var i = 0; i < evLoops.length; i++) if (evLoops[i].key === key) return;
    while (evLoops.length >= 2) evLoopStop(evLoops[0].key, 1.5);          // at most 2 event layers at once
    var o = taNew('ev', evBus);
    o.key = key; o.F = F; o.t0 = Date.now();
    F.loop.build(o);
    o.out.gain.setValueAtTime(0, now()); o.out.gain.linearRampToValueAtTime(1, now() + 1.5);
    evLoops.push(o);
  }
  function evLoopStop(key, len) {
    for (var i = 0; i < evLoops.length; i++) if (evLoops[i].key === key) { taStop(evLoops[i], len == null ? 2 : len); evLoops.splice(i, 1); return; }
  }
  function evLoopsStopAll() { while (evLoops.length) evLoopStop(evLoops[0].key, 0.3); }
  function evTick(t, dt) {
    for (var i = evLoops.length - 1; i >= 0; i--) {
      var o = evLoops[i];
      if (Date.now() - o.t0 > 240000) { evLoopStop(o.key, 3); continue; }   // safety net: the UI forgot 'end'
      if (o.F.loop.tick) o.F.loop.tick(o, t, dt);
    }
  }

  // ---------- hold-to-buy (B4) ----------
  var buyS = { last: -9, snd: -9, step: 0, cnt: 0, total: 0, kind: 'rotor', rel: true };
  PRE.softBrass = { w1: 'sawtooth', w2: 'triangle', mix2: 0.8, det: 6, lp0: 650, lp1: 1700, lpT: 0.05, q: 0.8, a: 0.012, sus: 0.3, dec: 0.15, rel: 0.12, minHold: 0.12 };
  function buyKind(o) {
    var k = o && typeof o === 'object' ? str(o.kind || '') : typeof o === 'string' ? o : '';
    return /bus|nav|minibus|shuttle/i.test(k) ? 'bus' : /term|accueil|desk|counter|comptoir|guichet/i.test(k) ? 'term' : 'rotor';
  }
  function buyApi(n, o) {
    if (!ctx || muted) return;
    n = Math.floor(clamp(num(n, 1), 1, 1e12));
    if (!ready()) { pend(function () { buyApi(n, o); }); return; }
    var t = now();
    if (t - buyS.last > 0.9) { buyS.step = 0; buyS.cnt = 0; buyS.total = 0; buyS.kind = 'rotor'; }
    if (o != null) buyS.kind = buyKind(o);
    buyS.last = t; buyS.cnt++; buyS.total += n; buyS.rel = false;
    if (t - buyS.snd < 0.125) return;                               // at most 8 sounds per second, whatever the buy rate
    if (!takeVoice(0.3, 1)) return;
    buyS.snd = t;
    buyNote(t + 0.004, buyS.step, buyS.kind, n);
    buyS.step++;
  }
  function buyNote(t, step, kind, n) {
    var tr = curTrack(), ch = curChord(tr), tt = ch.t;
    // one-octave arpeggio of the current chord that keeps coming back to its root (never a runaway high note)
    var seq = [tt[0], tt[1], tt[2], tt[0] + 12, tt[2], tt[1]], nn = tr.root + 12 + seq[step % seq.length];
    var k = Math.min(1.6, Math.pow(1.059, Math.max(0, step - 7)));    // +0.5 dB per note after the 8th, capped
    click(t, { f: 2600 + (step % 6) * 80, q: 4, vol: 0.2, thock: 280 });
    if (kind === 'bus') metal(t + 0.004, midi(nn + 12), [1, 2.0, 2.76, 4.1], [0.5, 0.25, 0.2, 0.08], 0.5, 0.08 * k);
    else if (kind === 'term') INST.marimba(STL, t + 0.004, nn + 12, 0.3, 0.15 * k, null);
    else sv(STL, t + 0.004, midi(nn), 0.16, 0.09 * k, null, PRE.softBrass);
    if (step === 0) { whine(t + 0.02, 0.3, 1800, 4400, 0.06); noiseAt(t + 0.02, 0.28, { filter: 'bandpass', f1: 600, f2: 1800, q: 0.7, vol: 0.06, attack: 0.1 }); }
    if (n >= 10) coin(t + 0.03, 0.08);
  }
  function buyRelease(total) {
    if (!ctx || muted || buyS.rel) return;
    buyS.rel = true;
    var cnt = buyS.cnt, tot = num(total, buyS.total);
    if (cnt < 3 && !(tot >= 3)) return;                              // a single tap needs no cadence
    gate('buyRelease', 1, 1.6, 0.3, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, lg = clamp(Math.log(Math.max(1, tot)) / Math.LN10, 0, 6), len = 0.5 + 0.35 * lg;
      click(t, { f: 1500, q: 2, vol: 0.26, thock: 170 });             // the till's "tchk"
      noiseAt(t + 0.02, 0.12, { filter: 'bandpass', f1: 1100, f2: 2400, q: 1.4, vol: 0.07, attack: 0.02 });
      var t1 = onBeat(t + 0.09, '8th', 0.3), lead = buyS.kind === 'term' ? INST.marimba : buyS.kind === 'bus' ? INST.vibes : INST.harp;
      duck(0.7, len);
      INSTC.ep(STL, t1, chordNotes(tr, '0', 62), len, 0.07, RV);
      [0, 2, 4, 7].forEach(function (dg, i) { lead(STL, t1 + i * 0.05, R + 12 + degSemi(sc, dg), len * 0.6, 0.1, RV); });
      if (lg >= 2) INST.celesta(STL, t1 + 0.22, R + 36, 0.9, 0.05, RV);
      if (lg >= 4) INST.sub(STL, t1, R - 12, len, 0.05, null);
    });
  }

  // ---------- progression & satisfaction ----------
  function milestoneApi(level, o) {
    level = Math.max(1, num(level, 25));
    var kind = buyKind(o);
    gate('milestone', 2, 1.6, 0.35, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, k = Math.max(1, Math.floor(Math.min(level, 1e9) / 25)), sh = Math.floor((k - 1) / 3) % 7;
      if (sh >= 4) sh -= 7;                                            // +1 degree every 3 milestones, kept in a sane register
      var grand = level >= 250 && level % 250 === 0, big = level >= 100, t0 = onBeat(t, '8th', 0.3);
      var inst = kind === 'term' ? INST.marimba : kind === 'bus' ? INST.bell : INST.celesta, dg = [0, 2, 4, 7, 9, 11, 14];
      duck(grand ? 0.4 : 0.6, grand ? 1.6 : 1.0);
      for (var i = 0; i < dg.length; i++) inst(STL, t0 + i * 0.045, R + 12 + degSemi(sc, dg[i] + sh), 0.6, 0.065 + i * 0.008, RV);
      stingInst(tr)(STL, t0 + dg.length * 0.045, R + 24 + degSemi(sc, sh), 0.5, 0.15, RV);
      nz(STL, t0, 0.45, RV, { ft: 'highpass', f: 6000, v: 0.04, a: 0.3 });
      if (big) { INSTC.brass(STL, t0 + 0.32, chordNotes(tr, '0', 62), 0.7, 0.12 + (grand ? 0.04 : 0), RV); DRUM.timp(STL, t0 + 0.32, 0.4, 'X', R, RV); }
      if (grand) { INSTC.strings(STL, t0 + 0.32, chordNotes(tr, '0', 72), 1.3, 0.06, RV); INSTC.choir(STL, t0 + 0.32, chordNotes(tr, '0', 64), 1.2, 0.05, RV); DRUM.crash(STL, t0 + 0.32, 0.06, 'X', R, RV); }
      busy(t0 + 0.9);
    });
  }
  function comboApi(n) {
    n = Math.floor(clamp(num(n, 1), 1, 1e9));
    gate('combo', 1, 0.6, 0.07, function (t) {
      var m = Math.min(n, 30);
      if (m <= 3) for (var i = 0; i < m; i++) coin(t + i * rnd(0.04, 0.06), 0.24 - i * 0.03);
      else { grains(t, 0.18 + Math.min(0.3, m * 0.015), 20 + m * 3, 5200, 3, 0.16, sfxBus, { dk: 0.02 }); coin(t, 0.18); coin(t + 0.07, 0.14); } // a bag of coins
      chimeN(t + 0.02, kn((m - 1) % 8, 2), 0.4, 0.07 + Math.min(0.05, m * 0.004));
      if (n % 10 === 0) { registerBell(t + 0.08, 0.18); bellLast = t; INST.celesta(STL, t + 0.1, kn(0, 3), 0.8, 0.05, RV); }
    });
  }
  function cashTierApi(lg) {
    lg = clamp(num(lg, 3), 0, 5000);
    gate('cashTier', 2, 2.2, 0.8, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, dg = Math.floor(lg) % 7, t0 = onBeat(t, 'beat', 0.4);
      var n1 = R + 12 + degSemi(sc, dg + 4), n2 = R + 12 + degSemi(sc, dg);
      duck(0.55, 1.6);
      chimeN(t0, n1, 1.0, 0.2); chimeN(t0 + 0.42, n2, 1.4, 0.2);         // PA "ding-dong", a degree higher per order of magnitude
      INST.vibes(STL, t0, n1 - 12, 1.2, 0.05, RV);
      if (lg >= 6) INSTC.strings(STL, t0 + 0.42, chordNotes(tr, '0', 70), 1.4, 0.04, RV);
      if (lg >= 9) INSTC.choir(STL, t0 + 0.42, chordNotes(tr, '0', 64), 1.6, 0.06, RV);
      coin(t0 + 0.5, 0.12); coin(t0 + 0.6, 0.1);
    });
  }
  function snareRoll(at, len, v) {
    var s = noiseSrc(), hp = biq('highpass', 1700, 0.7), am = gainN(0.5), lfo = O('square', 26, at), lg = gainN(0.5), g = gainN(0);
    lfo.connect(lg); lg.connect(am.gain); s.connect(hp); hp.connect(am); am.connect(g); g.connect(stingBus); g.connect(fxRevIn);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + len); g.gain.linearRampToValueAtTime(0, at + len + 0.03);
    s.start(at, Math.random() * 2); lfo.start(at); s.stop(at + len + 0.05); lfo.stop(at + len + 0.05);
    cleanup(s, [s, hp, am, lfo, lg, g], false);
  }
  var recDone = {};
  function recordApi(kind) {
    var k = (kind == null ? 'record' : str(kind)).slice(0, 40);
    if (recDone[k]) { playName('notify'); return; }                  // once per session and kind, then a simple notify
    if (gate('record', 2, 2.2, 0.8, function (t) {
      var tr = curTrack(), R = tr.root, t0 = onBeat(t, 'beat', 0.4), t1 = t0 + 0.45, t2 = t1 + 0.22;
      duck(0.45, 2);
      snareRoll(t0, 0.45, 0.09);
      INST.horn(STL, t1, R + 7, 0.2, 0.16, RV);                       // rising fourth: dominant -> tonic
      INST.horn(STL, t2, R + 12, 0.9, 0.2, RV); INST.horn(STL, t2, R + 24, 0.9, 0.08, RV);
      INSTC.brass(STL, t2, chordNotes(tr, '0', 62), 0.9, 0.14, RV);
      DRUM.timp(STL, t2, 0.4, 'X', R, RV);
      nz(STL, t2, 1.3, RV, { ft: 'bandpass', f: 7000, q: 0.8, v: 0.05, a: 0.004 });   // filtered cymbal
      [0, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t2 + 0.1 + i * 0.06, R + 24 + degSemi(tr.scale, dg), 0.8, 0.05, RV); });
      busy(t2 + 0.9);
    })) recDone[k] = 1;
  }
  function achievementApi(r) {
    r = clamp(Math.round(num(r, 0)), 0, 3);
    gate('achievement', 2, 1.4 + r * 0.4, 0.4, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t, '8th', 0.3);
      duck(0.5 - r * 0.06, 1.0 + r * 0.3);
      chimeN(t0, kn(0, 2), 0.9, 0.2); chimeN(t0 + 0.14, kn(2, 2), 0.9, 0.18); chimeN(t0 + 0.28, kn(4, 2), 1.2, 0.2);
      if (r >= 1) INSTC.strings(STL, t0 + 0.28, chordNotes(tr, '0', 67), 1.2, 0.045 + 0.015 * r, RV);
      if (r >= 2) { INST.horn(STL, t0 + 0.28, R + 12 + degSemi(sc, 4), 0.3, 0.12, RV); INST.horn(STL, t0 + 0.6, R + 24, 0.9, 0.13, RV); }
      if (r >= 3) {
        INSTC.brass(STL, t0 + 0.6, chordNotes(tr, '0', 62), 1.0, 0.15, RV); DRUM.timp(STL, t0 + 0.6, 0.5, 'X', R, RV); DRUM.crash(STL, t0 + 0.6, 0.06, 'X', R, RV);
        [0, 2, 4, 7, 9].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.7 + i * 0.05, R + 24 + degSemi(sc, dg), 0.8, 0.05, RV); });
      }
      coin(t0 + 0.32, 0.1);
      busy(t0 + 0.8 + r * 0.2);
    });
  }
  function offlineApi(amount, secs) {
    var a = Math.max(0, num(amount, 0)), s = Math.max(0, num(secs, 0));
    gate('offline', 2, 4.5, 2, function (t) {
      var tr = curTrack(), d = 0.6 + 1.9 * clamp(Math.log(Math.max(60, s) / 60) / Math.log(480), 0, 1); // 1 min -> 0.6 s, 8 h+ -> 2.5 s
      var mag = clamp(Math.log(Math.max(1, a)) / Math.LN10, 0, 30), t1 = t + 0.9;
      heliShot(t, 3.0, function (u) { // one of ours comes home, far away under the music
        return { rpm: 1, n1: 0.85 - 0.2 * u, load: 0.5 - 0.2 * u, vol: 0.2 * Math.min(1, u / 0.4) * Math.min(1, (1 - u) / 0.3), lp: 600 + 1400 * u, pan: -0.5 + 0.5 * u, dop: 1.02 - 0.02 * u };
      }, 0.1);
      CUE.offline(tr);
      grains(t1, d, Math.round(12 + d * 16), 3300, 5, 0.1, sfxBus, { dk: 0.003, env: function (u) { return 0.5 + 0.5 * u; } }); // counter wheels
      grains(t1 + 0.1, d, Math.round(6 + mag * 2.5), 5200, 4, 0.1, sfxBus, { dk: 0.02 });                                    // coins
      registerBell(t1 + d + 0.05, 0.2); bellLast = t1 + d;
      coin(t1 + d + 0.1, 0.14);
    });
  }
  function dailyApi(kind) {
    var k = normId(kind || 'brief');
    gate('daily', 2, 2, 0.6, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale;
      duck(0.6, 1.4);
      if (/coffre|chest|box|cadeau/.test(k)) { // wooden chest: latch, lid, then the sparkle and the coins
        click(t, { f: 1700, q: 3, vol: 0.24, thock: 200 });
        voice(140, t + 0.08, 0.35, { type: 'sawtooth', to: 190, lp: 900, q: 6, vol: 0.025, attack: 0.05 });
        thump(t + 0.42, 95, 0.16);
        grains(t + 0.45, 0.5, 26, 5400, 4, 0.12, sfxBus, { dk: 0.018 });
        [0, 2, 4, 7, 9, 11].forEach(function (dg, i) { INST.celesta(STL, t + 0.45 + i * 0.05, R + 24 + degSemi(sc, dg), 0.8, 0.05, RV); });
        registerBell(t + 0.75, 0.13); bellLast = t;
      } else if (/serie|streak|joker|jour/.test(k)) {
        [0, 2, 4].forEach(function (dg, i) { INST.vibes(STL, t + i * 0.12, kn(dg, 2), 0.7, 0.08, RV); });
        chimeN(t + 0.36, kn(7, 2), 0.9, 0.12);
      } else { // the daily brief: paper unfolds, a little music-box tune
        paper(t, 6, 0.11);
        [4, 2, 4, 7, 9].forEach(function (dg, i) { INST.celesta(STL, t + 0.18 + i * 0.16, R + 24 + degSemi(sc, dg), 0.9, 0.06, RV); });
        INSTC.ep(STL, t + 0.18, chordNotes(tr, '0', 62), 1.0, 0.045, RV);
      }
    });
  }
  function hashStr(s) { s = str(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  var CREW_INST = ['harp', 'vibes', 'celesta', 'nylonLead', 'marimba', 'ep'];
  var CREW_RH = [[0, 0.14, 0.28, 0.5], [0, 0.2, 0.3, 0.45], [0, 0.1, 0.3, 0.55], [0, 0.17, 0.34, 0.51]];
  // every crew member has a personal 4-note signature (pentatonic, in the key of the music), stable from the id
  function crewMotif(id) {
    var h = hashStr(id), pent = [0, 1, 2, 4, 5, 7, 9], m = [];
    for (var i = 0; i < 3; i++) m.push(pent[(h >>> (i * 3)) % 7]);
    m.push((h >>> 12) & 1 ? 7 : 4);
    return { m: m, r: CREW_RH[(h >>> 16) % 4], inst: CREW_INST[(h >>> 20) % CREW_INST.length] };
  }
  function crewApi(id, o) {
    var lvl = o && typeof o === 'object' ? num(o.lvl, 0) : num(o, 0);
    gate('crew', 2, 1.8, 0.5, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, mo = crewMotif(id == null ? 'equipage' : id), f = INST[mo.inst] || INST.harp, up = lvl > 0 ? 12 : 0;
      var t0 = onBeat(t + 0.05, '8th', 0.35);
      duck(0.55, 1.4);
      click(t, { f: 1800, q: 2, vol: 0.16, thock: 210 });            // badge clipped on
      for (var i = 0; i < 4; i++) f(STL, t0 + mo.r[i], R + 12 + up + degSemi(sc, mo.m[i]), 0.5, 0.13, RV);
      INSTC.ep(STL, t0, chordNotes(tr, '0', 60), 1.0, 0.045, RV);
      if (lvl > 0) [0, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.6 + i * 0.05, R + 36 + degSemi(sc, dg), 0.7, 0.04, RV); });
    });
  }
  function decoApi(kind) {
    var k = normId(kind || '');
    gate('deco', 1, 1.2, 0.25, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale;
      thump(t, 120, 0.15); click(t, { f: 900, q: 2, vol: 0.12, thock: 0 });   // set down (wood on concrete)
      if (/plant|jardin|fleur|palm|sapin|arbre|tree|flower|lavande|olivier/.test(k)) grains(t + 0.04, 0.35, 22, 3200, 0.9, 0.05, sfxBus, { dk: 0.01 });
      else if (/fontaine|fountain|eau|water|bassin/.test(k)) { grains(t + 0.05, 0.9, 60, 1900, 2, 0.04, sfxBus, { dk: 0.006 }); for (var i = 0; i < 4; i++) { var f = rnd(1200, 2400); voice(f, t + 0.1 + i * rnd(0.12, 0.2), 0.06, { type: 'sine', to: f * 1.5, glide: 0.04, vol: 0.03, attack: 0.002 }); } }
      else if (/guirlande|light|lumi|lamp|led|lanterne/.test(k)) [7, 9, 11, 14].forEach(function (dg, i) { INST.glass(STL, t + 0.1 + i * 0.08, kn(dg, 2), 0.5, 0.04, RV); });
      else paper(t + 0.02, 3, 0.06);
      INST.vibes(STL, t + 0.12, R + 24 + degSemi(sc, 4), 0.6, 0.07, RV); INST.vibes(STL, t + 0.24, R + 24 + degSemi(sc, 7), 0.9, 0.07, RV);
    });
  }
  function alertApi(level) {
    alertLvl = clamp(Math.round(num(level, 0)), 0, 3);
    alertUntil = alertLvl ? Date.now() + 180000 : 0;                // safety net: 3 min without a refresh -> off
  }
  // alert when the music is not playing: a tick-tock / heartbeat on the SFX bus
  var alertT = 0, alertK = 0;
  function alertTick(t, dt) {
    var l = alertLevel();
    if (!l || muted) return;
    if (musicOn && main && !main.leaving && sm.U > 0.3) return;      // the music grid already carries the alert layer
    if ((alertT -= dt) > 0) return;
    alertT = l === 1 ? 1.0 : l === 2 ? 0.85 : 0.6;
    alertK++;
    if (l === 1) noiseAt(t + 0.02, 0.012, { filter: 'bandpass', f1: alertK % 2 ? 2600 : 2000, q: 4, vol: 0.06, attack: 0.0006 });
    else { heartbeat(t + 0.02, l === 3 ? 0.16 : 0.11); if (l === 3) voice(midi(kn(0, 1)), t + 0.02, 0.12, { type: 'triangle', vol: 0.04, attack: 0.005 }); }
  }
  var cdLast = { s: null, t: -9 };
  function countdownApi(sec) {
    var s = Math.ceil(num(sec, -1));
    if (s > 5 || s < 0 || !ctx || muted) return;
    if (cdLast.s === s && now() - cdLast.t < 1.5) return;
    if (gate('countdown' + s, 2, 0.8, 0.5, function (t) {
      var t0 = onBeat(t, 'beat', 0.3);
      if (s === 0) { chimeN(t0, kn(0, 2), 1.0, 0.13); INST.vibes(STL, t0, kn(4, 1), 1.0, 0.06, RV); return; }
      noiseAt(t0, 0.012, { filter: 'bandpass', f1: 2600, q: 3, vol: 0.1, attack: 0.0006 });
      voice(midi(kn(5 - s, 2)), t0, 0.18, { type: 'sine', vol: 0.09 + 0.015 * (5 - s), attack: 0.002 });
    })) { cdLast.s = s; cdLast.t = now(); }
  }
  function setProgress(o) {
    if (!o || typeof o !== 'object') return;
    prog.set = true;
    var th = null;
    if (o.base != null) {
      if (typeof o.base === 'number' && isFinite(o.base)) th = THEMES[Math.abs(Math.floor(o.base)) % THEMES.length];
      else if (THEMES.indexOf(str(o.base)) >= 0) th = str(o.base);
    }
    if (o.prestige != null) { var pr = num(o.prestige, -1); if (pr >= 0) { prog.prestige = Math.floor(Math.min(pr, 1e6)); prog.known = true; } }
    if (o.era != null) {
      var e = num(o.era, 0);
      if (e >= 1) {
        e = clamp(Math.round(e), 1, 4); var tk = th || scene.theme; prog.eraBy[tk] = e; prog.known = true;
        if (main && main.name === tk && main.tr.era !== e) { main.tr.era = e; main.actCap = ERA_CAP[e] * (TOD_CAP[main.tr.tod] || 1); }
      }
    }
    if (o.hour !== undefined) prog.hour = o.hour === null ? null : num(o.hour, null);
    if (th) prog.base = th;
  }
  function priorityApi(name, p) {
    if (name == null) { var c = {}; for (var k in PRIO) c[k] = PRIO[k]; return c; }
    var n = str(name);
    if (p === undefined) return prioOf(n);
    var v = num(p, null);
    if (v != null) PRIO[n] = clamp(Math.round(v), 0, 3);
    return prioOf(n);
  }
  function duckForApi(ms) {
    var s = num(ms, 0);
    if (!ctx || !duckGain) return;
    if (s <= 0) { duckEnd = -1; duckAmt = 1; ramp(duckGain.gain, 1, 0.4); return; }
    s = s > 60 ? s / 1000 : s;                                       // milliseconds (values <= 60 are read as seconds)
    duck(0.12, clamp(s, 0.05, 120));
  }
  // ---------- volume (B11), persisted apart from the game save ----------
  // v7.1 (A2): three separate faders Music / Ambience / Effects + the music on/off switch, all remembered.
  // Music default = 35 % for players who never touched it; an existing setting is respected.
  var VOL_KEY = 'heliTycoon_audioVol', MUSIC_DEF = 0.35, mixTouched = false;
  (function () {
    var vs = null;
    try { vs = JSON.parse((window.localStorage && window.localStorage.getItem(VOL_KEY)) || 'null'); } catch (e) { vs = null; }
    if (vs && typeof vs === 'object') {
      ['master', 'music', 'sfx', 'amb'].forEach(function (k) { var x = +vs[k]; if (isFinite(x)) vol[k] = clamp(x, 0, 1); });
      if (typeof vs.on === 'boolean') musicOn = vs.on;
      mixTouched = vs.v71 === 1 || (isFinite(+vs.music) && +vs.music !== 1);   // v6 never exposed a music fader: 1 = untouched
    }
    if (!mixTouched) vol.music = MUSIC_DEF;
  })();
  function saveVol() {
    try { if (window.localStorage) window.localStorage.setItem(VOL_KEY, JSON.stringify({ master: vol.master, music: vol.music, sfx: vol.sfx, amb: vol.amb, on: musicOn, v71: mixTouched ? 1 : 0 })); } catch (e) { /* ignore */ }
  }
  function getVolume() { return { master: vol.master, music: vol.music, sfx: vol.sfx, amb: vol.amb }; }
  function applyVol() {
    if (!ctx || !master) return;
    ramp(master.gain, muted ? 0 : vol.master, 0.1);
    ramp(musicBus.gain, musicOn ? MUSIC_GAIN * vol.music : 0, 0.2);
    ramp(sfxMain.gain, SFX_GAIN * vol.sfx, 0.1); ramp(stingMain.gain, STING_GAIN * vol.sfx, 0.1);
    applyMenu();
  }
  // 0..1, or a percentage (1 < x <= 100) as a slider gives it
  function level(x) { x = num(x, null); if (x == null) return null; if (x > 1 && x <= 100) x /= 100; return clamp(x, 0, 1); }
  function setVolume(v) {
    if (v != null && typeof v === 'object') ['master', 'music', 'sfx', 'amb'].forEach(function (k) {
      var x = null; try { x = v[k] == null ? null : level(v[k]); } catch (e) { x = null; }
      if (x != null) { vol[k] = x; if (k === 'music') mixTouched = true; }
    });
    else { var x = num(v, null); if (x == null) return getVolume(); vol.master = clamp(x, 0, 1); }
    saveVol();
    applyVol();
    return getVolume();
  }
  function getMix() { return { music: vol.music, amb: vol.amb, sfx: vol.sfx, on: musicOn, master: vol.master }; }
  function setMix(m) {
    if (m == null || typeof m !== 'object') return getMix();
    var o = {}, on;
    try {
      ['music', 'sfx', 'amb', 'master'].forEach(function (k) { if (m[k] != null) o[k] = m[k]; });
      if (m.ambience != null && o.amb == null) o.amb = m.ambience; if (m.ambiance != null && o.amb == null) o.amb = m.ambiance;
      if (m.effets != null && o.sfx == null) o.sfx = m.effets; if (m.effects != null && o.sfx == null) o.sfx = m.effects;
      if (m.musique != null && o.music == null) o.music = m.musique;
      on = m.on != null ? m.on : m.musicOn;
    } catch (e) { return getMix(); }
    setVolume(o);
    if (typeof on === 'boolean') setMusicOn(on);
    return getMix();
  }
  function setMusicOn(b) {
    var was = musicOn;
    musicOn = !!b;
    saveVol();
    if (!ctx) return musicOn;
    if (musicOn && selfSusp && !muted) wake();
    ramp(musicBus.gain, musicOn ? MUSIC_GAIN * vol.music : 0, 0.3);
    if (!musicOn && was) stopAllMusic();
    return musicOn;
  }
  // menus / map / boost end are sounded automatically from setScene until the UI plays them itself (B10)
  var uiMenu = false, uiBoostOff = false, autoSnd = false, boostSince = -1;
  function autoPlay(name) { autoSnd = true; try { playName(name); } finally { autoSnd = false; } }
  // ---------- B8: idle / mute suspension ----------
  function idleCheck(t) {
    if (testMode || !ctx || ctx.state !== 'running' || selfSusp) return;
    var quiet = (!musicOn || muted) && (!ambOn || muted) && !rotorH && !winchH && !vibH && !evLoops.length && !players.length && !alertLevel() && t - lastSoundAt > 4 && !pending;
    if (!quiet && !muted) return;
    if (muted && t - lastSoundAt < 0.5) return;
    selfSusp = true; stopEngine();
    try { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
  }

  // =====================================================================================================
  // SCENE (smoothing) + ENGINE TICK
  // =====================================================================================================
  var prevBoost = false;
  function sceneTick(dt) {
    var tI = scene.intensity, k = tI > sm.I ? 1 - Math.exp(-dt / 1.2) : 1 - Math.exp(-dt / 5);
    sm.I += (tI - sm.I) * k;
    sm.B += ((scene.boost ? 1 : 0) - sm.B) * (1 - Math.exp(-dt / 0.15));
    var wall = Date.now();
    if (alertLvl && wall > alertUntil) alertLvl = 0;
    if (mood && wall > moodUntil) { mood = null; moodId = null; }
    var al = alertLevel();
    sm.U += ((al ? 1 : 0) - sm.U) * (1 - Math.exp(-dt / (al ? 0.25 : 0.8)));
    if (sm.U < 0.004 && !al) sm.U = 0;
    sm.M += ((mood ? 1 : 0) - sm.M) * (1 - Math.exp(-dt / 1.5));
    if (sm.M < 0.004 && !mood) sm.M = 0;
    sm.S += ((mood === 'storm' ? 1 : 0) - sm.S) * (1 - Math.exp(-dt / 2));
    if (sm.S < 0.002 && mood !== 'storm') sm.S = 0;
    sm.N += (scene.night - sm.N) * (1 - Math.exp(-dt / 3));
    sm.F += ((scene.weather === 'fog' ? 1 : 0) - sm.F) * (1 - Math.exp(-dt / 2));
    if (sm.N < 0.002 && !scene.night) sm.N = 0;
    if (sm.F < 0.002 && scene.weather !== 'fog') sm.F = 0;
    sm.H += ((hang.on ? 1 : 0) - sm.H) * (1 - Math.exp(-dt / 1.2));
    if (sm.H < 0.002 && !hang.on) sm.H = 0;
    mixTick();
    if (winchH && t0Winch() > 30) winchSet(false); // safety net: the UI forgot to release the winch
    if (vibH && Date.now() - vibCall > 60000) vibApi(null); // safety net: the balancing view closed without vib(null)
    if (scene.boost && !prevBoost && main) main.crash = true; // boost kicks in: cymbal on the next downbeat
    prevBoost = scene.boost;
  }
  function applyMenu() {
    if (!ctx) return;
    var t = now(), m = scene.menu;
    var lpT = musicLPTarget();
    musicLP.frequency.setTargetAtTime(m === 'sheet' ? Math.min(950, lpT) : lpT, t, m === 'sheet' ? 0.12 : 0.25);
    musicMenu.gain.setTargetAtTime((m === 'sheet' ? 0.55 : 1) * (1 - 0.1 * sm.N), t, 0.15);
    if (ambFog) ambFog.frequency.setTargetAtTime(logLerp(LPMAX, FOG_AMB_LP, sm.F), t, 0.4);
    ambMenu.gain.setTargetAtTime((m === 'sheet' ? 0.7 : m === 'map' ? 0.4 : 1) * vol.amb, t, 0.3);
  }
  // B3 watchdog: iOS can report 'running' after a long background while currentTime is frozen (no sound at all)
  var wdT = -1, wdWall = 0, lastRebuild = 0;
  function musicCleanup(t) {
    for (var i = players.length - 1; i >= 0; i--) { var p = players[i]; if (t > p.stopAt + 4) { killPlayer(p); players.splice(i, 1); } }
  }
  function tick() {
    try {
      if (!ctx) return;
      if (!testMode && (document.hidden || ctx.state !== 'running')) return;
      var t = now(), dt = clamp(t - (lastTick || t), 0, 0.25);
      if (!testMode) {
        var w = Date.now();
        if (t !== wdT) { wdT = t; wdWall = w; }
        else if (w - wdWall > 1500 && w - lastRebuild > 10000) { lastRebuild = w; rebuild(); return; }
      }
      lastTick = t;
      if (pending) flushPending();
      sceneTick(dt);
      if (musicOn && !muted) musicTick(t); else musicCleanup(t);
      alertTick(t, dt);
      if (evLoops.length) evTick(t, dt);
      if (!buyS.rel && buyS.cnt >= 6 && t - buyS.last > 0.5) buyRelease();   // the UI did not call buyRelease()
      ambAcc += dt;
      if (ambAcc >= 0.5) { if (ambOn) ambTick(ambAcc); ambAcc = 0; idleCheck(t); }
    } catch (e) { errCount++; if (errLog.length < 20) errLog.push('tick: ' + String(e && e.stack || e).slice(0, 300)); }
  }
  function resetState() {
    players = []; main = null; restart = null; silence = null; amb = null; TA = null; WXL = null; NL = null; SL = null; HL = null; rotorH = null; winchH = null; vibH = null; mixH = -1;
    if (vibOffT) { clearTimeout(vibOffT); vibOffT = null; }
    if (rotorOffTimer) { clearTimeout(rotorOffTimer); rotorOffTimer = null; }
    evLoops = []; vEnds = []; hEnds = []; mVoices = 0; sVoices = 0; lastTick = 0; mixN = -1; mixF = -1; mixS = -1; duckEnd = -1; duckAmt = 1;
    lastPlay = {}; apiLast = {}; cueLast = {}; busyUntil = 0; sarWinLast = -9; sarAlertLast = -9; payLast = -9; cashLast = -9; bellLast = -9;
    buyS.last = -9; buyS.snd = -9; buyS.rel = true; wdT = -1; lastSoundAt = -9; cdLast = { s: null, t: -9 }; lastView = null;
    lastContract = null; lastMAlert = null; lastMWin = null;
  }
  // close a dead context and rebuild the whole graph (keeps the game state: theme, scene, events, volumes)
  function rebuild() {
    var old = ctx;
    stopEngine();
    try { if (old) { old.onstatechange = null; if (old.close) { var p = old.close(); if (p && p.catch) p.catch(function () {}); } } } catch (e) { /* ignore */ }
    resetState();
    ctx = null; selfSusp = false;
    if (!build()) return;
    resumeCtx(); applyVol(); applyMenu(); startEngine(); ambStart(); applyRotor();
    if (winchWant) winchSet(true);
    if (vibWant) vibApply();
    for (var k in evActive) if (evActive[k].F.loop) evLoopStart(k, evActive[k].F);
  }
  function startEngine() { if (!engineTimer && !testMode) engineTimer = setInterval(tick, 25); }
  function stopEngine() { if (engineTimer) { clearInterval(engineTimer); engineTimer = null; } }

  // ---------- lifecycle ----------
  function onVisibility() {
    try {
      if (!ctx || testMode) return;
      wdT = -1;
      if (document.hidden) {
        stopEngine();
        if (ctx.state === 'running' && ctx.suspend) { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); }
      } else if (!muted) {
        selfSusp = false;
        resumeCtx();
        startEngine();
      }
    } catch (e) { /* ignore */ }
  }
  // B1: iOS only unlocks Web Audio inside touchend / click (not touchstart / pointerdown): resume + a silent buffer
  // there, on every gesture while the context is not running (also after a call, lock or tab switch).
  function unlock() {
    if (!ctx || testMode || muted || document.hidden) return;
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      resumeCtx();
      try { var b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.onended = function () { try { b.disconnect(); } catch (e) { /* ignore */ } }; b.start(0); try { b.stop(ctx.currentTime + 0.05); } catch (e) { /* ignore */ } } catch (e) { /* ignore */ }
    }
    startEngine();
  }
  function onGesture() {
    try { if (ctx && !muted && selfSusp) wake(); unlock(); } catch (e) { /* ignore */ }
  }
  // B3: phone call / Siri / alarm: try to come back by ourselves as soon as the interruption ends
  function onState() {
    try {
      if (!ctx || testMode) return;
      var s = ctx.state;
      if (s === 'running') { flushPending(); return; }
      if ((s === 'interrupted' || s === 'suspended') && !document.hidden && !muted && !selfSusp) {
        [300, 1200, 3000].forEach(function (ms) {
          setTimeout(function () { try { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !document.hidden && !muted && !selfSusp) resumeCtx(); } catch (e) { /* ignore */ } }, ms);
        });
      }
    } catch (e) { /* ignore */ }
  }
  try {
    if (typeof document !== 'undefined' && document.addEventListener) {
      ['touchend', 'pointerup', 'click', 'keydown', 'pointerdown'].forEach(function (ev) { document.addEventListener(ev, onGesture, { capture: true, passive: true }); });
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pageshow', function () { onVisibility(); });
  } catch (e) { /* ignore */ }
  function makeCurve(k) {
    var n = 1024, c = new Float32Array(n), norm = Math.tanh(k);
    for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / norm; }
    return c;
  }
  // final safety ceiling: transparent below `knee`, soft-saturates to a hard maximum of `top` (0.7 = -3.1 dBFS)
  function ceilCurve(knee, top) {
    var n = 4096, c = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = i / (n - 1) * 2 - 1, a = Math.abs(x);
      c[i] = (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee))) * (x < 0 ? -1 : 1);
    }
    return c;
  }
  // stereo reverb impulse response, generated once and cached (exponential decay, darker tail, early reflections)
  function getIR(sec) {
    var key = sec + '@' + ctx.sampleRate;
    if (IRS[key]) return IRS[key];
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr), pre = Math.floor(sr * 0.012);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c), lp = 0;
      for (var i = pre; i < n; i++) {
        var x = (i - pre) / sr, env = Math.exp(-x * 6.9 / sec), k = 0.55 + 0.4 * (x / sec);
        lp += (1 - k) * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * env * 0.55;
      }
      for (var r = 0; r < 6; r++) { var at = pre + Math.floor(sr * rnd(0.005, 0.06)); if (at < n) d[at] += rnd(-0.5, 0.5) * (1 - r / 7); }
    }
    IRS[key] = b;
    return b;
  }

  function build(useCtx) {
    if (useCtx) { ctx = useCtx; testMode = true; } else {
      var ACx = window.AudioContext || window.webkitAudioContext;
      if (!ACx) return false;
      try { ctx = new ACx({ latencyHint: 'interactive' }); } catch (e) { ctx = new ACx(); }
    }
    // master: phone-speaker voicing (no useless sub, a little low-mid body and presence) -> glue comp -> limiter
    var hp = biq('highpass', 60, 0.6), body = biq('peaking', 220, 0.9), pres = biq('peaking', 2600, 0.8), air = biq('highshelf', 9000, 0.7);
    body.gain.value = 1.5; pres.gain.value = 1.5; air.gain.value = -1.5;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.25;
    var trim = gainN(0.6);
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.12;
    master = ctx.createGain(); master.gain.value = muted ? 0 : vol.master;
    hp.connect(body); body.connect(pres); pres.connect(air); air.connect(comp); comp.connect(trim); trim.connect(limiter); var ceil = ctx.createWaveShaper(); ceil.curve = ceilCurve(0.55, 0.7); ceil.oversample = '2x';
    limiter.connect(master); master.connect(ceil); ceil.connect(ctx.destination);
    mixIn = hp;
    sfxBus = sfxMain = gainN(SFX_GAIN * vol.sfx); sfxBus.connect(mixIn);
    stingBus = stingMain = gainN(STING_GAIN * vol.sfx); stingBus.connect(mixIn);
    ambMenu = gainN(vol.amb); ambMenu.connect(mixIn);
    evBus = gainN(0.55); evBus.connect(ambMenu);
    ambBus = gainN(0);
    NYQ = ctx.sampleRate * 0.45; LPMAX = Math.min(18000, NYQ);
    ambFog = biq('lowpass', LPMAX, 0.6); ambBus.connect(ambFog); ambFog.connect(ambMenu);
    duckGain = gainN(1); duckGain.connect(mixIn);
    musicBus = gainN(musicOn ? MUSIC_GAIN * vol.music : 0); musicBus.connect(duckGain);
    musicMenu = gainN(1); musicMenu.connect(musicBus);
    NYQ = ctx.sampleRate * 0.45;
    musicLP = biq('lowpass', LPMAX = Math.min(18000, ctx.sampleRate * 0.45), 0.7); musicLP.connect(musicMenu);
    // music voicing for phone speakers: less sub/low-bass energy (inaudible there, eats headroom), more presence
    var mLow = biq('lowshelf', 170, 0.7), mPres = biq('peaking', 2800, 0.8), mAir = biq('highshelf', 6000, 0.7);
    mLow.gain.value = -6; mPres.gain.value = 3; mAir.gain.value = 2;
    musicSum = gainN(1); musicSum.connect(mLow); mLow.connect(mPres); mPres.connect(mAir); mAir.connect(musicLP);
    // shared noise buffer (3 s; random offsets + rates hide the loop)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    softCurve = makeCurve(2.2); radioCurve = makeCurve(3.5);
    // reverbs share one cached IR: one in the music chain (so the menu filter affects it), one for SFX/ambience
    var ir = getIR(2.6);
    musRev = ctx.createConvolver(); musRev.buffer = ir; musRev.connect(musicSum);
    fxRev = ctx.createConvolver(); fxRev.buffer = ir; fxRevIn = gainN(0.5); fxRevIn.connect(fxRev); fxRev.connect(mixIn);
    STL = { g: stingBus, w: fxRevIn, d: null };
    buildPulse();
    if (!testMode) { try { ctx.onstatechange = onState; } catch (e) { /* ignore */ } }
    return true;
  }

  var MENU_SND = { menu_open: 1, menu_close: 1, map_open: 1, map_close: 1 };
  function playName(name) {
    name = str(name);
    if (!autoSnd) { if (MENU_SND[name]) uiMenu = true; else if (name === 'boost_off') uiBoostOff = true; }
    if (!ctx || muted) return;
    if (CUE.hasOwnProperty(name) && !SFX.hasOwnProperty(name)) { doCue(name); return; }
    if (!SFX.hasOwnProperty(name)) return;
    if (name === 'buy') { buyApi(1); return; }                       // B4: rate-capped arpeggio
    if (!ready()) { pend(function () { playName(name); }); return; }  // B1: the first sound of an iOS unlock is kept
    var t = now();
    if (name === 'levelup' && lastPlay.levelup != null && t - lastPlay.levelup < MIN_GAP.levelup) { buyApi(1); return; } // B5
    if (lastPlay[name] != null && t - lastPlay[name] < (MIN_GAP[name] == null ? 0.06 : MIN_GAP[name])) return;
    if (!takeVoice(VOICE_LEN[name] || 0.4, prioOf(name))) return;    // B6: per-priority voice reserve
    lastPlay[name] = t;
    SFX[name]();
  }
  var cueLast = {};
  function doCue(name, opts) {
    name = str(name);
    if (!ctx || muted || !CUE.hasOwnProperty(name)) return;
    if (!ready()) { if (name !== 'balance_ok') pend(function () { doCue(name, opts); }); return; }
    var t = now();
    if (cueLast[name] != null && t - cueLast[name] < 0.4) return;
    if (!takeVoice(name === 'prestige' || name === 'unlock' ? 3 : 1.5, name === 'prestige' ? 3 : 2)) return;
    cueLast[name] = t;
    if (opts != null && typeof opts !== 'object') opts = null;
    var th = opts && opts.theme && (THEMES.indexOf(str(opts.theme)) >= 0 || opts.theme === 'map') ? str(opts.theme) : null;
    if (th && th !== 'map') { scene.theme = th; if (amb) ambTheme(th); }
    CUE[name](th ? (main && main.name === th ? main.tr : makeView(th, false)) : curTrack(), opts);
  }
  function setScene(o) {
    if (!o || typeof o !== 'object') return;
    if (o.theme != null) {
      var th = str(o.theme);
      if (THEMES.indexOf(th) >= 0 && th !== scene.theme) { scene.theme = th; if (amb) ambTheme(th); }
    }
    if (o.intensity != null && isFinite(+o.intensity)) scene.intensity = clamp(+o.intensity, 0, 1);
    if (o.boost != null) {
      var nb = !!o.boost;
      if (nb && !scene.boost) boostSince = ctx ? now() : 0;
      // B10: end of a boost sounds by itself (until the UI plays 'boost_off' itself); not after a rescue
      if (!nb && scene.boost && !uiBoostOff && ctx && !scene.urgent && now() - boostSince > 2) autoPlay('boost_off');
      scene.boost = nb;
    }
    if (o.urgent != null) scene.urgent = !!o.urgent;
    if (o.night != null) { var nk = o.night === true ? 1 : +o.night; if (isFinite(nk)) scene.night = clamp(nk, 0, 1); }
    if (o.mx != null) scene.mx = !!o.mx;
    if (o.weather !== undefined) { var wk = wxKind(o.weather); if (wk !== scene.weather) { scene.weather = wk; wxApply(); } }
    if (o.menu != null) {
      var m = str(o.menu);
      m = m === 'sheet' || m === 'map' ? m : 'none';
      if (m !== scene.menu) {
        // B10: sheet / map open and close sound by themselves until the UI plays the menu sounds itself
        if (!uiMenu && ctx) autoPlay(m === 'map' ? 'map_open' : scene.menu === 'map' ? 'map_close' : m === 'sheet' ? 'menu_open' : 'menu_close');
        scene.menu = m; applyMenu();
      }
    }
  }

  // =====================================================================================================
  // V7: SEASONS (music colour + ambience), STORY, PHOTO, HANGAR, RARE AIRCRAFT, STORY MISSIONS, REGULARS,
  //     RETURN GIFT, BASE CAT, MORNING COFFEE, WEEKLY CHALLENGE, TUTORIAL, LIVERY WORKSHOP
  //     (all public calls are safe no-ops before init / muted / with odd arguments; see v7/audio-v7.md)
  // =====================================================================================================
  // ---------- seasons ----------
  var SEASONS = ['winter', 'spring', 'summer', 'autumn'];
  var SEAS_INV = { winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' };
  var seas = { mode: 'auto', id: null, fest: null, by: {}, last: null, calls: 0 };
  function seasId(v) {
    var s = normId(v);
    if (!s) return null;
    if (/hiver|winter|hivern|neige|snow/.test(s)) return 'winter';
    if (/printemps|spring|printan/.test(s)) return 'spring';
    if (/(^|[^a-z])ete([^a-z]|$)|summer|estiv/.test(s)) return 'summer';
    if (/automn|autumn|fall/.test(s)) return 'autumn';
    return null;
  }
  function festId(v) {
    var s = normId(v);
    if (!s) return null;
    if (/noel|christmas|xmas|avent|advent/.test(s)) return 'noel';
    if (/nouvel|new.?year|nye|reveillon|sylvestre|bonne.?annee/.test(s)) return 'newyear';
    return null;
  }
  function seasonAuto(theme) {
    var d = new Date(), m = d.getMonth(), day = d.getDate();
    var s = SEASONS[m === 11 || m < 2 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3];
    if (theme === 'south') s = SEAS_INV[s];                         // Patagonia: southern hemisphere
    var f = m === 11 && day <= 26 ? 'noel' : (m === 11 && day >= 27) || (m === 0 && day <= 2) ? 'newyear' : null;
    return { id: s, fest: f };
  }
  // current colour for a base: explicit per-base value > explicit global value > real date (auto)
  function seasCur(theme) {
    theme = theme || scene.theme;
    if (seas.mode === 'off') return null;
    var b = seas.by[theme];
    if (b) return b;
    if (seas.mode === 'set' && (seas.id || seas.fest)) return { id: seas.id || seasonAuto(theme).id, fest: seas.fest };
    return seasonAuto(theme);
  }
  // parse one value: 'hiver' | 'noel' | 'printemps noel' | {season, fete} | true (auto) | false/'off' (none)
  function seasParse(v) {
    if (v === undefined || v === null || v === true) return 'auto';
    if (v === false || v === 0) return 'off';
    if (typeof v === 'object') {
      var sv0 = v.season != null ? v.season : v.saison != null ? v.saison : v.id != null ? v.id : v.name;
      var fv = v.fete != null ? v.fete : v.fest != null ? v.fest : v.holiday != null ? v.holiday : v.festival;
      var a = seasId(sv0), f = festId(fv) || festId(sv0);
      if (!a && !f) { var s0 = normId(sv0); return /^(off|none|aucune?|non|no)$/.test(s0) ? 'off' : 'auto'; }
      return { id: a, fest: f };
    }
    var s = normId(v);
    if (!s || s === 'auto') return 'auto';
    if (/^(off|none|aucune?|non|no|false)$/.test(s)) return 'off';
    var id = seasId(s), fe = festId(s);
    if (!id && !fe) return 'auto';
    return { id: id, fest: fe };
  }
  function seasonApi(v, o) {
    seas.calls++;
    var prev = seasCur(), base = null;
    if (o != null && typeof o === 'object') base = o.base != null ? o.base : o.theme;
    else if (typeof o === 'string' && THEMES.indexOf(o) >= 0) base = o;
    if (typeof base === 'number' && isFinite(base)) base = THEMES[Math.abs(Math.floor(base)) % THEMES.length];
    base = THEMES.indexOf(str(base)) >= 0 ? str(base) : null;
    // map form: season({sea:'hiver', south:'ete', ...}) (one value per base)
    if (v && typeof v === 'object' && !base) {
      var any = false;
      for (var i = 0; i < THEMES.length; i++) {
        var th = THEMES[i];
        if (Object.prototype.hasOwnProperty.call(v, th)) { any = true; var pv = seasParse(v[th]); if (typeof pv === 'object') seas.by[th] = { id: pv.id || seasonAuto(th).id, fest: pv.fest }; else delete seas.by[th]; }
      }
      if (any) return seasonChanged(prev, o);
    }
    var p = seasParse(v);
    if (base) {
      if (typeof p === 'object') seas.by[base] = { id: p.id || seasonAuto(base).id, fest: p.fest };
      else delete seas.by[base];
    } else if (p === 'auto' || p === 'off') { seas.mode = p; seas.id = null; seas.fest = null; if (p === 'off') seas.by = {}; }
    else { seas.mode = 'set'; seas.id = p.id; seas.fest = p.fest; }
    return seasonChanged(prev, o);
  }
  function seasKey(c) { return c ? c.id + (c.fest ? '+' + c.fest : '') : 'none'; }
  function seasonChanged(prev, o) {
    var c = seasCur(), force = o && typeof o === 'object' && o.cue === true;
    if (force || (seas.calls > 1 && seasKey(prev) !== seasKey(c) && c && seasKey(prev) !== 'none')) seasonCue(c);
    return seasKey(c);
  }
  // short "the season turns" phrase (only when the colour changes during a session, or with {cue:true})
  function seasonCue(c) {
    if (!c) return;
    gate('season', 1, 2, 1.5, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t, '8th', 0.3);
      duck(0.7, 1.6);
      if (c.fest === 'noel') { [7, 4, 2, 0].forEach(function (dg, i) { INST.celesta(STL, t0 + i * 0.16, R + 24 + degSemi(sc, dg), 0.9, 0.06, RV); }); jingle(STL, t0 + 0.05, 0.05); INST.bell(STL, t0 + 0.7, R + 24, 1.4, 0.05, RV); return; }
      if (c.fest === 'newyear') { [0, 4, 7, 11, 14].forEach(function (dg, i) { INST.glass(STL, t0 + i * 0.07, R + 24 + degSemi(sc, dg), 0.6, 0.04, RV); }); INSTC.ep(STL, t0 + 0.35, chordNotes(tr, '0', 64), 1.2, 0.045, RV); return; }
      if (c.id === 'winter') { jingle(STL, t0, 0.05); INST.glass(STL, t0 + 0.2, R + 24 + degSemi(sc, 4), 1, 0.05, RV); INST.glass(STL, t0 + 0.45, R + 24, 1.2, 0.05, RV); }
      else if (c.id === 'spring') { birdTrill(t0, sfxBus, 0.03); [0, 2, 4].forEach(function (dg, i) { INST.harp(STL, t0 + 0.3 + i * 0.12, R + 12 + degSemi(sc, dg), 0.8, 0.09, RV); }); }
      else if (c.id === 'summer') { [4, 7, 9].forEach(function (dg, i) { INST.marimba(STL, t0 + i * 0.11, R + 24 + degSemi(sc, dg), 0.4, 0.09, RV); }); INSTC.ep(STL, t0 + 0.33, chordNotes(tr, '0', 64), 1, 0.04, RV); }
      else { [9, 7, 4, 2].forEach(function (dg, i) { INST.harp(STL, t0 + i * 0.14, R + 12 + degSemi(sc, dg), 0.9, 0.08, RV); }); leaves(t0 + 0.1, sfxBus, 0.03); }
    });
  }
  // sleigh-bell "clochettes": a tiny inharmonic metal cluster + a whisper of noise (shaken twice)
  function jingle(L, at, v) {
    var f = rnd(3900, 4600);
    partials(L, at, f, [1, 1.41, 1.93], [1, 0.6, 0.3], 0.35, v, null);
    partials(L, at + 0.045, f * 1.06, [1, 1.38, 1.9], [0.8, 0.5, 0.25], 0.28, v * 0.7, null);
    nz(L, at, 0.09, null, { ft: 'highpass', f: 7000, v: v * 0.5, a: 0.004 });
  }
  // seasonal colour inside the music (sparse, on the melody layer, inside the 24-voice budget)
  var SEAS_LEAD = {
    sea: { winter: 'celesta', spring: 'flute', summer: 'vibes', autumn: 'ep' },
    mount: { winter: 'celesta', spring: 'flute', summer: 'horn', autumn: 'cello' },
    city: { winter: 'glass', spring: 'flute', summer: 'ep', autumn: 'cello' },
    north: { winter: 'glass', spring: 'flute', summer: 'harp', autumn: 'cello' },
    south: { winter: 'glass', spring: 'harp', summer: 'nylonLead', autumn: 'cello' },
    peak: { winter: 'glass', spring: 'harp', summer: 'nylonLead', autumn: 'cello' }
  };
  var FEST_LEAD = { noel: 'celesta', newyear: 'vibes' };
  var LEAD_REG = { cello: 57, horn: 62, flute: 74, celesta: 79, glass: 74, harp: 69, ep: 66, vibes: 72, nylonLead: 67 };
  function seasonLead(p, pt) {
    var c = seasCur(p.name), tb = SEAS_LEAD[p.name];
    if (!c || !tb) return null;
    var name = (c.fest && FEST_LEAD[c.fest]) || tb[c.id];
    if (!name || !INST[name] || name === pt.i) return null;
    var mid = p.tr.root + 12 * (pt.o || 0) + 5, sh = Math.round(((LEAD_REG[name] || 70) - mid) / 12);
    return { f: INST[name], o: clamp(sh, -2, 2), k: name === 'cello' || name === 'horn' ? 0.8 : 0.95 };
  }
  function seasonStep(p, at, st, bar, ch) {
    var c = seasCur(p.name);
    if (!c || !room(4)) return;
    var tr = p.tr, L = p.lv.mel, spb = tr.spb, sb = tr.spbeat, base = tr.root, beat = st % sb === 0 ? st / sb : -1, nk = 1 - 0.45 * sm.N, sd = p.sd;
    var back = beat > 0 && beat % 2 === 1;
    if (c.fest === 'noel') {
      if (back && bar % 2 === 1) jingle(L, at, 0.014 * nk);
      if (st === 0 && bar % 4 === 0) INST.bell(L, at, voicing(base, ch.t, 86)[0], 1.2, 0.026 * nk, MO);
      if (bar % 4 === 2 && st % 2 === 0 && st < spb / 2) { var mb = voicing(base, ch.t, 81); INST.celesta(L, at, mb[(st / 2) % mb.length], 0.6, 0.02 * nk, MO); }
      return;
    }
    if (c.fest === 'newyear') {
      if (st % 2 === 0 && Math.random() < 0.1) INST.glass(L, at, pick(voicing(base, ch.t, 88)), 0.6, 0.016 * nk, MO);
      if (st === 0 && bar % 4 === 0) INST.vibes(L, at, voicing(base, ch.t, 76)[1] || base + 24, 1.4, 0.03 * nk, MO);
      return;
    }
    switch (c.id) {
      case 'winter':
        if (back && bar % 4 === 1) jingle(L, at, 0.011 * nk);
        if (st === 0 && bar % 4 === 3) INST.glass(L, at, voicing(base, ch.t, 86)[0], 1.2, 0.02 * nk, MO);
        break;
      case 'spring':
        if (bar % 4 === 1 && st === Math.floor(spb * 3 / 4)) {
          var bv = voicing(base, ch.t, 86), b0 = bv[0], b1 = bv[1] || bv[0] + 12;
          for (var i = 0; i < 4; i++) INST.flute(L, at + i * 0.07, i % 2 ? b1 : b0, 0.06, 0.018 * nk, null);
        }
        break;
      case 'summer':
        if (sb > 1 && st % sb === Math.floor(sb / 2) && Math.random() < 0.3) INST.marimba(L, at, pick(voicing(base, ch.t, 76)), 0.3, 0.028 * nk, null);
        break;
      case 'autumn':
        if (bar % 4 === 3 && st === 0) { var lv = voicing(base, ch.t, 79).reverse(); for (var j = 0; j < lv.length && j < 3; j++) INST.harp(L, at + j * sd * 2, lv[j], 0.8, 0.026 * nk, MO); }
        break;
    }
  }
  // ---------- seasonal ambience layer ----------
  var SEAS_AMB = {
    sea: { winter: 'wind bells', spring: 'birds', summer: 'cicadas', autumn: 'rain leaves' },
    mount: { winter: 'wind bells', spring: 'birds', summer: 'birds', autumn: 'rain leaves' },
    city: { winter: 'wind', spring: 'birds', summer: '', autumn: 'wind' },
    north: { winter: 'wind', spring: '', summer: '', autumn: 'rain' },
    south: { winter: 'wind', spring: 'birds', summer: 'birds', autumn: 'rain leaves' },
    peak: { winter: 'wind bells', spring: 'birds', summer: 'birds', autumn: 'wind leaves' }
  };
  var SL = null, HL = null, hang = { on: false, at: 0 };
  function outK() { return 1 - 0.75 * (sm.H || 0); }               // outdoor layers fade back while inside the hangar
  function birdTrill(at, bus, v) {
    var k = Math.random(), t = at;
    if (k < 0.4) { // blackbird-like warble
      var n = 4 + (Math.random() * 4 | 0);
      for (var i = 0; i < n; i++) { var f = rnd(1700, 3100), d = rnd(0.06, 0.16); voice(f, t, d, { type: 'sine', to: f * rnd(0.8, 1.3), glide: d * 0.8, vol: v * rnd(0.6, 1), attack: 0.008, bus: bus }); t += d + rnd(0.02, 0.07); }
    } else if (k < 0.7) { // chiffchaff: two alternating notes
      var a = rnd(4300, 4700), b = a * rnd(0.82, 0.88), m = 5 + (Math.random() * 4 | 0);
      for (var j = 0; j < m; j++) { voice(j % 2 ? b : a, t, 0.05, { type: 'sine', to: (j % 2 ? b : a) * 0.92, glide: 0.04, vol: v * 0.7, attack: 0.004, bus: bus }); t += rnd(0.2, 0.27); }
    } else { // tit "ti-tuu ti-tuu"
      var h = rnd(5200, 5900), l = h * 0.72, r = 2 + (Math.random() * 2 | 0);
      for (var q = 0; q < r; q++) { voice(h, t, 0.06, { type: 'sine', vol: v * 0.6, attack: 0.004, bus: bus }); voice(l, t + 0.09, 0.1, { type: 'sine', vol: v * 0.55, attack: 0.006, bus: bus }); t += 0.3; }
    }
  }
  function leaves(at, bus, v) {
    grains(at, rnd(0.6, 1.1), 18 + (Math.random() * 16 | 0), rnd(3200, 4400), 0.8, v, bus, { dk: 0.012, env: function (u) { return Math.sin(Math.PI * u); } });
  }
  function seasonBuild(key, theme, c) {
    var o = taNew('season'), el = ((SEAS_AMB[theme] || {})[c.id] || '').split(' ');
    if (c.fest === 'noel') el.push('carillon');
    if (c.fest === 'newyear') el.push('fireworks');
    o.key = key; o.el = {};
    for (var i = 0; i < el.length; i++) if (el[i]) o.el[el[i]] = 1;
    bed(o, 'air', 'bandpass', c.id === 'winter' ? 1400 : c.id === 'summer' ? 3000 : 2200, 0.5, 0.0015, 0.8); // season "air" (also owns the layer's clean-up)
    if (o.el.wind) { bed(o, 'wind', 'bandpass', 560, 0.6, 0.016, 0.5); bed(o, 'whist', 'bandpass', 1900, 6, 0.002, 0.7); }
    if (o.el.cicadas) { flutterBed(o, 'cic', 6300, 42, 0.009); flutterBed(o, 'cic2', 5100, 35, 0.005); }
    if (o.el.rain) { bed(o, 'rain', 'highpass', 3600, 0.5, 0.007, 1); bed(o, 'rainLo', 'bandpass', 1100, 0.6, 0.004, 0.8); }
    o.out.gain.setValueAtTime(0, now()); o.k = -1;
    return o;
  }
  function seasonTick(t, dt) {
    var c = seasCur(), key = c ? seasKey(c) + '@' + scene.theme : null;
    if (SL && SL.key !== key) { taStop(SL, 3); SL = null; }
    if (!SL && key) SL = seasonBuild(key, scene.theme, c);
    if (!SL) return;
    var o = SL, k = outK() * (WXL ? 0.35 : 1), day = 1 - sstep(0.3, 0.8, sm.N);
    if (Math.abs(k - o.k) > 0.02) { o.out.gain.setTargetAtTime(k, t, o.k < 0 ? 1.5 : 0.8); o.k = k; }
    if (o.el.wind) gusts(o, t, dt, ['wind', 'whist'], 1.5, [0.8, 1.3]);
    if (o.el.cicadas && Math.random() < 0.2 * dt) { var C = o.b.cic, C2 = o.b.cic2; C.g.setTargetAtTime(C.base * rnd(0.3, 1.3) * day, t, 1.5); C2.g.setTargetAtTime(C2.base * rnd(0.2, 1.2) * day, t, 2); }
    if (o.el.rain && Math.random() < 0.7 * dt) tapBurst(t + rnd(0, 0.4), o.side(), 2 + (Math.random() * 4 | 0), 2400, 6200, 0.025, 0.12);
    if (o.el.leaves && timer(o, 'leaves', dt, 6, 14)) leaves(t + 0.05, o.side(), 0.022);
    if (o.el.birds && timer(o, 'birds', dt, 3, 9) && day > 0.5) birdTrill(t + 0.05, o.side(), 0.022 * day);
    if (o.el.bells && timer(o, 'bells', dt, 25, 60)) jingle({ g: o.side(), w: null, d: null }, t + 0.05, 0.012);
    if (o.el.carillon && timer(o, 'car', dt, 70, 140)) {
      var tr = curTrack(), Lc = { g: o.side(), w: fxRevIn, d: null };
      [4, 2, 0, 4 - 7].forEach(function (dg, j) { INST.bell(Lc, t + 0.1 + j * 0.55, tr.root + 12 + degSemi(tr.scale, dg + 7), 1.6, 0.022, RV); });
    }
    if (o.el.fireworks && timer(o, 'fw', dt, 15, 40) && (sm.N > 0.4 || hourNow() >= 21 || hourNow() < 1)) {
      var n = 1 + (Math.random() * 3 | 0);
      for (var q = 0; q < n; q++) { var tt = t + 0.1 + q * rnd(0.3, 0.9), b = o.side(); thump(tt, rnd(60, 80), 0.05, b); grains(tt + 0.25, 0.8, 40, 4200, 1, 0.012, b, { dk: 0.006, env: function (u) { return 1 - u; } }); }
    }
  }
  // ---------- hangar ----------
  function hangarBuild() {
    var o = taNew('hangar');
    o.farRev.gain.value = 1.5;                                       // big steel shed: long reverb on every distant sound
    bed(o, 'room', 'lowpass', 220, 0.5, 0.02, 0.35);
    bed(o, 'vent', 'bandpass', 900, 0.4, 0.004, 0.6);
    oscBed(o, 'sawtooth', 100, 0.0018, 420);                      // fluorescent tubes
    o.out.gain.setValueAtTime(0, now()); o.out.gain.linearRampToValueAtTime(1, now() + 1.5);
    return o;
  }
  function footsteps(at, n, v, bus) {
    for (var i = 0; i < n; i++) { var tt = at + i * rnd(0.48, 0.56); noiseAt(tt, 0.02, { filter: 'bandpass', f1: rnd(1300, 1800), q: 1.5, vol: v, attack: 0.001, bus: bus }); thump(tt, 95, v * 0.5, bus); }
  }
  function hangarTick(t, dt) {
    var want = hang.on;
    if (hang.on && Date.now() - hang.at > 1800000) hang.on = false;  // safety net: the UI forgot hangar(false) (30 min)
    if (HL && !hang.on && sm.H < 0.05) { taStop(HL, 1.5); HL = null; }
    if (!HL && want) HL = hangarBuild();
    if (TA) { var k = outK(); if (TA.hk == null || Math.abs(TA.hk - k) > 0.02) { TA.out.gain.setTargetAtTime(k, t, 0.6); TA.hk = k; } }
    if (!HL || !hang.on) return;
    var o = HL;
    if (timer(o, 'tool', dt, 4, 11)) { if (Math.random() < 0.55) ratchetAt(t + 0.05, 0.16, o.side(), 0); else airtoolAt(t + 0.05, 0.05, o.side(), 0); }
    if (timer(o, 'clank', dt, 7, 18)) metal(t + 0.05, rnd(280, 650), [1, 2.31, 3.87, 5.2], [0.5, 0.3, 0.18, 0.1], rnd(0.8, 1.4), 0.035, o.side());
    if (timer(o, 'steps', dt, 10, 26)) footsteps(t + 0.1, 3 + (Math.random() * 4 | 0), 0.05, o.side());
    if (timer(o, 'radio', dt, 20, 45)) radio(t + 0.05, { talk: rnd(0.6, 1.6), vol: 0.06, bus: o.side() });
    if (timer(o, 'pigeon', dt, 45, 100)) wingFlaps(t + 0.05, 7, 0.03, o.side());
  }
  function hangarDoor(open) {
    gate('hangar', 1, 2, 0.6, function (t) {
      var len = 1.6, v = open ? 0.07 : 0.05;
      noiseAt(t, len, { filter: 'lowpass', f1: 260, q: 0.8, vol: v, attack: 0.5, send: fxRevIn });                    // rolling door rumble
      grains(t + 0.1, len - 0.2, 46, 1500, 2, v * 0.4, sfxBus, { dk: 0.01, send: fxRevIn });                          // rollers rattling
      metal(t + len, 180, [1, 2.4, 3.9], [0.5, 0.3, 0.15], 1.1, v * 0.6, fxRevIn);                                  // end stop
      thump(t + len, 90, v * 1.2);
    });
  }
  function hangarApi(on) {
    var w = on === undefined ? true : typeof on === 'string' ? !/^(off|false|0|non|no|close|ferme|exit|sortie)$/i.test(on) : !!on;
    var was = hang.on;
    hang.on = w; if (w) hang.at = Date.now();
    if (w !== was && ctx && !muted) hangarDoor(w);
    return hang.on;
  }
  // ---------- story ----------
  function storyKind(k) {
    var s = normId(k || 'chapter');
    if (/lettre|letter|courrier|mail|carte|postcard/.test(s)) return 'letter';
    if (/tender|tendre|emou|emotion|emu|touch|doux|douce/.test(s)) return 'tender';
    if (/^arc|arc.?(end|fin)|fin.?(d.?)?arc|final|epilog/.test(s)) return 'arc_end';
    return 'chapter';
  }
  var STORY = {
    chapter: function (t, tr, id) {
      var R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.25, '8th', 0.35);
      duck(0.55, 2.0);
      paper(t, 4, 0.08); swoosh(t + 0.03, 1500, 4200, 0.3, 0.05);                        // the page turns
      [0, 2, 4, 7].forEach(function (dg, i) { INST.harp(STL, t0 + i * 0.11, R + 12 + degSemi(sc, dg), 1.0, 0.09, RV); });
      INSTC.ep(STL, t0 + 0.44, chordNotes(tr, sc === MAJ ? '07' : '0', 62), 1.6, 0.05, RV);
      if (id != null) { var mo = crewMotif(id), f = INST[mo.inst] || INST.celesta; for (var i = 0; i < 4; i++) f(STL, t0 + 0.6 + mo.r[i], R + 24 + degSemi(sc, mo.m[i]), 0.5, 0.06, RV); }
      else INST.celesta(STL, t0 + 0.7, R + 24 + degSemi(sc, 4), 1, 0.045, RV);
    },
    letter: function (t, tr) {
      var R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.75, '8th', 0.35);
      duck(0.6, 2.2);
      noiseAt(t, 0.35, { filter: 'bandpass', f1: 3200, f2: 1800, q: 0.9, vol: 0.06, attack: 0.12 });   // slid out of the envelope
      click(t + 0.38, { f: 1200, q: 2, vol: 0.12, thock: 160 });                                          // wax seal
      paper(t + 0.45, 6, 0.08);                                                                           // unfolded
      [4, 2, 4, 7, 4].forEach(function (dg, i) { INST.harp(STL, t0 + i * 0.18, R + 12 + degSemi(sc, dg), i === 4 ? 1.4 : 0.6, 0.085, RV); });
      INSTC.ep(STL, t0, chordNotes(tr, '0', 60), 1.6, 0.04, RV);
    },
    tender: function (t, tr) {
      var R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.05, 'beat', 0.4), d = 0.7;
      duck(0.4, 3.4);
      INSTC.strings(STL, t0, chordNotes(tr, '5', 62), d * 1.05, 0.035, RV);
      INSTC.strings(STL, t0 + d, chordNotes(tr, '3', 62), d * 1.05, 0.035, RV);
      INSTC.strings(STL, t0 + 2 * d, chordNotes(tr, '0q', 62), d * 0.95, 0.035, RV);
      INSTC.strings(STL, t0 + 3 * d, chordNotes(tr, '0', 62), d * 1.8, 0.038, RV);                 // the suspension resolves
      INST.cello(STL, t0, R - 12 + degSemi(sc, 5), d, 0.05, RV); INST.cello(STL, t0 + d, R - 12 + degSemi(sc, 3), d, 0.05, RV); INST.cello(STL, t0 + 2 * d, R - 12, d * 2.6, 0.05, RV);
      [4, 3, 2].forEach(function (dg, i) { epiano(STL, t0 + i * d, R + 12 + degSemi(sc, dg), d * 0.9, 0.06, RV); });
      INST.celesta(STL, t0 + 3 * d + 0.3, R + 24 + degSemi(sc, 2), 1.4, 0.03, RV);
      busy(t0 + 3 * d);
    },
    arc_end: function (t, tr) {
      var R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.05, 'beat', 0.4);
      duck(0.38, 3.6);
      harpGliss(t0, tr, 0.07);
      INSTC.strings(STL, t0 + 0.45, chordNotes(tr, '3', 64), 0.7, 0.045, RV);
      INSTC.strings(STL, t0 + 1.15, chordNotes(tr, '4', 64), 0.7, 0.045, RV);
      INSTC.strings(STL, t0 + 1.85, chordNotes(tr, '0', 67), 2.2, 0.05, RV);
      INSTC.choir(STL, t0 + 1.85, chordNotes(tr, '0', 64), 1.8, 0.025, RV);
      [0, 4, 7].forEach(function (dg, i) { INST.horn(STL, t0 + 0.45 + i * 0.35, R + degSemi(sc, dg), 0.34, 0.09, RV); });
      INST.horn(STL, t0 + 1.85, R + 12, 1.6, 0.1, RV);
      DRUM.timp(STL, t0 + 1.85, 0.25, 'x', R, RV);
      [0, 2, 4, 7, 9, 11].forEach(function (dg, i) { INST.celesta(STL, t0 + 2.0 + i * 0.07, R + 24 + degSemi(sc, dg), 0.9, 0.035, RV); });
      busy(t0 + 2.6);
    }
  };
  function storyApi(kind, o) {
    var K = storyKind(kind), id = o != null && typeof o === 'object' ? (o.id != null ? o.id : o.crew) : (typeof o === 'string' ? o : null);
    gate('story', 2, K === 'arc_end' ? 4 : 3, 0.8, function (t) { STORY[K](t, curTrack(), id); });
  }
  // ---------- photo mode: realistic reflex shutter ----------
  function shutterApi() {
    gate('shutter', 0, 0.35, 0.07, function (t) {
      var v = 0.45, rv = sm.H > 0.5 ? fxRevIn : null;
      noiseAt(t, 0.008, { filter: 'bandpass', f1: 4200, q: 3, vol: v, attack: 0.0004, send: rv });           // mirror up
      noiseAt(t, 0.022, { filter: 'bandpass', f1: 1600, q: 2, vol: v * 0.45, attack: 0.0008 });
      voice(240, t, 0.03, { type: 'sine', to: 150, vol: v * 0.45, attack: 0.001 });                           // body
      noiseAt(t + 0.03, 0.005, { filter: 'highpass', f1: 5000, vol: v * 0.55, attack: 0.0003 });               // 1st curtain
      noiseAt(t + 0.036, 0.005, { filter: 'highpass', f1: 5400, vol: v * 0.45, attack: 0.0003 });              // 2nd curtain
      var t2 = t + rnd(0.075, 0.09);
      noiseAt(t2, 0.01, { filter: 'bandpass', f1: 3400, q: 3, vol: v * 0.7, attack: 0.0004, send: rv });      // mirror down
      voice(200, t2, 0.04, { type: 'sine', to: 120, vol: v * 0.35, attack: 0.001 });
      voice(180, t2 + 0.012, 0.11, { type: 'sawtooth', to: 260, glide: 0.08, lp: 1400, vol: 0.015, attack: 0.01 }); // re-cock motor
    });
  }
  // ---------- rare aircraft (0 common .. 3 legendary) ----------
  function rarityOf(r) {
    if (r != null && typeof r === 'object') r = r.rarity != null ? r.rarity : r.rarete != null ? r.rarete : r.r;
    if (typeof r === 'string') {
      var s = normId(r);
      if (/legend|mythi|uniq|excep|or$|gold/.test(s)) return 3;
      if (/epi|tres.?rare|very/.test(s)) return 2;
      if (/rare/.test(s)) return 1;
      if (/commun|common|normal|standard/.test(s)) return 0;
    }
    return clamp(Math.round(num(r, 1)), 0, 3);
  }
  function aircraftApi(rarity) {
    var r = rarityOf(rarity);
    gate('aircraft', 2, 2 + r * 0.5, 1, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.55, 'beat', 0.4);
      duck(0.55 - r * 0.05, 1.6 + r * 0.4);
      noiseAt(t, 0.5, { filter: 'bandpass', f1: 700, f2: 5200, q: 0.8, vol: 0.07, attack: 0.3, send: fxRevIn });   // the cover slides off
      whine(t + 0.2, 1.4 + r * 0.2, 900, 3600, 0.022);                                                            // a turbine wakes up, far away
      [0, 4, 7].forEach(function (dg, i) { INST.vibes(STL, t0 + i * 0.12, R + 12 + degSemi(sc, dg), 0.8, 0.08, RV); });
      chimeN(t0 + 0.36, R + 24 + degSemi(sc, 4), 1.0, 0.1);
      if (r >= 1) { INSTC.strings(STL, t0 + 0.36, chordNotes(tr, '0', 67), 1.3, 0.04 + 0.008 * r, RV); harpGliss(t0, tr, 0.05); }
      if (r >= 2) { INST.horn(STL, t0 + 0.36, R + 12 + degSemi(sc, 4), 0.3, 0.1, RV); INST.horn(STL, t0 + 0.7, R + 24, 1.0, 0.11, RV); DRUM.timp(STL, t0 + 0.7, 0.35, 'X', R, RV); }
      if (r >= 3) {
        INSTC.brass(STL, t0 + 0.7, chordNotes(tr, '0', 62), 1.1, 0.13, RV); INSTC.choir(STL, t0 + 0.7, chordNotes(tr, '0', 64), 1.4, 0.028, RV);
        DRUM.crash(STL, t0 + 0.7, 0.05, 'X', R, RV);
        [0, 2, 4, 7, 9, 11, 14].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.8 + i * 0.05, R + 24 + degSemi(sc, dg), 0.8, 0.045, RV); });
      }
      busy(t0 + 0.8 + r * 0.2);
    });
  }
  // ---------- story missions ----------
  function missionPhase(v) {
    var s = normId(v == null ? 'start' : v);
    if (/fail|echec|abandon|cancel|annul|rate|lost|perdu/.test(s)) return 'fail';
    if (/done|fini|fin$|^fin|end|ok|win|succ|reussi|complete|termine|bravo/.test(s)) return 'done';
    if (/step|etape|next|progress|suite|stage/.test(s)) return 'step';
    return 'start';
  }
  function missionApi(phase, o) {
    var ph = missionPhase(phase), step = o != null && typeof o === 'object' ? num(o.step != null ? o.step : o.etape, 1) : num(o, 1);
    step = clamp(Math.floor(step), 0, 12);
    gate('mission:' + ph, 2, ph === 'done' ? 3 : 2, 0.6, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale;
      if (ph === 'start') {
        var t0 = onBeat(t + 0.9, 'beat', 0.4);
        duck(0.55, 2.2);
        radio(t, { talk: 0.7, vol: 0.2, pan: -0.2 });
        paper(t + 0.2, 4, 0.06);
        INST.cello(STL, t0, R - 12, 1.4, 0.06, RV);
        INST.horn(STL, t0, R + degSemi(sc, 4), 0.4, 0.1, RV); INST.horn(STL, t0 + 0.42, R + 12, 1.0, 0.11, RV);
        INSTC.strings(STL, t0 + 0.42, chordNotes(tr, '0s', 62), 1.1, 0.035, RV);                // open, expectant
      } else if (ph === 'step') {
        var t1 = onBeat(t + 0.25, '8th', 0.35), dg = step % 7;
        radio(t, { talk: 0, beeps: 2, beepF: [1150, 1450], vol: 0.14 });
        noiseAt(t + 0.1, 0.05, { filter: 'bandpass', f1: 3600, f2: 5200, q: 1.5, vol: 0.05, attack: 0.01 });   // pencil tick on the log
        INST.vibes(STL, t1, R + 12 + degSemi(sc, dg), 0.5, 0.08, RV); INST.vibes(STL, t1 + 0.15, R + 12 + degSemi(sc, dg + 2), 0.9, 0.08, RV);
      } else if (ph === 'done') {
        radio(t, { talk: 0.5, beeps: 1, beepF: [1450], vol: 0.16 });
        resolveWarm(t + 0.75, tr, true);
        bells(onBeat(t + 1.1, '8th', 0.3), tr, [0, 2, 4, 7], 0.04, 0.16);
        coin(t + 1.4, 0.08);
      } else softFail(t + 0.05, tr);
    });
  }
  // ---------- regular passengers: a warm personal 3-note motif, stable from the id ----------
  var REG_INST = ['ep', 'vibes', 'harp', 'nylonLead', 'marimba', 'celesta'];
  function regularApi(id, o) {
    var h = hashStr(id == null ? 'fidele' : id), lvl = o != null && typeof o === 'object' ? num(o.lvl, 0) : 0;
    gate('regular', 1, 1.8, 0.6, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, pent = [0, 2, 4, 5, 7, 9], f = INST[REG_INST[(h >>> 9) % REG_INST.length]] || INST.harp;
      var t0 = onBeat(t + 0.3, '8th', 0.35), m = [pent[h % 6], pent[(h >>> 3) % 6], (h >>> 6) & 1 ? 7 : 4];
      duck(0.6, 1.5);
      metal(t, kq(2100), [1, 2.32, 4.1], [0.5, 0.25, 0.1], 0.8, 0.05); metal(t + 0.1, kq(1760), [1, 2.32, 4.1], [0.5, 0.25, 0.1], 0.9, 0.045); // door bell
      for (var i = 0; i < 3; i++) f(STL, t0 + i * 0.16, R + 12 + degSemi(sc, m[i]), i === 2 ? 0.9 : 0.4, 0.11, RV);
      INSTC.ep(STL, t0, chordNotes(tr, sc === MAJ ? '07' : '0', 62), 1.3, 0.04, RV);
      if (lvl > 0) INST.celesta(STL, t0 + 0.55, R + 24 + degSemi(sc, m[2]), 0.8, 0.04, RV);
    });
  }
  // ---------- return gift (1 small .. 4 big): never a reproach, always a pleasure ----------
  function giftSize(s) {
    if (s != null && typeof s === 'object') s = s.size != null ? s.size : s.taille;
    if (typeof s === 'string') { var k = normId(s); if (/enorme|huge|xl|max|immense/.test(k)) return 4; if (/grand|big|large|beau/.test(k)) return 3; if (/moyen|medium/.test(k)) return 2; if (/petit|small|mini/.test(k)) return 1; }
    return clamp(Math.round(num(s, 1)), 1, 4);
  }
  function giftApi(size) {
    var n = giftSize(size);
    gate('gift', 2, 1.6 + n * 0.5, 1, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.55, '8th', 0.35);
      duck(0.62 - n * 0.05, 1.4 + n * 0.4);
      noiseAt(t, 0.25, { filter: 'bandpass', f1: 2500, f2: 6000, q: 1.2, vol: 0.05, attack: 0.15 });   // ribbon pulled
      paper(t + 0.2, 4 + n * 2, 0.07);                                                                   // wrapping paper
      thump(t + 0.48, 150, 0.08); click(t + 0.48, { f: 900, q: 2, vol: 0.08, thock: 0 });                 // lid
      var dg = [0, 2, 4, 7, 9, 11, 14];
      for (var i = 0; i < 2 + n; i++) INST.celesta(STL, t0 + i * 0.06, R + 24 + degSemi(sc, dg[i]), 0.8, 0.045, RV);
      if (n >= 2) INSTC.ep(STL, t0 + 0.1, chordNotes(tr, '0', 64), 1.2, 0.045, RV);
      if (n >= 3) { harpGliss(t0 + 0.2, tr, 0.05); INSTC.strings(STL, t0 + 0.3, chordNotes(tr, '0', 67), 1.4, 0.04, RV); }
      if (n >= 4) { bells(t0 + 0.5, tr, [4, 2, 0, 7], 0.04, 0.18); INSTC.choir(STL, t0 + 0.5, chordNotes(tr, '0', 64), 1.4, 0.02, RV); grains(t0 + 0.4, 0.5, 14, 5200, 4, 0.08, sfxBus, { dk: 0.02 }); }
    });
  }
  // ---------- the base cat: a soft purr (breathing in / out), sometimes a little "mrrp" ----------
  function catApi() {
    gate('cat', 0, 3.6, 1.2, function (t) {
      var len = rnd(2.6, 3.3), s = noiseSrc(0.6), lp = biq('lowpass', 650, 0.8), am = gainN(0.5), lfo = O('sine', 25, t), lg = gainN(0.5);
      var saw = O('sawtooth', 25, t), sbp = biq('bandpass', 190, 1.2), sg = gainN(0.5), g = gainN(0), body = biq('peaking', 220, 1);
      body.gain.value = 4;
      lfo.connect(lg); lg.connect(am.gain); s.connect(lp); lp.connect(am); saw.connect(sbp); sbp.connect(sg); sg.connect(am);
      am.connect(body); body.connect(g); g.connect(sfxBus);
      var P = g.gain, c = 0, tt = t, v = 0.22;
      P.setValueAtTime(0, t);
      while (tt < t + len - 0.3) {                                     // alternating inhale (softer, lower) / exhale
        var d = c % 2 ? rnd(0.85, 1.0) : rnd(0.7, 0.85), lv = (c % 2 ? 1 : 0.55) * v;
        P.linearRampToValueAtTime(lv, tt + 0.12); P.setValueAtTime(lv, tt + d - 0.1); P.linearRampToValueAtTime(lv * 0.15, tt + d);
        lfo.frequency.setValueAtTime(c % 2 ? 27 : 23, tt); saw.frequency.setValueAtTime(c % 2 ? 27 : 23, tt);
        tt += d + 0.04; c++;
      }
      P.linearRampToValueAtTime(0, tt + 0.2);
      s.start(t, Math.random() * 2); lfo.start(t); saw.start(t); s.stop(tt + 0.3); lfo.stop(tt + 0.3); saw.stop(tt + 0.3);
      cleanup(s, [s, lp, am, lfo, lg, saw, sbp, sg, g, body], false);
      if (Math.random() < 0.45) { // "mrrp"
        var f = rnd(430, 520), o1 = O('sawtooth', f, t), f1 = biq('bandpass', 900, 4), f2 = biq('bandpass', 1900, 5), mg = gainN(0);
        o1.frequency.linearRampToValueAtTime(f * 1.4, t + 0.08); o1.frequency.linearRampToValueAtTime(f * 1.2, t + 0.2);
        mg.gain.setValueAtTime(0, t); mg.gain.linearRampToValueAtTime(0.06, t + 0.03); mg.gain.linearRampToValueAtTime(0, t + 0.22);
        o1.connect(f1); o1.connect(f2); f1.connect(mg); f2.connect(mg); mg.connect(sfxBus);
        o1.start(t); o1.stop(t + 0.25);
        cleanup(o1, [o1, f1, f2, mg], false);
      }
    });
  }
  // ---------- morning coffee ritual: cup on the saucer, pouring (fills up), the spoon, a warm chord ----------
  function coffeeApi() {
    gate('coffee', 1, 2.8, 2, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale;
      duck(0.7, 2.6);
      metal(t, rnd(2200, 2500), [1, 2.4, 4.6], [0.4, 0.2, 0.1], 0.35, 0.06); thump(t, 300, 0.05);
      noiseAt(t + 0.25, 1.15, { filter: 'bandpass', f1: 600, f2: 1500, q: 3, vol: 0.035, attack: 0.15 });  // the cup fills: rising resonance
      grains(t + 0.25, 1.1, 70, 900, 1.5, 0.04, sfxBus, { dk: 0.01 });
      for (var i = 0; i < 3; i++) metal(t + 1.5 + i * rnd(0.19, 0.24), rnd(4000, 4500), [1, 2.7], [0.5, 0.2], 0.15, 0.03);
      var t0 = onBeat(t + 1.6, '8th', 0.35);
      INSTC.ep(STL, t0, chordNotes(tr, sc === MAJ ? '07' : '0', 62), 1.6, 0.045, RV);
      INST.vibes(STL, t0 + 0.2, R + 12 + degSemi(sc, 4), 0.6, 0.06, RV); INST.vibes(STL, t0 + 0.45, R + 12 + degSemi(sc, 7), 1.0, 0.06, RV);
    });
  }
  // ---------- weekly challenge ----------
  function chalPhase(v) {
    var s = normId(v == null ? 'start' : v);
    if (/beat|battu|bat|record|win|gagne|best|mieux/.test(s)) return 'beat';
    if (/rank|rang|class|podium|place/.test(s)) return 'rank';
    return 'start';
  }
  function challengeApi(phase, o) {
    var ph = chalPhase(phase), rank = o != null && typeof o === 'object' ? num(o.rank != null ? o.rank : o.rang, 9) : num(o, 9);
    rank = clamp(Math.floor(rank), 1, 99);
    gate('challenge:' + ph, 2, 2.2, 0.8, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.5, 'beat', 0.4);
      if (ph === 'start') {
        duck(0.55, 1.8);
        click(t, { f: 3000, q: 3, vol: 0.14, thock: 0 }); metal(t + 0.01, 3200, [1, 2.7], [0.4, 0.15], 0.25, 0.04);   // stopwatch
        snareRoll(t + 0.05, 0.42, 0.05);
        [0, 7, 12].forEach(function (s, i) { INST.horn(STL, t0 + i * 0.16, R + s, i === 2 ? 0.9 : 0.15, 0.1, RV); });
        INSTC.brass(STL, t0 + 0.32, chordNotes(tr, '0', 62), 0.7, 0.09, RV);
      } else if (ph === 'beat') {
        duck(0.5, 2);
        [0, 2, 4, 7].forEach(function (dg, i) { INST.vibes(STL, t0 + i * 0.08, R + 12 + degSemi(sc, dg), 0.6, 0.085, RV); });
        INSTC.brass(STL, t0 + 0.32, chordNotes(tr, '0', 64), 0.9, 0.11, RV); DRUM.crash(STL, t0 + 0.32, 0.04, 'X', R, RV);
        [7, 9, 11, 14].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.4 + i * 0.05, R + 24 + degSemi(sc, dg), 0.8, 0.04, RV); });
        coin(t0 + 0.35, 0.08);
      } else {
        duck(0.6, 1.6);
        if (rank === 1) { [0, 4, 7].forEach(function (dg, i) { INST.horn(STL, t0 + i * 0.13, R + 12 + degSemi(sc, dg), i === 2 ? 1 : 0.12, 0.1, RV); }); DRUM.timp(STL, t0 + 0.26, 0.3, 'X', R, RV); bells(t0 + 0.3, tr, [7, 4, 7], 0.04, 0.14); }
        else if (rank <= 3) { chimeN(t0, R + 24 + degSemi(sc, 4), 0.8, 0.15); chimeN(t0 + 0.16, R + 24 + degSemi(sc, 7), 1, 0.15); INST.vibes(STL, t0 + 0.3, R + 12, 1, 0.08, RV); }
        else { INST.vibes(STL, t0, R + 12 + degSemi(sc, 2), 0.5, 0.07, RV); INST.vibes(STL, t0 + 0.16, R + 12 + degSemi(sc, 4), 0.9, 0.07, RV); }
      }
    });
  }
  // ---------- tutorial: a small, soft validation that is different at every step ----------
  var tutN = 0, TUT_INST = ['celesta', 'harp', 'vibes', 'marimba', 'glass'];
  function tutorialApi(step) {
    var fin = typeof step === 'string' && /fin|done|end|last|complete|termine|bravo/.test(normId(step)), n;
    if (typeof step === 'number' && isFinite(step)) n = Math.abs(Math.floor(step)) % 1000;
    else if (typeof step === 'string' && step && !fin) n = hashStr(normId(step)) % 64;
    else n = tutN;
    tutN = n + 1;
    gate('tutorial', 0, fin ? 1.6 : 0.9, 0.25, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, f = INST[TUT_INST[n % TUT_INST.length]], t0 = onBeat(t + 0.08, '8th', 0.25);
      noiseAt(t, 0.04, { filter: 'bandpass', f1: 3600, f2: 5200, q: 1.6, vol: 0.035, attack: 0.008 });       // the tick on the checklist
      noiseAt(t + 0.05, 0.07, { filter: 'bandpass', f1: 4200, f2: 6200, q: 1.6, vol: 0.03, attack: 0.01 });
      if (fin) {
        [0, 2, 4, 7].forEach(function (dg, i) { INST.harp(STL, t0 + i * 0.1, R + 12 + degSemi(sc, dg), 0.8, 0.08, RV); });
        INSTC.ep(STL, t0 + 0.3, chordNotes(tr, sc === MAJ ? '07' : '0', 62), 1.3, 0.04, RV);
        INST.celesta(STL, t0 + 0.45, R + 24 + degSemi(sc, 4), 1, 0.04, RV);
        return;
      }
      var d1 = [0, 2, 4, 1, 3, 5, 4, 6][n % 8], d2 = d1 + [2, 3, 4][n % 3], gap = n % 2 ? 0.1 : 0.14;
      f(STL, t0, R + 12 + degSemi(sc, d1), 0.4, 0.07, RV);
      f(STL, t0 + gap, R + 12 + degSemi(sc, d2), 0.7, 0.07, RV);
      if (n % 4 === 3) INST.celesta(STL, t0 + gap * 2, R + 24 + degSemi(sc, d2), 0.6, 0.03, RV);
    });
  }
  // ---------- livery workshop: brush stroke / spray gun, with a soft note that walks the chord ----------
  var livN = 0;
  function liveryApi(kind) {
    var k = normId(kind), gun = /spray|pistol|gun|aero|bomb/.test(k) ? true : /brush|pinceau|rouleau|roller/.test(k) ? false : livN % 2 === 1;
    gate('livery', 0, 0.8, 0.1, function (t) {
      var tr = curTrack(), ch = curChord(tr), vc = voicing(tr.root, ch.t, 72);
      if (gun) {
        click(t, { f: 2200, q: 3, vol: 0.1, thock: 0 });                                                       // trigger
        noiseAt(t + 0.02, 0.55, { filter: 'bandpass', f1: 6000, q: 0.6, vol: 0.09, attack: 0.03 });          // atomised paint
        noiseAt(t + 0.02, 0.5, { filter: 'bandpass', f1: 1200, q: 0.8, vol: 0.018, attack: 0.04 });          // air
      } else {
        noiseAt(t, 0.28, { filter: 'bandpass', f1: 2600, f2: 1700, q: 0.8, vol: 0.1, attack: 0.08 });      // bristles across the panel
        grains(t + 0.02, 0.24, 16, 5200, 2, 0.02, sfxBus, { dk: 0.006 });
      }
      INST.harp(STL, t + 0.05, vc[livN % vc.length] + (livN % 6 >= 3 ? 12 : 0), 0.6, 0.04, RV);
      livN++;
    });
  }

  // ---------- public API ----------
  // =====================================================================================================
  // v7.1 SOUNDS (B11-B14): loading / unloading, sling, crew XP and levels, recruiting, qualifications,
  // fleet and apron-bus swaps, maintenance in the scene, action events. All gated (min gap + voice reserve).
  // =====================================================================================================
  // reads a field of an argument that may be anything (proxies, getters that throw): null when absent
  function fld(o) {
    if (o == null || (typeof o !== 'object' && typeof o !== 'function')) return null;
    for (var i = 1; i < arguments.length; i++) { try { var v = o[arguments[i]]; if (v != null) return v; } catch (e) { return null; } }
    return null;
  }
  function arg(v) { if (v == null || (typeof v !== 'object' && typeof v !== 'function')) return v; return fld.apply(null, [v].concat([].slice.call(arguments, 1))); }
  function hangSend() { return sm.H > 0.5 ? fxRevIn : null; }
  function loadKind(v) {
    var s = normId(arg(v, 'kind', 'type'));
    if (/parfait|perfect|bonus|top/.test(s)) return 'perfect';
    if (/ceintu|belt|harnais|boucle|buckle/.test(s)) return 'belt';
    if (/bagag|soute|bag|valise|luggage|hold|cargo|caisse|fret|malle|ski/.test(s)) return 'bags';
    if (/brancard|civiere|stretcher|medic/.test(s)) return 'stretcher';
    if (/avitai|fuel|carbu|plein|refuel/.test(s)) return 'fuel';
    if (/ouvr|open/.test(s)) return 'open';
    return 'door';
  }
  function cabinDoor(t, opening) {
    var rv = hangSend();
    click(t, { f: 2100, q: 3, vol: 0.14, thock: 260 });                                                  // handle
    noiseAt(t + 0.05, 0.42, { filter: 'bandpass', f1: opening ? 700 : 900, f2: opening ? 1000 : 620, q: 1.6, vol: 0.11, attack: 0.12 }); // rollers in the rail
    noiseAt(t + 0.06, 0.38, { filter: 'bandpass', f1: 3200, f2: 2600, q: 4, vol: 0.016, attack: 0.1 });
    if (!opening) { thump(t + 0.47, 140, 0.16, sfxBus); click(t + 0.48, { f: 1400, q: 3, vol: 0.2, thock: 210 }); noiseAt(t + 0.5, 0.06, { filter: 'bandpass', f1: 2600, q: 3, vol: 0.05, attack: 0.002, send: rv }); }
    else { click(t + 0.45, { f: 1700, q: 2.5, vol: 0.16, thock: 200 }); thump(t + 0.46, 120, 0.06, sfxBus); }
  }
  function loadApi(kind) {
    var k = loadKind(kind);
    if (k === 'fuel') { if (SFX.refuel) gate('load_fuel', 1, 0.9, 0.5, function () { SFX.refuel(); }); return; }
    var len = { perfect: 1.2, belt: 0.3, bags: 0.6, stretcher: 0.9, open: 0.6, door: 0.7 }[k];
    gate('load_' + k, k === 'perfect' ? 1 : 0, len, k === 'belt' ? 0.08 : 0.14, function (t) {
      switch (k) {
        case 'door': cabinDoor(t, false); break;
        case 'open': cabinDoor(t, true); break;
        case 'belt':                                                                                         // strap slides, the buckle clicks home
          noiseAt(t, 0.12, { filter: 'bandpass', f1: 2400, f2: 3400, q: 1.2, vol: 0.03, attack: 0.08 });
          metal(t + 0.12, rnd(3100, 3500), [1, 2.7], [0.5, 0.2], 0.07, 0.09);
          click(t + 0.12, { f: 4200, q: 5, vol: 0.16, thock: 0 }); click(t + 0.145, { f: 3000, q: 4, vol: 0.12, thock: 0 });
          break;
        case 'bags':                                                                                         // bag swung in, lands on the hold floor
          noiseAt(t, 0.18, { filter: 'bandpass', f1: 500, f2: 1400, q: 0.9, vol: 0.05, attack: 0.12 });
          thump(t + 0.18, rnd(85, 110), 0.2, sfxBus);
          noiseAt(t + 0.18, 0.12, { filter: 'lowpass', f1: 900, f2: 300, vol: 0.09, attack: 0.003 });
          metal(t + 0.2, rnd(1300, 1700), [1, 2.4], [0.3, 0.12], 0.08, 0.04);                                  // handle rattle
          if (Math.random() < 0.5) { thump(t + 0.36, 120, 0.06, sfxBus); click(t + 0.37, { f: 1100, q: 2, vol: 0.06, thock: 0 }); }
          break;
        case 'stretcher':                                                                                    // wheels, then the rail lock
          noiseAt(t, 0.5, { filter: 'bandpass', f1: 380, f2: 520, q: 1.2, vol: 0.06, attack: 0.1 });
          grains(t, 0.45, 9, 1800, 3, 0.05, sfxBus);
          metal(t + 0.55, 2100, [1, 2.6, 4.1], [0.4, 0.18, 0.06], 0.18, 0.08); click(t + 0.55, { f: 2600, q: 3, vol: 0.2, thock: 240 });
          break;
        case 'perfect': {                                                                                    // "chargement parfait": latch + bright in-key reward
          var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.06, '8th', 0.25);
          duck(0.75, 0.9);
          click(t, { f: 2600, q: 4, vol: 0.16, thock: 260 });
          INST.vibes(STL, t0, R + 24 + degSemi(sc, 4), 0.6, 0.075, RV); INST.vibes(STL, t0 + 0.11, R + 24 + degSemi(sc, 7), 0.9, 0.08, RV);
          INST.celesta(STL, t0 + 0.22, R + 36, 0.7, 0.035, RV);
          coin(t0 + 0.12, 0.12, sfxBus);
          break;
        }
      }
    });
  }
  // sling load (élingue): hook snapped on, the cable takes the strain, the load lifts and sways; 'drop' releases it
  function slingApi(phase) {
    var s = normId(arg(phase, 'phase', 'kind')), drop = /drop|lach|larg|release|pose|depos|off|fin/.test(s), water = /eau|water|seau|bucket/.test(s);
    gate('sling', 1, 1.4, 0.4, function (t) {
      if (drop) {
        metal(t, 1900, [1, 2.5, 4.2], [0.4, 0.15, 0.05], 0.12, 0.09); click(t, { f: 2300, q: 3, vol: 0.18, thock: 220 });   // hook releases
        if (water) { if (typeof splash === 'function') splash(t + 0.3, 0.35); }
        else { thump(t + 0.45, 75, 0.2, sfxBus); noiseAt(t + 0.45, 0.25, { filter: 'lowpass', f1: 600, f2: 200, vol: 0.08, attack: 0.004 }); }
        return;
      }
      metal(t, 1750, [1, 2.45, 4.3], [0.45, 0.2, 0.07], 0.16, 0.28); click(t, { f: 2400, q: 3, vol: 0.3, thock: 230 });     // carabiner closes
      thump(t + 0.3, 150, 0.08, sfxBus);                                                                                      // the strop goes taut
      creak(t + 0.25, sfxBus);                                                                                               // cable tension
      noiseAt(t + 0.3, 0.8, { filter: 'bandpass', f1: 300, f2: 520, q: 1.1, vol: 0.1, attack: 0.4 });                      // the load comes off the ground
      for (var i = 0; i < 3; i++) noiseAt(t + 0.55 + i * 0.32, 0.26, { filter: 'bandpass', f1: rnd(700, 900), q: 2, vol: 0.022 * (1 - i * 0.25), attack: 0.13 }); // gentle sway
    });
  }
  // crew XP: a very discreet tick of light, pitch climbs through the chord when repeated
  var xpS = { n: 0, last: -9 };
  function crewXpApi() {
    gate('crewxp', 0, 0.25, 0.25, function (t) {
      if (t - xpS.last > 3) xpS.n = 0;
      xpS.last = t;
      var tr = curTrack(), ch = curChord(tr), vc = voicing(tr.root, ch.t, 84), n = vc[xpS.n % vc.length] + (xpS.n >= vc.length ? 12 : 0);
      xpS.n = (xpS.n + 1) % (vc.length * 2);
      INST.celesta(STL, t, n, 0.4, 0.028, null);
    });
  }
  function crewIdOf(id) { var v = arg(id, 'id', 'crewId'); return v == null ? 'equipage' : v; }
  function levelUpCrewApi(id, o) {
    var lv = num(arg(o, 'lvl', 'level'), 0);
    gate('crewlvl', 1, 1.6, 0.6, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, mo = crewMotif(crewIdOf(id)), f = INST[mo.inst] || INST.harp, t0 = onBeat(t + 0.04, '8th', 0.3);
      duck(0.6, 1.4);
      for (var i = 0; i < 4; i++) f(STL, t0 + mo.r[i] * 0.85, R + 12 + degSemi(sc, mo.m[i]) + (i === 3 ? 12 : 0), 0.45, 0.11, RV);   // their motif, last note up an octave
      [0, 2, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.5 + i * 0.055, R + 24 + degSemi(sc, dg + (lv >= 5 ? 2 : 0)), 0.7, 0.04, RV); });
      INSTC.softStr(STL, t0 + 0.45, chordNotes(tr, '0', 64), 0.9, 0.05, RV);
    });
  }
  // a new crew member signs: pen on paper, a stamp, a warm welcome chord and their motif
  function recruitApi(id) {
    gate('recruit', 1, 2.0, 0.8, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, mo = crewMotif(crewIdOf(id)), f = INST[mo.inst] || INST.harp;
      duck(0.6, 1.8);
      for (var i = 0; i < 4; i++) noiseAt(t + i * rnd(0.06, 0.09), rnd(0.05, 0.09), { filter: 'bandpass', f1: rnd(3000, 4800), q: 2.5, vol: 0.035, attack: 0.02 }); // signature
      stamp(t + 0.42, 0.18);
      var t0 = onBeat(t + 0.62, '8th', 0.3);
      INSTC.ep(STL, t0, chordNotes(tr, '0', 62), 1.1, 0.05, RV);
      for (var j = 0; j < 4; j++) f(STL, t0 + 0.08 + mo.r[j], R + 12 + degSemi(sc, mo.m[j]), 0.5, 0.11, RV);
    });
  }
  // qualification passed (montagne, nuit, treuil, IFR, offshore, instruction...): wings pinned + a small fanfare
  var QUAL_INST = { nuit: 'glass', night: 'glass', montagne: 'alphorn', mountain: 'alphorn', treuil: 'horn', winch: 'horn', ifr: 'vibes', offshore: 'horn', instruction: 'ep' };
  function qualApi(kind) {
    var s = normId(arg(kind, 'id', 'kind')), nm = 'horn';
    for (var k in QUAL_INST) if (s.indexOf(k) >= 0) { nm = QUAL_INST[k]; break; }
    gate('qual', 2, 2.0, 0.8, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, t0 = onBeat(t + 0.18, 'beat', 0.4), f = INST[nm] || INST.horn, oc = nm === 'glass' || nm === 'vibes' ? 24 : 12;
      duck(0.55, 1.8);
      metal(t, 2600, [1, 2.3, 3.9], [0.4, 0.16, 0.06], 0.25, 0.08); click(t + 0.02, { f: 3000, q: 4, vol: 0.14, thock: 0 });   // wings pinned
      f(STL, t0, R + oc + degSemi(sc, 4), 0.28, 0.1, RV); f(STL, t0 + 0.3, R + oc + degSemi(sc, 7), 0.9, 0.11, RV);
      INSTC.softStr(STL, t0 + 0.3, chordNotes(tr, '0', 64), 1.0, 0.045, RV);
      [0, 4, 7].forEach(function (dg, i) { INST.celesta(STL, t0 + 0.42 + i * 0.06, R + 36 + degSemi(sc, dg), 0.7, 0.03, RV); });
    });
  }
  // another model on the line: tug whirr, the new machine's turbine spins briefly, a "chosen" two-note
  var MODEL_K = { mono5: 1.1, mono7: 1.05, bi8: 1, bi12: 0.92, ems: 0.95, heavy19: 0.78, sar: 0.85, alt: 1.0, vip: 0.97 };
  function fleetSwapApi(model) {
    var id = normId(arg(model, 'id', 'model')), k = MODEL_K.hasOwnProperty(id) ? MODEL_K[id] : 1;
    gate('fleet', 1, 1.6, 0.4, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale, rv = hangSend();
      noiseAt(t, 0.5, { filter: 'bandpass', f1: 260, f2: 340, q: 1.2, vol: 0.05, attack: 0.15 });                 // electric tug
      voice(180, t, 0.5, { type: 'sawtooth', to: 240, lp: 900, vol: 0.02, attack: 0.08 });
      whine(t + 0.35, 0.9, 900 * k, 2900 * k, 0.04);                                                         // a short spin of the new turbine
      noiseAt(t + 0.4, 0.8, { filter: 'bandpass', f1: 300 * k, f2: 800 * k, q: 0.7, vol: 0.04, attack: 0.5, send: rv });
      var t0 = onBeat(t + 0.75, '8th', 0.3);
      INST.vibes(STL, t0, R + 12 + degSemi(sc, 2), 0.5, 0.07, RV); INST.vibes(STL, t0 + 0.13, R + 12 + degSemi(sc, 4), 0.8, 0.075, RV);
    });
  }
  // another apron vehicle: each one starts in its own way, then a soft chime
  function busSwapApi(model) {
    var id = normId(arg(model, 'id', 'model'));
    gate('busswap', 1, 1.8, 0.4, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale;
      if (/ebus|elec/.test(id)) { whine(t, 1.1, 300, 1500, 0.03); voice(95, t, 1.0, { type: 'sine', to: 160, vol: 0.05, attack: 0.3 }); }
      else if (/snow|chenil/.test(id)) {
        busEngine(t, 1.4, [{ t: 0, rpm: 300, load: 0.6, spd: 0, vol: 0.0001 }, { t: 0.2, rpm: 1100, load: 0.8, spd: 0, vol: 0.2 }, { t: 0.7, rpm: 850, load: 0.3, spd: 0.1, vol: 0.17 }, { t: 1.4, rpm: 800, load: 0.2, spd: 0.1, vol: 0.0001 }], { pan: 0.1 });
        grains(t + 0.6, 0.7, 10, 900, 2, 0.05, sfxBus);                                                       // track links
      } else {
        var big = /bus20|bus$|vip/.test(id), lo = /4x4|van/.test(id) ? 1.15 : 1;
        busEngine(t, 1.4, [{ t: 0, rpm: 260, load: 0.5, spd: 0, vol: 0.0001 }, { t: 0.18, rpm: (big ? 1000 : 1300) * lo, load: 0.85, spd: 0, vol: 0.21 },
          { t: 0.65, rpm: (big ? 720 : 850) * lo, load: 0.25, spd: 0, vol: 0.18 }, { t: 1.4, rpm: (big ? 700 : 820) * lo, load: 0.2, spd: 0, vol: 0.0001 }], { pan: -0.1 });
        if (/4x4/.test(id)) { thump(t + 0.9, 95, 0.06, sfxBus); }
      }
      chime(t + 1.0, midi(R + 24 + degSemi(sc, 4)), 0.8, 0.05); chime(t + 1.18, midi(R + 24 + degSemi(sc, 7)), 1.0, 0.05);
    });
  }
  // maintenance played in the scene: cowlings, impact wrench / ratchet, ground run, back in service
  function mxPhase(v) {
    var s = normId(arg(v, 'phase', 'act'));
    if (/ferm|close|clos|remont/.test(s)) return 'close';
    if (/capot|ouvr|open|cowl|start|debut|deb/.test(s)) return 'open';
    if (/cliquet|ratchet/.test(s)) return 'ratchet';
    if (/point|fixe|run|turbin|moteur|engine|essai/.test(s)) return 'run';
    if (/done|fin|ok|termin|service|remis/.test(s)) return 'done';
    return 'wrench';
  }
  function groundRun(t, len, rv) {
    var f0 = 2600, w1 = O('sine', 600, t), w2 = O('sine', 380, t), wg = gainN(0), lfo = O('sine', 6, t), ld = gainN(10);
    var ns = noiseSrc(1), nlp = biq('lowpass', 500, 0.8), ng = gainN(0), am = gainN(0.4), bl = O('square', 1.5, t), blg = gainN(0), out = gainN(1), p = panner(rnd(-0.2, 0.2));
    var up = t + 2.2, dn = t + len - 1.8, end = t + len;
    w1.frequency.setValueAtTime(600, t); w1.frequency.exponentialRampToValueAtTime(f0, up); w1.frequency.setValueAtTime(f0, dn); w1.frequency.exponentialRampToValueAtTime(700, end);
    w2.frequency.setValueAtTime(380, t); w2.frequency.exponentialRampToValueAtTime(f0 * 0.63, up); w2.frequency.setValueAtTime(f0 * 0.63, dn); w2.frequency.exponentialRampToValueAtTime(440, end);
    wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(0.03, up); wg.gain.setValueAtTime(0.03, dn); wg.gain.linearRampToValueAtTime(0, end);
    ng.gain.setValueAtTime(0, t); ng.gain.setValueAtTime(0, t + 0.9); ng.gain.linearRampToValueAtTime(0.16, up); ng.gain.setValueAtTime(0.16, dn); ng.gain.linearRampToValueAtTime(0, end);   // light-off, combustion
    bl.frequency.setValueAtTime(1.5, t + 0.9); bl.frequency.linearRampToValueAtTime(11, up + 0.8); bl.frequency.setValueAtTime(11, dn); bl.frequency.linearRampToValueAtTime(2, end); // blades turning, idle
    blg.gain.setValueAtTime(0, t); blg.gain.linearRampToValueAtTime(0.35, up); blg.gain.setValueAtTime(0.35, dn); blg.gain.linearRampToValueAtTime(0, end);
    lfo.connect(ld); ld.connect(w1.detune); ld.connect(w2.detune);
    w1.connect(wg); w2.connect(wg); wg.connect(out); ns.connect(nlp); nlp.connect(am); bl.connect(blg); blg.connect(am.gain); am.connect(ng); ng.connect(out);
    if (p) { out.connect(p); p.connect(sfxBus); } else out.connect(sfxBus);
    if (rv) out.connect(rv);
    var srcs = [w1, w2, lfo, bl];
    for (var i = 0; i < srcs.length; i++) { srcs[i].start(t); srcs[i].stop(end + 0.05); }
    ns.start(t, Math.random() * 2); ns.stop(end + 0.05);
    var nodes = srcs.concat([ns, wg, ld, nlp, ng, am, blg, out]); if (p) nodes.push(p);
    cleanup(ns, nodes, false);
    click(t, { f: 2600, q: 4, vol: 0.18, thock: 300 });                                                     // starter switch
    thump(t + 1.0, 70, 0.08, sfxBus);                                                                       // light-off
  }
  function mxApi(phase) {
    var ph = mxPhase(phase);
    if (ph === 'done') { gate('mx_done', 2, 1.8, 0.8, function () { SFX.mx_done(); }); return; }
    var len = { open: 0.9, close: 0.8, wrench: 1.2, ratchet: 0.9, run: 7 }[ph];
    gate('mx_' + ph, ph === 'run' ? 1 : 0, len, ph === 'run' ? 3 : 0.25, function (t) {
      var rv = hangSend();
      switch (ph) {
        case 'open':                                                                                         // three latches, the cowling swings up on its hinge
          for (var i = 0; i < 3; i++) { click(t + i * 0.12, { f: rnd(2600, 3200), q: 4, vol: 0.13, thock: 0 }); metal(t + i * 0.12, rnd(2200, 2600), [1, 2.6], [0.3, 0.1], 0.06, 0.05); }
          noiseAt(t + 0.38, 0.4, { filter: 'bandpass', f1: 1300, f2: 900, q: 6, vol: 0.03, attack: 0.15 });          // hinge creak
          noiseAt(t + 0.4, 0.3, { filter: 'bandpass', f1: 600, f2: 400, q: 1, vol: 0.05, attack: 0.05, send: rv });   // composite panel
          thump(t + 0.72, 160, 0.06, sfxBus);
          break;
        case 'close':
          noiseAt(t, 0.25, { filter: 'bandpass', f1: 500, f2: 700, q: 1, vol: 0.04, attack: 0.12 });
          thump(t + 0.25, 130, 0.14, sfxBus); noiseAt(t + 0.25, 0.07, { filter: 'bandpass', f1: 1800, q: 2, vol: 0.06, attack: 0.002, send: rv });
          for (var j = 0; j < 3; j++) click(t + 0.42 + j * 0.11, { f: rnd(2700, 3300), q: 4, vol: 0.13, thock: 0 });
          break;
        case 'ratchet': ratchetAt(t, 0.5, sfxBus, rnd(-0.3, 0.3)); break;
        case 'run': groundRun(t, 7, rv); break;
        default: airtoolAt(t, 0.19, sfxBus, rnd(-0.3, 0.3), Math.random() < 0.5 ? [rnd(0.25, 0.35), rnd(0.5, 0.7)] : [rnd(0.6, 0.9)]); break;
      }
    });
  }
  // events that ask for a reaction: 'go' (act now), 'hit' (well done), 'miss' (too late, never punishing)
  function actPhase(v) {
    var s = normId(arg(v, 'phase'));
    if (/miss|rate|fail|echec|trop|late|timeout|perdu|non/.test(s)) return 'miss';
    if (/hit|ok|reuss|bravo|win|gagn|succ|bon|oui|yes/.test(s)) return 'hit';
    return 'go';
  }
  function actEventApi(phase) {
    var ph = actPhase(phase);
    gate('act_' + ph, ph === 'go' ? 2 : 1, 1.0, ph === 'go' ? 0.6 : 0.3, function (t) {
      var tr = curTrack(), R = tr.root, sc = tr.scale;
      if (ph === 'go') {
        duck(0.7, 0.8);
        swoosh(t, 600, 3200, 0.22, 0.05, 0);
        INST.marimba(STL, t + 0.12, R + 24 + degSemi(sc, 4), 0.3, 0.1, null); INST.marimba(STL, t + 0.22, R + 24 + degSemi(sc, 7), 0.3, 0.11, null);
        INST.glass(STL, t + 0.32, R + 36 + degSemi(sc, 0), 0.6, 0.035, RV);
      } else if (ph === 'hit') {
        var t0 = onBeat(t + 0.02, '8th', 0.2);
        duck(0.75, 0.8);
        INST.harp(STL, t0, R + 12 + degSemi(sc, 4), 0.4, 0.1, RV); INST.harp(STL, t0 + 0.07, R + 12 + degSemi(sc, 7), 0.4, 0.1, RV); INST.harp(STL, t0 + 0.14, R + 24, 0.7, 0.11, RV);
        coin(t0 + 0.16, 0.13, sfxBus);
      } else {
        INST.piano(STL, t, R + 12 + degSemi(sc, 4), 0.5, 0.06, RV); INST.piano(STL, t + 0.2, R + 12 + degSemi(sc, 2), 0.9, 0.05, RV);
      }
    });
  }
  // =====================================================================================================
  // v7.5 SOUNDS (n°36 flight phases, n°49 blade balancing): phase(name, opts), vib(level), cue('balance_ok').
  // Discreet by design (Julien is a helicopter technician and found loud / repetitive audio tiring): no music,
  // no duck for the phases, peaks well under the v6 take-off, everything on the "effets" bus, cut by the mute.
  // =====================================================================================================
  // gate WITHOUT pending: these sounds follow what is on screen, so while the iOS context is still locked they
  // are simply dropped (nothing queued, nothing thrown)
  function gateNow(key, prio, len, gap, fn) {
    if (!ctx || muted || !ready()) return false;
    var t = now();
    if (apiLast[key] != null && t - apiLast[key] < gap) return false;
    if (!takeVoice(len, prio)) return false;
    apiLast[key] = t;
    fn(t + 0.006);
    return true;
  }
  var PH_LEN = { start: 3.4, spool: 2.8, hover: 2.4, transition: 3.0, land: 3.2, shutdown: 4.0 }, PH_GAP = 1.5;
  function phaseName(v) {
    var s = normId(arg(v, 'name', 'phase'));
    if (!s) return null;
    if (/shut|arret|extinc|coupur|stop|cut ?off/.test(s)) return 'shutdown';
    if (/spool|regime|montee|run ?up|accel/.test(s)) return 'spool';
    if (/hover|station|vol stat/.test(s)) return 'hover';
    if (/trans|depart|decol|takeoff|take off|nose|nez/.test(s)) return 'transition';
    if (/land|pose|atter|arriv|approche|touch/.test(s)) return 'land';
    if (/start|demar|lance|allum|light/.test(s)) return 'start';
    return null;
  }
  // rotor / turbine pitch factor of the machine: small singles turn faster, heavies are deeper
  function phaseK(m) {
    var id = normId(m);
    if (!id) return 1;
    if (MODEL_K.hasOwnProperty(id)) return MODEL_K[id];
    if (/heavy|lourd|super/.test(id)) return 0.8;
    if (/mono|single|leger|light/.test(id)) return 1.08;
    return 1;
  }
  // fade-in / fade-out envelope over u (0..1)
  function phEnv(u, a, r) { return Math.min(1, u / a, (1 - u) / r); }
  function phaseApi(name, opts) {
    var ph = phaseName(name);
    if (!ph) return false;
    if (typeof opts === 'number') opts = { vol: opts };
    var v = clamp(num(arg(opts, 'vol', 'volume'), 1), 0, 1), far = clamp(num(arg(opts, 'far', 'distance'), 0), 0, 1);
    var pn = clamp(num(arg(opts, 'pan'), 0), -1, 1), k = clamp(phaseK(arg(opts, 'model', 'id')), 0.7, 1.2);
    var g = v * (1 - 0.55 * far), G = 0.34 * g, lpK = 1 - 0.6 * far, dur = PH_LEN[ph];
    if (g <= 0.001) return false;
    return gateNow('phase_' + ph, 1, dur, PH_GAP, function (t) {
      var sh = function (at, d, fn) { return heliShot(at, d, function (u, tt) { var s = fn(u, tt); s.dop = (s.dop || 1) * k; s.lp = (s.lp || 8000) * lpK; s.pan = clamp((s.pan || 0) + pn, -1, 1); return s; }, 0.05); };
      switch (ph) {
        case 'start':                                                                                      // starter switch, starter-generator, igniters, light-off
          click(t, { f: 2600, q: 4, vol: 0.12 * g, thock: 300 });
          voice(110, t + 0.05, 1.9, { type: 'sawtooth', to: 290, glide: 1.8, lp: 650, vol: 0.026 * g, attack: 0.3, sustain: 0.85 });
          whine(t + 0.05, 2.2, 650 * k, 2300 * k, 0.02 * g);
          for (var i = 0; i < 8; i++) click(t + 0.4 + i * 0.13, { f: 5200, q: 6, vol: 0.03 * g, thock: 0, len: 0.008 });
          thump(t + 1.4, 60, 0.08 * g);                                                                    // light-off
          noiseAt(t + 1.4, 1.8, { filter: 'lowpass', f1: 280, f2: 900, q: 0.7, vol: 0.06 * g, attack: 0.6 });
          sh(t + 0.9, dur - 0.9, function (u) {                                                             // N1 climbs, blades start to turn slowly
            return { rpm: 0.03 + 0.25 * u * u, n1: 0.15 + 0.45 * u, load: 0.05, vol: G * 0.75 * phEnv(u, 0.3, 0.15), lp: 5000 };
          });
          break;
        case 'spool':                                                                                      // run-up to flight RPM: the beat speeds up, whine climbs
          whine(t, dur - 0.1, 2300 * k, 5200 * k, 0.012 * g);
          sh(t, dur, function (u) {
            var e = 1 - Math.pow(1 - u, 1.6);
            return { rpm: 0.3 + 0.7 * e, n1: 0.6 + 0.37 * e, load: 0.08 + 0.1 * e, vol: G * (0.8 + 0.3 * e) * phEnv(u, 0.12, 0.12), lp: 5000 + 3000 * e };
          });
          break;
        case 'hover':                                                                                      // steady hover in ground effect, gentle collective trims
          noiseAt(t + 0.2, dur - 0.3, { filter: 'lowpass', f1: 420, q: 0.6, vol: 0.045 * g, attack: 0.6 }); // downwash
          sh(t, dur, function (u) {
            return { rpm: 1, n1: 0.96, load: 0.68 + 0.07 * Math.sin(u * 7.5), vol: G * phEnv(u, 0.15, 0.2), lp: 7000 };
          });
          break;
        case 'transition': {                                                                               // nose down, more power, translational lift, away
          var dir = pn ? (pn > 0 ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
          sh(t, dur, function (u) {
            var a = Math.max(0, (u - 0.35) / 0.65), lift = Math.exp(-Math.pow((u - 0.3) / 0.09, 2));
            return { rpm: 1, n1: 0.97 + 0.03 * Math.min(1, u / 0.25), load: 0.7 + 0.35 * Math.min(1, u / 0.25) + 0.25 * lift - 0.35 * a,
              vol: G * 0.9 * phEnv(u, 0.1, 0.25) * (1 - 0.6 * a), lp: 8000 - 5000 * a, pan: dir * 0.6 * a, dop: 1 - 0.04 * a };
          });
          break;
        }
        case 'land':                                                                                       // approach, flare (blade slap), skids touch, collective down
          sh(t, dur, function (u) {
            var appr = Math.min(1, u / 0.5), flare = Math.exp(-Math.pow((u - 0.55) / 0.08, 2)), down = u > 0.72 ? Math.min(1, (u - 0.72) / 0.12) : 0;
            return { rpm: 1 - 0.03 * down, n1: 0.97 - 0.1 * down, load: 0.6 + 0.55 * flare - 0.45 * down, vol: G * (0.35 + 0.65 * appr) * phEnv(u, 0.2, 0.15),
              lp: 2200 + 5800 * appr, dop: 1.03 - 0.03 * appr };
          });
          thump(t + dur * 0.72, 72, 0.07 * g);                                                             // skids on the pad
          noiseAt(t + dur * 0.72, 0.25, { filter: 'bandpass', f1: 700, f2: 450, q: 1.2, vol: 0.03 * g, attack: 0.01 });
          click(t + dur * 0.72 + 0.05, { f: 1300, q: 3, vol: 0.04 * g, thock: 0 });                         // skid cross-tube creak
          break;
        case 'shutdown':                                                                                   // throttle to cut-off, N1 runs down, blades slow
          click(t, { f: 2000, q: 3, vol: 0.09 * g, thock: 200 });
          whine(t + 0.05, 2.4, 5000 * k, 900 * k, 0.012 * g);
          sh(t, dur, function (u) {
            var n = Math.exp(-u * 5), r = Math.exp(-u * 1.9);
            return { rpm: 0.05 + 0.95 * r, n1: 0.95 * n, load: 0.06, vol: G * 1.1 * Math.min(1, u / 0.08) * Math.pow(1 - u, 0.8), lp: 2500 + 5000 * r };
          });
          break;
      }
    });
  }
  // ---- 1/rev vibration hum (rotor out of track / balance): airframe rumble beating at the rotor frequency ----
  var vibH = null, vibLvl = 0, vibWant = false, vibHz = 5.6, vibOffT = null, vibCall = 0;
  var VIB_G = 0.15;
  function vibStart() {
    var t = now() + 0.01;
    var ns = noiseSrc(1), nbp = biq('bandpass', 120, 0.8), ng = gainN(1.0);
    var buzz = O('sawtooth', 36, t), blp = biq('lowpass', 360, 0.9), pre = gainN(2.2), sh = ctx.createWaveShaper(), bg = gainN(0.32);
    sh.curve = softCurve;
    var rbp = biq('bandpass', 1150, 3), rg = gainN(0);                                                    // panel / cowling rattle (grows with level)
    var am = gainN(0.4), lfo = O('sine', vibHz, t), ld = gainN(0.6), out = gainN(0);
    ns.connect(nbp); nbp.connect(ng); ng.connect(am);
    buzz.connect(blp); blp.connect(pre); pre.connect(sh); sh.connect(bg); bg.connect(am);
    ns.connect(rbp); rbp.connect(rg); rg.connect(am);
    lfo.connect(ld); ld.connect(am.gain);                                                                  // 1/rev amplitude beat
    am.connect(out); out.connect(sfxBus);
    ns.start(t, Math.random() * 2); buzz.start(t); lfo.start(t);
    var srcs = [ns, buzz, lfo], nodes = srcs.concat([nbp, ng, blp, pre, sh, bg, rbp, rg, am, ld, out]);
    cleanup(ns, nodes, false);
    vibH = { srcs: srcs, out: out.gain, rat: rg.gain, lfo: lfo.frequency };
    lastSoundAt = t;
  }
  function vibStop(fast) {
    var h = vibH; vibH = null;
    if (vibOffT) { clearTimeout(vibOffT); vibOffT = null; }
    if (!h || !ctx) return;
    var t = now() + 0.005;
    try { h.out.cancelScheduledValues(t); h.out.setValueAtTime(h.out.value, t); h.out.setTargetAtTime(0, t, fast ? 0.04 : 0.15); } catch (e) { /* ignore */ }
    for (var i = 0; i < h.srcs.length; i++) { try { h.srcs[i].stop(t + (fast ? 0.3 : 0.9)); } catch (e) { /* ignore */ } }
  }
  function vibApply() {
    if (!ctx) return;
    if (!vibWant || vibLvl <= 0) {
      if (vibH) {
        var t0 = now() + 0.005;
        setP(vibH.out, 0, t0, 0.3); setP(vibH.rat, 0, t0, 0.3);
        if (!vibWant) vibStop(false);
        else if (!vibOffT) vibOffT = setTimeout(function () { vibOffT = null; if (vibLvl <= 0) vibStop(false); }, 2500);
      }
      return;
    }
    if (vibOffT) { clearTimeout(vibOffT); vibOffT = null; }
    if (!vibH) { if (muted || !ready()) return; vibStart(); }
    var t = now() + 0.005, l = vibLvl;
    setP(vibH.out, VIB_G * Math.pow(l, 0.8), t, 0.35);                                                   // follows the level smoothly
    setP(vibH.rat, 0.5 * l * l, t, 0.35);
    setP(vibH.lfo, vibHz, t, 0.2);
    lastSoundAt = t;
  }
  function vibApi(level, opts) {
    vibCall = Date.now();
    var lv = arg(level, 'level', 'vib');
    var hz = num(arg(opts, 'hz', 'rev'), NaN);
    if (isFinite(hz)) vibHz = clamp(hz, 4, 8);
    if (lv == null) { vibWant = false; vibLvl = 0; vibStop(false); return 0; }
    var n = num(lv, 0);
    if (lv === true) n = 1;
    vibWant = true; vibLvl = clamp(n, 0, 1);
    vibApply();
    return vibLvl;
  }
  var A = window.HTAudio = {
    init: safe(function () {
      // B2: iOS 17+ "playback" session: the game is heard even with the silent switch on, and survives interruptions
      try { var as = navigator.audioSession; if (as && as.type !== 'playback') as.type = 'playback'; } catch (e) { /* ignore */ }
      if (!ctx && !build()) return;
      if (!muted) {
        selfSusp = false;
        resumeCtx();
        // iOS unlock: a 1-sample silent buffer inside the user gesture (repeated on touchend / click by unlock())
        var b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.onended = function () { try { b.disconnect(); } catch (e) { /* ignore */ } }; b.start(0); try { b.stop(ctx.currentTime + 0.05); } catch (e) { /* ignore */ }
      }
      applyMenu();
      startEngine();
      ambStart();
      applyRotor();
      if (winchWant) winchSet(true);
      if (vibWant) vibApply();
      for (var k in evActive) if (evActive[k].F.loop) evLoopStart(k, evActive[k].F);
    }),
    winch: safe(function (on) { winchSet(on); }),
    play: safe(playName),
    cue: safe(doCue),
    setScene: safe(setScene),
    setTheme: safe(function (t) { setScene({ theme: t }); }),
    setMuted: safe(function (b) {
      var was = muted;
      muted = !!b;
      if (!ctx) return;
      ramp(master.gain, muted ? 0 : vol.master, 0.1);
      if (muted) {
        ambStop(); stopAllMusic(); evLoopsStopAll(); if (winchH) winchStop(); if (vibH) vibStop(true); pending = null;
        lastSoundAt = now();                                         // B8: the context is suspended ~0.5 s later
      } else {
        if (was || selfSusp) wake();
        ambStart(); if (winchWant) winchSet(true); if (vibWant) vibApply();
        for (var k in evActive) if (evActive[k].F.loop) evLoopStart(k, evActive[k].F);
      }
    }),
    setMusic: safe(function (b) { setMusicOn(b); }),
    rotor: safe(function (level) {
      rotorLevel = clamp(num(level, 0), 0, 1);
      if (ctx && rotorLevel > 0 && selfSusp && !muted) wake();
      applyRotor();
    }),
    setAmbience: safe(function (b) {
      ambOn = !!b;
      if (!ctx) return;
      if (ambOn && selfSusp && !muted) wake();
      if (ambOn) ambStart(); else ambStop();
    }),
    // ---- v6 ----
    buy: safe(buyApi),
    buyRelease: safe(buyRelease),
    milestone: safe(milestoneApi),
    combo: safe(comboApi),
    cashTier: safe(cashTierApi),
    record: safe(recordApi),
    achievement: safe(achievementApi),
    offline: safe(offlineApi),
    event: safe(eventApi),
    alert: safe(alertApi),
    countdown: safe(countdownApi),
    daily: safe(dailyApi),
    crew: safe(crewApi),
    deco: safe(decoApi),
    has: safe(function (name) {
      if (name == null) return false;
      var n = str(name);
      return SFX.hasOwnProperty(n) || CUE.hasOwnProperty(n) || (A.hasOwnProperty(n) && typeof A[n] === 'function' && n.charAt(0) !== '_') || EVF.hasOwnProperty(n) || !!evFamily(n);
    }),
    setVolume: safe(setVolume),
    getVolume: safe(getVolume),
    setProgress: safe(setProgress),
    priority: safe(priorityApi),
    duckFor: safe(duckForApi),
    // ---- v7 ----
    season: safe(seasonApi),
    story: safe(storyApi),
    shutter: safe(shutterApi),
    hangar: safe(hangarApi),
    aircraft: safe(aircraftApi),
    mission: safe(missionApi),
    regular: safe(regularApi),
    gift: safe(giftApi),
    cat: safe(catApi),
    coffee: safe(coffeeApi),
    challenge: safe(challengeApi),
    tutorial: safe(tutorialApi),
    livery: safe(liveryApi),
    // ---- v7.1 ----
    getMix: safe(getMix),
    setMix: safe(setMix),
    toggleMusic: safe(function () { return setMusicOn(!musicOn); }),
    musicOn: safe(function () { return musicOn; }),
    load: safe(loadApi),
    sling: safe(slingApi),
    crewXp: safe(crewXpApi),
    levelUpCrew: safe(levelUpCrewApi),
    recruit: safe(recruitApi),
    qual: safe(qualApi),
    fleetSwap: safe(fleetSwapApi),
    busSwap: safe(busSwapApi),
    mx: safe(mxApi),
    actEvent: safe(actEventApi),
    // ---- v7.5 ----
    phase: safe(phaseApi),
    vib: safe(vibApi),
    getState: safe(function () {
      var ev = []; for (var k in evActive) ev.push(k);
      if (ctx) { var tn = now(); for (var i = vEnds.length - 1; i >= 0; i--) if (vEnds[i].e <= tn) vEnds.splice(i, 1); }
      return { theme: scene.theme, menu: scene.menu, intensity: +sm.I.toFixed(3), boost: +sm.B.toFixed(3), urgent: +sm.U.toFixed(3), winch: !!winchH, energy: energy(),
        track: main ? main.name : null, piece: main ? PIECE_NAMES[main.tr.piece] || main.tr.piece : null, bside: main ? !!main.tr.bside : false,
        section: main ? main.sec : null, bar: main ? main.bar : null, variant: main ? main.vr : null, era: main ? main.tr.era : eraFor(scene.theme),
        tod: main ? main.tr.tod : todPhase(), key: main ? main.tr.root : null, mode: main ? scName(main.tr.scale) : null,
        silence: silence ? Math.max(0, +(silence.until - (ctx ? now() : 0)).toFixed(1)) : 0, players: players.length,
        musicVoices: mVoices, musicDrops: mDrops, musicTight: mTight, stingVoices: sVoices, sfxVoices: vEnds.length, alert: alertLevel(), mood: mood, events: ev, eventLayers: evLoops.length,
        night: +sm.N.toFixed(3), weather: scene.weather, fog: +sm.F.toFixed(3), wxLayer: WXL ? WXL.kind : null, crickets: !!NL,
        volume: getVolume(), mix: getMix(), calm: calm, muted: muted, music: musicOn, suspended: selfSusp, errors: errCount,
        history: musHist.slice(-12).map(function (h) { return (PIECE_NAMES[h.piece] || h.piece) + ':' + h.sec + h.v; }),
        season: (function () { var c = seasCur(); return c ? c.id : null; })(), fest: (function () { var c = seasCur(); return c ? c.fest : null; })(),
        seasonMode: seas.mode, seasonLayer: SL ? SL.key : null, hangar: hang.on, hangarMix: +sm.H.toFixed(3), hangarLayer: !!HL,
        ctx: ctx ? ctx.state : 'none' };
    }),
    // test hooks (offline rendering / diagnostics); harmless in production
    _test: {
      attach: function (offlineCtx) { if (ctx) return false; build(offlineCtx); ambStart(); applyMenu(); return true; },
      tick: tick,
      warnings: PARSE_WARN,
      errors: errLog,
      sfxNames: function () { return Object.keys(SFX); },
      cueNames: function () { return Object.keys(CUE); },
      eventFamilies: function () { return Object.keys(EVF); },
      family: function (id) { return evFamily(id); },
      forceSilence: function () { if (main) main.total = main.silAfter; },
      endSilence: function () { if (silence) silence.until = 0; },
      pieces: function () { return Object.keys(TRACKS); },
      themes: THEMES.slice(),
      calm: function (b) { if (b != null) { calm = !!b; if (main) { fadeOut(main, now(), 0.5); main = null; silence = null; } } return calm; }
    }
  };
})();
