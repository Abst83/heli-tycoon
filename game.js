/* Heli Tycoon — moteur du jeu (logique pure, sans DOM).
   Chaîne de production par base : LIGNES (hélicos qui ramènent des passagers sur leur hélisurface)
   -> NAVETTE (gros porteur qui fait la tournée des hélisurfaces et ramène tout au terminal)
   -> TERMINAL (comptoirs qui transforment les passagers en argent).
   Tout est compté en euros de valeur. Utilisable dans le navigateur (window.HTG) et dans Node (module.exports). */
(function (root) {
'use strict';

// ===================== RÉGLAGES (zone modifiable pour l'équilibrage) =====================
const CFG = {
  // lignes : index 0..9 (×12 puis ×40 puis ×6 d'une ligne à la suivante ; coût de niveau = 8× la valeur, ouverture = 1000× la valeur)
  rv: [5, 60, 2400, 9.6e4, 3.84e6, 2.304e7, 1.3824e8, 8.2944e8, 4.97664e9, 2.985984e10],             // valeur par hélico et par vol au niveau 1
  rc: [5, 480, 1.92e4, 7.68e5, 3.072e7, 1.8432e8, 1.10592e9, 6.63552e9, 3.981312e10, 2.3887872e11],  // coût du niveau 2
  ru: [0, 300, 6e5, 1.5e7, 6e8, 5e9, 1.3824e11, 8.2944e11, 4.97664e12, 2.985984e13],             // coût d'ouverture de la ligne (lignes 4-6 adoucies : une étape nouvelle chaque minute avant le 1er agrandissement)
  rg: 1.115,             // raison du coût de niveau des lignes
  rTime: 3.5,            // durée d'un aller-retour (s)
  mile: [10], // paliers : production ×2 à chacun (10, puis tous les 25 niveaux à l'infini ; tableau complété plus bas)
  mileStep: 25, bigEvery: 250, bigMul: 5, // v6 : « Grand palier » ×5 tous les 250 niveaux
  heliAt: [1, 10, 25, 50, 100, 200, 400, 600],                     // un hélico de plus à chacun de ces niveaux
  // navette (paliers serrés jusqu'à 150 puis espacés : la navette devient un vrai mur en fin de partie)
  sc0: 120, sg: 1.04, scc: 15, scg: 1.125, shRow: 1, shLoad: .5,
  shMile: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 440, 480, 520, 560, 600, 640, 680, 720, 760, 800],
  // terminal
  tc0: 75, tg: 1.038, tcc: 15, tcg: 1.122, tTime: 2,
  teMile: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 175, 200, 225, 250, 275, 300, 325, 350, 375, 400, 440, 480, 520, 560, 600, 640, 680, 720, 760, 800],
  maxLevel: 1e7, // pas de plafond : progression infinie
  // chefs d'équipe : coût = premier coût de la ligne × mgrK (navette/terminal : scc × mgrS)
  mgrK: 700, mgrS: 40, mgr1: 15, mgr2: 4000, // mgr1 : le chef de la ligne 1 coûte 15 € (première automatisation en quelques secondes) ; mgr2 : chef de la ligne 2 (× échelle de la base)
  // agrandissement (prestige de base)
  pCost: 6e10, pGrow: 100, pMul: 5, baseRoutes: 6, // 6 lignes avant le 1er agrandissement, +1 par agrandissement
  pKnee: 4, pMulLate: 8, pGrowLate: 26, pQ: 0, pKnee2: 60, pMulLate2: 3, pGrowLate2: 5.6, // phase 2 : au-delà de 60 agrandissements d'une base, ×3 de gain pour ×5,6 de coût (même rapport coût/gain, ordres de grandeur deux fois plus lents)
  // v6 : au-delà de 4 agrandissements, ×8 de gain pour ×16 de coût, plus un terme doux 10^(pQ·q²) (q = agrandissements après le genou) : ralentissement progressif, jamais de mur
  baseReqPres: [0, 6, 15, 23, 29, 33],     // v6 : agrandissements de la base précédente exigés pour ouvrir la base k
  baseDay: [0, 0, 3, 8, 18, 35],           // v6 phase 2 : « licence d'exploitation » — jours calendaires depuis le début de la partie avant la PREMIÈRE ouverture de la base k (jamais exigé à nouveau après une Concession)
  concDay: 38,                             // v6 phase 2 : jours depuis le début avant la PREMIÈRE Concession (licence de concession)
  // bases : facteur d'échelle et coût d'ouverture (payé avec l'argent de la base précédente)
  baseF: [1, 1e4, 1e8, 1e12, 1e16, 1e20],
  baseOpen: [0, 3e15, 3e22, 1e30, 3e37, 1e45],
  boostMul: 2, boostDur: 60, boostCd: 300,
  offlineCap: 8 * 3600,
  // ===== MÉTA : lingots d'or, contrats, boutique, rang de pilote =====
  ingAch: 3,           // lingots par succès débloqué
  ingTier: 1,          // lingots tous les 3 records de palier ×2 (record de la base, garde la mémoire entre agrandissements)
  ingTierEvery: 3,
  ingVip: 1,           // lingots par client VIP doré attrapé
  ingDaily: 2, ingDailyStreak: 1, // bonus du jour : 2 + 1 par jour de série (série plafonnée à 7)
  ctSlots: 3,          // contrats actifs en même temps
  ctTmin: 120, ctTmax: 420, // durée visée d'un contrat (s) selon la progression du joueur
  ctIng: 2,            // lingots de base d'un contrat (+1 par tranche de 240 s visées, +1 tous les 12 rangs)
  ctRefill: 300,       // un emplacement de contrat se remplit 5 min après une réclamation
  ctBoostP: 0.2,       // probabilité d'un boost temporaire en récompense (×2, parfois ×3) ; ne se cumule pas
  ctReroll: 300,       // délai (s) entre deux changements de contrat gratuits
  rk0: 110, rkG: 1.2, rkKnee: 20, rkP: 4.5, // XP du rang r -> r+1 : rk0 × rkG^(r-1) jusqu'au rang 20, puis loi de puissance (rangs infinis, sans mur)
  rkBonus: 0.01,       // +1 % de revenus par rang
  xpTrip: 1, xpLvl: 2, xpLvlCap: 200, xpHire: 15, xpOpen: 25, xpPres: 150, xpBase: 400, xpVip: 10, xpCt: 15,
  turboMul: 3, turboDur: 900,
  adDur: 3600, adCap: 14400, // v6 : plus de pub. S.adUntil = réserve de « ×2 » gagnée en jeu (coffres, jalons, événements), 4 h au plus
  chestAds: 0, chestIng: 5,  // v6 : coffres vidéo supprimés (stubs sûrs)
  rushMul: 3,                // rush VIP : tout ×3
  valG: 1.6,                 // valise de billets : prix × 1,6 à chaque achat du jour
  // Concession (prestige global) v6 : Étoiles = floor(concA × 10^(concP × (log10(gains de la partie) − concK))), +concBonus de revenus par Étoile
  concA: 12, concP: 0.08, concK: 132, concBonus: 0.1, concPres: 20, concPresStep: 4, concBarA: 220, concBarW: 72, concGam: 1, // phase 2 : près du plafond des nombres (log10 > concBarA), chaque ordre de grandeur gagné compte de plus en plus pour les Étoiles : la Concession ne se bloque jamais
  // v6 phase 2 : concK 38 → 132 (l'économie sans mur monte plus haut avant la 1re Concession) ; les parties qui ont déjà signé gardent S.concK = 38
  softAt: 250, softW: 40,    // amortissement doux des revenus au-delà de 1e250 (asymptote 1e290 : jamais d'∞)
  achTBonus: 0.01,           // +1 % de revenus par palier de succès infini
  // boutique : prix = c0 × g^niveau (en lingots) ; max = niveau maximal (Infinity = infini)
  shop: [
    { id: 'rev', n: 'Réacteurs plaqués or', d: 'Revenus ×1,25 dans toutes les bases', c0: 25, g: 2.2, max: Infinity, mul: 1.25 },
    { id: 'hq', n: 'Siège social', d: 'Revenus +5 % (multiplicatif) dans toutes les bases', c0: 100, g: 1.6, max: Infinity, mul: 1.05 },
    { id: 'radio', n: 'Radio d\'exploitation', d: 'Événements heureux +10 % plus fréquents, contretemps 10 % plus courts', c0: 40, g: 2, max: 5 },
    { id: 'slot', n: 'Bureau des contrats', d: '+1 emplacement de contrat', c0: 150, g: 4, max: 2 },
    { id: 'spd', n: 'Rotors carbone', d: 'Hélicos et minibus 10 % plus rapides', c0: 6, g: 2, max: 20 },
    { id: 'bst', n: 'Chronos de chef', d: 'Tous les boosts durent 25 % plus longtemps', c0: 4, g: 1.8, max: 12 },
    { id: 'off', n: 'Hangar de nuit', d: '+2 h de gains appli fermée', c0: 5, g: 1.8, max: 8 },
    { id: 'chf', n: 'École des chefs', d: 'Chefs 15 % moins chers', c0: 3, g: 1.75, max: 15 },
    { id: 'vip', n: 'Radar VIP', d: 'VIP dorés 20 % plus fréquents et 10 % plus généreux', c0: 4, g: 1.8, max: 10 }
  ],
  instant: [
    { id: 'cash', n: 'Valise de billets', d: '4 h de revenus de cette base, tout de suite', c: 8, h: 4 },
    { id: 'turbo', n: 'Turbo ×3', d: 'Tout rapporte ×3 pendant 15 min (se cumule en durée)', c: 10 }
  ]
};

// ===== LIVRÉES (collection de peintures) : 6 séries × 4 ; schémas génériques originaux (aucune couleur d'opérateur réel) =====
// pat : solid | band | chevron | split | swoosh | checker | cheat ; pal.a = fuselage, pal.b = motif, pal.c = filet / accent
// src : provenance affichée sous le cadenas ; p : prix en lingots (achetable) ; r : rang qui l'offre ; def : garde les couleurs d'origine de la ligne
CFG.liv = [
  { id: 'std', set: 'classique', n: 'Usine', pat: 'solid', pal: { a: '#f4f1ea', b: '#1d2b44', c: '#e4580b' }, src: 'Offerte', def: true },
  { id: 'alp', set: 'classique', n: 'Alpin', pat: 'band', pal: { a: '#f4f1ea', b: '#b3262d', c: '#1d2b44' }, src: 'Offerte' },
  { id: 'mer', set: 'classique', n: 'Riviera', pat: 'swoosh', pal: { a: '#ffffff', b: '#1f7fb6', c: '#f2c14e' }, src: 'Offerte' },
  { id: 'gt', set: 'classique', n: 'Grand tourisme', pat: 'cheat', pal: { a: '#1d2b44', b: '#c9a227', c: '#f4f1ea' }, src: 'Boutique · 40 lingots', p: 40 },
  { id: 'hvd', set: 'secours', n: 'Damier haute visibilité', pat: 'checker', pal: { a: '#f4f1ea', b: '#d7261e', c: '#f6c800' }, src: 'Tous les 10 sauvetages' },
  { id: 'rbl', set: 'secours', n: 'Rouge et blanc', pat: 'split', pal: { a: '#d7261e', b: '#f4f1ea', c: '#1d2b44' }, src: 'Tous les 10 sauvetages' },
  { id: 'sarj', set: 'secours', n: 'Secours jaune', pat: 'band', pal: { a: '#f6c800', b: '#1d2b44', c: '#d7261e' }, src: 'Tous les 10 sauvetages' },
  { id: 'mto', set: 'secours', n: 'Orange montagne', pat: 'chevron', pal: { a: '#f06a1c', b: '#f4f1ea', c: '#1d2b44' }, src: 'Tous les 10 sauvetages' },
  { id: 'apr', set: 'atelier', n: 'Apprêt nu', pat: 'solid', pal: { a: '#9aa39a', b: '#7d867e', c: '#c7cdc8' }, src: 'Tous les 10 agrandissements' },
  { id: 'alu', set: 'atelier', n: 'Métal poli', pat: 'solid', pal: { a: '#c9ced3', b: '#9aa1a8', c: '#eef1f3' }, src: 'Tous les 10 agrandissements' },
  { id: 'ess', set: 'atelier', n: 'Vol d\'essai', pat: 'split', pal: { a: '#f4f1ea', b: '#ff6a13', c: '#1d2b44' }, src: 'Tous les 10 agrandissements' },
  { id: 'mus', set: 'atelier', n: 'Bicolore musée', pat: 'cheat', pal: { a: '#e9dcc0', b: '#7a1f1f', c: '#c9a227' }, src: 'Tous les 10 agrandissements' },
  { id: 'prt', set: 'saisons', n: 'Printemps', pat: 'swoosh', pal: { a: '#f4f1ea', b: '#6fbf73', c: '#f2a6c0' }, src: 'Rang 15', r: 15 },
  { id: 'ete', set: 'saisons', n: 'Été', pat: 'band', pal: { a: '#ffd166', b: '#ef476f', c: '#118ab2' }, src: 'Rang 30', r: 30 },
  { id: 'aut', set: 'saisons', n: 'Automne', pat: 'chevron', pal: { a: '#7f3b08', b: '#e08214', c: '#fdb863' }, src: 'Rang 45', r: 45 },
  { id: 'hiv', set: 'saisons', n: 'Hiver', pat: 'split', pal: { a: '#eaf2f8', b: '#5b8db8', c: '#1d2b44' }, src: 'Rang 60', r: 60 },
  { id: 'gbr', set: 'rangs', n: 'Galon bronze', pat: 'cheat', pal: { a: '#1d2b44', b: '#b0713a', c: '#f4f1ea' }, src: 'Rang 10', r: 10 },
  { id: 'gar', set: 'rangs', n: 'Galon argent', pat: 'cheat', pal: { a: '#1d2b44', b: '#c0c6cc', c: '#f4f1ea' }, src: 'Rang 25', r: 25 },
  { id: 'gor', set: 'rangs', n: 'Galon or', pat: 'band', pal: { a: '#111821', b: '#d4af37', c: '#f4f1ea' }, src: 'Rang 50', r: 50 },
  { id: 'gpl', set: 'rangs', n: 'Galon platine', pat: 'swoosh', pal: { a: '#0f1620', b: '#e5e4e2', c: '#7fd1ff' }, src: 'Rang 100', r: 100 },
  { id: 'nui', set: 'prestige', n: 'Nuit étoilée', pat: 'swoosh', pal: { a: '#0b1430', b: '#3a5a9a', c: '#ffd84d' }, src: 'Prestige · 400 lingots', p: 400 },
  { id: 'crb', set: 'prestige', n: 'Carbone', pat: 'checker', pal: { a: '#222629', b: '#3a4045', c: '#e4580b' }, src: 'Prestige · 400 lingots', p: 400 },
  { id: 'nac', set: 'prestige', n: 'Nacre', pat: 'split', pal: { a: '#f7f3ec', b: '#d8cfc2', c: '#b48a5a' }, src: 'Prestige · 400 lingots', p: 400 },
  { id: 'flm', set: 'prestige', n: 'Flamme', pat: 'chevron', pal: { a: '#1a1a1a', b: '#e4580b', c: '#ffd166' }, src: 'Prestige · 400 lingots', p: 400 }
];
// v6 : séries « Événements » (gagnées en vivant des événements), « Calendrier » (jalons J3/J14/J30/J100), « Semaines » (séries hebdo du brief), « Bases » (10 agrandissements)
CFG.liv.push(
  { id: 'cin', set: 'evenements', n: 'Cinéma', pat: 'band', pal: { a: '#141414', b: '#c9a227', c: '#b3262d' }, src: '3 tournages de film' },
  { id: 'col', set: 'evenements', n: 'Collection', pat: 'cheat', pal: { a: '#e9dcc0', b: '#2f4f3a', c: '#c9a227' }, src: 'Hélico de collection' },
  { id: 'pho', set: 'evenements', n: 'Photo aérienne', pat: 'split', pal: { a: '#f4f1ea', b: '#2b2d42', c: '#ef8354' }, src: '3 vols photo' },
  { id: 'evr', set: 'evenements', n: 'Toit du monde', pat: 'chevron', pal: { a: '#eaf2f8', b: '#5b3a8a', c: '#f2c14e' }, src: 'Posé au sommet de l\'Everest' },
  { id: 'jdb', set: 'evenements', n: 'Journal de bord', pat: 'swoosh', pal: { a: '#f3ead8', b: '#7a4b2a', c: '#2c5f7c' }, src: '30 événements différents' },
  { id: 'aub', set: 'calendrier', n: 'Aube', pat: 'swoosh', pal: { a: '#fbe3c8', b: '#e07a5f', c: '#3d405b' }, src: 'Jalon J3' },
  { id: 'qnz', set: 'calendrier', n: 'Lavande', pat: 'band', pal: { a: '#f4f1ea', b: '#8e7cc3', c: '#4a4e69' }, src: 'Jalon J14' },
  { id: 'moi', set: 'calendrier', n: 'Céladon', pat: 'split', pal: { a: '#d8e8df', b: '#2a6f6b', c: '#c9a227' }, src: 'Jalon J30' },
  { id: 'cent', set: 'calendrier', n: 'Centenaire', pat: 'cheat', pal: { a: '#0f1620', b: '#c9a227', c: '#e9dcc0' }, src: 'Jalon J100' },
  { id: 'sm1', set: 'semaines', n: 'Terracotta', pat: 'band', pal: { a: '#f4f1ea', b: '#c0583b', c: '#2b2d42' }, src: 'Semaine complète du brief' },
  { id: 'sm2', set: 'semaines', n: 'Sauge', pat: 'swoosh', pal: { a: '#eef2ea', b: '#7d9a78', c: '#3b4a3f' }, src: 'Semaine complète du brief' },
  { id: 'sm3', set: 'semaines', n: 'Bleu de Prusse', pat: 'chevron', pal: { a: '#f4f1ea', b: '#1f3a5f', c: '#d4af37' }, src: 'Semaine complète du brief' },
  { id: 'sm4', set: 'semaines', n: 'Prune', pat: 'split', pal: { a: '#5b2a45', b: '#f3e6ea', c: '#c9a227' }, src: 'Semaine complète du brief' },
  { id: 'bcz', set: 'bases', n: 'Riviera dorée', pat: 'swoosh', pal: { a: '#ffffff', b: '#0f6e8c', c: '#d4af37' }, src: 'Côte d\'Azur · 10 agrandissements' },
  { id: 'bal', set: 'bases', n: 'Edelweiss', pat: 'band', pal: { a: '#f4f1ea', b: '#2e4a3a', c: '#d7261e' }, src: 'Alpes · 10 agrandissements' },
  { id: 'bdu', set: 'bases', n: 'Sable et nacre', pat: 'split', pal: { a: '#efe3cf', b: '#8a6b3f', c: '#1d2b44' }, src: 'Dubaï · 10 agrandissements' },
  { id: 'bmn', set: 'bases', n: 'Mer du Nord', pat: 'chevron', pal: { a: '#f6c800', b: '#1d2b44', c: '#f4f1ea' }, src: 'Mer du Nord · 10 agrandissements' },
  { id: 'bpa', set: 'bases', n: 'Glacier', pat: 'swoosh', pal: { a: '#eaf6fb', b: '#4f9dc4', c: '#1d2b44' }, src: 'Patagonie · 10 agrandissements' },
  { id: 'bhi', set: 'bases', n: 'Safran', pat: 'cheat', pal: { a: '#7a1f1f', b: '#f2a541', c: '#f4f1ea' }, src: 'Himalaya · 10 agrandissements' }
);
CFG.livBase = ['bcz', 'bal', 'bdu', 'bmn', 'bpa', 'bhi'];
CFG.livSets = ['classique', 'secours', 'atelier', 'saisons', 'rangs', 'prestige', 'evenements', 'calendrier', 'semaines', 'bases'];
CFG.livSetN = { classique: 'Classique', secours: 'Secours', atelier: 'Atelier', saisons: 'Saisons', rangs: 'Rangs', prestige: 'Prestige', evenements: 'Événements', calendrier: 'Calendrier', semaines: 'Semaines', bases: 'Bases' };
CFG.livSet = 0.03;        // +3 % de revenus par série complète (6 séries : +18 % au plus), dans permMul
CFG.livPresEvery = 10;    // une livrée « atelier » tous les 10 agrandissements
CFG.livStart = ['std', 'alp', 'mer'];
// ===== ALERTES SECOURS =====
CFG.sar = { unlockRank: 3, first: 480, gapMin: 300, gapMax: 600, accept: 90, out: 10, hoistMax: 20, back: 10, holdMs: 1600, cashSec: 240, ing: 2, ingRankDiv: 20, xp: 30, preciseMul: 1.5, dayFull: 6, livEvery: 10 };
CFG.sarKinds = {
  sea: ['Baigneur en difficulté', 'Voilier démâté'], mount: ['Alpiniste bloqué', 'Skieur blessé hors-piste'], city: ['Évacuation sanitaire', 'Malaise sur un yacht'],
  north: ['Homme à la mer', 'Évacuation plateforme'], south: ['Randonneur égaré sur glacier', 'Kayakiste en détresse'], peak: ['Mal aigu des montagnes au camp IV', 'Sherpa blessé']
};
CFG.dailySec = 600;       // bonus du jour : 10 min de revenu de référence × jour de série (plafonné à 7)
// ===== CARNET TECHNIQUE (visites d'entretien) =====
// fhTrip : heures de vol par vol d'une ligne ; fhShuttle : « heures moteur » par tournée du minibus ; intv : une visite toutes les 100 h
// every : la n-ième visite est de ce type si n est multiple de every (le plus gros type l'emporte) ; dur (s) ; mul : bonus jusqu'à la visite suivante
CFG.mx = { fhTrip: 0.04, fhShuttle: 0.06, intv: 100,
  kinds: [{ id: 'v100', n: 'Visite 100 h', every: 1, dur: 20, mul: 1.25, xp: 20, ing: 0 }, { id: 'v500', n: 'Visite 500 h', every: 5, dur: 60, mul: 1.5, xp: 60, ing: 1 }, { id: 'gv', n: 'Grande visite 3 000 h', every: 30, dur: 180, mul: 2, xp: 250, ing: 5, liv: true }],
  autoSlow: 2, mechK: 3, bays: 1, pauseMax: 20,
  check: { v100: ['Tour avion', 'Graissage plateau cyclique', 'Contrôle jeu des commandes', 'Bouchons magnétiques BTP'], v500: ['Endoscopie turbine', 'Vidange BTP', 'Équilibrage des pales', 'Contrôle courroies et accouplements'], gv: ['Dépose rotor principal', 'Contrôle structure et corrosion', 'Révision du train', 'Pesée et centrage', 'Essais moteur'] },
  checkBus: ['Vidange moteur', 'Freins', 'Pneus', 'Contrôle portes'] };
// ===== MÉTÉO VIVANTE =====
// un front toutes les gapMin..gapMax s de JEU sur la base affichée ; front frontMin..frontMax s (lignes en attente, valeur gardée), puis fenêtre win s à ×mul
CFG.wx = { gapMin: 360, gapMax: 720, frontMin: 30, frontMax: 60, win: 45, mul: 3, linesMin: 1, linesMax: 3, unlockRank: 4, minRoutes: 2 };
CFG.wxKinds = { sea: [{ id: 'mistral', n: 'Mistral' }], mount: [{ id: 'fog', n: 'Brouillard' }], city: [{ id: 'sand', n: 'Tempête de sable' }],
  north: [{ id: 'gale', n: 'Coup de vent' }], south: [{ id: 'williwaw', n: 'Williwaw' }], peak: [{ id: 'monsoon', n: 'Mousson' }, { id: 'fog', n: 'Brouillard' }] };
// ===== JOUR / NUIT =====
// heure locale réelle de chaque base (décalage UTC en heures) ; crépuscule et aube : transitions douces (heures locales)
CFG.night = { tz: [1, 1, 4, 0, -3, 5.75], dusk: [18.5, 20.5], dawn: [5.5, 7.5], ing: 30 };
CFG.nightBonus = 0.3;     // +30 % sur toute la base quand nightK > 0,5 si « Qualification vol de nuit » achetée (30 × (k+1) lingots)
// ===== CONVOYAGES =====
CFG.fer = { durs: [7200, 14400, 28800], ing: [3, 7, 15], cashSec: [1800, 4800, 12000], xp: [40, 80, 160], slotRanks: [25, 50], trial: { dur: 1800, ing: 1, xp: 15 } };

// paliers infinis : au-delà de 800, un palier tous les 50 niveaux
for (const k of ['shMile', 'teMile']) for (let l = 850; l <= 50000; l += 50) CFG[k].push(l);
for (let l = 25; l <= 50000; l += 25) CFG.mile.push(l); // lignes : tous les 25 niveaux à l'infini (le tableau sert à l'affichage ; tiers() calcule au-delà)

const BASES = [
  { n: 'Côte d\'Azur', theme: 'sea', routes: ['Plage de Nice', 'Îles de Lérins', 'Monaco', 'Saint-Tropez', 'Gorges du Verdon', 'Porquerolles', 'Calanques', 'Corse', 'Sardaigne', 'Croisière VIP'] },
  { n: 'Alpes', theme: 'mount', routes: ['Mont-Blanc', 'Courchevel', 'Glacier d\'Aletsch', 'Zermatt', 'Lac d\'Annecy', 'Val d\'Isère', 'Cervin', 'Dolomites', 'Jungfrau', 'Refuge secret'] },
  { n: 'Dubaï', theme: 'city', routes: ['Burj Khalifa', 'Palm Jumeirah', 'Marina', 'Désert rouge', 'Abu Dhabi', 'Île du Monde', 'Oasis Liwa', 'Musée du Futur', 'Yacht royal', 'Tour des records'] },
  { n: 'Mer du Nord', theme: 'north', routes: ['Plateforme Alpha', 'Plateforme Bravo', 'Éoliennes', 'Navire usine', 'Aberdeen', 'Bergen', 'Shetland', 'Champ Troll', 'Tanker géant', 'Base polaire'] },
  { n: 'Patagonie', theme: 'south', routes: ['Fitz Roy', 'Perito Moreno', 'Ushuaïa', 'Torres del Paine', 'Cap Horn', 'Lac Argentino', 'Terre de Feu', 'Glacier Grey', 'Péninsule Valdés', 'Antarctique'] },
  { n: 'Himalaya', theme: 'peak', routes: ['Katmandou', 'Lukla', 'Camp de base', 'Annapurna', 'Pokhara', 'Lhotse', 'Mustang', 'K2', 'Bhoutan', 'Sommet de l\'Everest'] }
];

// ===================== OUTILS =====================
// paliers : recherche dichotomique ; au-delà du tableau, les tableaux de paliers du jeu continuent à pas constant (infini)
const tierStep = arr => arr === CFG.mile ? CFG.mileStep : (arr === CFG.shMile || arr === CFG.teMile) ? 50 : 0;
function tiers(L, arr) {
  if (!arr || !arr.length || !(L >= arr[0])) return 0;
  const n = arr.length, last = arr[n - 1];
  if (L >= last) { const st = tierStep(arr); return n + (st && L < Infinity ? Math.floor((L - last) / st) : 0); }
  let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m] <= L) lo = m; else hi = m - 1; }
  return lo + 1;
}
function nextTier(L, arr) {
  if (!arr || !arr.length) return undefined; const n = arr.length, last = arr[n - 1];
  if (L >= last) { const st = tierStep(arr); return st && L < Infinity ? last + st * (Math.floor((L - last) / st) + 1) : undefined; }
  let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] > L) hi = m; else lo = m + 1; }
  return arr[lo];
}
const bigTiers = L => Math.floor((L || 0) / CFG.bigEvery); // Grands paliers (×5) atteints
const LMAX0 = Math.log10(Number.MAX_VALUE) - 1e-9;
let curS = null; // dernier état simulé : sert de valeur par défaut aux fonctions appelées sans S (dessin)
const FX = [];   // effets méta à afficher (lingots, rang…) : vidé par drainFx()
// niveau de feedback (lvl) : 0 micro, 1 petit, 2 moyen, 3 grand, 4 épique ; t = horodatage
const FXL = { ing: 0, rank: 2, achT: 2, liv: 2, livEq: 0, sar: 2, sarMiss: 1, sarPay: 3, mxStart: 0, mx: 1, mech: 1, wx: 1, nvg: 2, fer: 1, concede: 4, ct: 2 };
const fx = e => { if (e.lvl === undefined) e.lvl = e.type === 'mx' && e.kind === 'gv' ? 3 : e.type === 'fer' && e.st === 'arrive' ? 2 : e.type === 'sar' && e.st !== 'alert' ? 1 : FXL[e.type] !== undefined ? FXL[e.type] : 1; if (e.t === undefined) e.t = Date.now(); FX.push(e); if (FX.length > 80) FX.shift(); };
const upL = (S, id) => (S && S.up && S.up[id]) || 0;
const spdMul = S => 1 + 0.1 * upL(S, 'spd');
const boostLen = S => 1 + 0.25 * upL(S, 'bst');
const offCap = S => CFG.offlineCap + 2 * 3600 * upL(S, 'off');
const chefMul = S => 0.85 ** upL(S, 'chf');
const vipRate = S => 1 + 0.2 * upL(S, 'vip');
const vipGen = S => (1 + 0.1 * upL(S, 'vip')) * (1 + 0.2 * ((S && S.lic && S.lic.vip) || 0));
const MAXN = Number.MAX_VALUE;
const fin = x => (x < MAXN ? (x > -MAXN ? x : -MAXN) : x === x ? MAXN : 0); // jamais d'∞ (ni de NaN) : plafonne au plus grand nombre fini
const LG = Math.log10;
const L2 = LG(2), L5 = LG(5);
// amortissement doux : au-delà de 10^softAt, le log10 tend vers softAt + softW (1e290) ; continu et croissant
function softL(l) { const a = CFG.softAt, w = CFG.softW; if (!(l > a)) return l; return a + w * (1 - Math.exp(-(l - a) / w)); }
const pw = l => (l >= LMAX0 ? MAXN : 10 ** l); // 10^l sans ∞
const soft = x => (x > 0 && x >= 1e250 ? pw(softL(LG(x))) : fin(x));
// somme en log10 : log10(10^a + x) (x ≥ 0 en valeur ordinaire)
function lgAdd(a, x) { if (!(x > 0)) return a; const lx = LG(x); if (!(a > -Infinity) || a === undefined || a === null) return lx; const hi = Math.max(a, lx), lo = Math.min(a, lx); return hi + LG(1 + 10 ** (lo - hi)); }
const dayStr = () => new Date(Date.now()).toDateString();

// ===================== ÉTAT =====================
function newBase(k) {
  return {
    k, open: k === 0, cash: 0, earned: 0, pres: 0,
    rl: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],     // niveaux des lignes (0 = fermée)
    rs: Array(10).fill(0),                  // stock en attente sur chaque hélisurface (€)
    rt: Array(10).fill(0),                  // progression du vol en cours (0..1)
    rr: Array(10).fill(0),                  // un vol est-il en cours
    sl: 1, tl: 1,                           // niveaux navette et terminal
    mr: Array(10).fill(0), ms: 0, mt: 0,    // chefs embauchés
    sh: { st: 'idle', pos: -1, stop: 0, load: 0, t: 0, run: 0 }, // navette
    ts: 0, tt: 0, trun: 0,                  // terminal : stock, progression, en cours
    bo: {}, cd: {},                         // boosts actifs et recharges (clé -> horodatage ms)
    rec: {},                                // record de paliers par étape (lingots au premier passage), conservé à l'agrandissement
    ...newMx(),                             // carnet technique (0..9 lignes, 10 = minibus) : heures, visites, bonus
    mech: 0,                                // chef mécanicien embauché
    nvg: 0,                                 // qualification vol de nuit (achetée en lingots, conservée)
    dep: Array(10).fill(0),                 // v6 Patagonie : dépôts de carburant par ligne (conservés)
    ceil: 0,                                // v6 Himalaya : relèvements du plafond (0..3, conservés)
    evB: 1,                                 // v6 : rachat de créneaux (×1,15 jusqu'au prochain agrandissement)
    ext: {}, extQ: 0, extPick: []           // v6 phase 2 : plans d'extension (cartes choisies, cartes en attente, tirage proposé)
  };
}
function newState() {
  return { v: 3, cur: 0, bases: BASES.map((b, k) => newBase(k)), life: 0, ach: {}, gold: 0, taps: 0, streak: 0, day: '', adUntil: 0, rushUntil: 0, last: Date.now(), snd: 1, mus: 1, seen: 0,
    ing: 0, ingTot: 0, xp: 0, rank: 1, up: {}, cnt: {}, ct: [], ctN: 0, ctRr: 0, turboUntil: 0, cbUntil: 0, cbMul: 1, buys: 0,
    ctWait: [],                       // horodatages (ms) de remplissage des emplacements de contrat vides
    mDay: '', valN: 0, chestN: 0,     // compteurs du jour : valises achetées, coffres ouverts
    tierN: 0,                         // records de palier battus (lingots tous les ingTierEvery)
    lifeRun: 0, lifeMark: 0,          // gains de la partie en cours (depuis la dernière Concession)
    etoiles: 0, concN: 0,             // Concession : Étoiles et nombre de concessions
    achT: {},                         // paliers atteints des succès infinis (id -> palier)
    liv: newLiv(),                    // livrées : possédées, équipées (clé 'b'+k, 'b'+k+'r'+i, 'b'+k+'s'), vues
    sar: newSar(),                    // alertes secours
    fhTot: 0,                         // heures de vol cumulées (toutes bases)
    wx: [],                           // météo par base (index = base)
    fer: [], ferN: 0,                 // convoyages en cours, nombre lancés
    // ----- v6 -----
    playT: 0,                         // temps de jeu (s, appli ouverte)
    lifeL: 0, lrL: 0,                 // log10 des gains à vie et de la partie (jamais plafonnés)
    ev: newEv(), evm: [], journal: {}, jrnRw: 0, // événements : état, modificateurs actifs, journal de bord
    crew: {}, deco: [[], [], [], [], [], []], brief: newBrief(), album: {}, albumB: {}, albumV: 0, recs: newRecs(),
    t0: Date.now(), jal: {}, dripN: 0, everest: 0, presMax: [0, 0, 0, 0, 0, 0], baseSeen: { 0: 1 }, idSeen: {}, xpTot: 0, xpRate: 0,
    // v6 phase 2
    prog: newProg(), lic: {}, licPts: 0, licEx: 0, camp: null, campN: {}, campDeco: {} };
  // v6 (marqueur de version moteur) est posé par migrate()
  // mv (version méta) est posé par migrate()
}
function newLiv() { const own = {}, seen = {}; for (const id of CFG.livStart) { own[id] = 1; seen[id] = 1; } return { own, eq: {}, seen }; }
// carnet technique : fh heures, mxN visites faites, mxT fin de visite en cours (ms, 0 = aucune), mxB bonus,
// mxS début (ms), mxK type de la visite en cours, mxA visite lancée par le chef mécanicien (pas de lingots)
const MXK = 11;
function newMx() { return { fh: Array(MXK).fill(0), mxN: Array(MXK).fill(0), mxT: Array(MXK).fill(0), mxB: Array(MXK).fill(1), mxS: Array(MXK).fill(0), mxK: Array(MXK).fill(''), mxA: Array(MXK).fill(0) }; }
function newSar() { return { t: CFG.sar.first, cur: null, n: 0, miss: 0, dayN: 0, day: '', id: 0 }; }
// complète une sauvegarde ancienne : nouveaux champs avec leurs valeurs par défaut (rétrocompatible)
const num = (v, d) => { v = +v; return Number.isFinite(v) ? v : d; };
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
// complète une base : chaque champ manquant ou invalide reprend sa valeur neuve (sauvegardes anciennes ou corrompues)
function fixBase(b, k) {
  const n = newBase(k); if (!isObj(b)) return n;
  for (const key in n) if (b[key] === undefined || b[key] === null) b[key] = n[key];
  b.k = k; b.open = k === 0 ? true : !!b.open;
  for (const key of ['rl', 'rs', 'rt', 'rr', 'mr']) { const a = Array.isArray(b[key]) ? b[key] : []; b[key] = n[key].map((d, i) => Math.max(0, num(a[i], d))); }
  b.rl = b.rl.map(x => Math.floor(Math.min(x, CFG.maxLevel))); if (!(b.rl[0] >= 1)) b.rl[0] = 1;
  for (let i = 1; i < 10; i++) if (b.rl[i] && !b.rl[i - 1]) b.rl[i - 1] = 1; // lignes ouvertes dans l'ordre
  b.mr = b.mr.map(x => (x ? 1 : 0)); b.rr = b.rr.map(x => (x ? 1 : 0)); b.rt = b.rt.map(x => Math.min(1, x));
  b.sl = Math.max(1, Math.floor(num(b.sl, 1))); b.tl = Math.max(1, Math.floor(num(b.tl, 1))); b.pres = Math.max(0, Math.floor(num(b.pres, 0)));
  b.ms = b.ms ? 1 : 0; b.mt = b.mt ? 1 : 0; b.trun = b.trun ? 1 : 0; b.tt = Math.max(0, Math.min(1, num(b.tt, 0)));
  for (const key of ['cash', 'earned', 'ts']) b[key] = Math.max(0, fin(num(b[key], 0)));
  if (!isObj(b.sh) || !['idle', 'down', 'load', 'up'].includes(b.sh.st)) b.sh = n.sh; else { for (const key in n.sh) if (!Number.isFinite(+b.sh[key]) && key !== 'st') b.sh[key] = n.sh[key]; b.sh.load = Math.max(0, fin(+b.sh.load || 0)); }
  for (const key of ['bo', 'cd', 'rec']) if (!isObj(b[key])) b[key] = {};
  b.dep = (Array.isArray(b.dep) ? b.dep : []).concat(Array(10).fill(0)).slice(0, 10).map(x => (x ? 1 : 0));
  b.ceil = Math.max(0, Math.min(CFG.alt.max, Math.floor(num(b.ceil, 0)))); b.evB = num(b.evB, 1) > 1 ? Math.min(2, num(b.evB, 1)) : 1;
  if (!isObj(b.ext)) b.ext = {}; for (const id in b.ext) { const v = Math.floor(num(b.ext[id], 0)); if (!EXT_BY[id] || !(v > 0)) delete b.ext[id]; else b.ext[id] = Math.min(v, EXT_BY[id].max === Infinity ? 1e6 : EXT_BY[id].max); }
  b.extQ = Math.max(0, Math.min(99, Math.floor(num(b.extQ, 0)))); b.extPick = Array.isArray(b.extPick) ? b.extPick.filter(id => EXT_BY[id]).slice(0, 3) : []; if (b.extQ && !b.extPick.length) b.extPick = extDraw(b);
  return b;
}
function migrate(S) {
  if (!isObj(S)) S = newState();
  const f = newState(), hadRun = S.lifeRun !== undefined && S.lifeRun !== null;
  for (const k in f) if (S[k] === undefined || S[k] === null) S[k] = f[k];
  // bases : toujours 6, complètes ; base affichée valide et ouverte
  if (!Array.isArray(S.bases)) S.bases = [];
  S.bases = BASES.map((x, k) => fixBase(S.bases[k], k));
  S.cur = Math.floor(num(S.cur, 0)); if (!(S.cur >= 0 && S.cur < 6) || !S.bases[S.cur].open) S.cur = 0;
  for (const k of ['ing', 'ingTot', 'xp', 'gold', 'taps', 'etoiles', 'concN', 'tierN', 'buys', 'ctN', 'valN', 'chestN', 'ferN', 'fhTot', 'xpTot', 'playT', 'dripN', 'jrnRw']) S[k] = Math.max(0, fin(num(S[k], 0)));
  S.rank = Math.max(1, Math.floor(num(S.rank, 1))); S.streak = Math.max(0, Math.floor(num(S.streak, 0)));
  for (const k of ['adUntil', 'rushUntil', 'turboUntil', 'cbUntil', 'ctRr']) S[k] = num(S[k], 0); S.cbMul = num(S.cbMul, 1) || 1;
  if (!isObj(S.ach)) S.ach = {};
  if (!S.up || typeof S.up !== 'object') S.up = {};
  if (!S.cnt || typeof S.cnt !== 'object') S.cnt = {};
  if (!Array.isArray(S.ct)) S.ct = [];
  if (!Array.isArray(S.ctWait)) S.ctWait = [];
  if (!S.achT || typeof S.achT !== 'object') S.achT = {};
  if (!hadRun) { S.lifeRun = S.life || 0; S.lifeMark = S.life || 0; } // anciennes sauvegardes : la partie en cours = tout l'argent gagné
  for (const k of ['life', 'lifeRun', 'lifeMark']) S[k] = fin(+S[k] || 0);

  if (!isObj(S.up)) S.up = {}; for (const k in S.up) S.up[k] = Math.max(0, Math.floor(num(S.up[k], 0)));
  if (!S.mv) { // première ouverture avec la méta : on rembourse les succès déjà obtenus en lingots
    S.mv = 1; const n = Object.keys(S.ach || {}).length * CFG.ingAch;
    // rang de départ pour les anciens joueurs : selon l'argent gagné au total (les lingots des rangs sont offerts)
    const r0 = Math.max(1, Math.min(40, Math.floor(Math.log10((S.life || 0) + 1))));
    let ri = 0; for (let r = 2; r <= r0; r++) ri += rankIng(r);
    if (r0 > 1) { S.rank = Math.max(S.rank || 1, r0); S.welcomeRank = r0; }
    const tot = n + ri;
    if (tot) { S.ing += tot; S.ingTot += tot; S.welcome = tot; }
    for (const b of S.bases) for (const k of ['s', 't']) b.rec[k] = Math.max(b.rec[k] || 0, tiers(k === 's' ? b.sl : b.tl, k === 's' ? CFG.shMile : CFG.teMile));
    for (const b of S.bases) b.rl.forEach((L, i) => { b.rec['r' + i] = Math.max(b.rec['r' + i] || 0, tiers(L, CFG.mile)); });
  }
  // livrées et alertes secours (cycle 3)
  if (!S.liv || typeof S.liv !== 'object') S.liv = newLiv();
  for (const k of ['own', 'eq', 'seen']) if (!S.liv[k] || typeof S.liv[k] !== 'object') S.liv[k] = {};
  for (const id of CFG.livStart) { if (!S.liv.own[id]) { S.liv.own[id] = 1; S.liv.seen[id] = 1; } }
  for (const k in S.liv.eq) if (!livById(S.liv.eq[k]) || !S.liv.own[S.liv.eq[k]]) delete S.liv.eq[k];
  const sd = newSar(); if (!S.sar || typeof S.sar !== 'object') S.sar = sd;
  for (const k in sd) if (S.sar[k] === undefined) S.sar[k] = sd[k];
  if (S.sar.cur && (!S.sar.cur.st || !S.bases[S.sar.cur.bk])) S.sar.cur = null;
  // cycle 5 : carnet technique, météo, vol de nuit, convoyages
  const m0 = newMx();
  for (const b of S.bases) {
    for (const k in m0) { const d = m0[k][0], a = Array.isArray(b[k]) ? b[k] : [];
      b[k] = m0[k].map((x, i) => { const v = a[i]; return typeof d === 'string' ? (typeof v === 'string' ? v : '') : (Number.isFinite(+v) && v !== null ? +v : d); }); }
    for (let k = 0; k < MXK; k++) { if (!(b.mxB[k] >= 1)) b.mxB[k] = 1; if (!(b.fh[k] >= 0)) b.fh[k] = 0; if (!(b.mxN[k] >= 0)) b.mxN[k] = 0; if (!b.mxT[k]) { b.mxT[k] = 0; b.mxK[k] = ''; b.mxA[k] = 0; } }
    b.mech = b.mech ? 1 : 0; b.nvg = b.nvg ? 1 : 0;
  }
  if (!(S.fhTot >= 0)) S.fhTot = 0;
  if (!Array.isArray(S.wx)) S.wx = [];
  S.wx = S.wx.map(w => (w && typeof w === 'object' ? w : null));
  for (const w of S.wx) if (w) { if (!Array.isArray(w.lines)) w.lines = []; if (!w.bl || typeof w.bl !== 'object') w.bl = {}; if (!['none', 'front', 'window'].includes(w.ph)) w.ph = 'none'; w.left = +w.left || 0; if (!(w.next >= 0)) w.next = wxGap(); }
  if (!Array.isArray(S.fer)) S.fer = [];
  S.fer = S.fer.filter(f => f && typeof f === 'object' && f.rw && S.bases[f.from] && S.bases[f.to] && f.t0 > 0 && f.dur > 0);
  if (!(S.ferN >= 0)) S.ferN = 0;
  // ----- v6 -----
  if (!S.v6 && ((S.life || 0) > 1e4 || S.bases.some(b => b.pres > 0) || (S.rank || 1) > 3)) { // joueur confirmé venant d'une version antérieure
    // Réacteurs : ×1,5 → ×1,25 par niveau ; on convertit pour garder (au moins) le même multiplicateur
    if (S.up.rev > 0) S.up.rev = Math.ceil(S.up.rev * LG(1.5) / LG(1.25));
    S.t0 = Date.now(); // date d'installation inconnue : les jalons partent d'aujourd'hui
    S.dripN = CFG.drip.length; // pas de cadeaux de première session pour un joueur confirmé
    S.ev = newEv(); S.ev.t = 60; // premier événement vite
    S.presMax = S.bases.map(b => b.pres || 0);
    S.baseSeen = {}; S.bases.forEach((b, k) => { if (b.open) S.baseSeen[k] = 1; });
    S.album = {}; S.bases.forEach(b => b.rl.forEach((L, i) => { if (L) S.album[b.k * 10 + i] = L; })); S.albumV = 1;
  }
  S.v6 = 1;
  S.lifeL = num(S.lifeL, 0) > 0 ? num(S.lifeL, 0) : LG(Math.max(1, S.life || 0));
  S.lrL = num(S.lrL, 0) > 0 ? num(S.lrL, 0) : LG(Math.max(1, S.lifeRun || 0));
  if (!isObj(S.ev)) S.ev = newEv(); { const e0 = newEv(); for (const k in e0) if (S.ev[k] === undefined || S.ev[k] === null) S.ev[k] = e0[k]; }
  if (!Array.isArray(S.ev.hist)) S.ev.hist = []; S.ev.t = num(S.ev.t, 60); S.ev.lt = 0; S.ev.negRow = Math.max(0, Math.floor(num(S.ev.negRow, 0))); S.ev.lastNeg = -1e9;
  if (S.ev.cur && (!isObj(S.ev.cur) || !EVD_BY[S.ev.cur.id] || !S.bases[S.ev.cur.bk] || !['offer', 'run'].includes(S.ev.cur.st))) S.ev.cur = null;
  if (S.ev.cur) { const now = Date.now(), c = S.ev.cur; for (const k of ['t0', 'exp', 'end']) c[k] = num(c[k], now); } // une bannière restée ouverte reprend
  if (!Array.isArray(S.evm)) S.evm = []; S.evm = S.evm.filter(m => isObj(m) && S.bases[m.bk] && typeof m.tgt === 'string' && Number.isFinite(+m.until) && Number.isFinite(+m.mul));
  if (!isObj(S.journal)) S.journal = {}; for (const k in S.journal) { const j = S.journal[k]; if (!isObj(j) || !EVD_BY[k]) delete S.journal[k]; else { j.n = Math.max(0, num(j.n, 0)); j.ok = Math.max(0, num(j.ok, 0)); j.bm = num(j.bm, 0) | 0; } }
  if (!isObj(S.crew)) S.crew = {}; for (const id in S.crew) { const m = S.crew[id]; if (!CREW_BY[id] || !isObj(m)) { delete S.crew[id]; continue; } m.lv = Math.max(1, Math.min(CFG.crewMax, Math.floor(num(m.lv, 1)))); m.xp = Math.max(0, fin(num(m.xp, 0))); m.bk = Math.floor(num(m.bk, 0)); if (!S.bases[m.bk] || !S.bases[m.bk].open) m.bk = 0; }
  if (!Array.isArray(S.deco)) S.deco = []; S.deco = [0, 1, 2, 3, 4, 5].map(k => (Array.isArray(S.deco[k]) ? S.deco[k] : []).filter((id, j, a) => DECO_BY[id] && (DECO_BY[id].bk === null || DECO_BY[id].bk === k) && a.indexOf(id) === j));
  if (!isObj(S.brief)) S.brief = newBrief(); { const b0 = newBrief(); for (const k in b0) if (S.brief[k] === undefined || S.brief[k] === null) S.brief[k] = b0[k]; }
  if (!Array.isArray(S.brief.g)) S.brief.g = []; S.brief.g = S.brief.g.filter(g => isObj(g) && BRIEF_T[g.t] && num(g.goal, 0) > 0); if (S.brief.g.length !== 3 && S.brief.chest !== 2) S.brief.day = '';
  for (const k of ['chest', 'n', 'row', 'best', 'jk', 'wk']) S.brief[k] = num(S.brief[k], k === 'jk' ? -99 : 0);
  if (!isObj(S.album)) S.album = {}; for (const k in S.album) { const v = num(S.album[k], 0); if (!(v > 0) || !(+k >= 0 && +k < 60)) delete S.album[k]; else S.album[k] = v; } if (!isObj(S.albumB)) S.albumB = {}; S.albumV = num(S.albumV, 0) + 1;
  if (!isObj(S.recs)) S.recs = newRecs(); { const r0 = newRecs(); for (const k in r0) { if (Array.isArray(r0[k])) { const a = Array.isArray(S.recs[k]) ? S.recs[k] : []; S.recs[k] = r0[k].map((d, i) => Math.max(0, fin(num(a[i], 0)))); } else S.recs[k] = Math.max(0, fin(num(S.recs[k], 0))); } }
  if (!(num(S.t0, 0) > 0)) S.t0 = Date.now(); if (!isObj(S.jal)) S.jal = {};
  if (!Array.isArray(S.presMax)) S.presMax = [0, 0, 0, 0, 0, 0]; S.presMax = [0, 1, 2, 3, 4, 5].map(k => Math.max(num(S.presMax[k], 0), S.bases[k].pres || 0));
  if (!isObj(S.baseSeen)) S.baseSeen = { 0: 1 }; S.bases.forEach((b, k) => { if (b.open) S.baseSeen[k] = 1; });
  if (!isObj(S.idSeen)) S.idSeen = {}; S.everest = S.everest ? 1 : 0;
  if (S.ct.some(c => !isObj(c) || !c.t)) S.ct = S.ct.filter(c => isObj(c) && c.t);
  S.ct.forEach(c => { if (!S.bases[c.bk]) c.bk = 0; if (!(c.goal > 0)) c.goal = 1; });
  // ----- v6 phase 2 : programme, licences, campagnes, extensions -----
  if (!isObj(S.prog)) S.prog = newProg(); { const p0 = newProg(); for (const k in p0) if (S.prog[k] === undefined || S.prog[k] === null) S.prog[k] = p0[k]; }
  if (!isObj(S.prog.got)) S.prog.got = {}; for (const k in S.prog.got) if (!(num(S.prog.got[k], 0) > 0)) delete S.prog.got[k];
  if (!Array.isArray(S.prog.last)) S.prog.last = []; S.prog.day = Math.max(0, Math.floor(num(S.prog.day, jalonDay(S)))); S.prog.n = Object.keys(S.prog.got).length; S.prog.bonusN = Math.max(0, num(S.prog.bonusN, 0));
  if (!isObj(S.lic)) S.lic = {}; for (const id in S.lic) { const v = Math.floor(num(S.lic[id], 0)); if (!LIC_BY[id] || !(v > 0)) delete S.lic[id]; else S.lic[id] = Math.min(3, v); }
  S.licPts = Math.max(0, Math.floor(num(S.licPts, 0))); S.licEx = Math.max(0, Math.floor(num(S.licEx, 0)));
  if (!isObj(S.campN)) S.campN = {}; if (!isObj(S.campDeco)) S.campDeco = {};
  if (S.camp && (!isObj(S.camp) || !CAMP_BY[S.camp.id] || !Array.isArray(S.camp.g) || S.camp.g.length !== 5 || !Array.isArray(S.camp.b0) || S.camp.g.some(x => !(num(x, 0) > 0)))) S.camp = null;
  if (S.camp) { S.camp.st = Math.max(0, Math.min(5, Math.floor(num(S.camp.st, 0)))); S.camp.b0 = [0, 1, 2, 3, 4].map(k => num(S.camp.b0[k], 0)); S.camp.days = Math.max(0, Math.floor(num(S.camp.days, 0))); if (typeof S.camp.dk !== 'string') S.camp.dk = ''; }
  if (S.concK !== undefined && !(num(S.concK, 0) > 0)) delete S.concK; if (S.concDay !== undefined && !(num(S.concDay, -1) >= 0)) delete S.concDay; S.concN0 = Math.max(0, Math.min(S.concN || 0, Math.floor(num(S.concN0, 0)))); if (S.concDay > gateDay(S)) S.concDay = gateDay(S); S.dayAdv = Math.max(0, Math.floor(num(S.dayAdv, 0)));
  if (!S.v62) { // première ouverture avec le programme : une partie déjà avancée garde tout ce qu'elle a vu, plus un rattrapage
    const vet = (S.life || 0) > 1e4 || S.bases.some(b => b.pres > 0) || (S.rank || 1) > 3 || (S.concN || 0) > 0;
    if (vet) {
      let mx = 0; S.bases.forEach((b, k) => { if (b.open || S.baseSeen[k]) mx = Math.max(mx, k); });
      S.dayAdv = Math.max(S.dayAdv, baseDayNeed(mx) - jalonDay(S)); // la base suivante arrive au même rythme que pour une nouvelle partie
      const g = S.prog.got, d1 = jalonDay(S) + 1;
      for (const id in S.journal) if (EVD_BY[id] && EVD_BY[id].unl === 'prog') g['ev:' + id] = d1;
      S.deco.forEach(a => a.forEach(id => { if (DECO_BY[id] && DECO_BY[id].unl === 'prog') g['deco:' + id] = d1; }));
      for (let k = 0; k < 6; k++) if (S.baseSeen[k]) g['mech:b' + k] = d1;
      const eq = Math.min(CFG.prog.length, baseDayNeed(mx) + 3 * (S.concN || 0));
      for (let n = Object.keys(g).length; n < eq; n++) { const it = progPick(S); if (!it) break; progGive(S, it, Date.now(), true); }
      S.prog.n = Object.keys(g).length; S.prog.day = jalonDay(S);
      S.concN0 = S.concN || 0;
      if ((S.concN || 0) > 0) { S.concK = 38; S.licPts += Math.min(12, 1 + S.concN); } // les parties qui ont déjà signé gardent leur rythme de Concession
      S.bases.forEach(b => { if (b.open && b.pres >= CFG.extFrom && !(b.extQ > 0) && !Object.keys(b.ext).length) { b.extQ = Math.min(3, b.pres - CFG.extFrom + 1); b.extPick = extDraw(b); } });
    } else S.prog.day = jalonDay(S);
    S.v62 = 1;
  }
  curS = S; bxV++;
  livCatchUp(S, true); // livrées déjà méritées (rang, agrandissements, sauvetages) : offertes sans fanfare
  crewCheck(S, true);  // équipage déjà mérité : présent sans fanfare
  fillContracts(S);
  return S;
}

// ===================== STATISTIQUES =====================
// multiplicateur global : succès, rang, boutique (permanents) × pub, rush VIP, turbo, boost de contrat (temporaires)
// permanents : succès (+2 % chacun), rang, boutique, paliers des succès infinis (+1 % chacun), Étoiles de Concession (+10 % chacune)
const achTSum = S => { let n = 0; if (S.achT) for (const k in S.achT) n += S.achT[k] || 0; return n; };
// v6 phase 2 : bonus des Étoiles en puissance concGam (< 1) : chaque Concession reste un vrai gain, sans emballement vers le plafond des nombres
const starMulE = e => Math.pow(1 + CFG.concBonus * Math.max(0, e || 0), CFG.concGam || 1);
const starMul = S => starMulE(S.etoiles);
const shopMul = (S, id) => { const u = CFG.shop.find(x => x.id === id); return fin((u && u.mul || 1) ** upL(S, id)); };
function permMul(S) { return fin((1 + 0.02 * Object.keys(S.ach || {}).length) * (1 + CFG.rkBonus * ((S.rank || 1) - 1)) * shopMul(S, 'rev') * shopMul(S, 'hq') * (1 + CFG.achTBonus * achTSum(S)) * starMul(S) * livMul(S) * albumMul(S)); }
function gMul(S, now) { now = now || Date.now(); return fin(permMul(S) * (S.adUntil > now ? 2 : 1) * (S.rushUntil > now ? CFG.rushMul : 1) * ((S.turboUntil || 0) > now ? CFG.turboMul : 1) * ((S.cbUntil || 0) > now ? (S.cbMul || 1) : 1)); }
// agrandissements : ×pMul jusqu'au genou, puis ×pMulLate (log10)
// v6 phase 2 : second genou (pKnee2) : au-delà, ×pMulLate2 de gain pour ×pGrowLate2 de coût (l'économie monte moins vite en ordre de grandeur, la cadence d'agrandissement reste vivante)
const presL = b => { const p = Math.max(0, b.pres || 0), K = CFG.pKnee, K2 = Math.max(K, CFG.pKnee2 || 1e9); return Math.min(p, K) * LG(CFG.pMul) + Math.max(0, Math.min(p, K2) - K) * LG(CFG.pMulLate) + Math.max(0, p - K2) * LG(CFG.pMulLate2 || CFG.pMulLate); };
const presMul = b => pw(presL(b));
const isRef = now => now > Date.now() + 1e11; // calcul « de référence » (sans effets temporaires)
// log10 du multiplicateur d'une étape de la base (échelle, agrandissements, global, boost de chef, vol de nuit, modificateurs de base)
function bMulL(S, b, key, now) { now = now || Date.now(); return LG(CFG.baseF[b.k]) + presL(b) + LG(gMul(S, now)) + ((b.bo[key] || 0) > now ? LG(CFG.boostMul) : 0) + LG(nightMul(S, b, now)) + LG(bx(S, b, now).all); }
function bMul(S, b, key, now) { return pw(bMulL(S, b, key, now)); }
const maxRoutes = b => Math.min(10, CFG.baseRoutes + b.pres);
const openRoutes = b => b.rl.filter(x => x > 0).length;
function route(S, b, i, now) {
  const L = b.rl[i]; if (!L) return null;
  now = now || Date.now();
  const helis = tiers(L, CFG.heliAt), mx = mxNow(b, i, now), X = bx(S, b, now);
  const he = mx.on ? Math.max(1, helis - 1) : helis; // visite en cours : un hélico à l'atelier (ou la ligne en pause ≤ 20 s s'il est seul)
  const lper = LG(CFG.rv[i]) + LG(L) + tiers(L, CFG.mile) * L2 + bigTiers(L) * L5 + bMulL(S, b, 'r' + i, now) + LG(mx.mul) + LG(X.r[i] || 1e-300);
  const per = pw(softL(lper)), ltrip = softL(lper + LG(he)), trip = pw(ltrip);
  const T = CFG.rTime / (spdMul(S) * X.spd), paused = mx.pause || X.pause[i];
  return { L, helis, helisEff: he, mx: mx.on, mxPause: mx.pause, mxMul: mx.mul, per, trip, T, rate: paused ? 0 : fin(trip / T), next: nextTier(L, CFG.mile), nextHeli: nextTier(L, CFG.heliAt), ev: X.r[i], pause: !!X.pause[i], big: bigTiers(L), nextBig: (bigTiers(L) + 1) * CFG.bigEvery };
}
function shuttle(S, b, now) {
  const L = b.sl, t = tiers(L, CFG.shMile); now = now || Date.now();
  const mx = mxNow(b, 10, now), X = bx(S, b, now);
  const cap = pw(softL(LG(CFG.sc0) + (L - 1) * LG(CFG.sg) + t * L2 + LG(CFG.baseF[b.k]) + presL(b) + LG(gMul(S, now)) + LG(nightMul(S, b, now)) + LG(mx.mul) + LG(X.all) + LG(X.s)));
  const speed = Math.min(3, 1 + 0.15 * t) * spdMul(S) * X.sspd * ((b.bo.s || 0) > now ? CFG.boostMul : 1);
  const n = Math.max(1, openRoutes(b));
  const round = (2 * n * CFG.shRow + n * CFG.shLoad) / speed;
  return { L, cap, speed, round, rate: fin(cap / round), next: nextTier(L, CFG.shMile), mx: mx.on, mxPause: mx.pause, mxMul: mx.mul };
}
function terminal(S, b, now) {
  const L = b.tl, t = tiers(L, CFG.teMile); now = now || Date.now();
  const agents = Math.min(6, 1 + t), X = bx(S, b, now);
  const thr = pw(softL(LG(CFG.tc0) + (L - 1) * LG(CFG.tg) + t * L2 + LG(CFG.baseF[b.k]) + presL(b) + LG(gMul(S, now)) + ((b.bo.t || 0) > now ? LG(CFG.boostMul) : 0) + LG(nightMul(S, b, now)) + LG(X.all) + LG(X.t)));
  return { L, agents, thr, T: CFG.tTime, rate: fin(thr / CFG.tTime), next: nextTier(L, CFG.teMile) };
}
function rates(S, b, now) {
  let r = 0; for (let i = 0; i < 10; i++) { const x = route(S, b, i, now); if (x) r = fin(r + x.rate); }
  const s = shuttle(S, b, now).rate, t = terminal(S, b, now).rate;
  return { routes: r, shuttle: s, terminal: t, income: Math.min(r, s, t), bottleneck: r <= s && r <= t ? 'routes' : s <= t ? 'shuttle' : 'terminal' };
}
const fullyManaged = b => b.ms && b.mt && b.rl.every((L, i) => !L || b.mr[i]);

// ===================== COÛTS =====================
// calculs en logarithme (base 10) : les niveaux peuvent dépasser 1e6 et les bases valent jusqu'à 1e45 ;
// un coût qui dépasserait le plus grand nombre représentable est plafonné à Number.MAX_VALUE (jamais ∞)
const LMAX = LG(MAXN);
function costParams(kind, b, i) {
  if (kind === 'r') return [CFG.rc[i], CFG.rg, b.rl[i]];
  if (kind === 's') return [CFG.scc, CFG.scg, b.sl];
  return [CFG.tcc, CFG.tcg, b.tl];
}
function lvlCostLog(kind, b, i, n) { // log10 du coût de n niveaux
  const [c0, g, L] = costParams(kind, b, i), lg = LG(g);
  const geo = n * lg > 15 ? n * lg : LG(Math.expm1(n * Math.log(g))); // log10(g^n − 1)
  return LG(CFG.baseF[b.k] * c0 / (g - 1)) + (L - 1) * lg + geo + costL(b);
}
// modificateur de coût (événements « aide », « kérosène ») de la base : log10
function costL(b) { const S = curS; if (!S || !S.evm || !S.evm.length) return 0; return LG(bx(S, b, Date.now()).cost); }
function lvlCost(kind, b, i, n) { // coût de n niveaux
  const L = costParams(kind, b, i)[2];
  n = Math.min(Math.floor(n), CFG.maxLevel - L); if (!(n > 0)) return MAXN;
  const l = lvlCostLog(kind, b, i, n);
  return l >= LMAX ? MAXN : fin(10 ** l);
}
function maxAfford(kind, b, i) {
  const [c0, g, L] = costParams(kind, b, i), lg = LG(g);
  const cash = fin(b.cash); if (!(cash > 0)) return 0;
  const lFirst = LG(CFG.baseF[b.k] * c0) + (L - 1) * lg + costL(b);
  if (lFirst >= LMAX) return 0;
  const x = LG(cash) + LG(g - 1) - lFirst; // log10(cash·(g−1)/premier)
  let n = x > 15 ? Math.floor(x / lg) : Math.floor(Math.log1p(10 ** x) / Math.log(g));
  n = Math.max(0, Math.min(n, CFG.maxLevel - L));
  for (let k = 0; k < 8 && n > 0 && !(lvlCost(kind, b, i, n) <= cash); k++) n--; // arrondis
  return lvlCost(kind, b, i, n) <= cash ? n : 0;
}
const mgrCost = (kind, b, i, S) => chefMul(S || curS) * CFG.baseF[b.k] * (kind === 'r' ? (i === 0 ? CFG.mgr1 : i === 1 ? CFG.mgr2 : CFG.rc[i] * CFG.mgrK) : CFG.mgrS * CFG.scc * (kind === 't' ? 2 : 1));
const routeOpenCost = (b, i) => CFG.ru[i] * CFG.baseF[b.k];
function presCostL(b) { const p = Math.max(0, b.pres || 0), K = CFG.pKnee, K2 = Math.max(K, CFG.pKnee2 || 1e9), q = Math.max(0, p - K); return LG(CFG.pCost * CFG.baseF[b.k]) + Math.min(p, K) * LG(CFG.pGrow) + Math.max(0, Math.min(p, K2) - K) * LG(CFG.pGrowLate) + Math.max(0, p - K2) * LG(CFG.pGrowLate2 || CFG.pGrowLate) + CFG.pQ * q * q; }
const presCost = b => pw(presCostL(b));
// multiplicateur d'agrandissement après le prochain agrandissement
const presMulNext = b => pw(presL({ pres: (b.pres || 0) + 1 }));

// ===================== ACTIONS =====================
function levelUp(S, kind, i, n) {
  const b = S.bases[S.cur];
  if (n === 'max') n = Math.max(1, maxAfford(kind, b, i));
  n = Math.floor(n); if (!(n > 0)) return 0;
  const c = lvlCost(kind, b, i, n); if (!(c <= b.cash) || c >= MAXN) return 0;
  b.cash -= c;
  const L0 = kind === 'r' ? b.rl[i] : kind === 's' ? b.sl : b.tl, arr = kind === 'r' ? CFG.mile : kind === 's' ? CFG.shMile : CFG.teMile;
  if (kind === 'r') b.rl[i] += n; else if (kind === 's') b.sl += n; else b.tl += n;
  const L1 = L0 + n, dT = tiers(L1, arr) - tiers(L0, arr);
  if (kind === 'r' && bigTiers(L1) > bigTiers(L0)) fx({ type: 'bigMile', bk: b.k, kind, i, L: L1, big: bigTiers(L1), mul: CFG.bigMul, lvl: 3 });
  else if (dT > 0) fx({ type: 'mile', bk: b.k, kind, i, L: L1, n: dT, mul: 2 ** Math.min(dT, 60), lvl: 1 });
  if (kind === 'r') albumSee(S, b.k, i, L1);
  cnt(S, 'lvl', n); addXp(S, CFG.xpLvl + Math.floor(Math.min(n, CFG.xpLvlCap) / 10));
  const key = kind === 'r' ? 'r' + i : kind, T = tiers(kind === 'r' ? b.rl[i] : kind === 's' ? b.sl : b.tl, kind === 'r' ? CFG.mile : kind === 's' ? CFG.shMile : CFG.teMile);
  if (T > (b.rec[key] || 0)) { // record de palier : des lingots tous les ingTierEvery records
    const e = CFG.ingTierEvery || 1, n0 = S.tierN || 0; S.tierN = n0 + T - (b.rec[key] || 0); b.rec[key] = T;
    award(S, (Math.floor(S.tierN / e) - Math.floor(n0 / e)) * CFG.ingTier, 'tier'); }
  return n;
}
function hire(S, kind, i) {
  const b = S.bases[S.cur], c = mgrCost(kind, b, i, S);
  if (b.cash < c) return false;
  if (kind === 'r') { if (b.mr[i] || !b.rl[i]) return false; b.mr[i] = 1; }
  else if (kind === 's') { if (b.ms) return false; b.ms = 1; }
  else { if (b.mt) return false; b.mt = 1; }
  b.cash -= c; cnt(S, 'hire', 1); addXp(S, CFG.xpHire); return true;
}
function openRoute(S, i) {
  const b = S.bases[S.cur];
  if (b.rl[i] || i >= maxRoutes(b) || (i > 0 && !b.rl[i - 1])) return false;
  const c = routeOpenCost(b, i); if (b.cash < c) return false;
  b.cash -= c; b.rl[i] = 1; cnt(S, 'open', 1); addXp(S, CFG.xpOpen); return true;
}
function tapStage(S, kind, i) { // lancer à la main
  const b = S.bases[S.cur];
  if (kind === 'r') { if (!b.rl[i]) return false; if (b.rr[i]) { if (b.rt[i] > .9) return false; b.rt[i] += .08; cnt(S, 'htap', 1); return 'rush'; } b.rr[i] = 1; cnt(S, 'htap', 1); return true; }
  if (kind === 's') { if (b.sh.run || b.sh.st !== 'idle') return false; b.sh.run = 1; return true; }
  if (b.trun) return false; b.trun = 1; return true;
}
function boost(S, key, now) { // pouvoir du chef : ×2 pendant 60 s
  now = now || Date.now(); const b = S.bases[S.cur];
  if ((b.cd[key] || 0) > now) return false;
  const has = key === 's' ? b.ms : key === 't' ? b.mt : b.mr[+key.slice(1)];
  if (!has) return false;
  b.bo[key] = now + (CFG.boostDur * boostLen(S) + 20 * extLv(b, 'brf')) * 1000; b.cd[key] = now + CFG.boostCd * 1000; cnt(S, 'boost', 1); return true;
}
function prestige(S) {
  const b = S.bases[S.cur]; if (b.cash < presCost(b)) return false;
  const nb = newBase(b.k); nb.open = true; nb.pres = b.pres + 1; nb.earned = b.earned;
  nb.mr = b.mr.map((x, i) => (i < 1 ? x : 0)); nb.ms = b.ms; nb.mt = b.mt; // les chefs navette, terminal et ligne 1 restent
  nb.rec = b.rec || {};
  for (const k of ['fh', 'mxN', 'mxT', 'mxB', 'mxS', 'mxK', 'mxA', 'mech', 'nvg', 'dep', 'ceil', 'ext', 'extQ', 'extPick']) if (b[k] !== undefined) nb[k] = b[k]; // carnet, chef mécanicien, vol de nuit, dépôts, plafond conservés
  S.bases[S.cur] = nb; cnt(S, 'pres', 1); addXp(S, CFG.xpPres * (1 + nb.pres));
  if (S.cnt.pres % CFG.livPresEvery === 0) livGrant(S, 'atelier');
  if (!S.presMax) S.presMax = [0, 0, 0, 0, 0, 0];
  S.presMax[b.k] = Math.max(S.presMax[b.k] || 0, nb.pres);
  if (nb.pres >= 10 && CFG.livBase[b.k]) livAdd(S, CFG.livBase[b.k], 'base');
  recCheck(S, 'pres', b.k, nb.pres);
  fx({ type: 'pres', bk: b.k, pres: nb.pres, mul: presMul(nb), stage: stage(nb), lvl: 3 });
  extGrant(S, nb);
  bxV++; return true;
}
// agrandissements de la base précédente exigés pour ouvrir la base k
const basePresNeed = k => CFG.baseReqPres[k] || 0;
// v6 phase 2 : licence d'exploitation (jours depuis le début) exigée pour la première ouverture seulement
const baseDayNeed = k => CFG.baseDay[k] || 0;
const gateDay = S => jalonDay(S) + Math.max(0, +(S && S.dayAdv) || 0); // jours d'exploitation (anciennes parties : avance accordée à la migration)
const baseDayOk = (S, k) => !!(S.baseSeen && S.baseSeen[k]) || gateDay(S) >= baseDayNeed(k);
function canOpenBase(S, k) {
  const nb = S.bases[k]; if (!nb || nb.open || k !== S.bases.findIndex(x => !x.open)) return false;
  const prev = S.bases[k - 1], rich = S.bases.filter(x => x.open).sort((x, y) => y.cash - x.cash)[0];
  return !!(prev && prev.pres >= basePresNeed(k) && baseDayOk(S, k) && rich && rich.cash >= CFG.baseOpen[k]);
}
function openBase(S, k) {
  if (!canOpenBase(S, k)) return false;
  const nb = S.bases[k], b = S.bases.filter(x => x.open).sort((x, y) => y.cash - x.cash)[0];
  b.cash -= CFG.baseOpen[k]; nb.open = true; S.cur = k; addXp(S, CFG.xpBase * k);
  if (!S.baseSeen) S.baseSeen = {}; const first = !S.baseSeen[k]; S.baseSeen[k] = 1;
  fx({ type: 'base', bk: k, n: BASES[k].n, first, lvl: 4 }); crewCheck(S); bxV++; return true;
}

// ===================== SIMULATION =====================
// events : tableau facultatif qui reçoit {type, base, i, amount} pour les effets visuels
function tickBase(S, b, dt, now, events) {
  // lignes (météo : en attente pendant un front, ×3 pendant la fenêtre ; visite : pause ≤ 20 s si un seul hélico)
  const w = S.wx && S.wx[b.k], wph = w && w.ph !== 'none' ? w.ph : null, X = bx(S, b, now);
  for (let i = 0; i < 10; i++) {
    const L = b.rl[i]; if (!L) continue;
    if (b.mr[i] && !X.nochef[i]) b.rr[i] = 1;
    if (!b.rr[i]) continue;
    const wl = wph && w.lines.includes(i);
    if (wl && wph === 'front') continue;
    if (X.pause[i]) continue; // événement : ligne suspendue (drone, débris, grève…)
    if (b.mxT && b.mxT[i] > now && mxNow(b, i, now).pause) continue;
    b.rt[i] += dt * spdMul(S) * X.spd / CFG.rTime;
    while (b.rt[i] >= 1) {
      const r = route(S, b, i, now); let trip = r.trip;
      if (wl) { const x = fin(trip * (CFG.wx.mul - 1)); trip = fin(trip + x); w.bl[i] = Math.max(0, (w.bl[i] || 0) - x); } // fenêtre météo : ×3, l'attente est rendue
      b.rs[i] = fin(b.rs[i] + trip); b.rt[i] -= 1;
      if (events) events.push({ type: 'trip', base: b.k, i, amount: trip, wx: wl ? CFG.wx.mul : undefined });
      cnt(S, 'trip', 1); S.cnt['tb' + b.k] = (S.cnt['tb' + b.k] || 0) + 1; addXp(S, CFG.xpTrip); mxAdd(S, b, i, CFG.mx.fhTrip);
      if (!b.mr[i] || X.nochef[i]) { b.rr[i] = 0; b.rt[i] = 0; break; }
    }
  }
  // navette : idle -> down (vers l'arrêt stop) -> load -> ... -> up -> unload -> idle
  const sh = b.sh, sp = shuttle(S, b, now), n = openRoutes(b);
  if (b.ms) sh.run = 1;
  let budget = dt;
  for (let guard = 0; guard < 50 && budget > 0; guard++) {
    if (sh.st === 'idle') { if (!sh.run || (b.mxT && b.mxT[10] > now && mxNow(b, 10, now).pause)) break; sh.st = 'down'; sh.stop = 0; sh.load = 0; }
    if (sh.st === 'down') {
      const target = sh.stop, v = sp.speed / CFG.shRow; const dist = target - sh.pos;
      const need = dist / v; if (need > budget) { sh.pos += v * budget; budget = 0; break; }
      sh.pos = target; budget -= need; sh.st = 'load'; sh.t = 0;
    }
    if (sh.st === 'load') {
      const need = CFG.shLoad / sp.speed - sh.t; if (need > budget) { sh.t += budget; budget = 0; break; }
      budget -= need; const take = Math.min(b.rs[sh.stop], sp.cap - sh.load); b.rs[sh.stop] -= take; sh.load += take;
      if (sh.stop + 1 < n && sh.load < sp.cap - 1e-9) { sh.stop++; sh.st = 'down'; } else sh.st = 'up';
    }
    if (sh.st === 'up') {
      const v = sp.speed / CFG.shRow, need = (sh.pos + 1) / v;
      if (need > budget) { sh.pos -= v * budget; budget = 0; break; }
      sh.pos = -1; budget -= need; b.ts = fin(b.ts + sh.load); mxAdd(S, b, 10, CFG.mx.fhShuttle); if (events && sh.load > 0) events.push({ type: 'unload', base: b.k, amount: sh.load }); sh.load = 0; sh.st = 'idle'; if (!b.ms) sh.run = 0;
    }
  }
  // terminal
  if (b.mt) b.trun = 1;
  if (b.trun) {
    b.tt += dt / CFG.tTime;
    while (b.tt >= 1) {
      b.tt -= 1; const te = terminal(S, b, now); const g = Math.min(b.ts, te.thr);
      b.ts -= g; b.cash = fin(b.cash + g); b.earned = fin(b.earned + g); S.life = fin(S.life + g);
      if (events && g > 0) events.push({ type: 'cash', base: b.k, amount: g });
      if (!b.mt) { b.trun = 0; b.tt = 0; break; }
    }
  }
}
function tick(S, dt, events) {
  const now = Date.now(); curS = S;
  if (!(dt >= 0) || dt > 3600) dt = 0; // pas de temps absurde (NaN, négatif, énorme)
  S.playT = (S.playT || 0) + dt;
  for (const b of S.bases) if (b.open) tickBase(S, b, dt, now, b.k === S.cur ? events : null);
  syncLife(S); refillContracts(S, now); updAchT(S); sarTick(S, dt, now);
  mxTick(S, now); wxTick(S, dt, now); ferTick(S, now);
  evTick(S, dt, now); idTick(S, now); crewTick(S, dt, now); briefTick(S, now); jalonTick(S, now); dripTick(S, dt, now); recTick(S, dt, now);
  progTick(S, now); campTick(S, now);
}
// gains de la partie : suit S.life quel que soit l'endroit où l'argent est ajouté (moteur ou interface)
// v6 : cumuls à vie aussi en log10 (S.lifeL, S.lrL : jamais plafonnés). S.life est ramené à 1e300 s'il s'en approche (affichage : fmtL(S.lifeL)).
function syncLife(S) {
  const life = fin(+S.life || 0), d = life - (+S.lifeMark || 0);
  if (d > 0) { S.lifeRun = fin((S.lifeRun || 0) + d); S.lifeL = lgAdd(S.lifeL, d); S.lrL = lgAdd(S.lrL, d); }
  S.lifeMark = life;
  if (S.life > 1e300) { S.life = S.lifeMark = 1e300; }
  if (S.lifeRun > 1e300) S.lifeRun = 1e300;
}
// ajoute de l'argent sur une base (comptabilité complète)
function addCash(S, b, g) { g = fin(+g || 0); if (!(g > 0)) return 0; b.cash = fin(b.cash + g); b.earned = fin(b.earned + g); S.life = fin(S.life + g); syncLife(S); return g; }
// gains pendant l'absence (v6) : chaque base ouverte rapporte. Base gérée (minibus + accueil avec chef) : lignes avec chef à 100 %,
// lignes sans chef à 50 % ; base non gérée : 50 % de son goulot. Rapport détaillé par base pour l'écran de retour.
// renvoie {sec, asked, capped, gains:[{k, n, amount, rate, part, trips, lines, managed}], total, totL, best, xp, text:[...]} (gains ≥ 0, jamais ∞)
function offline(S, sec, now) {
  curS = S; now = now || Date.now(); const asked = Math.max(0, +sec || 0); sec = Math.min(asked, offCap(S)); const out = []; let total = 0, totL = -Infinity, best = -1, bestG = 0, trips = 0;
  for (const b of S.bases) {
    if (!b.open || !(sec > 0)) continue;
    const ref = now + 1e12, managed = !!(b.ms && b.mt); let r = 0, tr = 0, ln = 0;
    for (let i = 0; i < 10; i++) if (b.rl[i]) { const x = route(S, b, i, ref); const k = b.mr[i] ? 1 : 0.5; r = fin(r + x.rate * k); tr += k * sec / x.T; ln++; }
    const part = managed ? 1 : 0.5;
    const nf = b.nvg ? nightFrac(b.k, now - sec * 1000, now) : 0; // vol de nuit : part de nuit de l'absence
    const rate = fin(Math.min(r, shuttle(S, b, ref).rate, terminal(S, b, ref).rate) * part);
    const g = fin(rate * sec * (1 + CFG.nightBonus * nf));
    if (g > 0) { out.push({ k: b.k, n: BASES[b.k].n, amount: g, rate, part, trips: Math.floor(tr * part), lines: ln, managed, night: nf > 0 });
      total = fin(total + g); totL = lgAdd(totL, g); trips += Math.floor(tr * part); if (g > bestG) { bestG = g; best = b.k; } }
  }
  const text = out.map(o => o.n + ' : ' + fmt(o.trips) + ' vols, +' + eur(o.amount) + (o.part < 1 ? ' (à mi-régime)' : ''));
  return { sec, asked, capped: asked > sec, gains: out, total, totL, best, trips, text };
}
function applyOffline(S, res, mul) {
  if (!res || !Array.isArray(res.gains)) return { mx: [] }; mul = Math.min(Math.max(+mul || 1, 0), 10);
  for (const o of res.gains) { const b = S.bases[o.k]; if (b) addCash(S, b, fin(o.amount * mul)); } syncLife(S);
  // carnet technique : heures de vol des étapes gérées ; avec chef mécanicien, les visites dues sont faites (XP seulement)
  const mx = []; if (res && res.sec > 0 && !res.mxDone) { res.mxDone = 1; for (const b of S.bases) if (b.open && b.ms && b.mt) { mxAccrue(S, b, res.sec); mx.push(...mxOffline(S, b, res.sec)); } }
  return { mx };
}

// ===================== MÉTA : LINGOTS, RANG, CONTRATS, BOUTIQUE =====================
function cnt(S, k, n) { if (!S.cnt) S.cnt = {}; S.cnt[k] = (S.cnt[k] || 0) + n; }
function award(S, n, why) { n = Math.floor(+n || 0); if (!(n > 0)) return 0; S.ing = fin((S.ing || 0) + n); S.ingTot = fin((S.ingTot || 0) + n); fx({ type: 'ing', n, why, lvl: n >= 10 ? 2 : n >= 3 ? 1 : 0 }); return n; }
// XP du rang r -> r+1 : exponentielle douce jusqu'au rang rkKnee, puis loi de puissance (aucun mur ; rang 100 ≈ 1 M XP)
const rankNeed = r => { r = Math.max(1, r || 1); const K = CFG.rkKnee, nK = CFG.rk0 * CFG.rkG ** (K - 1); return Math.round(r <= K ? CFG.rk0 * CFG.rkG ** (r - 1) : nK * (r / K) ** CFG.rkP); };
const rankIng = r => 1 + Math.floor(r / 5);
function addXp(S, n) {
  if (!(n > 0)) return; S.xp = (S.xp || 0) + n; if (!S.rank) S.rank = 1;
  S.xp = fin(S.xp); S.xpTot = fin((S.xpTot || 0) + n);
  for (let g = 0; g < 100 && S.xp >= rankNeed(S.rank); g++) { S.xp -= rankNeed(S.rank); S.rank++; const ing = award(S, rankIng(S.rank), 'rank'); fx({ type: 'rank', rank: S.rank, ing, lvl: S.rank % 10 === 0 ? 4 : S.rank % 5 === 0 ? 3 : 2 }); livRankGrant(S, false); crewCheck(S); }
}
function onVip(S) { S.gold = (S.gold || 0) + 1; addXp(S, CFG.xpVip); cnt(S, 'vip', 1); return award(S, CFG.ingVip, 'vip'); }
const dailyIng = streak => CFG.ingDaily + CFG.ingDailyStreak * Math.min(7, Math.max(1, streak));
function claimAch(S) { addXp(S, CFG.xpCt); return award(S, CFG.ingAch, 'ach'); }

// revenu « de référence » d'une base : goulot d'étranglement permanent, sans pub, rush, turbo, boost de contrat ni boost de chef
// (sert aux gains VIP, bonus du jour, valise, sauvetages)
function refIncome(S, b) { b = b || S.bases[S.cur]; return rates(S, b, Date.now() + 1e12).income; }
// revenu attendu pour calibrer les contrats : sans chefs, on joue plus lentement à la main
function ctIncome(S, b) { const r = refIncome(S, b); return fullyManaged(b) ? r : r * (b.ms && b.mt ? 0.6 : 0.3); }
const nice = x => { if (x < 10) return Math.max(1, Math.round(x)); const p = 10 ** Math.floor(Math.log10(x)) / 10; return Math.round(x / p) * p; };
const rnd = (a, b) => a + Math.random() * (b - a);
const STAGE_N = { s: 'le minibus', t: 'l\'accueil passagers' };

// ----- contrats -----
// types : lvl (niveau d'une étape), earn (encaisser sur une base), trip (vols), htap (toucher des hélicos), hire (chefs), open (ligne), pres (agrandir), vip, boost
function ctProg(S, c) {
  const b = S.bases[c.bk] || S.bases[0];
  let cur;
  if (c.t === 'lvl') cur = c.kind === 'r' ? b.rl[c.i] : c.kind === 's' ? b.sl : b.tl;
  else if (c.t === 'earn') cur = b.earned - c.b0;
  else if (c.t === 'vip') cur = (S.gold || 0) - c.b0;
  else if (c.t === 'ev') cur = ((S.cnt && S.cnt.evOk) || 0) - c.b0;
  else cur = ((S.cnt && S.cnt[c.t]) || 0) - c.b0;
  cur = Math.max(0, cur);
  return { cur: Math.min(cur, c.goal), goal: c.goal, done: cur >= c.goal, f: Math.min(1, cur / c.goal) };
}
function ctText(S, c) {
  const bn = BASES[c.bk] ? BASES[c.bk].n : '';
  const f = c.fmt || (x => String(x));
  switch (c.t) {
    case 'lvl': return c.kind === 'r' ? 'Monte ' + BASES[c.bk].routes[c.i] + ' au niveau ' + c.goal : 'Monte ' + STAGE_N[c.kind] + ' (' + bn + ') au niveau ' + c.goal;
    case 'earn': return 'Encaisse ' + c.goal + ' € à ' + bn; // le montant est formaté par l'interface
    case 'trip': return 'Fais décoller ' + c.goal + ' vols';
    case 'htap': return 'Touche ' + c.goal + ' fois tes hélicos';
    case 'hire': return c.goal > 1 ? 'Embauche ' + c.goal + ' chefs' : 'Embauche un chef';
    case 'open': return 'Ouvre une nouvelle ligne';
    case 'pres': return 'Agrandis une base';
    case 'vip': return c.goal > 1 ? 'Attrape ' + c.goal + ' clients VIP dorés' : 'Attrape un client VIP doré';
    case 'boost': return 'Lance ' + c.goal + ' coups de boost de chef';
    case 'sar': return c.goal > 1 ? 'Réussis ' + c.goal + ' sauvetages' : 'Réussis un sauvetage';
    case 'ev': return c.goal > 1 ? 'Gère ' + c.goal + ' événements' : 'Gère un événement';
  }
  return '';
}
function ctMake(S, t, o) {
  const c = Object.assign({ id: (S.ctN = (S.ctN || 0) + 1), t, bk: S.cur, b0: 0 }, o);
  if (c.t === 'earn') c.b0 = S.bases[c.bk].earned;
  else if (c.t === 'vip') c.b0 = S.gold || 0;
  else if (c.t === 'ev') c.b0 = (S.cnt && S.cnt.evOk) || 0;
  else if (c.t !== 'lvl') c.b0 = (S.cnt && S.cnt[c.t]) || 0;
  const T = c.T || 180;
  c.rw = c.rw || (CFG.ctIng + Math.floor(T / 240) + Math.floor((S.rank || 1) / 12));
  if (!c.bx && c.id > 3 && Math.random() < CFG.ctBoostP) { c.bx = Math.random() < 0.25 ? 3 : 2; c.bd = Math.round(rnd(2, 4)) * 60; }
  delete c.T; return c;
}
// candidats adaptés à la progression : objectif atteignable en ~ctTmin..ctTmax secondes
function ctGen(S) {
  const b = S.bases[S.cur], n = S.ctN || 0, I = Math.max(ctIncome(S, b), 0.5 * CFG.baseF[b.k]);
  // premiers contrats : scénarisés pour une première victoire en moins d'une minute
  if (n < 3 && S.life < 2000 && !b.k && !b.pres) {
    if (n === 0) return ctMake(S, 'htap', { goal: 15, rw: 3, T: 40 });
    if (n === 1) return ctMake(S, 'hire', { goal: 1, rw: 3, T: 90 });
    return ctMake(S, 'lvl', { kind: 'r', i: 0, goal: Math.max(10, b.rl[0] + 3), rw: 3, T: 150 });
  }
  const T = Math.round(rnd(CFG.ctTmin, Math.min(CFG.ctTmax, CFG.ctTmin + 40 * (S.rank || 1))));
  const have = new Set(S.ct.map(c => c.t)), C = [];
  const budget = b.cash * 0.5 + I * T;
  // niveau d'une étape
  { const opts = []; b.rl.forEach((L, i) => { if (L) opts.push(['r', i]); }); opts.push(['s', 0], ['t', 0]);
    const [kind, i] = opts[Math.floor(Math.random() * opts.length)];
    const L = kind === 'r' ? b.rl[i] : kind === 's' ? b.sl : b.tl, g = kind === 'r' ? CFG.rg : kind === 's' ? CFG.scg : CFG.tcg;
    const first = lvlCost(kind, b, i, 1); let k = Math.floor(Math.log(budget * (g - 1) / first + 1) / Math.log(g));
    k = Math.max(2, Math.min(k, 150)); C.push(['lvl', 3, { kind, i, goal: L + k, T }]); }
  C.push(['earn', 3, { goal: nice(Math.max(30 * CFG.baseF[b.k], I * T)), T }]);
  { let tr = 0; for (let i = 0; i < 10; i++) if (b.rl[i] && b.mr[i]) tr += spdMul(S) / CFG.rTime;
    for (const x of S.bases) if (x !== b && x.open) for (let i = 0; i < 10; i++) if (x.rl[i] && x.mr[i]) tr += spdMul(S) / CFG.rTime;
    if (tr > 0.3) C.push(['trip', 2, { goal: nice(Math.max(20, tr * T)), T }]); }
  C.push(['htap', 1.5, { goal: 5 * Math.round(rnd(4, 8)), T: 90 }]);
  { const cand = []; b.rl.forEach((L, i) => { if (L && !b.mr[i]) cand.push(mgrCost('r', b, i, S)); });
    if (!b.ms) cand.push(mgrCost('s', b, 0, S)); if (!b.mt) cand.push(mgrCost('t', b, 0, S)); cand.sort((x, y) => x - y);
    let k = 0, sum = 0; for (const c of cand) { if (sum + c > b.cash + I * T * 1.2 || k >= 3) break; sum += c; k++; }
    if (k) C.push(['hire', 3, { goal: k, T }]); }
  { const no = openRoutes(b); if (no < maxRoutes(b) && routeOpenCost(b, no) <= b.cash + I * 480) C.push(['open', 4, { goal: 1, T: 300 }]); }
  if (presCost(b) <= b.cash + I * 600) C.push(['pres', 5, { goal: 1, T: 420, rw: CFG.ctIng + 5 + Math.floor((S.rank || 1) / 5) }]);
  C.push(['vip', 1.2, { goal: Math.random() < 0.5 ? 1 : 2, T: 200 }]);
  { const chefs = b.mr.filter(x => x).length + (b.ms ? 1 : 0) + (b.mt ? 1 : 0); if (chefs >= 2) C.push(['boost', 1.2, { goal: Math.min(3, chefs), T: 120 }]); }
  if ((S.rank || 1) >= CFG.sar.unlockRank) C.push(['sar', 1.2, { goal: 1, T: 600 }]);
  if ((S.rank || 1) >= CFG.ev.unlockRank) C.push(['ev', 1.2, { goal: 2, T: 600 }]);
  let pool = C.filter(c => !have.has(c[0])); if (!pool.length) pool = C;
  let tot = pool.reduce((a, c) => a + c[1], 0), r = Math.random() * tot, pick = pool[0];
  for (const c of pool) { r -= c[1]; if (r <= 0) { pick = c; break; } }
  return ctMake(S, pick[0], pick[2]);
}
// emplacements : S.ct ne contient que les contrats actifs ; un emplacement libéré par une réclamation attend CFG.ctRefill s (S.ctWait)
function fillContracts(S) {
  if (!Array.isArray(S.ct)) S.ct = []; if (!Array.isArray(S.ctWait)) S.ctWait = [];
  const N = ctSlotsN(S), nC = () => S.ct.filter(c => !c.x).length;
  while (nC() + S.ctWait.length > N && S.ctWait.length) S.ctWait.pop();
  for (let g = 0; g < 8 && nC() + S.ctWait.length < N; g++) S.ct.push(ctGen(S));
}
function refillContracts(S, now) {
  now = now || Date.now(); if (!Array.isArray(S.ctWait)) S.ctWait = [];
  let ch = false; S.ctWait.sort((a, b) => a - b);
  while (S.ctWait.length && S.ctWait[0] <= now) { S.ctWait.shift(); ch = true; }
  // contrat « client fidèle » expiré
  if (S.ct.some(c => c.x && c.exp && now > c.exp && !ctProg(S, c).done)) { S.ct = S.ct.filter(c => !(c.x && c.exp && now > c.exp && !ctProg(S, c).done)); ch = true; }
  if (ch || S.ct.filter(c => !c.x).length + S.ctWait.length < ctSlotsN(S)) fillContracts(S);
}
// secondes avant que l'emplacement slot (0..ctSlots−1) reçoive un contrat ; 0 s'il est occupé
// (les contrats actifs occupent les premiers emplacements, les emplacements vides suivent dans l'ordre de remplissage)
const ctSlotsN = S => CFG.ctSlots + upL(S, 'slot');
function ctRefillIn(S, slot, now) {
  now = now || Date.now(); const n = (S.ct || []).length; if (slot < n) return 0;
  const w = (S.ctWait || []).slice().sort((a, b) => a - b)[slot - n];
  return w === undefined ? 0 : Math.max(0, Math.ceil((w - now) / 1000));
}
function claimContract(S, idx, now) {
  now = now || Date.now(); const c = S.ct[idx]; if (!c || !ctProg(S, c).done) return null;
  const ing = award(S, c.rw, 'ct'); addXp(S, CFG.xpCt + 3 * (S.rank || 1));
  let boost = null;
  if (c.bx) { const d = c.bd * boostLen(S) * 1000; S.cbMul = Math.max(c.bx, (S.cbUntil || 0) > now ? S.cbMul || 1 : 1); S.cbUntil = Math.max(S.cbUntil || 0, now + d); boost = { mul: c.bx, sec: d / 1000 }; }
  cnt(S, 'ct', 1); S.ct.splice(idx, 1);
  if (!Array.isArray(S.ctWait)) S.ctWait = []; if (!c.x) S.ctWait.push(now + CFG.ctRefill * 1000);
  fx({ type: 'ct', id: c.id, ing, boost, lvl: 2 });
  return { ing, boost, c };
}
function rerollContract(S, idx, now) {
  now = now || Date.now(); if ((S.ctRr || 0) > now || !S.ct[idx] || ctProg(S, S.ct[idx]).done) return false;
  S.ct[idx] = ctGen(S); S.ctRr = now + CFG.ctReroll * 1000; return true;
}

// ----- boutique -----
function shopCost(S, id) { const u = CFG.shop.find(x => x.id === id); const L = upL(S, id); return L >= u.max ? Infinity : Math.ceil(fin(u.c0 * u.g ** L)); }
function buyUp(S, id) {
  const c = shopCost(S, id); if (!((S.ing || 0) >= c)) return false;
  S.ing -= c; S.up[id] = upL(S, id) + 1; S.buys = (S.buys || 0) + 1; addXp(S, 10 * Math.min(S.up[id], 100));
  if (id === 'slot') fillContracts(S); fx({ type: 'shop', id, L: S.up[id], lvl: 1 }); return true;
}
function cashPack(S) { const b = S.bases[S.cur]; return fin(Math.max(2000 * CFG.baseF[b.k], refIncome(S, b) * CFG.instant[0].h * 3600)); }
// compteurs du jour (valises, coffres) : remis à zéro automatiquement au changement de date, ou par dailyReset
function dayCheck(S) { const t = dayStr(); if (S.mDay !== t) { S.mDay = t; S.valN = 0; S.chestN = 0; } }
function dailyReset(S) { S.mDay = dayStr(); S.valN = 0; S.chestN = 0; }
// prix en lingots d'un achat immédiat ; la valise coûte c × valG^(achats du jour)
function instantPrice(S, id) {
  const u = CFG.instant.find(x => x.id === id); if (!u) return Infinity;
  if (id !== 'cash') return u.c;
  dayCheck(S); return Math.ceil(u.c * CFG.valG ** (S.valN || 0));
}
function buyInstant(S, id, now) {
  now = now || Date.now(); const u = CFG.instant.find(x => x.id === id); if (!u) return false;
  const price = instantPrice(S, id); if ((S.ing || 0) < price) return false;
  S.ing -= price; S.buys = (S.buys || 0) + 1;
  if (id === 'cash') { S.valN = (S.valN || 0) + 1; const b = S.bases[S.cur], g = cashPack(S); b.cash = fin(b.cash + g); b.earned = fin(b.earned + g); S.life = fin(S.life + g); syncLife(S); return g; }
  S.turboUntil = Math.max(S.turboUntil || 0, now) + CFG.turboDur * boostLen(S) * 1000; return true;
}
function drainFx() { return FX.splice(0, FX.length); }

// ----- VIP doré -----
// gain d'un VIP attrapé sur la base b : 2 min de revenus (aucun pourcentage de l'argent en caisse)
// revenu de référence (sans pub, rush, turbo ni boost de chef) : le gain ne dépend pas d'un boost en cours
function vipPay(S, b) { b = b || S.bases[S.cur]; return fin(Math.max(50 * CFG.baseF[b.k], refIncome(S, b) * 120) * vipGen(S)); }
// bonus du jour (argent) pour le jour de série streak : 10 min de revenu de référence × jour (plafonné à 7)
function dailyCash(S, streak, b) { b = b || S.bases[S.cur]; return Math.min(1e300, fin(Math.max(200 * CFG.baseF[b.k], refIncome(S, b) * CFG.dailySec) * Math.min(Math.max(1, Math.floor(+streak) || 1), 7))); }
// délai (s) avant le prochain VIP
const vipDelay = S => { const b = S && S.bases && S.bases[S.cur]; return (60 + Math.random() * 70) / (Math.min(vipRate(S), 1.5) * (b ? Math.min(6, bx(S, b, Date.now()).vip) : 1)); };

// ----- ×2 (anciennement « publicités ») -----
// v6 : plus aucune vidéo. S.adUntil est une réserve de « ×2 » GAGNÉE en jeu (coffre du brief, jalons, événements), adCap s au plus.
function grantX2(S, sec, why, now) {
  now = now || Date.now(); sec = Math.max(0, +sec || 0); if (!sec) return 0;
  const end = Math.max(S.adUntil || 0, now) + sec * boostLen(S) * 1000;
  S.adUntil = Math.min(end, now + CFG.adCap * 1000); const left = Math.max(0, (S.adUntil - now) / 1000);
  fx({ type: 'x2', sec: left, why: why || '', lvl: 1 }); return left;
}
// stubs sûrs (anciennes interfaces) : ne donnent plus rien
function watchAd(S, now) { return adLeft(S, now); }
const adLeft = (S, now) => Math.max(0, ((S.adUntil || 0) - (now || Date.now())) / 1000); // secondes de ×2 en réserve
const adFull = () => true; // l'ancien bouton « ×2 vidéo » reste désactivé
function chestLeft() { return 0; }
function openChest() { return 0; }

// ----- Concession (prestige global, infini) -----
// v6 : loi de puissance sur log10 des gains de la partie (S.lrL) : gain relatif stable, jamais plafonné
const concKOf = S => (S && S.concK > 0 ? S.concK : CFG.concK);
// barrière douce : au-delà de concBarA, l'échelle s'étire (diverge vers concBarA + concBarW, bornée)
function concBarL(l) { const a = CFG.concBarA, w = CFG.concBarW; if (!(l > a) || !(w > 0)) return l; const x = Math.min(0.999, (l - a) / w); return a - w * Math.log(1 - x); }
function concedeGainL(S, l) { const x = CFG.concP * (concBarL(l) - concKOf(S)); return x > -2 ? Math.floor(CFG.concA * pw(Math.min(x, 300))) : 0; }
function concedeGain(S) { syncLife(S); const l = S.lrL > 0 ? S.lrL : LG(Math.max(1, S.lifeRun || 0)); return concedeGainL(S, l); }
// agrandissements de l'Himalaya exigés pour la n-ième Concession : 20, puis +4 par Concession signée (cycles qui s'allongent doucement)
const concPresN = S => CFG.concPres + CFG.concPresStep * Math.min(200, Math.max(0, ((S && S.concN) || 0) - ((S && S.concN0) || 0))); // concN0 : Concessions signées avant la mise à jour (pas de nouvelle exigence rétroactive)
const concTodayOk = S => !(S && S.concDay !== undefined && S.concDay >= gateDay(S)); // une Concession par jour au plus (la nouvelle licence d'exploitation arrive le lendemain)
const concDayOk = S => ((S.concN || 0) > 0 || gateDay(S) >= (CFG.concDay || 0)) && concTodayOk(S);
function canConcede(S) { const b = S.bases[5]; return !!(b && b.open && b.pres >= concPresN(S) && concDayOk(S) && concedeGain(S) >= 1); }
// « Signer maintenant : revenus ×X » (multiplicateur des Étoiles après / avant)
function concedeMul(S) { const g = concedeGain(S); return starMulE((S.etoiles || 0) + g) / starMul(S); }
const concState = S => { const g = concedeGain(S), b5 = S.bases[5], dOk = concDayOk(S), dl = dOk ? 0 : !concTodayOk(S) ? 1 : Math.max(1, (CFG.concDay || 0) - gateDay(S)); return { gain: g, mul: concedeMul(S), can: canConcede(S), pres: b5 ? b5.pres : 0, presNeed: concPresN(S), open: !!(b5 && b5.open), hot: concedeMul(S) >= 2, etoiles: S.etoiles || 0, n: S.concN || 0, lrL: S.lrL > 0 ? S.lrL : 0,
  dayOk: dOk, dayLeft: dl, why: !dOk && !concTodayOk(S) ? 'Nouvelle Concession possible demain' : !dOk ? 'Dossier de Concession à l\'étude : encore ' + dl + (dl > 1 ? ' jours' : ' jour') : !(b5 && b5.open) ? 'Ouvre l\'Himalaya' : (b5.pres || 0) < concPresN(S) ? 'Himalaya : ' + (b5.pres || 0) + '/' + concPresN(S) + ' agrandissements' : g < 1 ? 'Les gains de la partie sont encore trop faibles' : '', pts: concLicPts(S) }; };
// remet à zéro toutes les bases et leur argent ; garde rang, boutique, succès, lingots ; ajoute les Étoiles. Renvoie le gain (0 si impossible).
function concede(S) {
  if (!canConcede(S)) return 0;
  const gain = concedeGain(S);
  const lp = concLicPts(S); S.licPts = (S.licPts || 0) + lp;
  S.etoiles = (S.etoiles || 0) + gain; S.concN = (S.concN || 0) + 1; S.concDay = gateDay(S);
  const mBefore = starMulE((S.etoiles || 0) - gain);
  S.bases = BASES.map((x, k) => { const o = S.bases[k] || {}, nb = newBase(k); nb.rec = o.rec || {}; nb.nvg = o.nvg ? 1 : 0; if (Array.isArray(o.dep)) nb.dep = o.dep.slice(); nb.ceil = o.ceil || 0; return nb; }); S.cur = 0;
  recCheck(S, 'conc', -1, gain);
  S.wx = []; for (const f of S.fer || []) if (f.rw && f.rw.kind === 'cash') f.rw = { kind: 'ing', n: f.trial ? CFG.fer.trial.ing : CFG.fer.ing[f.d] || 1 }; // vol de nuit (lingots) conservé // records de palier conservés (pas de lingots en double)
  S.lifeRun = 0; S.lifeMark = fin(S.life || 0); S.lrL = 0; S.evm = []; if (S.ev) S.ev.cur = null; bxV++;
  S.ct = []; S.ctWait = []; fillContracts(S);
  if (S.sar) { S.sar.cur = null; S.sar.t = Math.max(S.sar.t || 0, CFG.sar.gapMin); }
  cnt(S, 'conc', 1); addXp(S, CFG.xpBase * 6);
  fx({ type: 'concede', gain, etoiles: S.etoiles, mul: starMul(S) / Math.max(1, mBefore), licPts: lp, lvl: 4 });
  fx({ type: 'licPts', n: lp, pts: S.licPts, lvl: 2 });
  return gain;
}
const starBonus = S => starMul(S); // multiplicateur des Étoiles (×(1 + 0,1 × Étoiles))

// ----- succès infinis (paliers) -----
// next(k) : objectif du palier k+1 (k = paliers déjà atteints) ; val(S) : valeur suivie
const geo = (a, r) => k => a * r ** k;
const seq = (list, r) => k => k < list.length ? list[k] : nice(list[list.length - 1] * r ** (k - list.length + 1));
const achTracks = [
  { id: 'lvl', name: 'Ligne de légende', d: 'Monter une ligne au niveau', next: geo(100, 2), val: S => Math.max(0, ...S.bases.map(b => Math.max(...b.rl))) },
  { id: 'vip', name: 'Chasseur de VIP', d: 'Attraper des clients VIP dorés', next: geo(10, 5), val: S => S.gold || 0 },
  { id: 'pres', name: 'Bâtisseur', d: 'Agrandir des bases', next: seq([1, 3, 10, 25, 60], 2.5), val: S => (S.cnt && S.cnt.pres) || 0 },
  { id: 'ct', name: 'Contrats honorés', d: 'Remplir des contrats', next: seq([5, 25, 100, 400], 4), val: S => (S.cnt && S.cnt.ct) || 0 },
  { id: 'sar', name: 'Ange gardien', d: 'Réussir des sauvetages', next: seq([1, 5, 15, 40, 100], 2.5), val: S => (S.sar && S.sar.n) || 0 },
  { id: 'life', name: 'Fortune', d: 'Gagner au total', next: geo(1e6, 1000), val: S => S.life || 0, log: true },
  { id: 'fh', name: 'Carnet de vol', d: 'Cumuler des heures de vol', next: geo(1000, 3), val: S => S.fhTot || 0 }
];
function trackTier(t, v) { let k = 0; while (k < 400 && v >= t.next(k)) k++; return k; }
// met à jour S.achT (paliers jamais perdus) ; renvoie true si un palier a été franchi
function updAchT(S) {
  if (!S.achT) S.achT = {}; let ch = false;
  for (const t of achTracks) {
    const k = trackTier(t, t.val(S));
    if (k > (S.achT[t.id] || 0)) { S.achT[t.id] = k; ch = true; fx({ type: 'achT', id: t.id, name: t.name, tier: k }); }
  }
  return ch;
}
// état de chaque piste : {id, name, d, tier, cur, next, prev, progress 0..1}
function achTrackState(S) {
  updAchT(S);
  return achTracks.map(t => {
    const tier = S.achT[t.id] || 0, cur = t.val(S), next = t.next(tier), prev = tier ? t.next(tier - 1) : 0;
    let p = t.log ? (LG(Math.max(1, cur)) - LG(Math.max(1, prev))) / (LG(next) - LG(Math.max(1, prev))) : (cur - prev) / (next - prev);
    p = Math.max(0, Math.min(1, p || 0));
    return { id: t.id, name: t.name, d: t.d, tier, cur, next, prev, progress: p };
  });
}

// ===================== LIVRÉES =====================
const LIV_BY = {}; for (const l of CFG.liv) LIV_BY[l.id] = l;
const livById = id => LIV_BY[id] || null;
const livOwn = (S, id) => !!(S && S.liv && S.liv.own && S.liv.own[id]);
// nombre de séries complètes (4/4)
let livV = 0; const livC = typeof WeakMap !== 'undefined' ? new WeakMap() : null; // cache (permMul est appelé très souvent)
function livSets(S) {
  const own = S && S.liv && S.liv.own; if (!own) return 0;
  const c = livC && livC.get(own); if (c && c.v === livV) return c.n;
  let n = 0; for (const st of CFG.livSets) if (CFG.liv.every(l => l.set !== st || own[l.id])) n++;
  if (livC) livC.set(own, { v: livV, n }); return n;
}
const livMul = S => 1 + CFG.livSet * livSets(S);
function livAdd(S, id, how, quiet) {
  if (!S.liv) S.liv = newLiv(); const l = livById(id); if (!l || S.liv.own[id]) return false;
  const before = livSets(S); S.liv.own[id] = 1; livV++; S.liv.seen[id] = 0; const after = livSets(S);
  if (!quiet) fx({ type: 'liv', id, n: l.n, set: l.set, how, setDone: after > before, sets: after });
  return true;
}
// achat en lingots (livrées avec prix p) ; renvoie true si achetée
function livBuy(S, id) {
  const l = livById(id); if (!l || !(l.p > 0) || livOwn(S, id) || !((S.ing || 0) >= l.p)) return false;
  S.ing -= l.p; S.buys = (S.buys || 0) + 1; livAdd(S, id, 'buy'); return true;
}
// offre la première livrée non possédée d'une série ; renvoie son id ou null
function livGrant(S, set, quiet) {
  const l = CFG.liv.find(x => x.set === set && !livOwn(S, x.id) && !(x.p > 0)); if (!l) return null;
  livAdd(S, l.id, 'grant', quiet); return l.id;
}
// livrées de rang (séries « rangs » et « saisons ») : toutes celles dont le rang est atteint
function livRankGrant(S, quiet) { const out = []; for (const l of CFG.liv) if (l.r && (S.rank || 1) >= l.r && !livOwn(S, l.id)) { livAdd(S, l.id, 'rank', quiet); out.push(l.id); } return out; }
// rattrapage (anciennes sauvegardes) : rang, agrandissements, sauvetages déjà accomplis
function livCatchUp(S, quiet) {
  livRankGrant(S, quiet);
  const want = { atelier: Math.floor(((S.cnt && S.cnt.pres) || 0) / CFG.livPresEvery), secours: Math.floor(((S.sar && S.sar.n) || 0) / CFG.sar.livEvery) };
  for (const st in want) { let have = CFG.liv.filter(l => l.set === st && livOwn(S, l.id)).length; while (have < want[st] && livGrant(S, st, quiet)) have++; }
}
const LIV_KEY = /^b[0-9](r[0-9]|s)?$/;
// équipe une livrée possédée : key = 'b'+k (toute la base), 'b'+k+'r'+i (une ligne), 'b'+k+'s' (navette) ; id null = retire la surcharge
function livEquip(S, key, id) {
  if (!S.liv || !LIV_KEY.test(String(key))) return false;
  if (id === null || id === undefined || id === '') { delete S.liv.eq[key]; return true; }
  if (!livOwn(S, id)) return false;
  S.liv.eq[key] = id; S.liv.seen[id] = 1; cnt(S, 'livEq', 1); fx({ type: 'livEq', key, id }); return true;
}
// livrée affichée pour la ligne i de la base bk (i = -1 : navette) : ligne/navette -> base -> 'std'
function livFor(S, bk, i) {
  S = S || curS; const eq = (S && S.liv && S.liv.eq) || {};
  const k1 = i === -1 ? 'b' + bk + 's' : i >= 0 ? 'b' + bk + 'r' + i : null;
  return livById((k1 && eq[k1]) || eq['b' + bk]) || LIV_BY.std;
}
function livSeen(S, id) { if (S && S.liv && livOwn(S, id)) S.liv.seen[id] = 1; }
const livUnseen = S => CFG.liv.filter(l => livOwn(S, l.id) && !S.liv.seen[l.id]).length;
// catalogue pour l'interface : [{...livrée, owned, seen, equippedKeys}]
function livList(S) {
  const eq = (S && S.liv && S.liv.eq) || {};
  return CFG.liv.map(l => Object.assign({}, l, { owned: livOwn(S, l.id), seen: !!(S && S.liv && S.liv.seen[l.id]), equippedKeys: Object.keys(eq).filter(k => eq[k] === l.id) }));
}
// progression par série : [{set, n, have, tot, done, bonus}]
function livSetProg(S) { return CFG.livSets.map(st => { const L = CFG.liv.filter(l => l.set === st), have = L.filter(l => livOwn(S, l.id)).length; return { set: st, n: CFG.livSetN[st], have, tot: L.length, done: have === L.length, bonus: CFG.livSet }; }); }

// ===================== ALERTES SECOURS =====================
// le compte à rebours (S.sar.t, secondes de JEU) ne tourne que pendant tick ; les étapes de mission sont horodatées (ms)
// et décalées si le jeu a été suspendu (onglet caché, appli fermée) : rien ne se passe hors du jeu, aucune pénalité.
const sarDur = st => { const c = CFG.sar; return st === 'alert' ? c.accept : st === 'out' ? c.out : st === 'hoist' ? c.hoistMax : c.back; };
const sarGap = () => Math.round(rnd(CFG.sar.gapMin, CFG.sar.gapMax));
function sarDayCheck(S) { const d = dayStr(); if (S.sar.day !== d) { S.sar.day = d; S.sar.dayN = 0; } }
function sarSpawn(S, now) {
  const bk = S.cur, b = S.bases[bk]; if (!b || !b.open) return null;
  const open = []; b.rl.forEach((L, i) => { if (L) open.push(i); }); if (!open.length) return null;
  const i = open[Math.floor(Math.random() * open.length)], kinds = sarKindsFor(S, BASES[bk].theme);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  S.sar.id = (S.sar.id || 0) + 1;
  const c = S.sar.cur = { id: S.sar.id, bk, i, kind, st: 'alert', exp: now + CFG.sar.accept * 1000, t0: now, hb: 0, q: 1 };
  fx({ type: 'sar', st: 'alert', id: c.id, bk, i, kind, dest: BASES[bk].routes[i], base: BASES[bk].n });
  return c;
}
function sarEnd(S) { S.sar.cur = null; const b = S.bases[S.cur]; S.sar.t = Math.round(sarGap() / (b && bx(S, b, Date.now()).sar > 1 ? 1.5 : 1) / (1 + 0.1 * licL(S, 'hems'))); }
function sarTick(S, dt, now) {
  if (!S.sar) S.sar = newSar(); const z = S.sar; now = now || Date.now();
  const gap = z.lt ? now - z.lt - dt * 1000 : 0; z.lt = now;
  const c = z.cur;
  // v6 phase 2 : mission déjà en vol (en route, treuillage, retour) pendant une longue absence (> 30 s, appli fermée) :
  // l'équipage la termine seul (treuillage automatique, q = 1) et elle est payée au retour, au lieu de rester figée
  if (c && gap > 30000 && (c.st === 'out' || c.st === 'hoist' || c.st === 'back') && S.bases[c.bk] && S.bases[c.bk].open) { c.q = c.st === 'back' ? c.q || 1 : 1; c.auto = 1; c.off = 1; if (c.st !== 'back') fx({ type: 'sar', st: 'back', id: c.id, q: c.q, auto: true, offline: true }); sarDone(S, now); return; }
  if (c && gap > 2000) { c.exp += gap; c.t0 += gap; if (c.hb) c.hb += gap; } // jeu suspendu : la mission attend
  if ((S.rank || 1) < CFG.sar.unlockRank) return;
  if (!c) { z.t = (z.t || 0) - dt; if (z.t <= 0) sarSpawn(S, now); return; }
  const b = S.bases[c.bk]; if (!b || !b.open) { sarEnd(S); return; }
  if (!b.rl[c.i]) c.i = 0; // ligne refermée (agrandissement) : la mission vise la première ligne
  if (c.st === 'alert') { if (now >= c.exp) { z.miss = (z.miss || 0) + 1; fx({ type: 'sarMiss', id: c.id, bk: c.bk, i: c.i, kind: c.kind }); sarEnd(S); } return; }
  if (c.st === 'out' && now - c.t0 >= CFG.sar.out * 1000) { c.st = 'hoist'; c.t0 = now; c.hb = now; fx({ type: 'sar', st: 'hoist', id: c.id }); }
  if (c.st === 'hoist' && now - c.t0 >= CFG.sar.hoistMax * 1000) { c.q = 1; c.st = 'back'; c.t0 = now; fx({ type: 'sar', st: 'back', id: c.id, q: 1, auto: true }); }
  if (c.st === 'back' && now - c.t0 >= CFG.sar.back * 1000) sarDone(S, now);
}
// gain d'un sauvetage réussi (calcul seul) : argent = max(50 × échelle, revenu de référence × cashSec) × q ;
// lingots tant que moins de dayFull sauvetages aujourd'hui ; XP
function sarPay(S, q, bk) {
  const c = S.sar && S.sar.cur; q = q || (c && c.q) || 1; bk = bk !== undefined ? bk : c ? c.bk : S.cur;
  const b = S.bases[bk] || S.bases[S.cur]; sarDayCheck(S);
  const g = fin(Math.max(50 * CFG.baseF[b.k], refIncome(S, b) * CFG.sar.cashSec) * q * bx(S, b, Date.now()).sar);
  const ing = S.sar.dayN < CFG.sar.dayFull ? CFG.sar.ing + Math.floor((S.rank || 1) / CFG.sar.ingRankDiv) : 0;
  return { g, ing, xp: CFG.sar.xp, q, full: S.sar.dayN >= CFG.sar.dayFull };
}
function sarDone(S, now) {
  const z = S.sar, c = z.cur; if (!c) return null;
  const r = sarPay(S, c.q, c.bk), b = S.bases[c.bk];
  b.cash = fin(b.cash + r.g); b.earned = fin(b.earned + r.g); S.life = fin(S.life + r.g); syncLife(S);
  z.n = (z.n || 0) + 1; z.dayN++; cnt(S, 'sar', 1);
  if (r.ing) award(S, r.ing, 'sar'); addXp(S, r.xp);
  r.liv = z.n % CFG.sar.livEvery === 0 ? livGrant(S, 'secours') : null;
  if (S.crew) for (const id in S.crew) { const d = CREW_BY[id]; if (d && S.crew[id].bk === c.bk) crewGainXp(S, id, d.job === 'treuil' ? 40 : 15); }
  crewCheck(S);
  fx({ type: 'sarPay', id: c.id, bk: c.bk, i: c.i, kind: c.kind, g: r.g, ing: r.ing, xp: r.xp, q: r.q, full: r.full, liv: r.liv, n: z.n, offline: !!c.off });
  sarEnd(S); return r;
}
// « Décoller » : alerte acceptée -> en route
function sarGo(S, now) {
  now = now || Date.now(); const c = S.sar && S.sar.cur; if (!c || c.st !== 'alert' || now >= c.exp) return false;
  c.st = 'out'; c.t0 = now; fx({ type: 'sar', st: 'out', id: c.id }); return true;
}
// treuillage réussi (maintien terminé côté interface) : q = preciseMul -> retour
function sarHoist(S, now) {
  now = now || Date.now(); const c = S.sar && S.sar.cur; if (!c || c.st !== 'hoist') return false;
  c.q = CFG.sar.preciseMul; c.st = 'back'; c.t0 = now; fx({ type: 'sar', st: 'back', id: c.id, q: c.q, auto: false }); return true;
}
// état courant pour l'affichage : null ou {...cur, left (s restantes de l'étape), dur, f (0..1 écoulé), dest, base, row}
function sarState(S, now) {
  S = S || curS; const c = S && S.sar && S.sar.cur; if (!c) return null; now = now || Date.now();
  const dur = sarDur(c.st), end = c.st === 'alert' ? c.exp : c.t0 + dur * 1000, left = Math.max(0, (end - now) / 1000);
  return Object.assign({}, c, { left, dur, f: Math.min(1, Math.max(0, 1 - left / dur)), dest: BASES[c.bk].routes[c.i], base: BASES[c.bk].n, holdMs: CFG.sar.holdMs });
}
// secondes de jeu avant la prochaine alerte (null : verrouillé par le rang ; 0 : mission en cours)
const sarNext = S => (S.rank || 1) < CFG.sar.unlockRank ? null : S.sar && S.sar.cur ? 0 : Math.max(0, (S.sar && S.sar.t) || 0);

// ===================== CARNET TECHNIQUE (visites d'entretien) =====================
// k = 0..9 : lignes ; k = 10 : minibus (« heures moteur »). Une visite toutes les CFG.mx.intv heures ; une seule visite à la fois par base (un poste d'atelier).
// Bonus : après une visite, la ligne (ou la capacité du minibus) rapporte ×mul jusqu'à la visite suivante ; visite due = bonus arrêté (×1), jamais moins.
const MX0 = { on: false, pause: false, mul: 1 };
function mxKind(n) { n = Math.max(1, Math.floor(n) || 1); let r = CFG.mx.kinds[0]; for (const x of CFG.mx.kinds) if (n % x.every === 0 && x.every >= r.every) r = x; return r; }
const mxKindById = id => CFG.mx.kinds.find(x => x.id === id) || null;
const mxOpen = (b, k) => k === 10 ? !!b.open : !!(b.rl && b.rl[k]);
const mxNextAt = (b, k) => (((b.mxN && b.mxN[k]) || 0) + 1) * CFG.mx.intv;
const mxLate = (b, k) => !!(b.fh && b.fh[k] >= mxNextAt(b, k)); // seuil d'heures dépassé (visite due ou en cours)
// visite due : étape ouverte, heures atteintes, pas déjà à l'atelier
function mxDue(b, k) { return !!(b && b.fh && mxOpen(b, k) && !(b.mxT[k] > 0) && mxLate(b, k)); }
// bonus effectif (≥ 1) de l'étape k
function mxBonus(b, k) { if (!b || !b.mxB || b.mxT[k] > 0 || mxLate(b, k)) return 1; return Math.max(1, b.mxB[k] || 1); }
// état instantané : visite en cours ? pause (hélico seul / minibus, les pauseMax premières secondes) ? multiplicateur
function mxNow(b, k, now) {
  if (!b.mxT) return MX0;
  const t = b.mxT[k];
  if (!(t > 0)) { const m = mxBonus(b, k); return m > 1 ? { on: false, pause: false, mul: m } : MX0; }
  const on = t > now, solo = k === 10 || tiers(b.rl[k] || 0, CFG.heliAt) <= 1;
  return { on, pause: on && solo && now - (b.mxS[k] || 0) < CFG.mx.pauseMax * 1000, mul: 1 };
}
const mxBays = b => { let n = 0; if (b.mxT) for (let k = 0; k < MXK; k++) if (b.mxT[k] > 0) n++; return n; };
// étape à l'atelier (-1 : aucune)
function mxBusy(b) { if (b && b.mxT) for (let k = 0; k < MXK; k++) if (b.mxT[k] > 0) return k; return -1; }
function mxAdd(S, b, k, h) { if (!b.fh || !(h > 0)) return; b.fh[k] += h; S.fhTot = (S.fhTot || 0) + h; }
function mxStartIn(S, b, k, now, auto) {
  const kind = mxKind(b.mxN[k] + 1), fast = (b.mxFast || 0) > now ? 0.25 : 1, dur = kind.dur * (auto ? CFG.mx.autoSlow : 1) * crewMxK(S, b) * fast * Math.max(0.4, 1 - 0.08 * extLv(b, 'atl')) * (1 - 0.1 * licL(S, 'p145'));
  if (fast < 1) { b.mxFast = 0; b.mxP = 1; } // arrivage de pièces : visite express et bonus +0,25
  b.mxS[k] = now; b.mxT[k] = now + dur * 1000; b.mxK[k] = kind.id; b.mxA[k] = auto ? 1 : 0;
  fx({ type: 'mxStart', bk: b.k, k, kind: kind.id, name: kind.n, dur, auto: !!auto });
  return { bk: b.k, k, kind: kind.id, name: kind.n, dur, end: b.mxT[k], auto: !!auto };
}
// lancer une visite due sur la base affichée (gratuit) ; renvoie {bk, k, kind, name, dur, end, auto} ou false
function mxStart(S, k, now) {
  now = now || Date.now(); const b = S.bases[S.cur]; k = Math.floor(+k);
  if (!b || !b.open || !b.mxT || !(k >= 0 && k < MXK) || !mxDue(b, k) || mxBays(b) >= CFG.mx.bays) return false;
  cnt(S, 'mxMan', 1); return mxStartIn(S, b, k, now, false);
}
function mxDone(S, b, k, off) {
  const kind = mxKindById(b.mxK[k]) || mxKind(b.mxN[k] + 1), man = !b.mxA[k];
  b.mxN[k]++; b.mxB[k] = Math.max(1, kind.mul) + (b.mxP ? 0.25 : 0); b.mxP = 0; b.mxT[k] = 0;
  if (S.crew) for (const id in S.crew) { const d = CREW_BY[id]; if (d && d.job === 'meca' && S.crew[id].bk === b.k) crewGainXp(S, id, 10); } b.mxS[k] = 0; b.mxK[k] = ''; b.mxA[k] = 0;
  addXp(S, kind.xp); const ing = man && !off ? award(S, kind.ing, 'mx') : 0;
  const liv = kind.liv ? livGrant(S, 'atelier') : null; cnt(S, 'mx', 1);
  const e = { type: 'mx', bk: b.k, k, kind: kind.id, name: kind.n, mul: b.mxB[k], xp: kind.xp, ing, liv, auto: !man, offline: !!off, n: b.mxN[k] };
  fx(e); return e;
}
// visite due la plus en retard (-1 : aucune)
function mxPick(b) { let best = -1, over = -1; for (let k = 0; k < MXK; k++) if (mxDue(b, k)) { const o = b.fh[k] - mxNextAt(b, k); if (o > over) { over = o; best = k; } } return best; }
function mxTick(S, now) {
  now = now || Date.now();
  for (const b of S.bases) {
    if (!b.open || !b.mxT) continue;
    for (let k = 0; k < MXK; k++) if (b.mxT[k] > 0 && now >= b.mxT[k]) mxDone(S, b, k, false);
    if (b.mech && mxBays(b) < CFG.mx.bays) { const k = mxPick(b); if (k >= 0) mxStartIn(S, b, k, now, true); }
  }
}
// heures de vol accumulées en sec secondes par les étapes gérées (absence, simulation)
function mxAccrue(S, b, sec) {
  if (!b.fh || !(sec > 0)) return;
  for (let i = 0; i < 10; i++) if (b.rl[i] && b.mr[i]) mxAdd(S, b, i, sec * spdMul(S) / CFG.rTime * CFG.mx.fhTrip);
  if (b.ms) mxAdd(S, b, 10, sec / shuttle(S, b, Date.now() + 1e12).round * CFG.mx.fhShuttle);
}
// absence : le chef mécanicien fait les visites dues, l'une après l'autre (durée ×autoSlow), XP seulement
function mxOffline(S, b, sec) {
  const out = []; if (!b.mech || !b.mxT) return out; let budget = sec;
  for (let g = 0; g < 40; g++) {
    if (mxBays(b) >= CFG.mx.bays) break; const k = mxPick(b); if (k < 0) break;
    const kind = mxKind(b.mxN[k] + 1), cost = kind.dur * CFG.mx.autoSlow; if (cost > budget) break;
    budget -= cost; b.mxK[k] = kind.id; b.mxA[k] = 1; out.push(mxDone(S, b, k, true));
  }
  return out;
}
const mechCost = (S, b) => fin(mgrCost('s', b || S.bases[S.cur], 0, S) * CFG.mx.mechK);
// embaucher le chef mécanicien de la base affichée (lance seul les visites dues, en ×autoSlow, sans lingots)
function hireMech(S) {
  const b = S.bases[S.cur]; if (!b || !b.open || b.mech) return false;
  const c = mechCost(S, b); if (!(b.cash >= c)) return false;
  b.cash -= c; b.mech = 1; cnt(S, 'hire', 1); addXp(S, CFG.xpHire); fx({ type: 'mech', bk: b.k }); return true;
}
// état du carnet de la base b (objet ou index) : tableau de 11 entrées (10 = minibus) + propriétés busy, mech, mechCost, due
function mxState(S, b, now) {
  S = S || curS; now = now || Date.now(); b = typeof b === 'number' ? S.bases[b] : b || S.bases[S.cur];
  const out = [];
  for (let k = 0; k < MXK; k++) {
    const t = b.mxT ? b.mxT[k] : 0, inP = t > 0, kind = inP ? (mxKindById(b.mxK[k]) || mxKind(b.mxN[k] + 1)) : mxKind(((b.mxN && b.mxN[k]) || 0) + 1);
    const dur = inP ? (t - (b.mxS[k] || t)) / 1000 : kind.dur, left = inP ? Math.max(0, (t - now) / 1000) : 0;
    out.push({ k, bus: k === 10, open: mxOpen(b, k), fh: b.fh ? b.fh[k] : 0, n: b.mxN ? b.mxN[k] : 0, nextAt: mxNextAt(b, k), due: mxDue(b, k), inProgress: inP, auto: !!(inP && b.mxA[k]),
      left, dur, f: inP && dur > 0 ? Math.min(1, Math.max(0, 1 - left / dur)) : 0, kind, bonus: mxBonus(b, k), mul: b.mxB ? b.mxB[k] : 1,
      pause: inP ? mxNow(b, k, now).pause : false, checks: k === 10 ? CFG.mx.checkBus : CFG.mx.check[kind.id] || [] });
  }
  out.busy = mxBusy(b); out.mech = !!b.mech; out.mechCost = mechCost(S, b); out.due = out.filter(x => x.due).map(x => x.k);
  return out;
}
// étapes dont la visite est due (pour l'indice « Visite due : Monaco ») : [{k, name}]
function mxDueList(S, b) { S = S || curS; b = typeof b === 'number' ? S.bases[b] : b || S.bases[S.cur]; const out = []; for (let k = 0; k < MXK; k++) if (mxDue(b, k)) out.push({ k, name: k === 10 ? 'Minibus' : BASES[b.k].routes[k] }); return out; }

// ===================== MÉTÉO VIVANTE =====================
// S.wx[bk] = {kind (nom affiché), id, ph 'none'|'front'|'window', left (s de jeu), dur, next (s de jeu avant le prochain front), lines [i], bl {i: valeur en attente}}
// Tout est compté en secondes de JEU (tick) : rien ne se passe appli fermée. Un front n'apparaît que sur la base affichée.
const wxGap = () => Math.round(rnd(CFG.wx.gapMin, CFG.wx.gapMax));
function wxNew() { return { kind: '', id: '', ph: 'none', left: 0, dur: 0, next: wxGap(), lines: [], bl: {} }; }
function wxGet(S, k) { if (!Array.isArray(S.wx)) S.wx = []; return S.wx[k] || (S.wx[k] = wxNew()); }
// déclenche un front sur la base b (tests / interface) ; renvoie l'état ou null
function wxSpawn(S, b) {
  b = typeof b === 'number' ? S.bases[b] : b || S.bases[S.cur]; if (!b || !b.open) return null;
  const w = wxGet(S, b.k), open = []; b.rl.forEach((L, i) => { if (L) open.push(i); }); if (!open.length || w.ph !== 'none') return null;
  const n = Math.min(open.length, CFG.wx.linesMin + Math.floor(Math.random() * (CFG.wx.linesMax - CFG.wx.linesMin + 1)));
  for (let j = open.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [open[j], open[r]] = [open[r], open[j]]; }
  const ks = CFG.wxKinds[BASES[b.k].theme] || [{ id: 'gale', n: 'Coup de vent' }], kd = ks[Math.floor(Math.random() * ks.length)];
  Object.assign(w, { kind: kd.n, id: kd.id, ph: 'front', left: Math.round(rnd(CFG.wx.frontMin, CFG.wx.frontMax)), lines: open.slice(0, n).sort((x, y) => x - y), bl: {} }); w.dur = w.left;
  fx({ type: 'wx', phase: 'front', bk: b.k, kind: w.kind, id: w.id, lines: w.lines.slice(), left: w.left });
  return w;
}
function wxTick(S, dt, now) {
  if (!(dt > 0)) return; if (!Array.isArray(S.wx)) S.wx = [];
  for (const b of S.bases) {
    if (!b.open) continue; let w = S.wx[b.k];
    if (!w) { if (b.k !== S.cur) continue; w = wxGet(S, b.k); }
    if (w.ph === 'front') {
      for (const i of w.lines) if (b.rl[i] && (b.mr[i] || b.rr[i])) { const r = route(S, b, i, now); if (r) w.bl[i] = fin((w.bl[i] || 0) + r.rate * dt); }
      w.left -= dt;
      if (w.left <= 0) { w.ph = 'window'; w.left = w.dur = CFG.wx.win; fx({ type: 'wx', phase: 'window', bk: b.k, kind: w.kind, id: w.id, lines: w.lines.slice(), left: w.left, mul: CFG.wx.mul }); }
    } else if (w.ph === 'window') {
      w.left -= dt;
      if (w.left <= 0) { // fin de fenêtre : ce qui reste de l'attente est livré sur les hélisurfaces (bilan jamais négatif)
        let rel = 0; for (const i in w.bl) { const v = w.bl[i]; if (v > 0 && b.rl[i]) { b.rs[i] = fin(b.rs[i] + v); rel = fin(rel + v); } }
        const e = { type: 'wx', phase: 'none', bk: b.k, kind: w.kind, id: w.id, lines: w.lines.slice(), released: rel };
        Object.assign(w, { ph: 'none', left: 0, dur: 0, lines: [], bl: {}, next: wxGap() }); fx(e);
      }
    } else if (b.k === S.cur && (S.rank || 1) >= CFG.wx.unlockRank && openRoutes(b) >= CFG.wx.minRoutes) {
      w.next -= dt; if (w.next <= 0) wxSpawn(S, b);
    }
  }
}
// état météo de la base b (objet ou index) : {bk, base, kind, id, phase 'none'|'front'|'window', left, dur, f, lines, names, mul, next}
function wxState(S, b) {
  S = S || curS; b = typeof b === 'number' ? S.bases[b] : b || S.bases[S.cur];
  const w = S.wx && S.wx[b.k], on = w && w.ph !== 'none';
  const lines = on ? w.lines.filter(i => b.rl[i]) : [];
  return { bk: b.k, base: BASES[b.k].n, kind: on ? w.kind : '', id: on ? w.id : '', phase: on ? w.ph : 'none', left: on ? Math.max(0, w.left) : 0, dur: on ? w.dur : 0,
    f: on && w.dur ? Math.min(1, Math.max(0, 1 - w.left / w.dur)) : 0, lines, names: lines.map(i => BASES[b.k].routes[i]),
    mul: on ? (w.ph === 'window' ? CFG.wx.mul : 0) : 1, next: w && !on ? Math.max(0, w.next) : null };
}
// multiplicateur météo de la ligne i : 0 (attente), 3 (fenêtre) ou 1
function wxLineMul(S, b, i) { const w = S.wx && S.wx[b.k]; if (!w || w.ph === 'none' || !w.lines.includes(i)) return 1; return w.ph === 'window' ? CFG.wx.mul : 0; }

// ===================== JOUR / NUIT =====================
// heure locale réelle (horloge de l'appareil) de la base bk : 0..24
function localHour(bk, now) { const tz = CFG.night.tz[bk] || 0; return (((now || Date.now()) / 3.6e6 + tz) % 24 + 24) % 24; }
const smooth01 = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
// 0 (plein jour) .. 1 (pleine nuit), transitions douces à l'aube et au crépuscule
function nightK(S, bk, now) {
  if (bk && typeof bk === 'object') bk = bk.k; const h = localHour(bk || 0, now), N = CFG.night;
  if (h >= N.dusk[0]) return smooth01((h - N.dusk[0]) / (N.dusk[1] - N.dusk[0]));
  if (h < N.dawn[0]) return 1;
  return 1 - smooth01((h - N.dawn[0]) / (N.dawn[1] - N.dawn[0]));
}
// multiplicateur vol de nuit de la base (1 ou 1 + nightBonus) ; jamais pour les calculs de référence (now très loin)
function nightMul(S, b, now) {
  if (!b) return 1; S = S || curS; const ln = licL(S, 'nuit'), xn = extLv(b, 'nui'); if (!b.nvg && !ln && !xn) return 1; now = now || Date.now(); if (now > Date.now() + 1e11) return 1;
  return nightK(S, b.k, now) > 0.5 ? (1 + (b.nvg ? CFG.nightBonus : 0) + 0.15 * ln) * (1 + 0.2 * xn) : 1;
}
// part de nuit (k > 0,5) entre t0 et t1 (ms)
function nightFrac(bk, t0, t1) {
  if (!(t1 > t0)) return 0; const step = Math.max(6e5, (t1 - t0) / 2000); let n = 0, m = 0;
  for (let t = t0 + step / 2; t < t1; t += step) { m++; if (nightK(null, bk, t) > 0.5) n++; }
  return m ? n / m : nightK(null, bk, (t0 + t1) / 2) > 0.5 ? 1 : 0;
}
const nightCost = k => CFG.night.ing * (k + 1);
// acheter la « Qualification vol de nuit » de la base k (lingots)
function buyNight(S, k) {
  k = Math.floor(+k); const b = S.bases[k]; if (!b || !b.open || b.nvg) return false;
  const c = nightCost(k); if (!((S.ing || 0) >= c)) return false;
  S.ing -= c; b.nvg = 1; S.buys = (S.buys || 0) + 1; addXp(S, 10 * (k + 1)); fx({ type: 'nvg', bk: k }); return true;
}
// {bk, k (nightK), night, hour, hhmm, nvg, cost, bonus (multiplicateur actif), tz}
function nightInfo(S, bk, now) {
  S = S || curS; now = now || Date.now(); if (bk === undefined || bk === null) bk = S.cur; const b = S.bases[bk], k = nightK(S, bk, now), h = localHour(bk, now);
  const mm = Math.floor(h * 60 + 1e-6) % 1440;
  return { bk, k, night: k > 0.5, hour: h, hhmm: String(Math.floor(mm / 60)).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0'), nvg: !!(b && b.nvg), cost: nightCost(bk), bonus: nightMul(S, b, now), tz: CFG.night.tz[bk] || 0 };
}

// ===================== CONVOYAGES =====================
// S.fer = [{id, from, to, t0 (ms), dur (s), d (index de durée, -1 essai), trial, rw:{kind 'ing'|'cash'|'liv', n, id?}, ar (arrivé, toast fait)}]
// Temps réel : avance appli fermée. Récompense fixée au départ (aperçu identique).
const ferMax = S => 1 + CFG.fer.slotRanks.filter(r => (S.rank || 1) >= r).length;
const ferTrialOnly = S => S.bases.filter(b => b.open).length < 2;
const ferLivNext = S => CFG.liv.find(x => x.set === 'atelier' && !livOwn(S, x.id) && !(x.p > 0)) || null;
function ferReward(S, from, to, d) {
  if (d < 0) return { kind: 'ing', n: CFG.fer.trial.ing };
  const n = S.ferN || 0, bt = S.bases[to], lv = ferLivNext(S);
  if (d === 2 && n % 3 === 2 && lv) return { kind: 'liv', n: 1, id: lv.id };
  if (n % 2 === 1 && bt && bt.open) return { kind: 'cash', n: fin(Math.max(1000 * CFG.baseF[bt.k], refIncome(S, bt) * CFG.fer.cashSec[d])) };
  return { kind: 'ing', n: CFG.fer.ing[d] };
}
// aperçu des choix pour from -> to : [{durIdx, dur, rw, trial}] (une seule base ouverte : le convoyage d'essai)
function ferOffer(S, from, to) {
  if (from === undefined || from === null) from = S.cur;
  if (ferTrialOnly(S)) return [{ durIdx: -1, dur: CFG.fer.trial.dur, rw: ferReward(S, from, from, -1), trial: true, from, to: from }];
  if (!S.bases[to] || !S.bases[to].open || to === from) return [];
  return CFG.fer.durs.map((dur, d) => ({ durIdx: d, dur, rw: ferReward(S, from, to, d), trial: false, from, to }));
}
// {ok, why ('slots'|'closed'|'same'|''), max, active, free, trialOnly}
function ferCan(S, from, to) {
  const max = ferMax(S), active = (S.fer || []).length, trialOnly = ferTrialOnly(S), r = { max, active, free: Math.max(0, max - active), trialOnly, ok: false, why: '' };
  if (active >= max) r.why = 'slots'; else if (!S.bases[from] || !S.bases[from].open) r.why = 'closed';
  else if (!trialOnly && to !== undefined && (!S.bases[to] || !S.bases[to].open)) r.why = 'closed'; else if (!trialOnly && to === from) r.why = 'same'; else r.ok = true;
  return r;
}
// lancer un convoyage ; renvoie une copie du convoyage ou null
function ferStart(S, from, to, durIdx, now) {
  now = now || Date.now(); if (!Array.isArray(S.fer)) S.fer = []; from = Math.floor(+from); to = Math.floor(+to); durIdx = Math.floor(+durIdx);
  if (!ferCan(S, from, to).ok) return null;
  const trial = ferTrialOnly(S);
  if (trial) { to = from; durIdx = -1; } else if (!(durIdx >= 0 && durIdx < CFG.fer.durs.length)) return null;
  const f = { id: (S.ferN || 0) + 1, from, to, t0: now, dur: trial ? CFG.fer.trial.dur : CFG.fer.durs[durIdx], d: durIdx, trial, rw: ferReward(S, from, to, durIdx), ar: 0 };
  S.ferN = f.id; S.fer.push(f); cnt(S, 'ferGo', 1);
  fx({ type: 'fer', st: 'go', id: f.id, from, to, dur: f.dur, rw: Object.assign({}, f.rw), trial });
  return Object.assign({}, f, { rw: Object.assign({}, f.rw) });
}
function ferTick(S, now) {
  if (!Array.isArray(S.fer)) return; now = now || Date.now();
  for (const f of S.fer) if (!f.ar && now >= f.t0 + f.dur * 1000) { f.ar = 1; fx({ type: 'fer', st: 'arrive', id: f.id, from: f.from, to: f.to, fromN: BASES[f.from].n, toN: BASES[f.to].n, rw: Object.assign({}, f.rw), trial: !!f.trial }); }
}
// réclamer un convoyage arrivé ; renvoie {rw (récompense donnée), g (argent), ing, liv, xp} ou null
function ferClaim(S, id, now) {
  now = now || Date.now(); const idx = (S.fer || []).findIndex(f => f.id === id); if (idx < 0) return null;
  const f = S.fer[idx]; if (now < f.t0 + f.dur * 1000) return null;
  S.fer.splice(idx, 1);
  const fb = f.trial ? CFG.fer.trial.ing : CFG.fer.ing[f.d] || 1, xp = f.trial ? CFG.fer.trial.xp : CFG.fer.xp[f.d] || 20;
  let rw = f.rw, g = 0, ing = 0, liv = null;
  if (rw.kind === 'cash' && S.bases[f.to] && S.bases[f.to].open) { const b = S.bases[f.to]; g = fin(rw.n); b.cash = fin(b.cash + g); b.earned = fin(b.earned + g); S.life = fin(S.life + g); syncLife(S); }
  else if (rw.kind === 'liv' && (liv = livGrant(S, 'atelier'))) { /* livrée offerte */ }
  else { rw = { kind: 'ing', n: rw.kind === 'ing' ? rw.n : fb }; ing = award(S, rw.n, 'fer'); }
  addXp(S, xp); cnt(S, 'fer', 1);
  const r = { id: f.id, rw: Object.assign({}, rw), g, ing, liv, xp, from: f.from, to: f.to };
  fx(Object.assign({ type: 'fer', st: 'claim' }, r)); return r;
}
// pour l'affichage : [{...convoyage, fromN, toN, left (s), f (0..1), done}]
function ferState(S, now) {
  S = S || curS; now = now || Date.now();
  return (S.fer || []).map(f => { const left = Math.max(0, (f.t0 + f.dur * 1000 - now) / 1000);
    return Object.assign({}, f, { rw: Object.assign({}, f.rw), fromN: BASES[f.from].n, toN: BASES[f.to].n, left, f: Math.min(1, Math.max(0, 1 - left / f.dur)), done: left <= 0 }); });
}
const ferReady = (S, now) => { now = now || Date.now(); return (S.fer || []).filter(f => now >= f.t0 + f.dur * 1000).length; };

// ===================== PROCHAINE BASE (barre de progression de la carte) =====================
// {k, n, cost, have (argent de la base la plus riche), f (progression logarithmique 0..1 depuis l'ouverture de la base précédente), lin (have/cost)} ou null
function nextBaseInfo(S) {
  const k = S.bases.findIndex(x => !x.open); if (k < 1) return null;
  const cost = CFG.baseOpen[k], have = Math.max(0, ...S.bases.filter(x => x.open).map(x => x.cash || 0));
  const from = k > 1 ? CFG.baseOpen[k - 1] * 1e-3 : 1e3;
  const f = Math.max(0, Math.min(1, (LG(Math.max(have, 1)) - LG(from)) / (LG(cost) - LG(from))));
  const pres = (S.bases[k - 1] && S.bases[k - 1].pres) || 0, presNeed = basePresNeed(k), presOk = pres >= presNeed;
  const day = gateDay(S), dayNeed = S.baseSeen && S.baseSeen[k] ? 0 : baseDayNeed(k), dayOk = baseDayOk(S, k), dayLeft = dayOk ? 0 : Math.max(1, dayNeed - day);
  const why = !dayOk ? 'Licence d\'exploitation dans ' + dayLeft + (dayLeft > 1 ? ' jours' : ' jour') : !presOk ? pres + '/' + presNeed + ' agrandissements ' + (k === 1 ? 'de la ' : 'de ') + BASES[k - 1].n : have < cost ? 'Il manque ' + eur(cost - have) : '';
  return { k, n: BASES[k].n, cost, have, f: have >= cost && presOk && dayOk ? 1 : Math.min(f, 0.99), lin: Math.min(1, have / cost), pres, presNeed, presOk, prevN: BASES[k - 1].n, ok: presOk && dayOk && have >= cost, day, dayNeed, dayOk, dayLeft, why };
}

// =====================================================================================================
// ===================== v6 : FORMATAGE DES NOMBRES (unique, utilisé par l'art et l'interface) =========
// =====================================================================================================
// Format français infini, jamais de notation « e » : k, M, Md, Bn, Bd, Tn, Td, Qn, Qd, Sx, Sp, Oc, No, Dc, puis aa, ab… zz, aaa…
const NB = ' '; // espace fine insécable
const SUF = ['', 'k', 'M', 'Md', 'Bn', 'Bd', 'Tn', 'Td', 'Qn', 'Qd', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function sufN(u) {
  if (u < SUF.length) return SUF[u];
  let x = u - SUF.length, len = 2, cap = 676;
  while (x >= cap && len < 12) { x -= cap; len++; cap *= 26; }
  let s = ''; for (let j = 0; j < len; j++) { s = String.fromCharCode(97 + (x % 26)) + s; x = Math.floor(x / 26); }
  return s;
}
const frNum = (r, d) => { let s = r.toFixed(d); if (s.indexOf('.') >= 0) s = s.replace(/\.?0+$/, ''); return s.replace('.', ','); };
const grpInt = n => { const s = String(Math.floor(n)); let o = ''; for (let k = 0; k < s.length; k++) { if (k && (s.length - k) % 3 === 0) o += NB; o += s[k]; } return o; };
// à partir de log10(n) (n ≥ 1000) : 3 chiffres significatifs + suffixe
function fmtL(l) {
  l = +l; if (!(l === l)) return '0'; if (l < 3) return fmt(10 ** l);
  if (l > 1e15) l = 1e15;
  let u = Math.floor(l / 3 + 1e-9), m = 10 ** (l - 3 * u);
  let r = m >= 100 ? Math.round(m) : m >= 10 ? Math.round(m * 10) / 10 : Math.round(m * 100) / 100;
  if (r >= 1000) { u++; r = 1; }
  return frNum(r, r >= 100 ? 0 : r >= 10 ? 1 : 2) + NB + sufN(u);
}
// fmt(n[, {grp:true}]) : « 7 », « 2,5 », « 12,5 k », « 3,41 Md », « 1 aa » ; grp : entiers groupés sous le million (« 4 970 »)
function fmt(n, o) {
  if (n && typeof n === 'object' && 'l' in n) return fmtL(n.l);
  n = +n; if (n !== n) return '0';
  if (n < 0) return '-' + fmt(-n, o);
  if (n === Infinity) return fmtL(LMAX0);
  if (n < 1000) { if (n < 10 && n % 1 !== 0) { const r = Math.round(n * 10) / 10; return r >= 10 ? '10' : frNum(r, 1); } return String(Math.floor(n)); }
  if (o && o.grp && n < 1e6) return grpInt(n);
  return fmtL(LG(n));
}
const eur = (n, o) => fmt(n, o) + NB + '€';
const eurL = l => fmtL(l) + NB + '€';
// multiplicateur : ×1,5 · ×12 · ×4 970 · ×1,2 M
const fmtX = m => { m = +m || 0; return '×' + (m < 10 ? frNum(Math.round(m * 100) / 100, 2) : m < 1e6 ? grpInt(Math.round(m)) : fmt(m)); };

// =====================================================================================================
// ===================== v6 : MULTIPLICATEURS DE BASE (événements, identité, équipage, décoration) ======
// =====================================================================================================
// bx(S, b, now) -> {all, r[10], pause[10], nochef[10], spd, s, sspd, t, cost, vip, sar}
// permanents (équipage, décoration, dépôts, plafond, rachat) toujours ; temporaires (événements, saison, météo du jour) hors calcul de référence.
let bxV = 0; const BXC = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
function bxNew() { return { all: 1, r: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], pause: Array(10).fill(false), nochef: Array(10).fill(false), spd: 1, s: 1, sspd: 1, t: 1, cost: 1, vip: 1, sar: 1 }; }
function bx(S, b, now) {
  now = now || Date.now(); const ref = isRef(now), key = ref ? -1 : Math.floor(now / 500);
  const c = BXC && BXC.get(b); if (c && c.key === key && c.v === bxV && c.S === S) return c.x;
  const x = bxNew();
  if (S) { crewApply(S, b, x); decoApply(S, b, x); idPerm(S, b, x); extApply(S, b, x); licApply(S, b, x); if (!ref) { idApply(S, b, x, now); evApply(S, b, x, now); } }
  for (let i = 0; i < 10; i++) x.r[i] = fin(Math.max(0, x.r[i]));
  if (BXC) BXC.set(b, { key, v: bxV, S, x }); return x;
}
// modificateurs d'événements S.evm = [{bk, tgt, i, mul, until (ms), uid}] ; tgt : all | r | pause | nochef | spd | s | sspd | t | cost | vip
function evApply(S, b, x, now) {
  if (!Array.isArray(S.evm)) return;
  for (const m of S.evm) {
    if (!m || m.bk !== b.k || !(m.until > now) || (m.from && now < m.from)) continue; const mul = +m.mul; const i = m.i >= 0 ? m.i : -1;
    if (m.tgt === 'pause' || m.tgt === 'nochef') { if (i < 0) x[m.tgt].fill(true); else x[m.tgt][i] = true; continue; }
    if (!(mul >= 0)) continue;
    if (m.tgt === 'r') { if (i < 0) for (let k = 0; k < 10; k++) x.r[k] *= mul; else x.r[i] *= mul; }
    else if (x[m.tgt] !== undefined && typeof x[m.tgt] === 'number') x[m.tgt] *= mul;
  }
}
const evMul = (S, b, tgt, i, now) => { const x = bx(S, b, now); if (tgt === 'r') return i >= 0 ? x.r[i] : 1; if (tgt === 'pause') return x.pause[i] ? 0 : 1; return typeof x[tgt] === 'number' ? x[tgt] : 1; };

// =====================================================================================================
// ===================== v6 : IDENTITÉ DES BASES (CFG.baseMod) ===========================================
// =====================================================================================================
CFG.baseMod = [
  { id: 'saison', n: 'La Saison', d: 'Calendrier réel : l\'été remplit les hélicos (×1,5), la mi-saison ×1,2 ; Festival de Cannes et Grand Prix en mai.' },
  { id: 'avalanche', n: 'Bulletin d\'avalanche', d: 'Risque 1 à 5 chaque jour : neige stable = héliski ×1,3 ; risque fort = déposes ×0,85 mais secours payés ×2.' },
  { id: 'chaleur', n: 'La chaleur', d: 'Heure dorée à l\'aube et au crépuscule (lignes ×1,5) ; au-delà de 45 °C, minibus en charge limitée (×0,8).' },
  { id: 'releve', n: 'Relève offshore', d: 'État de mer 1 à 7 (toutes les 3 h) : mer calme = plateformes ×1,4, mer forte = ×0,75 et secours ×2. Jeudi : jour de relève, minibus ×2.' },
  { id: 'depots', n: 'Dépôts de carburant', d: 'Lignes 4 à 10 limitées par l\'autonomie (×0,6) tant qu\'aucun dépôt n\'est construit (×1,25 ensuite). Vent changeant ±30 %.' },
  { id: 'altitude', n: 'Plafond d\'altitude', d: 'Les destinations au-dessus du plafond de la flotte volent en charge réduite (×0,5). Posé au sommet de l\'Everest à 9 000 m.' }
];
CFG.alt = { m: [1400, 2860, 5364, 4130, 820, 6400, 3800, 5100, 2300, 8849], ceil0: 6000, step: 1000, max: 3, cost: [20, 45, 90], low: 0.5 };
CFG.dep = { from: 3, k: 10, without: 0.6, with: 1.25 };
CFG.plat = [0, 1, 3, 7, 8]; // Mer du Nord : lignes « plateformes »
// pseudo-aléatoire déterministe (même résultat pour tous les appareils à la même date)
const hash01 = s => { let h = 2166136261; s = String(s); for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 2246822507); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const localDate = (bk, now) => new Date((now || Date.now()) + (CFG.night.tz[bk] || 0) * 3.6e6); // lire avec getUTC*
const dayKey = (bk, now) => { const d = localDate(bk, now); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); };
function avalancheRisk(now) { const d = localDate(1, now), m = d.getUTCMonth(), r = hash01('aval' + dayKey(1, now)); const w = [3, 4, 3, 2, 1]; let t = r * 13, k = 0; while (k < 4 && t >= w[k]) { t -= w[k]; k++; } return m >= 5 && m <= 8 ? Math.min(2, k + 1) : k + 1; }
function seaState(now) { const p = Math.floor((now || Date.now()) / (3 * 3.6e6)); return 1 + Math.floor(hash01('mer' + p) * 7); }
function dubaiTemp(now) { const h = localHour(2, now), m = localDate(2, now).getUTCMonth(); const season = [-8, -7, -4, 0, 4, 7, 8, 8, 5, 1, -3, -7][m]; return Math.round(33 + season + 9 * Math.cos((h - 14.5) / 24 * 2 * Math.PI)); }
function patWind(now) { const p = Math.floor((now || Date.now()) / 120000); return Math.round((0.7 + 0.6 * hash01('vent' + p)) * 100) / 100; }
// état lisible de l'identité de la base bk : {bk, id, n, d, label, txt, tone ('pos'|'neg'|'neutral'), v (valeur brute), mul (résumé), extra}
function baseId(S, bk, now) {
  S = S || curS; now = now || Date.now(); if (bk === undefined || bk === null) bk = S ? S.cur : 0; const M = CFG.baseMod[bk], b = S && S.bases[bk];
  const o = { bk, id: M.id, n: M.n, d: M.d, label: '', txt: '', tone: 'neutral', v: 0, mul: 1, on: mechOn(S, bk) };
  if (bk === 0) {
    const d = localDate(0, now), m = d.getUTCMonth(), day = d.getUTCDate();
    if (m === 4 && day >= 13 && day <= 24) Object.assign(o, { label: 'Festival de Cannes', txt: 'Navettes de stars : Îles de Lérins ×2, VIP ×2', tone: 'pos', v: 'cannes', mul: 1.2 });
    else if (m === 4 && day >= 25) Object.assign(o, { label: 'Grand Prix de Monaco', txt: 'Rotations non-stop : Monaco ×3', tone: 'pos', v: 'gp', mul: 1.2 });
    else if (m >= 5 && m <= 7) Object.assign(o, { label: 'Haute saison', txt: 'Plages pleines : toute la base ×1,5', tone: 'pos', v: 'ete', mul: 1.5 });
    else if (m === 3 || m === 4 || m === 8 || m === 9) Object.assign(o, { label: 'Mi-saison', txt: 'Belle arrière-saison : toute la base ×1,2', tone: 'pos', v: 'mi', mul: 1.2 });
    else Object.assign(o, { label: 'Basse saison', txt: 'Clientèle d\'affaires : VIP ×1,3', tone: 'neutral', v: 'hiver', mul: 1 });
  } else if (bk === 1) {
    const r = avalancheRisk(now); o.v = r;
    if (r <= 2) Object.assign(o, { label: 'Risque d\'avalanche ' + r + '/5', txt: 'Neige stable : héliski ×1,3', tone: 'pos', mul: 1.3 });
    else if (r === 3) Object.assign(o, { label: 'Risque d\'avalanche 3/5', txt: 'Neige marquée : vols normaux', tone: 'neutral', mul: 1 });
    else Object.assign(o, { label: 'Risque d\'avalanche ' + r + '/5', txt: 'Déposes limitées ×0,85, secours payés ×2', tone: 'neg', mul: 0.85 });
  } else if (bk === 2) {
    const h = localHour(2, now), t = dubaiTemp(now), gold = (h >= 5 && h < 8) || (h >= 17 && h < 20); o.v = t; o.extra = { temp: t, gold };
    if (gold) Object.assign(o, { label: 'Heure dorée · ' + t + ' °C', txt: 'Vols de l\'aube et du crépuscule : lignes ×1,5', tone: 'pos', mul: 1.5 });
    else if (t >= 45) Object.assign(o, { label: 'Chaleur extrême · ' + t + ' °C', txt: 'Altitude-densité : minibus en charge limitée ×0,8', tone: 'neg', mul: 0.8 });
    else Object.assign(o, { label: t + ' °C', txt: 'Conditions normales', tone: 'neutral', mul: 1 });
  } else if (bk === 3) {
    const s = seaState(now), thu = localDate(3, now).getUTCDay() === 4; o.v = s; o.extra = { sea: s, releve: thu };
    const nm = ['', 'calme', 'belle', 'peu agitée', 'agitée', 'forte', 'très forte', 'grosse'][s];
    if (s <= 3) Object.assign(o, { label: 'Mer ' + nm + ' (' + s + '/7)', txt: 'Appontages faciles : plateformes ×1,4', tone: 'pos', mul: 1.4 });
    else if (s <= 5) Object.assign(o, { label: 'Mer ' + nm + ' (' + s + '/7)', txt: 'Appontages normaux', tone: 'neutral', mul: 1 });
    else Object.assign(o, { label: 'Mer ' + nm + ' (' + s + '/7)', txt: 'Pont d\'envol limite : plateformes ×0,75, secours ×2', tone: 'neg', mul: 0.75 });
    if (thu) { o.txt += ' · Jour de relève : minibus ×2'; if (o.tone === 'neutral') o.tone = 'pos'; }
  } else if (bk === 4) {
    const w = patWind(now), nd = b ? CFG.dep.from - 0 : 0; let built = 0, need = 0;
    if (b) for (let i = CFG.dep.from; i < 10; i++) if (b.rl[i]) { need++; if (b.dep && b.dep[i]) built++; }
    o.v = w; o.extra = { wind: w, depots: built, need, n: nd };
    Object.assign(o, { label: 'Vent ' + (w >= 1 ? 'portant' : 'de face') + ' ×' + frNum(w, 2) + ' · dépôts ' + built + '/' + need, txt: need > built ? 'Construis des dépôts : lignes lointaines ×0,6 sans dépôt' : 'Toutes les lignes ravitaillées (×1,25)', tone: w >= 1 ? 'pos' : 'neg', mul: w });
  } else if (bk === 5) {
    const c = ceilM(b); let low = 0; if (b) for (let i = 0; i < 10; i++) if (b.rl[i] && CFG.alt.m[i] > c) low++;
    o.v = c; o.extra = { ceil: c, low, everest: !!(S && S.everest), next: b && (b.ceil || 0) < CFG.alt.max ? CFG.alt.cost[b.ceil || 0] : null };
    Object.assign(o, { label: 'Plafond ' + grpInt(c) + ' m', txt: low ? low + ' ligne' + (low > 1 ? 's' : '') + ' en charge réduite (×0,5)' : (S && S.everest ? 'Sommet de l\'Everest conquis' : 'Toute la flotte vole à pleine charge'), tone: low ? 'neg' : 'pos', mul: low ? 0.5 : 1 });
  }
  return o;
}
const ceilM = b => CFG.alt.ceil0 + CFG.alt.step * Math.min(CFG.alt.max, (b && b.ceil) || 0);
// permanents : dépôts (Patagonie), plafond (Himalaya), rachat de créneaux (événement)
function idPerm(S, b, x) {
  if (!mechOn(S, b.k)) { if (b.evB > 1) x.all *= Math.min(2, b.evB); return; } // mécanique pas encore présentée : neutre
  if (b.evB > 1) x.all *= Math.min(2, b.evB);
  if (b.k === 4) for (let i = CFG.dep.from; i < 10; i++) x.r[i] *= b.dep && b.dep[i] ? CFG.dep.with : CFG.dep.without;
  if (b.k === 5) { const c = ceilM(b); for (let i = 0; i < 10; i++) if (CFG.alt.m[i] > c) x.r[i] *= CFG.alt.low; }
}
// temporaires (date, heure, météo du jour)
function idApply(S, b, x, now) {
  const k = b.k; if (!mechOn(S, k)) return;
  if (k === 0) { const o = baseId(S, 0, now); if (o.v === 'cannes') { x.r[1] *= 2; x.vip *= 2; } else if (o.v === 'gp') x.r[2] *= 3; else if (o.v === 'ete') x.all *= 1.5; else if (o.v === 'mi') x.all *= 1.2; else x.vip *= 1.3; }
  else if (k === 1) { const r = avalancheRisk(now); if (r <= 2) for (let i = 0; i < 10; i++) x.r[i] *= 1.3; else if (r >= 4) { if (!licL(S, 'mont')) for (let i = 0; i < 10; i++) x.r[i] *= 0.85; x.sar *= 2; } }
  else if (k === 2) { const h = localHour(2, now); if ((h >= 5 && h < 8) || (h >= 17 && h < 20)) for (let i = 0; i < 10; i++) x.r[i] *= 1.5; else if (dubaiTemp(now) >= 45) x.s *= 0.8; }
  else if (k === 3) { const s = seaState(now), m = s <= 3 ? 1.4 : s <= 5 || licL(S, 'ifr') ? 1 : 0.75; for (const i of CFG.plat) x.r[i] *= m; if (s >= 6) x.sar *= 2; if (localDate(3, now).getUTCDay() === 4) x.s *= 2; }
  else if (k === 4) x.spd *= licL(S, 'mont') >= 2 ? Math.max(1, patWind(now)) : patWind(now);
}
// Patagonie : construire un dépôt de carburant pour la ligne i (argent de la base)
const depotCost = (b, i) => fin(routeOpenCost(b, i) * CFG.dep.k);
function buyDepot(S, i, now) {
  const b = S.bases[S.cur]; i = Math.floor(+i); if (!b || b.k !== 4 || !(i >= CFG.dep.from && i < 10) || !b.rl[i]) return false;
  if (!Array.isArray(b.dep)) b.dep = Array(10).fill(0); if (b.dep[i]) return false;
  const c = depotCost(b, i); if (!(b.cash >= c)) return false;
  b.cash -= c; b.dep[i] = 1; bxV++; addXp(S, CFG.xpOpen); cnt(S, 'dep', 1); fx({ type: 'depot', bk: 4, i, lvl: 2 }); return true;
}
// Himalaya : relever le plafond de la flotte (+1 000 m, lingots)
const ceilCost = b => b && (b.ceil || 0) < CFG.alt.max ? CFG.alt.cost[b.ceil || 0] : Infinity;
function buyCeil(S) {
  const b = S.bases[5]; if (!b || !b.open) return false; const c = ceilCost(b); if (!(c < Infinity) || !((S.ing || 0) >= c)) return false;
  S.ing -= c; b.ceil = (b.ceil || 0) + 1; bxV++; S.buys = (S.buys || 0) + 1; addXp(S, 100 * b.ceil); fx({ type: 'ceil', bk: 5, ceil: ceilM(b), lvl: 3 }); return true;
}
// annonce d'identité (nouveau bulletin du jour, changement d'état de mer…) : fx 'idn' une fois par valeur
function idTick(S, now) {
  const b = S.bases[S.cur]; if (!b || !b.open) return; if (!S.idSeen || typeof S.idSeen !== 'object') S.idSeen = {};
  const o = baseId(S, b.k, now), key = o.tone + '|' + (b.k === 1 || b.k === 3 ? o.v : '') + '|' + String(o.label).replace(/[\d,.×°]+/g, ''), k = 'b' + b.k;
  if (S.idSeen[k] !== key) { const first = S.idSeen[k] === undefined; S.idSeen[k] = key; if (!first || (S.playT || 0) > 5) fx({ type: 'idn', bk: b.k, id: o.id, label: o.label, txt: o.txt, tone: o.tone, lvl: 1 }); }
  // Everest : proposé une fois, quand le plafond atteint 9 000 m et la ligne est ouverte
  if (b.k === 5 && !S.everest && ceilM(b) >= 9000 && b.rl[9] && S.ev && !S.ev.cur && !(S.sar && S.sar.cur)) evSpawn(S, now, 'everest');
}

// =====================================================================================================
// ===================== v6 : ÉVÉNEMENTS ALÉATOIRES =====================================================
// =====================================================================================================
// Temps de JEU uniquement, sur la base affichée ; une seule bannière à la fois ; aucun négatif avant le rang negRank ;
// après `pity` négatifs de suite, le suivant est positif ; un négatif ne retire jamais d'argent de la caisse et a une parade.
CFG.ev = { first: 150, gapMin: 240, gapMax: 540, unlockRank: 3, negRank: 6, negShare: 0.48, choiceShare: 0.22, pity: 2, negCool: 120, accept: 45, holdMs: 1600, xp: 25, recent: 5 };
const T6 = (a) => a; // lisibilité : tableau de 6 libellés (un par base)
const pickOpen = b => { const o = []; b.rl.forEach((L, i) => { if (L) o.push(i); }); return o; };
const rndOf = a => a[Math.floor(Math.random() * a.length)];
function lineBy(S, b, mode, now) {
  const o = pickOpen(b); if (!o.length) return 0; if (mode === 'rand') return rndOf(o);
  let best = o[0], bv = mode === 'weak' ? Infinity : -1;
  for (const i of o) { const r = route(S, b, i, now + 1e12), v = r ? r.rate : 0; if (mode === 'weak' ? v < bv : v > bv) { bv = v; best = i; } }
  return best;
}
const evR = (S, b) => Math.max(10 * CFG.baseF[b.k], refIncome(S, b));
function evPay(S, b, min) { const g = fin(evR(S, b) * 60 * min); addCash(S, b, g); return g; }
function evM(S, c, tgt, mul, sec, i, now) { if (!Array.isArray(S.evm)) S.evm = []; S.evm.push({ bk: c.bk, tgt, i: i === undefined ? -1 : i, mul, until: now + sec * 1000, uid: c.uid }); bxV++; }
function evClearM(S, uid) { if (Array.isArray(S.evm)) S.evm = S.evm.filter(m => m.uid !== uid); bxV++; }
const negDur = (S, sec) => sec * (1 - 0.1 * upL(S, 'radio'));
const tt = (v, bk) => Array.isArray(v) ? v[bk] || v[0] : v;
// gabarits pour les effets simples
const runFor = (c, now, sec) => { c.st = 'run'; c.end = now + sec * 1000; c.dur = sec; };
// catalogue : {id, tone, w, bases (null = toutes), minRank, title, text ({ligne}, {ligne2}), scene (ce que le décor montre), acts {act: libellé},
//   pick (ligne : rand|weak|best|plat), cond(S, b, now), start(S, c, b, now), act(S, c, b, act, now, i) -> résultat | false, end(S, c, b, now), tick(S, c, b, now)}
const EVD = [
  // ---------------- POSITIFS ----------------
  { id: 'gala', tone: 'pos', w: 3, title: T6(['Gala à Monaco', 'Coupe du monde de ski', 'Grand Prix de Dubaï', 'Relève d\'équipage géante', 'Croisière expédition', 'Fenêtre de sommet']), text: 'Toute la ville veut voler ! Base ×2 pendant 2 min.', scene: 'Foule et banderoles devant l\'accueil, projecteurs, halo doré sur la base', acts: {},
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'all', 2, 120, -1, now); } },
  { id: 'salon', tone: 'pos', w: 2, title: 'Salon de l\'hélicoptère', text: 'Les comptoirs débordent : accueil ×3. Touche l\'accueil 5 fois pour prolonger.', scene: 'Stands et kakémonos devant l\'accueil, file de visiteurs', acts: { tap: 'Touche l\'accueil (5)' }, need: 5,
    start(S, c, b, now) { runFor(c, now, 60); evM(S, c, 't', 3, 60, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; c.end += 30000; for (const m of S.evm) if (m.uid === c.uid) m.until += 30000; bxV++; return { txt: '+30 s de salon', xp: 15 }; } return { tap: c.got }; } },
  { id: 'ventarr', tone: 'pos', w: 2, title: 'Vent arrière', text: 'Rotors légers, vols express : hélicos ×1,4 pendant 2 min.', scene: 'Manches à air tendues dans le sens du vol, traînées sur les rotors', acts: {},
    cond: (S, b) => !(S.wx && S.wx[b.k] && S.wx[b.k].ph === 'front'), start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'spd', 1.4, 120, -1, now); } },
  { id: 'paquebot', tone: 'pos', w: 2, title: T6(['Paquebot en escale', 'Car de touristes', 'Croisière de luxe', 'Navire de relève', 'Navire d\'expédition', 'Groupe de trekkeurs']), text: '300 passagers attendent à {ligne}. Minibus ×2 pendant 3 min ; touche le minibus pour partir tout de suite.', scene: 'Grand navire (ou autocar) près de l\'hélisurface {ligne}, longue file de passagers', acts: { tap: 'Envoyer le minibus' }, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 180); b.rs[c.i] = fin(b.rs[c.i] + evR(S, b) * 240); evM(S, c, 's', 2, 180, -1, now); },
    act(S, c, b, a) { if (a !== 'tap' || c.done) return false; c.done = 1; if (b.sh.st === 'idle') b.sh.run = 1; return { txt: 'Minibus en route', xp: 10 }; } },
  { id: 'pieces', tone: 'pos', w: 1.5, title: 'Arrivage de pièces', text: 'Le magasin est plein : la prochaine visite d\'entretien dure 4 fois moins longtemps et rapporte +0,25.', scene: 'Camion de livraison devant le hangar, caisses de pièces sur palettes', acts: {},
    cond: (S, b) => (S.rank || 1) >= 5, start(S, c, b, now) { runFor(c, now, 600); b.mxFast = now + 600000; } },
  { id: 'presse', tone: 'pos', w: 2, title: 'Reportage télé', text: 'Les caméras sont là : VIP ×3 pendant 4 min.', scene: 'Camion régie avec parabole, caméra sur trépied et journaliste près de la piste', acts: {},
    start(S, c, b, now) { runFor(c, now, 240); evM(S, c, 'vip', 3, 240, -1, now); fx({ type: 'vipNow', bk: b.k, lvl: 1 }); } },
  { id: 'aide', tone: 'pos', w: 1.5, title: 'Aide régionale à l\'emploi', text: 'Embauches subventionnées : améliorations −30 % pendant 3 min.', scene: 'Panneau « On recrute » à l\'accueil, candidats avec CV', acts: {},
    start(S, c, b, now) { runFor(c, now, 180); evM(S, c, 'cost', 0.7, 180, -1, now); } },
  { id: 'renfort', tone: 'pos', w: 2, title: 'Pilote de réserve', text: 'Une pilote chevronnée en renfort : {ligne} ×5 pendant 2 min.', scene: 'Pilote en combinaison, casque sous le bras, rejoint l\'hélisurface {ligne}', acts: {}, pick: 'weak',
    cond: (S, b) => openRoutes(b) >= 3, start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'r', 5, 120, c.i, now); } },
  { id: 'fidele', tone: 'pos', w: 1.5, title: 'Client fidèle', text: 'Un habitué propose un contrat express (récompense ×2). Touche pour l\'accepter.', scene: 'Homme d\'affaires souriant au comptoir avec un dossier', acts: { ok: 'Accepter le contrat' },
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 90000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a !== 'ok') return a === 'no' ? { txt: '' } : false; const k = ctGen(S); k.x = 1; k.rw = (k.rw || 2) * 2; k.exp = now + 600000; S.ct.push(k); runFor(c, now, 1); return { txt: 'Contrat express ajouté', xp: 10, ct: k.id }; } },
  { id: 'photo', tone: 'pos', w: 1.5, title: 'Vol photo', text: 'Une agence veut des images aériennes de {ligne}. Maintiens pour lancer le vol (20 s).', scene: 'Photographe avec téléobjectif sur l\'aire {ligne}, portière ouverte', acts: { hold: 'Lancer le vol photo' }, pick: 'best',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 60000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a !== 'hold') return a === 'no' ? { txt: '' } : false; runFor(c, now, 20); evM(S, c, 'pause', 0, 20, c.i, now); c.pay = 1; return { txt: 'Vol photo en cours' }; },
    end(S, c, b) { if (!c.pay) return null; const g = evPay(S, b, 6 * (1 + licL(S, 'image'))); const ing = award(S, 1, 'ev'); cnt(S, 'photo', 1); const liv = S.cnt.photo >= 3 ? livAdd(S, 'pho', 'ev') && 'pho' : null; return { g, ing, liv, xp: 30, txt: 'Clichés livrés' }; } },
  { id: 'ciel', tone: 'pos', w: 1, bases: [0, 1, 3, 4, 5], title: 'Ciel de traîne parfait', text: 'Visibilité 50 km : 3 lignes ×3 pendant 45 s.', scene: 'Ciel lavé d\'un bleu profond, relief net à l\'horizon, petits cumulus', acts: {},
    start(S, c, b, now) { runFor(c, now, 45); const o = pickOpen(b).sort(() => Math.random() - 0.5).slice(0, 3); c.lines = o; for (const i of o) evM(S, c, 'r', 3, 45, i, now); } },
  { id: 'ponct', tone: 'pos', w: 1.5, title: 'Prime de ponctualité', text: '30 vols en 3 min = prime. Touche les hélicos pour aider !', scene: 'Grande horloge de quai et tableau des départs tout en vert', acts: {},
    start(S, c, b, now) { runFor(c, now, 180); c.b0 = (S.cnt && S.cnt.trip) || 0; c.need = 30; },
    tick(S, c, b, now) { c.got = Math.min(c.need, ((S.cnt && S.cnt.trip) || 0) - c.b0); if (c.got >= c.need && !c.done) { c.done = 1; c.end = now; c.pay = 1; } },
    end(S, c, b) { if (!c.pay) return { txt: 'Presque ! ' + c.got + '/30 vols' }; return { g: evPay(S, b, 3), ing: award(S, 1, 'ev'), xp: 30, txt: 'Prime de ponctualité' }; } },
  { id: 'collec', tone: 'pos', w: 0.3, title: 'Hélico de collection', text: 'Un collectionneur cède un modèle rare : maintiens pour l\'acheter (10 lingots, livrée « Collection »).', scene: 'Hélicoptère ancien rutilant devant le hangar, collectionneur en chapeau', acts: { hold: 'Acheter (10 lingots)' },
    cond: (S) => !livOwn(S, 'col') && (S.ing || 0) >= 10, start(S, c, b, now) { c.st = 'offer'; c.exp = now + 90000; c.def = 'no'; c.cost = { kind: 'ing', n: 10 }; },
    act(S, c, b, a, now) { if (a !== 'hold') return a === 'no' ? { txt: '' } : false; if (!((S.ing || 0) >= 10)) return false; S.ing -= 10; livAdd(S, 'col', 'ev'); runFor(c, now, 1); return { liv: 'col', xp: 40, txt: 'Livrée « Collection »' }; } },
  { id: 'greffon', tone: 'pos', w: 1.2, title: 'Transport de greffon', text: 'L\'hôpital demande une rotation chrono depuis {ligne}. Touche pour accepter.', scene: 'Glacière médicale orange et infirmière qui attend sur l\'aire {ligne}', acts: { ok: 'Accepter la mission' }, pick: 'best',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 45000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a !== 'ok') return a === 'no' ? { txt: '' } : false; runFor(c, now, 60); evM(S, c, 'pause', 0, 60, c.i, now); c.pay = 1; return { txt: 'Rotation chrono en cours' }; },
    end(S, c, b) { if (!c.pay) return null; cnt(S, 'lives', 1); return { g: evPay(S, b, 5), ing: award(S, 1, 'ev'), xp: 50, txt: 'Greffon livré à temps' }; } },
  { id: 'tournage', tone: 'pos', w: 1.2, bases: [0, 1, 2], title: 'Tournage de film', text: 'Une équipe loue un appareil de {ligne} pendant 3 min contre un gros cachet. Touche pour accepter.', scene: 'Caméra sur grue, clap, réalisatrice et projecteurs près de l\'aire {ligne}', acts: { ok: 'Louer l\'appareil' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 45000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a !== 'ok') return a === 'no' ? { txt: '' } : false; runFor(c, now, 180); evM(S, c, 'pause', 0, 180, c.i, now); c.pay = 1; return { txt: 'Moteur… action !' }; },
    end(S, c, b) { if (!c.pay) return null; cnt(S, 'film', 1); const liv = S.cnt.film >= 3 && livAdd(S, 'cin', 'ev') ? 'cin' : null; return { g: evPay(S, b, 12 * (1 + licL(S, 'image'))), xp: 40, liv, txt: 'Cachet de tournage' }; } },
  { id: 'aurores', tone: 'pos', w: 2, bases: [3, 4], title: T6(['', '', '', 'Aurores boréales', 'Aurores australes', '']), text: 'Vols touristiques improvisés : {ligne} ×4 pendant 90 s.', scene: 'Voiles vertes et violettes dans le ciel nocturne, passagers le nez en l\'air', acts: {},
    cond: (S, b, now) => nightK(S, b.k, now) > 0.5, pick: 'best', start(S, c, b, now) { if (b.k === 3 && b.rl[6]) c.i = 6; runFor(c, now, 90); evM(S, c, 'r', 4, 90, c.i, now); } },
  { id: 'stagiaire', tone: 'pos', w: 1.2, title: 'Premier vol solo', text: 'Une stagiaire fait son premier vol solo : applaudissements sur la piste, {ligne} ×1,5 pendant 5 min.', scene: 'Équipe alignée qui applaudit, jeune pilote qui lève le pouce depuis le cockpit', acts: {},
    start(S, c, b, now) { c.i = 0; runFor(c, now, 300); evM(S, c, 'r', 1.5, 300, 0, now); if (!crewHas(S, 'juliette')) crewAdd(S, 'juliette'); } },
  { id: 'mariage', tone: 'pos', w: 1, bases: [1, 4], title: T6(['', 'Demande en mariage sur l\'Aletsch', '', '', 'Demande en mariage au Perito Moreno', '']), text: 'Un client veut poser sur le glacier pour sa demande. Il paie ×10. Touche pour accepter.', scene: 'Couple sur le glacier, bouquet et bague, hélico posé en arrière-plan', acts: { ok: 'Accepter le vol' },
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 45000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a !== 'ok') return a === 'no' ? { txt: '' } : false; runFor(c, now, 1); return { g: evPay(S, b, 20), ing: award(S, 2, 'ev'), xp: 40, txt: 'Elle a dit oui !' }; } },
  { id: 'cannes', tone: 'pos', w: 1, bases: [0], title: 'Montée des marches', text: 'Soirée de gala au Palais : {ligne} ×3 et VIP ×2 pendant 2 min.', scene: 'Tapis rouge, photographes et flashs près de l\'accueil', acts: {},
    start(S, c, b, now) { c.i = b.rl[1] ? 1 : 0; runFor(c, now, 120); evM(S, c, 'r', 3, 120, c.i, now); evM(S, c, 'vip', 2, 120, -1, now); } },
  { id: 'dunes', tone: 'pos', w: 1.2, bases: [2], title: 'Vol au-dessus des dunes', text: 'Lumière rasante sur le désert : {ligne} ×3 pendant 2 min.', scene: 'Dunes orangées, caravane de dromadaires au loin', acts: {},
    start(S, c, b, now) { c.i = b.rl[3] ? 3 : lineBy(S, b, 'best', now); runFor(c, now, 120); evM(S, c, 'r', 3, 120, c.i, now); } },
  { id: 'poudreuse', tone: 'pos', w: 1.5, bases: [1], title: 'Poudreuse fraîche', text: '40 cm de neige fraîche : toutes les lignes ×1,6 pendant 150 s.', scene: 'Skieurs qui attendent avec leurs planches, neige scintillante', acts: {},
    start(S, c, b, now) { runFor(c, now, 150); evM(S, c, 'r', 1.6, 150, -1, now); } },
  { id: 'baleines', tone: 'pos', w: 1.5, bases: [4], title: 'Baleines franches', text: 'Les baleines sont arrivées à Valdés : {ligne} ×3 pendant 2 min.', scene: 'Dos et souffles de baleines dans la baie, touristes aux jumelles', acts: {},
    start(S, c, b, now) { c.i = b.rl[8] ? 8 : lineBy(S, b, 'best', now); runFor(c, now, 120); evM(S, c, 'r', 3, 120, c.i, now); } },
  // ---------------- NÉGATIFS (parade active, jamais de retrait d'argent) ----------------
  { id: 'greve', tone: 'neg', w: 2, title: 'Grève du contrôle aérien', text: '{ligne} et {ligne2} clouées au sol. Maintiens pour négocier (durée ÷2).', scene: 'Banderole de grève et contrôleurs devant la tour, hélicos à l\'arrêt', acts: { hold: 'Négocier' },
    cond: (S, b) => openRoutes(b) >= 2, start(S, c, b, now) { const o = pickOpen(b).sort(() => Math.random() - 0.5); c.i = o[0]; c.j = o[1]; const d = negDur(S, 60); runFor(c, now, d); evM(S, c, 'pause', 0, d, c.i, now); evM(S, c, 'pause', 0, d, c.j, now); },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; c.done = 1; const left = Math.max(0, c.end - now) / 2; c.end = now + left; for (const m of S.evm) if (m.uid === c.uid) m.until = c.end; bxV++; return { xp: 30, txt: 'Accord trouvé : reprise anticipée' }; } },
  { id: 'oiseau', tone: 'neg', w: 1.5, title: 'Impact d\'oiseau', text: '{ligne} : inspection des pales nécessaire (×0,5). Touche l\'étiquette de visite.', scene: 'Hélico de {ligne} avec plumes sur la verrière, mécanicienne qui pointe la pale', acts: { tap: 'Inspecter' }, pick: 'best',
    start(S, c, b, now) { const d = b.mech ? 90 : negDur(S, 180); runFor(c, now, d); evM(S, c, 'r', 0.5, d, c.i, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.done = 1; evClearM(S, c.uid); evM(S, c, 'pause', 0, 15, c.i, now); c.end = now + 15000; c.fix = 1; return { xp: 20, txt: 'Inspection en cours (15 s)' }; },
    end(S, c, b) { if (c.fix && b.mxB) b.mxB[c.i] = Math.max(1, (b.mxB[c.i] || 1)) + 0.1; return c.fix ? { txt: 'Pales contrôlées : carnet +0,1' } : null; } },
  { id: 'creve', tone: 'neg', w: 1.5, title: 'Crevaison du minibus', text: 'Roue de secours en cours : minibus ×0,25. Touche 10 fois le minibus (cric).', scene: 'Minibus sur cric, roue posée au sol, chauffeur avec clé en croix', acts: { tap: 'Cric (10)' }, need: 10,
    start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 'sspd', 0.25, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; c.end = now; return { xp: 25, txt: 'Roue changée !' }; } return { tap: c.got }; } },
  { id: 'tapis', tone: 'neg', w: 1.5, title: 'Tapis à bagages en panne', text: 'L\'accueil tourne au ralenti (×0,5). Maintiens pour réparer.', scene: 'Tapis à bagages arrêté, valises entassées, voyant orange', acts: { hold: 'Réparer' },
    start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 't', 0.5, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; c.done = 1; c.end = now; return { xp: 25, txt: 'Tapis réparé' }; } },
  { id: 'drone', tone: 'neg', w: 1.5, title: 'Drone sur l\'hélisurface', text: 'Atterrissages suspendus à {ligne}. Touche le drone pour le faire partir.', scene: 'Petit drone quadrirotor en vol stationnaire au-dessus de l\'aire {ligne}', acts: { tap: 'Chasser le drone' }, pick: 'rand',
    start(S, c, b, now) { const d = negDur(S, 30); runFor(c, now, d); evM(S, c, 'pause', 0, d, c.i, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.done = 1; c.end = now; const ing = Math.random() < 0.25 ? award(S, 1, 'ev') : 0; return { xp: 20, ing, txt: 'Drone parti' }; } },
  { id: 'kero', tone: 'neg', w: 1, title: 'Flambée du kérosène', text: 'Le carburant s\'envole : améliorations +25 % pendant 4 min. Maintiens pour couvrir (1 lingot).', scene: 'Camion JET A-1 avec étiquette de prix rouge, pompiste dépité', acts: { hold: 'Couvrir (1 lingot)' },
    start(S, c, b, now) { const d = negDur(S, 240); runFor(c, now, d); evM(S, c, 'cost', 1.25, d, -1, now); c.cost = { kind: 'ing', n: 1 }; },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done || !((S.ing || 0) >= 1)) return false; S.ing -= 1; c.done = 1; c.end = now; return { xp: 15, txt: 'Prix couvert' }; } },
  { id: 'radio', tone: 'neg', w: 1.5, title: 'Panne radio', text: 'Les chefs de {ligne} et {ligne2} n\'entendent plus la tour : vols à la main ! Maintiens pour la radio de secours.', scene: 'Antenne de la tour qui grésille, chefs qui tapotent leur talkie', acts: { hold: 'Radio de secours' },
    cond: (S, b) => b.mr.filter((x, i) => x && b.rl[i]).length >= 2, start(S, c, b, now) { const o = pickOpen(b).filter(i => b.mr[i]).sort(() => Math.random() - 0.5); c.i = o[0]; c.j = o[1]; const d = negDur(S, 45); runFor(c, now, d); evM(S, c, 'nochef', 0, d, c.i, now); evM(S, c, 'nochef', 0, d, c.j, now); },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; c.done = 1; c.end = now; return { xp: 20, txt: 'Liaison rétablie' }; } },
  { id: 'chaleur', tone: 'neg', w: 1, title: T6(['Canicule', 'Givrage', 'Chaleur extrême', 'Givrage', 'Givrage', 'Givrage']), text: 'Performances moteur réduites : hélicos ×0,7. Maintiens pour traiter la flotte.', scene: 'Brume de chaleur sur le tarmac (ou givre sur les pales et dégivreuse)', acts: { hold: T6(['Refroidir', 'Dégivrer', 'Refroidir', 'Dégivrer', 'Dégivrer', 'Dégivrer']) },
    start(S, c, b, now) { const d = negDur(S, 120); runFor(c, now, d); evM(S, c, 'spd', 0.7, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; c.done = 1; c.end = now; return { xp: 25, txt: 'Flotte traitée' }; } },
  { id: 'surres', tone: 'neg', w: 1, title: 'Surréservation', text: 'Passagers mécontents à {ligne} (×0,5). Maintiens pour offrir des bons d\'achat (1 min de revenus).', scene: 'Passagers bras croisés au comptoir de {ligne}, hôtesse au téléphone', acts: { hold: 'Bons d\'achat' }, pick: 'best',
    start(S, c, b, now) { const d = negDur(S, 180); runFor(c, now, d); evM(S, c, 'r', 0.5, d, c.i, now); c.cost = { kind: 'cash', n: evR(S, b) * 60 }; },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; const k = fin(evR(S, b) * 60); if (!(b.cash >= k)) return { err: 'cash' }; b.cash -= k; c.done = 1; c.end = now; return { xp: 35, txt: 'Clients ravis' }; } },
  { id: 'audit', tone: 'neg', w: 1, minRank: 8, title: 'Contrôle surprise', text: 'Inspecteurs dans le hangar : visite en retard sur {ligne} (×0,5). Lance la visite due.', scene: 'Deux inspecteurs en gilet avec porte-documents devant le hangar', acts: { mx: 'Lancer la visite' },
    start(S, c, b, now) {
      const due = mxDueList(S, b); if (!due.length) { c.tone = 'pos'; c.title = 'Certificat exemplaire'; c.text = 'Carnet à jour : les inspecteurs repartent conquis. +2 lingots.'; runFor(c, now, 8); c.pay = 1; return; }
      c.i = due[0].k === 10 ? 0 : due[0].k; c.mk = due[0].k; const d = negDur(S, 180); runFor(c, now, d); if (c.mk === 10) evM(S, c, 's', 0.5, d, -1, now); else evM(S, c, 'r', 0.5, d, c.i, now); },
    act(S, c, b, a, now) { if (a !== 'mx' || c.done || c.pay) return false; const r = mxStart(S, c.mk, now); if (!r) return false; c.done = 1; c.end = now; return { xp: 30, txt: 'Visite lancée devant les inspecteurs' }; },
    end(S, c) { return c.pay ? { ing: award(S, 2, 'ev'), xp: 20, txt: 'Certificat exemplaire' } : null; } },
  { id: 'fod', tone: 'neg', w: 1.5, title: 'Débris sur l\'aire', text: 'Coup de vent : {ligne} fermée. Touche les 5 débris pour balayer.', scene: '5 débris (sac plastique, carton, branche, cône, bâche) éparpillés sur l\'aire {ligne}', acts: { tap: 'Ramasser (5)' }, need: 5, pick: 'rand',
    start(S, c, b, now) { const d = negDur(S, 60); runFor(c, now, d); evM(S, c, 'pause', 0, d, c.i, now); c.bits = 0; },
    act(S, c, b, a, now, i) { if (a !== 'tap' || c.done) return false; const k = i >= 0 && i < 5 ? i : [0, 1, 2, 3, 4].find(x => !(c.bits & (1 << x))); if (k === undefined || (c.bits & (1 << k))) return false; c.bits |= 1 << k; c.got++; if (c.got >= 5) { c.done = 1; c.end = now; return { xp: 25, txt: 'Aire propre !' }; } return { tap: c.got, i: k }; } },
  { id: 'jeta1', tone: 'neg', w: 1, title: 'Rupture de JET A-1', text: 'Le camion-citerne est en retard : hélicos ×0,5. Maintiens pour acheter au prix fort (2 min de revenus).', scene: 'Cuve de carburant vide, camion-citerne bloqué au loin', acts: { hold: 'Acheter du carburant' },
    start(S, c, b, now) { const d = negDur(S, 120); runFor(c, now, d); evM(S, c, 'spd', 0.5, d, -1, now); c.cost = { kind: 'cash', n: evR(S, b) * 120 }; },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; const k = fin(evR(S, b) * 120); if (!(b.cash >= k)) return { err: 'cash' }; b.cash -= k; c.done = 1; c.end = now; return { xp: 25, txt: 'Pleins faits' }; } },
  { id: 'balisage', tone: 'neg', w: 1.5, title: 'Panne de balisage', text: 'Les feux de piste clignotent : lignes ×0,6. Touche 3 fois le tableau électrique.', scene: 'Feux de bord de piste éteints, tableau électrique ouvert avec étincelles', acts: { tap: 'Réarmer (3)' }, need: 3,
    cond: (S, b, now) => nightK(S, b.k, now) > 0.5, start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 'r', 0.6, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; c.end = now; return { xp: 20, txt: 'Balisage rétabli' }; } return { tap: c.got }; } },
  { id: 'sable', tone: 'neg', w: 1.5, bases: [2], title: 'Sable dans les filtres', text: 'Le minibus s\'étouffe (×0,5). Maintiens pour changer les filtres.', scene: 'Capot du minibus ouvert, nuage de sable, filtre encrassé posé au sol', acts: { hold: 'Changer les filtres' },
    start(S, c, b, now) { const d = negDur(S, 120); runFor(c, now, d); evM(S, c, 's', 0.5, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; c.done = 1; c.end = now; return { xp: 25, txt: 'Filtres neufs' }; } },
  { id: 'aog', tone: 'neg', w: 1, minRank: 8, title: 'Pièce bloquante (AOG)', text: '{ligne} immobilisée 4 min faute de pièce. Maintiens pour l\'envoi express (3 min de revenus) : reprise en 20 s.', scene: 'Hélico de {ligne} capot ouvert, mécanicienne au téléphone, carton « AOG » rouge', acts: { hold: 'Envoi express' }, pick: 'rand',
    start(S, c, b, now) { const d = negDur(S, 240); runFor(c, now, d); evM(S, c, 'pause', 0, d, c.i, now); c.cost = { kind: 'cash', n: evR(S, b) * 180 }; },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; const k = fin(evR(S, b) * 180); if (!(b.cash >= k)) return { err: 'cash' }; b.cash -= k; c.done = 1; c.end = Math.min(c.end, now + 20000); for (const m of S.evm) if (m.uid === c.uid) m.until = c.end; bxV++; return { xp: 30, txt: 'Pièce en route (20 s)' }; } },
  // ---------------- À CHOIX (double tranchant) ----------------
  { id: 'charter', tone: 'choice', w: 1.5, title: 'Charter de dernière minute', text: 'Un groupe réserve {ligne} en exclusivité : 90 s sans vols, puis une grosse prime. Touche pour accepter.', scene: 'Groupe en tenue de soirée avec valises assorties près de l\'aire {ligne}', acts: { ok: 'Accepter', no: 'Refuser' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; runFor(c, now, 90); evM(S, c, 'pause', 0, 90, c.i, now); c.pay = 1; return { txt: 'Charter en vol' }; },
    end(S, c, b) { if (!c.pay) return null; const r = route(S, b, c.i, Date.now() + 1e12), g = Math.max(r ? r.rate * 480 : 0, evR(S, b) * 120); addCash(S, b, g); return { g, xp: 30, txt: 'Charter payé' }; } },
  { id: 'hsup', tone: 'choice', w: 1, title: 'Heures supplémentaires', text: 'L\'équipe propose de rester tard : ×2 pendant 3 min, puis ×0,75 pendant 3 min (bilan +37,5 %).', scene: 'Équipe en gilets qui boit un café sous les projecteurs, horloge à 21 h', acts: { ok: 'Accepter', no: 'Pas ce soir' },
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 60000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; runFor(c, now, 360); evM(S, c, 'all', 2, 180, -1, now); S.evm.push({ bk: c.bk, tgt: 'all', i: -1, mul: 0.75, until: now + 360000, from: now + 180000, uid: c.uid }); return { txt: 'Toute l\'équipe sur le pont' }; } },
  { id: 'horspiste', tone: 'choice', w: 1, title: T6(['Vol de nuit exceptionnel', 'Dépose hors-piste', 'Vol de nuit exceptionnel', 'Vol de nuit exceptionnel', 'Vol de nuit exceptionnel', 'Vol de nuit exceptionnel']), text: 'Gros pourboire, gros risque : {p} % de réussite (×5 sur {ligne} + 1 lingot), sinon 45 s de pause. Maintiens pour tenter.', scene: 'Client fortuné en tenue technique, sommet ou ville illuminée en arrière-plan', acts: { hold: 'Tenter', no: 'Décliner' }, pick: 'best',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; c.p = Math.min(0.9, 0.75 + 0.01 * crewLvJob(S, b.k, 'pilote')); },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'hold') return false; if (Math.random() < c.p) { runFor(c, now, 60); evM(S, c, 'r', 5, 60, c.i, now); return { ok: 1, ing: award(S, 1, 'ev'), xp: 40, txt: 'Réussi !' }; } runFor(c, now, 45); evM(S, c, 'pause', 0, 45, c.i, now); return { ok: 0, xp: 15, txt: 'Demi-tour prudent' }; } },
  { id: 'assur', tone: 'choice', w: 0.7, title: 'Renouvellement d\'assurance', text: 'Prime à négocier : 5 min de revenus contre 45 min sans contretemps (+1 lingot). Maintiens pour signer.', scene: 'Courtière en tailleur avec tablette au comptoir de l\'accueil', acts: { hold: 'Signer', no: 'Plus tard' },
    cond: (S) => (S.ev && S.ev.negDay >= 3), start(S, c, b, now) { c.st = 'offer'; c.exp = now + 60000; c.def = 'no'; c.cost = { kind: 'cash', n: evR(S, b) * 300 }; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'hold') return false; const k = fin(evR(S, b) * 300); if (!(b.cash >= k)) return { err: 'cash' }; b.cash -= k; S.ev.shield = now + 2700000; runFor(c, now, 1); return { ing: award(S, 1, 'ev'), xp: 20, txt: 'Assuré 45 min' }; } },
  { id: 'rachat', tone: 'choice', w: 0.5, title: 'Un concurrent liquide sa flotte', text: 'Rachat de créneaux : 30 min de revenus contre base ×1,15 jusqu\'au prochain agrandissement. Maintiens pour racheter.', scene: 'Hangar voisin avec panneau « À vendre », hélicos bâchés', acts: { hold: 'Racheter', no: 'Passer' },
    cond: (S, b) => !(b.evB > 1) && b.cash >= evR(S, b) * 1800, start(S, c, b, now) { c.st = 'offer'; c.exp = now + 90000; c.def = 'no'; c.cost = { kind: 'cash', n: evR(S, b) * 1800 }; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'hold') return false; const k = fin(evR(S, b) * 1800); if (!(b.cash >= k)) return { err: 'cash' }; b.cash -= k; b.evB = 1.15; bxV++; runFor(c, now, 1); return { xp: 50, txt: 'Créneaux rachetés : ×1,15' }; } },
  { id: 'feu', tone: 'choice', w: 1, bases: [0, 4], title: T6(['Feu de forêt dans l\'Estérel', '', '', '', 'Incendie en Terre de Feu', '']), text: 'La préfecture réquisitionne 2 appareils pour le bombardement d\'eau : lignes ×0,3 pendant 3 min, puis prime d\'État. Touche pour accepter.', scene: 'Panache de fumée sur la colline, hélico avec seau ventral (bambi bucket)', acts: { ok: 'Accepter', no: 'Décliner' },
    cond: (S, b) => openRoutes(b) >= 2, start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; const o = pickOpen(b).sort(() => Math.random() - 0.5); c.i = o[0]; c.j = o[1]; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; const fm = licL(S, 'feu') ? 0.6 : 0.3; runFor(c, now, 180); evM(S, c, 'r', fm, 180, c.i, now); evM(S, c, 'r', fm, 180, c.j, now); c.pay = 1; return { txt: 'Largages en cours' }; },
    end(S, c, b) { if (!c.pay) return null; cnt(S, 'feu', 1); return { g: evPay(S, b, 10 * Math.max(1, licL(S, 'feu'))), ing: award(S, 1, 'ev'), xp: 100, txt: 'Feu fixé, merci !' }; } },
  { id: 'expedition', tone: 'choice', w: 0.8, bases: [3, 4, 5], title: 'Expédition scientifique', text: 'Des glaciologues affrètent {ligne} pour 15 min (×0,5) contre 40 min de revenus et 3 lingots. Maintiens pour accepter.', scene: 'Chercheuses en doudoune avec carottier et caisses d\'instruments', acts: { hold: 'Affréter', no: 'Décliner' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + 60000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'hold') return false; runFor(c, now, 900); evM(S, c, 'r', 0.5, 900, c.i, now); c.pay = 1; return { txt: 'Expédition en cours (15 min)' }; },
    end(S, c, b) { if (!c.pay) return null; return { g: evPay(S, b, 40), ing: award(S, 3, 'ev'), xp: 80, txt: 'Carottes de glace rapportées' }; } },
  { id: 'cortege', tone: 'choice', w: 1, bases: [0, 2], title: 'Visite officielle', text: 'Zone interdite : {ligne} fermée 3 min. Le cortège cherche un appareil : touche pour le transporter (VIP ×5).', scene: 'Cortège de berlines noires et motards devant l\'accueil, tapis rouge', acts: { ok: 'Transporter le cortège' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; evM(S, c, 'pause', 0, 180, c.i, now); },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; evClearM(S, c.uid); runFor(c, now, 1); return { g: evPay(S, b, 10), xp: 40, txt: 'Cortège transporté, zone rouverte' }; } },
  { id: 'limaille', tone: 'choice', w: 1.2, minRank: 6, title: 'Voyant limaille', text: 'Voyant BTP allumé sur {ligne}. Poser et inspecter (90 s, sans risque) ou finir la rotation (25 % de risque) ?', scene: 'Voyant orange dans le cockpit de {ligne}, mécanicienne qui sort un bouchon magnétique', acts: { ok: 'Poser et inspecter', no: 'Finir la rotation' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'ok'; },
    act(S, c, b, a, now) { if (a === 'ok') { runFor(c, now, 90); evM(S, c, 'pause', 0, 90, c.i, now); c.fix = 1; return { txt: 'Inspection (90 s)' }; } if (a !== 'no') return false;
      if (Math.random() < 0.75) { runFor(c, now, 1); return { ok: 1, g: evPay(S, b, 1), xp: 15, txt: 'Fausse alerte' }; } runFor(c, now, 180); evM(S, c, 'pause', 0, 180, c.i, now); return { ok: 0, xp: 10, txt: 'Limaille confirmée : 3 min d\'atelier' }; },
    end(S, c, b) { if (c.fix && b.mxB) { b.mxB[c.i] = Math.max(1, b.mxB[c.i] || 1) + 0.15; return { xp: 30, txt: 'Bouchon propre : carnet +0,15' }; } return null; } },
  { id: 'houle', tone: 'choice', w: 1.5, bases: [3], title: 'Houle sur le pont d\'envol', text: 'Vent à la limite sur {ligne}. Attendre l\'accalmie (sans risque) ou tenter l\'approche ({p} %) ?', scene: 'Plateforme dans la houle, pont d\'envol mouillé, officier d\'appontage avec palettes', acts: { ok: 'Attendre', hold: 'Tenter l\'approche' }, pick: 'plat',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'ok'; c.p = Math.min(0.9, 0.6 + 0.05 * crewLvJob(S, 3, 'pilote')); },
    act(S, c, b, a, now) {
      if (a === 'ok') { runFor(c, now, 105); evM(S, c, 'pause', 0, 45, c.i, now); S.evm.push({ bk: c.bk, tgt: 'r', i: c.i, mul: 1.5, until: now + 105000, from: now + 45000, uid: c.uid }); bxV++; return { txt: 'Accalmie dans 45 s' }; }
      if (a !== 'hold') return false; if (Math.random() < c.p) { runFor(c, now, 60); evM(S, c, 'r', 3, 60, c.i, now); return { ok: 1, xp: 40, txt: 'Appontage parfait' }; } runFor(c, now, 30); evM(S, c, 'pause', 0, 30, c.i, now); return { ok: 0, xp: 15, txt: 'Remise de gaz' }; } },
  { id: 'everest', tone: 'choice', w: 0, bases: [5], special: 1, title: 'Posé au sommet de l\'Everest', text: 'Fenêtre parfaite à 8 849 m. Maintiens pour tenter le posé, une fois dans une vie.', scene: 'Sommet de l\'Everest, drapeaux de prière, hélico en approche très lente, ciel bleu nuit', acts: { hold: 'Tenter le posé' },
    start(S, c, b, now) { c.i = 9; c.st = 'offer'; c.exp = now + 120000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'hold') return false; S.everest = 1; livAdd(S, 'evr', 'ev'); runFor(c, now, 1); fx({ type: 'everest', bk: 5, lvl: 4 }); crewCheck(S); return { ing: award(S, 25, 'ev'), xp: 500, liv: 'evr', txt: 'Posé au sommet du monde !' }; } }
];
// patch « from » (modificateur qui démarre plus tard) dans evApply
const EVD_BY = {}; for (const d of EVD) EVD_BY[d.id] = d;
CFG.evList = EVD.map(d => d.id);
function newEv() { return { t: CFG.ev.first, cur: null, n: 0, negRow: 0, lastNeg: -1e9, hist: [], day: '', dayN: 0, negDay: 0, shield: 0, uid: 0, lt: 0 }; }
function evCan(S, d, b, now) {
  if (d.special) return false; if (!d._force && !evUnl(S, d.id)) return false; if (d.bases && d.bases.indexOf(b.k) < 0) return false; if ((S.rank || 1) < (d.minRank || 0)) return false;
  if (!openRoutes(b)) return false; if (d.cond && !d.cond(S, b, now)) return false; return true;
}
function evSpawn(S, now, forceId) {
  now = now || Date.now(); const z = S.ev, b = S.bases[S.cur]; if (!b || !b.open || z.cur) return null;
  let d = forceId ? EVD_BY[forceId] : null;
  if (!d) {
    const negOk = (S.rank || 1) >= CFG.ev.negRank && z.negRow < CFG.ev.pity && (S.playT || 0) - z.lastNeg >= CFG.ev.negCool && !(z.shield > now);
    const nsh = CFG.ev.negShare * (1 - 0.05 * extLv(b, 'com')), r = Math.random(); let tone = r < nsh ? 'neg' : r < nsh + CFG.ev.choiceShare ? 'choice' : 'pos';
    if (tone === 'neg' && !negOk) tone = 'pos';
    if (tone === 'choice' && (S.rank || 1) < CFG.ev.negRank) tone = 'pos';
    const recent = z.hist.slice(-CFG.ev.recent);
    let pool = EVD.filter(e => e.tone === tone && evCan(S, e, b, now) && recent.indexOf(e.id) < 0);
    if (!pool.length) pool = EVD.filter(e => e.tone === 'pos' && evCan(S, e, b, now));
    if (!pool.length) return null;
    // collection : léger bonus aux événements jamais vus
    const W = e => e.w * (S.journal && S.journal[e.id] ? 1 : 1.6);
    let tot = 0; for (const e of pool) tot += W(e); let x = Math.random() * tot; d = pool[pool.length - 1];
    for (const e of pool) { x -= W(e); if (x <= 0) { d = e; break; } }
  }
  if (!d || !evCan(S, Object.assign({}, d, { special: 0, _force: !!forceId }), b, now)) return null;
  z.uid = (z.uid || 0) + 1;
  const c = { uid: z.uid, id: d.id, tone: d.tone, bk: b.k, i: 0, j: -1, st: 'run', t0: now, exp: 0, end: now, dur: 0, need: d.need || 0, got: 0, done: 0, def: '', title: tt(d.title, b.k), text: d.text };
  c.i = d.pick === 'plat' ? (CFG.plat.filter(i => b.rl[i])[0] !== undefined ? CFG.plat.filter(i => b.rl[i])[0] : lineBy(S, b, 'rand', now)) : lineBy(S, b, d.pick || 'rand', now);
  d.start(S, c, b, now);
  const dn = BASES[b.k].routes;
  c.text = String(c.text).replace('{ligne}', dn[c.i] || '').replace('{ligne2}', c.j >= 0 ? dn[c.j] : '').replace('{p}', c.p ? Math.round(c.p * 100) : '');
  c.scene = String(d.scene).replace('{ligne}', dn[c.i] || '');
  z.cur = c; z.n++; z.hist.push(d.id); if (z.hist.length > 12) z.hist.shift();
  const dk = dayStr(); if (z.day !== dk) { z.day = dk; z.dayN = 0; z.negDay = 0; } z.dayN++;
  if (c.tone === 'neg') { z.negRow++; z.negDay++; z.lastNeg = S.playT || 0; } else z.negRow = 0;
  // journal de bord
  if (!S.journal || typeof S.journal !== 'object') S.journal = {};
  const j = S.journal[d.id] || (S.journal[d.id] = { n: 0, t1: now, tl: now, bm: 0, ok: 0 }); const isNew = !j.n; j.n++; j.tl = now; j.bm |= 1 << b.k;
  cnt(S, 'ev', 1);
  fx({ type: 'ev', ph: 'start', uid: c.uid, id: c.id, tone: c.tone, bk: c.bk, i: c.i, j: c.j, title: c.title, text: c.text, scene: c.scene, acts: evActs(c, d), st: c.st, left: Math.max(0, ((c.st === 'offer' ? c.exp : c.end) - now) / 1000), isNew, lvl: c.id === 'everest' ? 4 : 2 });
  if (isNew) { journalCheck(S); }
  return c;
}
function evActs(c, d) { d = d || EVD_BY[c.id]; const out = []; if (!d) return out; for (const a in d.acts) { const l = tt(d.acts[a], c.bk); if (c.st !== 'offer' && (a === 'ok' && d.tone === 'choice')) continue; out.push({ act: a, label: l, hold: a === 'hold', cost: a === 'hold' || a === 'ok' ? c.cost || null : null, need: a === 'tap' ? c.need || 1 : 0 }); } return out; }
function evFinish(S, c, how, now) {
  const d = EVD_BY[c.id], b = S.bases[c.bk]; let res = null;
  if (d && d.end && b) res = d.end(S, c, b, now);
  if (how !== 'time' || c.done) evClearM(S, c.uid);
  if (res && res.xp) addXp(S, res.xp);
  if (d && d.unl && String(d.unl).indexOf('camp:') === 0 && (c.done || c.pay || c.acc || c.tone === 'pos')) cnt(S, 'cp_' + d.unl.slice(5), 1);
  if (c.done || c.pay || c.acc || (c.tone === 'pos' && how === 'time')) { cnt(S, 'evOk', 1); if (S.journal && S.journal[c.id]) S.journal[c.id].ok++; crewEvXp(S, c.bk); }
  S.ev.cur = null; S.ev.t = evGap(S); recCheck(S, 'evDay', -1, S.ev.dayN);
  fx({ type: 'ev', ph: 'end', uid: c.uid, id: c.id, tone: c.tone, bk: c.bk, how, res, lvl: res && (res.g || res.ing || res.liv) ? 2 : 1 });
  return res;
}
const evGap = S => Math.round(rnd(CFG.ev.gapMin, CFG.ev.gapMax) / (1 + 0.1 * upL(S, 'radio')));
function evTick(S, dt, now) {
  if (!S.ev || typeof S.ev !== 'object') S.ev = newEv(); const z = S.ev; now = now || Date.now();
  const gap = z.lt ? now - z.lt - dt * 1000 : 0; z.lt = now;
  if (gap > 2000) { // jeu suspendu : événements et modificateurs attendent
    const c = z.cur; if (c) { c.t0 += gap; if (c.exp) c.exp += gap; c.end += gap; }
    if (Array.isArray(S.evm)) for (const m of S.evm) { m.until += gap; if (m.from) m.from += gap; } bxV++;
  }
  if (Array.isArray(S.evm) && S.evm.length) { const n0 = S.evm.length; S.evm = S.evm.filter(m => m && m.until > now); if (S.evm.length !== n0) bxV++; }
  const c = z.cur;
  if (!c) {
    if ((S.rank || 1) < CFG.ev.unlockRank || (S.playT || 0) < CFG.ev.first) return;
    if (S.sar && S.sar.cur) return; // une seule bannière à la fois : le secours passe avant
    z.t = (z.t || 0) - dt; if (z.t <= 0) { if (!evSpawn(S, now)) z.t = 30; }
    return;
  }
  const b = S.bases[c.bk], d = EVD_BY[c.id]; if (!b || !b.open || !d) { evClearM(S, c.uid); z.cur = null; z.t = evGap(S); return; }
  if (c.st === 'offer') { if (now >= c.exp) { const r = evAct(S, c.def || 'no', now, -1, true); if (!r && z.cur === c) evFinish(S, c, 'expire', now); } return; }
  if (d.tick) d.tick(S, c, b, now);
  if (now >= c.end) evFinish(S, c, c.done ? 'parade' : 'time', now);
}
// action du joueur sur l'événement en cours : act = 'ok' (toucher la bannière / accepter), 'hold' (appui long, action coûteuse),
// 'tap' (toucher l'objet du décor ; i = index de l'objet, ex. débris 0..4), 'mx' (lancer la visite), 'no' (refuser).
// act peut aussi être l'objet renvoyé par HTR.pick : {kind:'ev', id:uid, act, i}. Renvoie {ok:true, act, res, done} ou false.
function evAct(S, act, now, i, auto) {
  now = now || Date.now(); const z = S.ev, c = z && z.cur; if (!c) return false;
  if (act && typeof act === 'object') { if (act.id !== undefined && act.id !== c.uid && act.id !== c.id) return false; i = act.i; act = act.act; }
  const d = EVD_BY[c.id], b = S.bases[c.bk]; if (!d || !b) return false;
  if (act === 'ok' && !d.act && c.st === 'run') { return { ok: true, act, res: null, done: false }; } // simple accusé de lecture
  if (!d.act) return false;
  if (c.st === 'offer' && act === 'tap') return false;
  if (c.dec && c.st !== 'offer') return act === 'ok' ? { ok: true, act, res: null, done: false } : false; // choix déjà fait : on ne relance pas
  const wasOffer = c.st === 'offer';
  const res = d.act(S, c, b, act, now, i);
  if (!res) return false;
  if (wasOffer && act !== 'no' && !res.err) c.acc = 1;
  if (wasOffer && !res.err) c.dec = 1;
  if (res.err) return { ok: false, act, err: res.err };
  if (res.xp) addXp(S, res.xp);
  if (!auto) cnt(S, 'evAct', 1);
  if (wasOffer && (act === 'no' || c.st === 'offer')) { evFinish(S, c, act === 'no' ? (auto ? 'expire' : 'decline') : 'accept', now); return { ok: true, act, res, done: true }; }
  fx({ type: 'ev', ph: 'resolve', uid: c.uid, id: c.id, act, tone: c.tone, bk: c.bk, i: c.i, res, auto: !!auto, lvl: res.tap ? 0 : 2 });
  if (now >= c.end) evFinish(S, c, c.done ? 'parade' : 'accept', now);
  return { ok: true, act, res, done: !S.ev.cur };
}
// état pour l'affichage : null ou {uid, id, tone, st ('offer'|'run'), bk, i, j, dest, dest2, title, text, scene, left (s), dur, f (0..1), acts[{act,label,hold,cost,need}], need, got, bits, holdMs, mods}
function evState(S, now) {
  S = S || curS; const c = S && S.ev && S.ev.cur; if (!c) return null; now = now || Date.now();
  const end = c.st === 'offer' ? c.exp : c.end, dur = Math.max(0.001, (end - (c.st === 'offer' ? c.t0 : c.end - (c.dur || 0) * 1000)) / 1000), left = Math.max(0, (end - now) / 1000);
  return { uid: c.uid, id: c.id, tone: c.tone, st: c.st, bk: c.bk, i: c.i, j: c.j, dest: BASES[c.bk].routes[c.i], dest2: c.j >= 0 ? BASES[c.bk].routes[c.j] : '', title: c.title, text: c.text, scene: c.scene,
    left, dur, f: Math.min(1, Math.max(0, 1 - left / dur)), acts: evActs(c), need: c.need || 0, got: c.got || 0, bits: c.bits || 0, done: !!c.done, p: c.p || 0, holdMs: CFG.ev.holdMs, lines: c.lines || null };
}
const evNext = S => (S.rank || 1) < CFG.ev.unlockRank ? null : S.ev && S.ev.cur ? 0 : Math.max(0, (S.ev && S.ev.t) || 0);
// Journal de bord : [{id, title, tone, bases, seen, n, ok, first, last, scene}]
function journalList(S) {
  const J = (S && S.journal) || {};
  return EVD.map(d => { const j = J[d.id]; const bk = j ? Math.log2(j.bm & -j.bm) : (d.bases ? d.bases[0] : 0); return { id: d.id, title: tt(d.title, bk >= 0 ? bk : 0), tone: d.tone, bases: d.bases || null, seen: !!(j && j.n), n: j ? j.n : 0, ok: j ? j.ok : 0, first: j ? j.t1 : 0, last: j ? j.tl : 0, scene: d.scene, text: d.text }; });
}
const journalN = S => { const J = (S && S.journal) || {}; let n = 0; for (const k in J) if (J[k] && J[k].n && EVD_BY[k]) n++; return n; };
function journalCheck(S) {
  const n = journalN(S); if (!S.jrnRw) S.jrnRw = 0;
  const steps = [5, 10, 20, 30, 40, 50, 60, EVD.length];
  while (S.jrnRw < steps.length && n >= steps[S.jrnRw]) { const st = steps[S.jrnRw]; S.jrnRw++; const ing = award(S, 3 + 2 * S.jrnRw, 'journal'); if (st >= 30) livAdd(S, 'jdb', 'journal'); fx({ type: 'journal', n, step: st, ing, lvl: 3 }); }
  crewCheck(S);
}

// =====================================================================================================
// ===================== v6 : ÉQUIPAGE ===================================================================
// =====================================================================================================
// job : pilote | meca | accueil | chef | treuil ; f : féminin ; bk : base de prédilection ; how : condition de recrutement
CFG.crewJobs = { pilote: ['Pilote', 'Pilote'], meca: ['Mécanicienne', 'Mécanicien'], accueil: ['Hôtesse d\'accueil', 'Hôte d\'accueil'], chef: ['Cheffe de base', 'Chef de base'], treuil: ['Treuilliste', 'Treuilliste'] };
CFG.crewBonus = { pilote: 'hélicos +1 % de vitesse par niveau', meca: 'visites 3 % plus courtes par niveau', accueil: 'accueil +3 % par niveau', chef: 'toute la base +1 % par niveau', treuil: 'sauvetages +5 % par niveau' };
CFG.crew = [
  { id: 'camille', n: 'Camille', job: 'chef', f: 1, bk: 0, bio: 'A monté la base avec trois bouts de ficelle et un carnet à spirale. Connaît chaque passager par son prénom.', how: { t: 'start' } },
  { id: 'lea', n: 'Léa', job: 'pilote', f: 1, bk: 0, bio: '3 000 heures de vol, ancienne instructrice. Pose un hélico sur un mouchoir de poche.', how: { t: 'start' } },
  { id: 'ines', n: 'Inès', job: 'meca', f: 1, bk: 0, bio: 'Licence B1, oreille absolue pour les turbines. Range ses clés par couleur.', how: { t: 'rank', v: 5 } },
  { id: 'sofia', n: 'Sofia', job: 'accueil', f: 1, bk: 0, bio: 'Parle cinq langues et retrouve un bagage perdu en moins de dix minutes.', how: { t: 'day', v: 2 } },
  { id: 'hugo', n: 'Hugo', job: 'meca', f: 0, bk: 0, bio: 'Ancien de la marine, il siffle en graissant les plateaux cycliques.', how: { t: 'ev', v: 15 } },
  { id: 'rose', n: 'Rose', job: 'treuil', f: 1, bk: 0, bio: 'Vingt ans de secours en mer. Calme olympien au bout du câble.', how: { t: 'sar', v: 1 } },
  { id: 'margaux', n: 'Margaux', job: 'pilote', f: 1, bk: 1, bio: 'Guide de haute montagne devenue pilote. Lit la neige comme un livre.', how: { t: 'base', v: 1 } },
  { id: 'aurore', n: 'Aurore', job: 'accueil', f: 1, bk: 1, bio: 'Sert le meilleur chocolat chaud de la vallée aux skieurs qui attendent.', how: { t: 'day', v: 1 } },
  { id: 'nadia', n: 'Nadia', job: 'meca', f: 1, bk: 1, bio: 'Spécialiste des démarrages par −25 °C. Ne quitte jamais son bonnet.', how: { t: 'prog' } },
  { id: 'thomas', n: 'Thomas', job: 'pilote', f: 0, bk: 1, bio: 'Moniteur d\'héliski, roi des posés sur crête. Toujours le premier levé.', how: { t: 'pres', v: 40 } },
  { id: 'aicha', n: 'Aïcha', job: 'pilote', f: 1, bk: 2, bio: 'Vole de l\'aube au crépuscule et connaît chaque dune par son nom.', how: { t: 'base', v: 2 } },
  { id: 'yasmine', n: 'Yasmine', job: 'accueil', f: 1, bk: 2, bio: 'Son salon d\'attente sent la cardamome. Les VIP la réclament.', how: { t: 'prog' } },
  { id: 'karim', n: 'Karim', job: 'chef', f: 0, bk: 2, bio: 'Planning millimétré, sourire inaltérable, thé à la menthe pour toute l\'équipe.', how: { t: 'pres', v: 150 } },
  { id: 'ingrid', n: 'Ingrid', job: 'pilote', f: 1, bk: 3, bio: 'Appontages par mer formée, de nuit, sans un mot plus haut que l\'autre.', how: { t: 'base', v: 3 } },
  { id: 'freya', n: 'Freya', job: 'treuil', f: 1, bk: 3, bio: 'Plongeuse de sauvetage. Dit que la mer du Nord est « rafraîchissante ».', how: { t: 'sar', v: 25 } },
  { id: 'erik', n: 'Erik', job: 'meca', f: 0, bk: 3, bio: 'Répare tout avec du fil frein et de la patience. Collectionne les bouchons magnétiques.', how: { t: 'ev', v: 80 } },
  { id: 'valentina', n: 'Valentina', job: 'pilote', f: 1, bk: 4, bio: 'Pilote de brousse, elle a convoyé un hélico de Buenos Aires à Ushuaïa.', how: { t: 'base', v: 4 } },
  { id: 'lucia', n: 'Lucía', job: 'chef', f: 1, bk: 4, bio: 'Gère les dépôts de carburant comme une partie d\'échecs.', how: { t: 'day', v: 7 } },
  { id: 'mateo', n: 'Mateo', job: 'accueil', f: 0, bk: 4, bio: 'Prépare le maté pour les glaciologues et raconte les légendes de la Terre de Feu.', how: { t: 'brief', v: 10 } },
  { id: 'pema', n: 'Pema', job: 'pilote', f: 1, bk: 5, bio: 'Née à Lukla, elle vole en altitude comme d\'autres marchent.', how: { t: 'base', v: 5 } },
  { id: 'dawa', n: 'Dawa', job: 'meca', f: 1, bk: 5, bio: 'Règle les turbines pour l\'air rare. Ses moteurs ne toussent jamais.', how: { t: 'day', v: 14 } },
  { id: 'tenzing', n: 'Tenzing', job: 'chef', f: 0, bk: 5, bio: 'Ancien guide, il connaît chaque expédition depuis trente ans.', how: { t: 'conc', v: 1 } },
  { id: 'juliette', n: 'Juliette', job: 'pilote', f: 1, bk: 0, bio: 'Jeune pilote fraîchement brevetée, fière de son premier vol solo chez vous.', how: { t: 'stagiaire', v: 1, alt: { t: 'rank', v: 60 } } },
  { id: 'mei', n: 'Mei', job: 'meca', f: 1, bk: 2, bio: 'Avionicienne, elle lit les calculateurs de bord comme des romans policiers.', how: { t: 'album', v: 150 } }
];
const CREW_BY = {}; for (const c of CFG.crew) CREW_BY[c.id] = c;
const crewNeed = lv => Math.round(60 * 1.5 ** (Math.max(1, lv) - 1));
CFG.crewMax = 25;
const crewHas = (S, id) => !!(S && S.crew && S.crew[id]);
function crewAdd(S, id, quiet) {
  const d = CREW_BY[id]; if (!d || crewHas(S, id)) return false; if (!S.crew || typeof S.crew !== 'object') S.crew = {};
  S.crew[id] = { lv: 1, xp: 0, bk: S.bases[d.bk] && S.bases[d.bk].open ? d.bk : 0, t: Date.now() }; bxV++;
  if (!quiet) fx({ type: 'crew', id, n: d.n, job: d.job, jobN: crewJobN(d), bio: d.bio, lvl: 3 });
  return true;
}
const crewJobN = d => (CFG.crewJobs[d.job] || ['', ''])[d.f ? 0 : 1];
function crewCond(S, h) {
  const c = S.cnt || {};
  switch (h.t) {
    case 'start': return true; case 'rank': return (S.rank || 1) >= h.v; case 'base': return !!(S.bases[h.v] && S.bases[h.v].open) || !!(S.baseSeen && S.baseSeen[h.v]);
    case 'ev': return (c.evOk || 0) >= h.v; case 'sar': return ((S.sar && S.sar.n) || 0) >= h.v; case 'pres': return (c.pres || 0) >= h.v;
    case 'day': return jalonDay(S) >= h.v; case 'brief': return ((S.brief && S.brief.n) || 0) >= h.v; case 'conc': return (S.concN || 0) >= h.v;
    case 'album': return albumN(S) >= h.v; case 'everest': return !!S.everest;
    case 'prog': return false; case 'lic': return licL(S, h.v) > 0; case 'camp': return false; // donnés par le programme, l'arbre de licences, les campagnes
  }
  return false;
}
function crewCheck(S, quiet) { if (!S || !S.bases) return; for (const d of CFG.crew) if (!crewHas(S, d.id) && (crewCond(S, d.how) || (d.how.alt && crewCond(S, d.how.alt)))) crewAdd(S, d.id, quiet); }
function crewAssign(S, id, bk) { bk = Math.floor(+bk); if (!crewHas(S, id) || !S.bases[bk] || !S.bases[bk].open) return false; S.crew[id].bk = bk; bxV++; fx({ type: 'crewMove', id, bk, lvl: 0 }); return true; }
function crewGainXp(S, id, n) {
  if (n > 0 && S && S.lic && S.lic.ecole) n *= 1 + 0.25 * S.lic.ecole;
  const m = S.crew && S.crew[id]; if (!m || !(n > 0)) return; m.xp = fin((m.xp || 0) + n);
  for (let g = 0; g < 30 && m.lv < CFG.crewMax && m.xp >= crewNeed(m.lv); g++) { m.xp -= crewNeed(m.lv); m.lv++; bxV++; const d = CREW_BY[id]; fx({ type: 'crewLv', id, n: d.n, lv: m.lv, lvl: m.lv % 5 === 0 ? 2 : 1 }); }
  if (m.lv >= CFG.crewMax) m.xp = 0;
}
function crewTick(S, dt, now) { if (!S.crew || !(dt > 0)) return; for (const id in S.crew) { const m = S.crew[id]; if (m && m.bk === S.cur) crewGainXp(S, id, dt * 0.2); } }
function crewEvXp(S, bk) { if (!S.crew) return; for (const id in S.crew) if (S.crew[id].bk === bk) crewGainXp(S, id, 10); }
const crewLvJob = (S, bk, job) => { let n = 0; if (S && S.crew) for (const id in S.crew) { const m = S.crew[id], d = CREW_BY[id]; if (d && m.bk === bk && d.job === job) n += m.lv; } return n; };
function crewApply(S, b, x) {
  if (!S.crew) return;
  for (const id in S.crew) { const m = S.crew[id], d = CREW_BY[id]; if (!d || !m || m.bk !== b.k) continue; const lv = Math.min(CFG.crewMax, m.lv || 1);
    if (d.job === 'pilote') x.spd *= 1 + 0.01 * lv; else if (d.job === 'accueil') x.t *= 1 + 0.03 * lv; else if (d.job === 'chef') x.all *= 1 + 0.01 * lv; else if (d.job === 'treuil') x.sar *= 1 + 0.05 * lv; }
}
const crewMxK = (S, b) => Math.max(0.4, 1 - 0.03 * crewLvJob(S, b.k, 'meca'));
// [{id, n, job, jobN, f, bk (prédilection), at (base d'affectation), bio, have, lv, xp, need, how (texte), bonus}]
function crewList(S) {
  S = S || curS;
  return CFG.crew.filter(d => d.how.t !== 'prog' || (S && S.crew && S.crew[d.id])).map(d => { const m = S && S.crew && S.crew[d.id]; return { id: d.id, n: d.n, job: d.job, jobN: crewJobN(d), f: !!d.f, bk: d.bk, base: BASES[d.bk].n, at: m ? m.bk : -1, bio: d.bio, have: !!m, lv: m ? m.lv : 0, xp: m ? m.xp : 0, need: m ? crewNeed(m.lv) : 0, how: crewHowTxt(d.how), bonus: CFG.crewBonus[d.job] }; });
}
function crewHowTxt(h) {
  switch (h.t) {
    case 'start': return 'Présente dès le début'; case 'rank': return 'Rang ' + h.v; case 'base': return 'Ouvrir ' + BASES[h.v].n; case 'ev': return h.v + ' événements gérés';
    case 'sar': return h.v > 1 ? h.v + ' sauvetages' : 'Premier sauvetage'; case 'pres': return h.v + ' agrandissements'; case 'day': return 'Jalon J' + h.v; case 'brief': return h.v + ' briefs du jour complets';
    case 'conc': return 'Première Concession'; case 'album': return h.v + ' étoiles d\'album'; case 'stagiaire': return 'Premier vol solo d\'une stagiaire'; case 'everest': return 'Posé au sommet de l\'Everest';
    case 'prog': return 'Programme de la compagnie'; case 'lic': return 'Licence « ' + (LIC_BY[h.v] ? LIC_BY[h.v].n : h.v) + ' »'; case 'camp': return 'Campagne « ' + (CAMP_BY[h.v] ? CAMP_BY[h.v].n : h.v) + ' »';
  }
  return '';
}

// =====================================================================================================
// ===================== v6 : DÉCORATION DES BASES ======================================================
// =====================================================================================================
// spot : accueil | piste | hangar | parking | tour | jardin (zone du décor où l'objet se pose) ; bk null = toutes les bases ; c = lingots
CFG.decoBonus = 0.02; // +2 % de revenus de la base par décoration (« confort »)
CFG.deco = [
  { id: 'jardin', n: 'Jardinières fleuries', bk: null, c: 8, spot: 'accueil', d: 'Bacs de lavande et de géraniums le long de l\'accueil' },
  { id: 'manche', n: 'Manche à air colorée', bk: null, c: 6, spot: 'piste', d: 'Manche à air rayée sur son mât, au bord de l\'aire' },
  { id: 'bancs', n: 'Bancs et lampadaires', bk: null, c: 10, spot: 'parking', d: 'Bancs en bois et lampadaires rétro près des abris' },
  { id: 'terrasse', n: 'Terrasse café', bk: null, c: 18, spot: 'accueil', d: 'Tables, parasols et ardoise du jour devant l\'accueil' },
  { id: 'guirlandes', n: 'Guirlandes lumineuses', bk: null, c: 14, spot: 'accueil', d: 'Guirlandes d\'ampoules entre l\'accueil et la tour' },
  { id: 'velos', n: 'Abri à vélos', bk: null, c: 9, spot: 'parking', d: 'Abri en bois et vélos de l\'équipe' },
  { id: 'potager', n: 'Potager de l\'équipe', bk: null, c: 12, spot: 'jardin', d: 'Carrés de légumes et aromatiques derrière le hangar' },
  { id: 'chat', n: 'Le chat du hangar', bk: null, c: 20, spot: 'hangar', d: 'Un chat roux qui dort sur une caisse d\'outils' },
  { id: 'fresque', n: 'Fresque murale', bk: null, c: 30, spot: 'hangar', d: 'Grande fresque d\'hélicoptères peinte sur le mur du hangar' },
  { id: 'fontaine', n: 'Fontaine', bk: null, c: 35, spot: 'jardin', d: 'Petite fontaine en pierre entourée de massifs' },
  { id: 'kiosque', n: 'Kiosque à musique', bk: null, c: 40, spot: 'jardin', d: 'Kiosque ajouré où l\'équipe joue le vendredi' },
  { id: 'musee', n: 'Vitrine du hangar musée', bk: null, c: 50, spot: 'hangar', d: 'Pale fendue, casque et carnet anciens sous vitrine' },
  { id: 'parasols', n: 'Parasols et transats', bk: 0, c: 15, spot: 'jardin', d: 'Transats rayés et parasols face à la mer' },
  { id: 'oliviers', n: 'Oliviers centenaires', bk: 0, c: 25, spot: 'parking', d: 'Oliviers noueux dans de grands pots en terre cuite' },
  { id: 'chalet', n: 'Chalet d\'accueil', bk: 1, c: 30, spot: 'accueil', d: 'Chalet en bois avec cheminée qui fume' },
  { id: 'sapins', n: 'Sapins illuminés', bk: 1, c: 20, spot: 'jardin', d: 'Sapins enneigés décorés de lumières' },
  { id: 'palmiers', n: 'Palmiers dattiers', bk: 2, c: 18, spot: 'parking', d: 'Allée de palmiers aux pieds éclairés' },
  { id: 'lanternes', n: 'Lanternes ciselées', bk: 2, c: 22, spot: 'accueil', d: 'Lanternes en laiton suspendues à l\'entrée' },
  { id: 'phare', n: 'Petit phare', bk: 3, c: 30, spot: 'jardin', d: 'Phare rouge et blanc qui balaie la nuit' },
  { id: 'cabanes', n: 'Cabanes de pêcheurs', bk: 3, c: 20, spot: 'parking', d: 'Cabanes colorées sur pilotis' },
  { id: 'asado', n: 'Coin asado', bk: 4, c: 18, spot: 'jardin', d: 'Grill en plein air et bancs pour l\'équipe' },
  { id: 'refuge', n: 'Refuge en bois', bk: 4, c: 28, spot: 'accueil', d: 'Refuge au toit de tôle rouge, poêle allumé' },
  { id: 'drapeaux', n: 'Drapeaux de prière', bk: 5, c: 15, spot: 'piste', d: 'Guirlandes de drapeaux colorés au vent' },
  { id: 'stupa', n: 'Petit stupa', bk: 5, c: 35, spot: 'jardin', d: 'Stupa blanc aux yeux peints, entouré de pierres mani' }
];
const DECO_BY = {}; for (const d of CFG.deco) DECO_BY[d.id] = d;
const decoHas = (S, bk, id) => !!(S && Array.isArray(S.deco) && Array.isArray(S.deco[bk]) && S.deco[bk].indexOf(id) >= 0);
// prix : c × (1 + 0,25 × décorations déjà posées sur cette base), arrondi
const decoCost = (S, id, bk) => { const d = DECO_BY[id]; if (!d) return Infinity; const n = (S && S.deco && S.deco[bk] && S.deco[bk].length) || 0; return Math.ceil(d.c * (1 + 0.25 * n)); };
function decoBuy(S, id, bk) {
  if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk); const d = DECO_BY[id], b = S.bases[bk];
  if (!d || !b || !b.open || (d.bk !== null && d.bk !== bk) || decoHas(S, bk, id) || !decoUnl(S, id)) return false;
  const c = decoCost(S, id, bk); if (!((S.ing || 0) >= c)) return false;
  if (!Array.isArray(S.deco)) S.deco = [[], [], [], [], [], []]; while (S.deco.length < 6) S.deco.push([]);
  S.ing -= c; S.deco[bk].push(id); S.buys = (S.buys || 0) + 1; bxV++; cnt(S, 'deco', 1); addXp(S, 20);
  fx({ type: 'deco', id, bk, n: d.n, spot: d.spot, lvl: 2 }); return true;
}
function decoApply(S, b, x) { const n = (S.deco && Array.isArray(S.deco[b.k]) && S.deco[b.k].length) || 0; if (n) x.all *= 1 + CFG.decoBonus * n; }
// catalogue pour une base : [{...deco, have, cost, can}]
function decoList(S, bk, o) { S = S || curS; if (bk === undefined || bk === null) bk = S.cur; const all = !!(o && o.all); return CFG.deco.filter(d => (d.bk === null || d.bk === bk) && (all || decoUnl(S, d.id) || decoHas(S, bk, d.id))).map(d => { const lock = !decoUnl(S, d.id) && !decoHas(S, bk, d.id); return Object.assign({}, d, { have: decoHas(S, bk, d.id), cost: decoCost(S, d.id, bk), can: !lock && !decoHas(S, bk, d.id) && (S.ing || 0) >= decoCost(S, d.id, bk), lock, src: d.unl === 'start' || d.unl === 'prog' ? '' : d.unl.indexOf('camp:') === 0 ? 'Campagne « ' + (CAMP_BY[d.unl.slice(5)] || {}).n + ' »' : 'Licence « ' + (LIC_BY[d.unl.slice(4)] || {}).n + ' » niveau 2' }); }); }

// =====================================================================================================
// ===================== v6 : BRIEF DU JOUR & SÉRIE BIENVEILLANTE ======================================
// =====================================================================================================
// 3 objectifs courts par jour ; quand les 3 sont faits, le coffre du jour (jamais vide) s'ouvre ; série : un « joker » par tranche
// de 7 jours couvre un jour manqué ; une série manquée remet seulement le compteur à 0, rien n'est jamais repris.
function newBrief() { return { day: '', g: [], chest: 0, n: 0, row: 0, best: 0, last: '', jk: -99, wk: 0 }; }
const dayIdx = t => { const d = new Date(t); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); }; // jour local
const BRIEF_T = {
  trip: { n: g => 'Fais décoller ' + fmt(g) + ' vols', v: S => (S.cnt && S.cnt.trip) || 0 },
  vip: { n: g => g > 1 ? 'Attrape ' + g + ' clients VIP' : 'Attrape un client VIP', v: S => S.gold || 0 },
  lvl: { n: g => 'Achète ' + g + ' niveaux', v: S => (S.cnt && S.cnt.lvl) || 0 },
  boost: { n: g => 'Lance ' + g + ' boosts de chef', v: S => (S.cnt && S.cnt.boost) || 0 },
  ev: { n: g => g > 1 ? 'Gère ' + g + ' événements' : 'Gère un événement', v: S => (S.cnt && S.cnt.evOk) || 0 },
  mx: { n: () => 'Fais une visite d\'entretien', v: S => (S.cnt && S.cnt.mx) || 0 },
  sar: { n: () => 'Réussis un sauvetage', v: S => (S.sar && S.sar.n) || 0 },
  ct: { n: g => g > 1 ? 'Honore ' + g + ' contrats' : 'Honore un contrat', v: S => (S.cnt && S.cnt.ct) || 0 },
  htap: { n: g => 'Touche ' + g + ' fois tes hélicos', v: S => (S.cnt && S.cnt.htap) || 0 }
};
function briefGen(S) {
  const r = S.rank || 1, C = [];
  let tr = 0; const b = S.bases[S.cur]; if (b) for (let i = 0; i < 10; i++) if (b.rl[i] && b.mr[i]) tr += spdMul(S) / CFG.rTime;
  C.push(['trip', 3, Math.max(80, nice(tr * 600))]); C.push(['lvl', 2, nice(Math.min(250, 40 + 4 * r))]); C.push(['vip', 2, r >= 10 ? 3 : 2]); C.push(['htap', 1, 50]);
  if (r >= CFG.ev.unlockRank) C.push(['ev', 3, r >= 15 ? 2 : 1]);
  if (r >= 5) C.push(['mx', 1.5, 1]); if (r >= CFG.sar.unlockRank) C.push(['sar', 1.5, 1]); if (r >= 4) C.push(['boost', 1.5, 3]); C.push(['ct', 2, r >= 12 ? 2 : 1]);
  const out = [];
  for (let k = 0; k < 3 && C.length; k++) { let tot = 0; for (const c of C) tot += c[1]; let x = Math.random() * tot, idx = 0; for (let j = 0; j < C.length; j++) { x -= C[j][1]; if (x <= 0) { idx = j; break; } }
    const [t, , goal] = C.splice(idx, 1)[0]; out.push({ t, goal, b0: BRIEF_T[t].v(S), done: 0 }); }
  return out;
}
function briefTick(S, now) {
  if (!S.brief || typeof S.brief !== 'object') S.brief = newBrief(); const z = S.brief; now = now || Date.now();
  const d = dayStr();
  if (!z.day && (S.rank || 1) < 3) return; // le premier brief arrive après les premiers pas (rang 3)
  if (z.day !== d) { if (z.chest === 1) briefClaim(S, now); /* coffre oublié : ouvert automatiquement, rien n'est perdu */ z.day = d; z.g = briefGen(S); z.chest = 0; fx({ type: 'brief', ph: 'new', lvl: 1 }); }
  let ch = false;
  for (const g of z.g) if (!g.done && BRIEF_T[g.t] && BRIEF_T[g.t].v(S) - g.b0 >= g.goal) { g.done = 1; ch = true; fx({ type: 'brief', ph: 'goal', t: g.t, txt: BRIEF_T[g.t].n(g.goal), lvl: 1 }); }
  if (ch && z.chest === 0 && z.g.length && z.g.every(g => g.done)) { z.chest = 1; briefStreak(S, now); fx({ type: 'brief', ph: 'chest', row: z.row, lvl: 2 }); }
}
// série : appelée quand le brief du jour est complet
function briefStreak(S, now) {
  const z = S.brief, today = dayIdx(now), last = z.last === '' ? null : +z.last;
  if (last === today) return;
  if (last !== null && today - last === 2 && z.row - z.jk >= 7) { z.jk = z.row; z.row++; z.jkUsed = today; } // joker : un jour manqué couvert
  else if (last !== null && today - last === 1) z.row++;
  else z.row = 1;
  z.last = today; z.n++; z.best = Math.max(z.best || 0, z.row); crewCheck(S);
}
// ouvre le coffre du jour (contenu variable, jamais vide) ; renvoie {ing, x2 (s), crew {id, xp}, liv, week, txt[]} ou null
function briefClaim(S, now) {
  now = now || Date.now(); const z = S.brief; if (!z || z.chest !== 1) return null;
  z.chest = 2; const r = { ing: 0, x2: 0, crew: null, liv: null, week: false, txt: [] };
  r.ing = award(S, 3 + Math.floor(Math.random() * 4) + Math.floor((S.rank || 1) / 10), 'brief'); r.txt.push('+' + r.ing + ' lingots');
  const x = Math.random();
  if (x < 0.4) { r.x2 = 1200; grantX2(S, 1200, 'brief', now); r.txt.push('×2 pendant 20 min'); }
  else if (x < 0.7 && S.crew && Object.keys(S.crew).length) { const id = rndOf(Object.keys(S.crew)); crewGainXp(S, id, 150); r.crew = { id, xp: 150 }; r.txt.push(CREW_BY[id].n + ' +150 XP'); }
  else { const k = award(S, 3, 'brief'); r.ing += k; r.txt.push('Bonus +' + k + ' lingots'); }
  if (z.row > 0 && z.row % 7 === 0 && z.wk !== z.row) { z.wk = z.row; r.week = true; r.ing += award(S, 15, 'week'); grantX2(S, 3600, 'week', now); r.x2 += 3600; const l = livGrant(S, 'semaines'); if (l) r.liv = l; r.txt.push('Semaine complète : +15 lingots, ×2 pendant 1 h' + (l ? ', livrée' : '')); fx({ type: 'week', row: z.row, liv: l, lvl: 3 }); }
  addXp(S, 30 + 5 * Math.min(40, S.rank || 1)); cnt(S, 'brief', 1);
  fx({ type: 'briefChest', ing: r.ing, x2: r.x2, crew: r.crew, liv: r.liv, week: r.week, lvl: 2 });
  return r;
}
// {day, goals:[{t, txt, goal, cur, f, done}], chest (0 en cours, 1 prêt, 2 ouvert), row, best, joker (dispo), n (briefs complets), nextWeek (jours restants)}
function briefState(S) {
  S = S || curS; if (!S.brief) S.brief = newBrief(); const z = S.brief;
  return { day: z.day, goals: z.g.map(g => { const cur = Math.max(0, Math.min(g.goal, BRIEF_T[g.t].v(S) - g.b0)); return { t: g.t, txt: BRIEF_T[g.t].n(g.goal), goal: g.goal, cur, f: g.goal ? cur / g.goal : 1, done: !!g.done }; }),
    chest: z.chest, row: z.row, best: z.best || 0, joker: z.row - z.jk >= 7, n: z.n, nextWeek: 7 - (z.row % 7) };
}

// =====================================================================================================
// ===================== v6 : ALBUM DES DESTINATIONS ===================================================
// =====================================================================================================
// étoiles par ligne (meilleur niveau jamais atteint, gardé à l'agrandissement et à la Concession) : 25 / 100 / 250 / 500 / 1 000, puis ×2 à l'infini
CFG.album = { at: [25, 100, 250, 500, 1000], bonus: 0.005, ingEvery: 5, ing: 2, baseStars: 3, baseIng: 10 };
const albumStarsL = L => { L = +L || 0; let n = 0; for (const a of CFG.album.at) if (L >= a) n++; if (L >= 2000) n += Math.floor(LG(L / 1000) / L2 + 1e-9); return n; };
const albumNextL = L => { for (const a of CFG.album.at) if (L < a) return a; let t = 2000; while (t <= L) t *= 2; return t; };
let albumC = { S: null, v: -1, n: 0 };
function albumN(S) { if (!S || !S.album) return 0; if (albumC.S === S && albumC.v === S.albumV) return albumC.n; let n = 0; for (const k in S.album) n += albumStarsL(S.album[k]); albumC = { S, v: S.albumV, n }; return n; }
const albumMul = S => 1 + CFG.album.bonus * albumN(S);
function albumSee(S, bk, i, L) {
  if (!S.album || typeof S.album !== 'object') S.album = {}; const key = bk * 10 + i, old = S.album[key] || 0; if (!(L > old)) return;
  const s0 = albumStarsL(old), s1 = albumStarsL(L); S.album[key] = L;
  if (s1 > s0) {
    const n0 = albumN(S); S.albumV = (S.albumV || 0) + 1; const n1 = albumN(S);
    fx({ type: 'album', bk, i, dest: BASES[bk].routes[i], stars: s1, tot: n1, lvl: s1 >= 5 ? 2 : 1 });
    const e = CFG.album.ingEvery, k = Math.floor(n1 / e) - Math.floor(n0 / e); if (k > 0) award(S, k * CFG.album.ing, 'album');
    if (!S.albumB) S.albumB = {};
    if (!S.albumB[bk]) { let ok = true; for (let j = 0; j < 10; j++) if (albumStarsL(S.album[bk * 10 + j] || 0) < CFG.album.baseStars) { ok = false; break; } if (ok) { S.albumB[bk] = 1; fx({ type: 'albumBase', bk, n: BASES[bk].n, ing: award(S, CFG.album.baseIng, 'album'), lvl: 3 }); } }
    crewCheck(S);
  }
}
// [{bk, n, done (tampon), lines:[{i, dest, best, stars, next}]}] + total
function albumState(S) {
  S = S || curS; const A = (S && S.album) || {};
  const bases = BASES.map((B, bk) => ({ bk, n: B.n, done: !!(S.albumB && S.albumB[bk]), lines: B.routes.map((dest, i) => { const best = A[bk * 10 + i] || 0; return { i, dest, best, stars: albumStarsL(best), next: albumNextL(best) }; }) }));
  return { bases, total: albumN(S), bonus: albumMul(S) - 1 };
}

// =====================================================================================================
// ===================== v6 : RECORDS PERSONNELS ======================================================
// =====================================================================================================
function newRecs() { return { inc: [0, 0, 0, 0, 0, 0], pres: [0, 0, 0, 0, 0, 0], lvl: 0, conc: 0, evDay: 0, sarDay: 0, ann: 0, annInc: [0, 0, 0, 0, 0, 0] }; }
CFG.recN = { inc: 'Meilleur revenu', pres: 'Base la plus agrandie', lvl: 'Ligne la plus haute', conc: 'Concession la plus rentable', evDay: 'Événements en un jour', sarDay: 'Sauvetages en un jour' };
function recCheck(S, kind, bk, v) {
  if (!S.recs || typeof S.recs !== 'object') S.recs = newRecs(); const R = S.recs; v = fin(+v || 0);
  const arr = Array.isArray(R[kind]); const old = arr ? R[kind][bk] || 0 : R[kind] || 0; if (!(v > old)) return false;
  if (arr) R[kind][bk] = v; else R[kind] = v;
  const now = Date.now(), quiet = old === 0 && kind !== 'conc';
  // annonces dosées : revenu (×1,5 depuis la dernière annonce), ligne (chaque centaine de niveaux), au plus une toutes les 90 s
  if (kind === 'inc') { if (!(v >= 1.5 * (R.annInc[bk] || 0)) || now - (R.ann || 0) < 90000) return true; R.annInc[bk] = v; R.ann = now; }
  else if (kind === 'lvl') { if (Math.floor(v / 100) <= Math.floor(old / 100) || now - (R.ann || 0) < 90000) return true; R.ann = now; }
  else if (kind !== 'conc') { if (now - (R.ann || 0) < 90000) return true; R.ann = now; }
  if (!quiet) fx({ type: 'record', kind, n: CFG.recN[kind], bk, v, old, lvl: kind === 'conc' ? 3 : 2 });
  return true;
}
let recT = 0;
function recTick(S, dt, now) {
  recT += dt; if (recT < 5) return; recT = 0; crewCheck(S); const b = S.bases[S.cur]; if (!b || !b.open) return;
  recCheck(S, 'inc', b.k, refIncome(S, b)); recCheck(S, 'lvl', -1, Math.max(...b.rl));
  if (S.sar) recCheck(S, 'sarDay', -1, S.sar.dayN || 0);
  // XP par heure (pour les estimations de nextGoals)
  const xpT = (S.xpTot || 0); S.xpRate = S.xpRate ? S.xpRate * 0.9 + 0.1 * Math.max(0, (xpT - (S.xpLast || xpT)) / 5) : 0; S.xpLast = xpT;
}
// [{kind, n, v, bk, base}] (inc et pres : une entrée par base ouverte)
function recordsList(S) {
  S = S || curS; const R = (S && S.recs) || newRecs(), out = [];
  for (const k of ['inc', 'pres']) for (let bk = 0; bk < 6; bk++) if (R[k][bk] > 0) out.push({ kind: k, n: CFG.recN[k], v: R[k][bk], bk, base: BASES[bk].n });
  for (const k of ['lvl', 'conc', 'evDay', 'sarDay']) if (R[k] > 0) out.push({ kind: k, n: CFG.recN[k], v: R[k], bk: -1, base: '' });
  return out;
}

// =====================================================================================================
// ===================== v6 : JALONS CALENDAIRES & CADEAUX DE DÉBUT ====================================
// =====================================================================================================
CFG.jalons = [
  { d: 1, n: 'J1 · Deuxième jour', ing: 5, x2: 1800 }, { d: 3, n: 'J3 · Trois jours', ing: 8, liv: 'aub' }, { d: 7, n: 'J7 · Une semaine', ing: 15, x2: 3600 },
  { d: 14, n: 'J14 · Deux semaines', ing: 20, liv: 'qnz' }, { d: 30, n: 'J30 · Un mois', ing: 40, liv: 'moi', x2: 7200 }, { d: 100, n: 'J100 · Cent jours', ing: 100, liv: 'cent', x2: 14400 }
];
const jalonDay = S => { if (!S || !(S.t0 > 0)) return 0; return Math.max(0, dayIdx(Date.now()) - dayIdx(S.t0)); };
function jalonTick(S, now) {
  if (!(S.t0 > 0)) S.t0 = now || Date.now(); if (!S.jal || typeof S.jal !== 'object') S.jal = {}; const d = jalonDay(S);
  for (const j of CFG.jalons) if (d >= j.d && !S.jal[j.d]) {
    S.jal[j.d] = 1; const ing = award(S, j.ing, 'jalon'); let liv = null; if (j.liv && livAdd(S, j.liv, 'jalon', true)) liv = j.liv; if (j.x2) grantX2(S, j.x2, 'jalon', now);
    fx({ type: 'jalon', d: j.d, n: j.n, ing, liv, x2: j.x2 || 0, lvl: j.d >= 30 ? 4 : 3 }); crewCheck(S);
  }
}
// phase 2 : jalons obtenus + les 4 prochains seulement (la liste va jusqu'à J3650) ; jalonList(S, true) rend tout
const jalonList = (S, all) => { S = S || curS; const d = jalonDay(S); let up = 0; return CFG.jalons.map(j => Object.assign({}, j, { got: !!(S && S.jal && S.jal[j.d]), left: Math.max(0, j.d - d) })).filter(j => all === true || j.got || up++ < 4); };
// petits cadeaux de la première session (temps de jeu, s) : un toutes les 40–90 s au début, au lieu d'une avalanche
CFG.drip = [{ t: 35, ing: 1, txt: 'Café offert par Camille' }, { t: 95, x2: 60, txt: 'Coup de pouce de Léa : ×2 pendant 1 min' }, { t: 160, ing: 1, txt: 'Pourboire d\'un passager' },
  { t: 230, xp: 40, txt: 'Félicitations de la tour' }, { t: 300, ing: 2, txt: 'Carte postale d\'un client' }, { t: 380, x2: 90, txt: 'Brise favorable : ×2 pendant 90 s' },
  { t: 470, ing: 2, txt: 'Prime de mise en service' }, { t: 560, xp: 80, txt: 'Note de service élogieuse' }, { t: 660, ing: 3, txt: 'Cadeau de bienvenue de la mairie' }];
function dripTick(S, dt, now) {
  const k = S.dripN || 0; if (k >= CFG.drip.length) return; const g = CFG.drip[k]; if ((S.playT || 0) < g.t) return; S.dripN = k + 1;
  let ing = 0; if (g.ing) ing = award(S, g.ing, 'gift'); if (g.x2) grantX2(S, g.x2, 'gift', now); if (g.xp) addXp(S, g.xp);
  fx({ type: 'gift', k, txt: g.txt, ing, x2: g.x2 || 0, xp: g.xp || 0, lvl: 1 });
}

// =====================================================================================================
// ===================== v6 : PROCHAINS OBJECTIFS & ÉVOLUTION VISIBLE ==================================
// =====================================================================================================
// nextGoals(S, n) : les n jalons les plus proches sur la base affichée
// [{kind ('mile'|'heli'|'big'|'open'|'chef'|'pres'|'base'|'rank'|'conc'|'star'|'depot'), label, bk, i, cost, f (0..1), eta (s, -1 si inconnu), lvl}]
function nextGoals(S, n) {
  S = S || curS; n = n || 3; const b = S.bases[S.cur]; if (!b) return []; const now = Date.now(), inc = Math.max(1e-9, rates(S, b, now).income), cash = b.cash, out = [];
  const add = (kind, label, cost, i, lvl, f) => { cost = fin(cost); const eta = cost <= cash ? 0 : (cost - cash) / inc; out.push({ kind, label, bk: b.k, i: i === undefined ? -1 : i, cost, f: f !== undefined ? f : Math.min(1, cash / Math.max(1e-300, cost)), eta: eta < 1e12 ? eta : -1, lvl: lvl || 1 }); };
  const R = BASES[b.k].routes;
  for (let i = 0; i < 10; i++) { const L = b.rl[i]; if (!L) continue;
    const nt = nextTier(L, CFG.mile), nb = (bigTiers(L) + 1) * CFG.bigEvery, nh = nextTier(L, CFG.heliAt);
    if (nb === nt) add('big', 'Grand palier ×5 · ' + R[i], lvlCost('r', b, i, nt - L), i, 3); else if (nt) add('mile', 'Palier ×2 · ' + R[i], lvlCost('r', b, i, nt - L), i, 1);
    if (nh && nh !== nt) add('heli', '+1 hélico · ' + R[i], lvlCost('r', b, i, nh - L), i, 1);
    if (!b.mr[i]) add('chef', 'Chef de ligne · ' + R[i], mgrCost('r', b, i, S), i, 1);
    const a = albumNextL(S.album && S.album[b.k * 10 + i] || L); if (a > L) add('star', 'Étoile d\'album · ' + R[i], lvlCost('r', b, i, a - L), i, 1);
    if (b.k === 4 && i >= CFG.dep.from && !(b.dep && b.dep[i])) add('depot', 'Dépôt de carburant · ' + R[i], depotCost(b, i), i, 2);
  }
  const no = openRoutes(b); if (no < maxRoutes(b)) add('open', 'Nouvelle ligne · ' + R[no], routeOpenCost(b, no), no, 2);
  add('pres', 'Agrandir ' + BASES[b.k].n + ' (×' + fmt(presMulNext(b) / presMul(b)) + ')', presCost(b), -1, 3);
  const nbI = nextBaseInfo(S); if (nbI) { const ok = nbI.presOk; out.push({ kind: 'base', label: 'Ouvrir ' + nbI.n + (!nbI.dayOk ? ' (licence dans ' + nbI.dayLeft + ' j)' : ok ? '' : ' (' + nbI.pres + '/' + nbI.presNeed + ' agrandissements)'), bk: nbI.k, i: -1, cost: nbI.cost, f: ok ? nbI.lin : Math.min(nbI.pres / Math.max(1, nbI.presNeed), 0.99), eta: ok && nbI.dayOk && nbI.have >= nbI.cost ? 0 : -1, lvl: 4 }); }
  const need = rankNeed(S.rank || 1), xr = Math.max(0.01, S.xpRate || 0); out.push({ kind: 'rank', label: 'Rang ' + ((S.rank || 1) + 1), bk: b.k, i: -1, cost: need, f: Math.min(1, (S.xp || 0) / need), eta: Math.max(0, (need - (S.xp || 0)) / xr), lvl: 2 });
  if (canConcede(S)) out.push({ kind: 'conc', label: 'Concession : revenus ×' + fmt(concedeMul(S)), bk: b.k, i: -1, cost: 0, f: 1, eta: 0, lvl: 4 });
  if (b.extQ > 0) out.push({ kind: 'ext', label: 'Plan d\'extension à choisir' + (b.extQ > 1 ? ' (' + b.extQ + ')' : ''), bk: b.k, i: -1, cost: 0, f: 1, eta: 0, lvl: 2 });
  if ((S.licPts || 0) > 0 && (CFG.lic.some(l => licCan(S, l.id)) || licTreeDone(S))) out.push({ kind: 'lic', label: 'Licence à obtenir (' + S.licPts + (S.licPts > 1 ? ' points)' : ' point)'), bk: b.k, i: -1, cost: 0, f: 1, eta: 0, lvl: 3 });
  { const cs = campState(S, now).cur; if (cs && cs.on && !cs.done) { const st = cs.steps[cs.st]; if (st) out.push({ kind: 'camp', label: cs.n + ' · ' + st.txt, bk: cs.bk, i: -1, cost: st.goal, f: st.f, eta: -1, lvl: 2 }); } }
  const seen = {}, res = [];
  out.sort((x, y) => (x.eta < 0 ? 1e15 : x.eta) - (y.eta < 0 ? 1e15 : y.eta) || y.lvl - x.lvl);
  for (const g of out) { const k = g.kind === 'mile' || g.kind === 'heli' || g.kind === 'star' ? g.kind : g.kind + g.i; if (seen[k]) continue; seen[k] = 1; res.push(g); if (res.length >= n) break; }
  return res;
}
// évolution visible du décor : stade = nombre d'agrandissements (0..∞) ; éléments débloqués aux stades 2, 4, 6, 8, 10
CFG.stages = [{ at: 1, id: 'balisage', n: 'Balisage neuf' }, { at: 2, id: 'hangar2', n: 'Second hangar' }, { at: 3, id: 'parking', n: 'Parking agrandi' }, { at: 4, id: 'tour', n: 'Tour de contrôle neuve' },
  { at: 6, id: 'terminal2', n: 'Aile d\'accueil' }, { at: 8, id: 'secours', n: 'Base de secours' }, { at: 10, id: 'signature', n: 'Bâtiment signature' }, { at: 15, id: 'ecole', n: 'École de pilotage' }, { at: 20, id: 'musee', n: 'Hangar musée' }];
CFG.signature = ['Héliport panoramique sur la mer', 'Chalet-héliport suspendu', 'Tour-héliport de verre', 'Plateforme-hôtel offshore', 'Station australe aux toits rouges', 'Monastère-héliport'];
function stage(b) { if (typeof b === 'number') b = curS && curS.bases[b]; return Math.max(0, Math.floor((b && b.pres) || 0)); }
function stageInfo(b) { if (typeof b === 'number') b = curS && curS.bases[b]; const st = stage(b), k = b ? b.k : 0; return { stage: st, items: CFG.stages.filter(x => st >= x.at).map(x => x.id), next: CFG.stages.find(x => st < x.at) || null, signature: st >= 10 ? CFG.signature[k] : '', label: st >= 10 ? 'Base de référence' : st >= 4 ? 'Base régionale' : st >= 1 ? 'Base en extension' : 'Base de départ' }; }

// ===================== MISE EN PAGE DU MONDE (partagée par le dessin et les touches) =====================
// Coordonnées en pixels CSS, y vers le bas, monde défilant verticalement.
function layout(W, b) {
  // cycle 7 : interface intégrée au décor. Chaque ligne, de gauche à droite : abri bus + parking | voie de service |
  // aire de l'hélisurface (nom peint au sol, étiquette de visite sur son potelet) | chef debout | cabine d'exploitation
  // (= bouton d'amélioration). Les rectangles sont exactement les objets dessinés (zones de toucher), >= 6 px entre eux.
  const head = 292, row = 128, colX = 62, KW = 56, KH = 42;
  const n = openRoutes(b), showLocked = n < maxRoutes(b) ? 1 : 0;
  const rows = [];
  for (let i = 0; i < n + showLocked; i++) {
    const y = head + i * row, info = { x: 84, y: y + 92, w: 80, h: 20 }, mx = { x: info.x + info.w + 6, y: info.y + 2, w: 32, h: 32 };
    // v6 phase 2 : 17 px entre le cercle du chef et la cabine « Niv. » (zones de toucher élargies r+8 et ±8 sans recouvrement)
    const mgr = { cx: mx.x + mx.w + 6 + 15, cy: y + 101, r: 15 }, bt = { x: mgr.cx + mgr.r + 17, y: y + 80, w: KW, h: KH };
    rows.push({ i, y, h: row, locked: i >= n, padX: 126, padY: y + row * 0.62, destX: W - 46,
      btn: bt, mgr, // chef debout devant sa cabine ; la cabine elle-même est le bouton
      open: { x: Math.round(W / 2 - 78), y: y + 40, w: 156, h: 36 }, // plaque « Ouvrir » sur la barrière de chantier
      info, // nom de la ligne peint au pochoir sur l'aire (une ou deux lignes)
      mx }); // étiquette de visite accrochée à un potelet, à droite du nom
  }
  const sBtn = { x: 120, y: head - 48, w: KW, h: KH }, tBtn = { x: W - 72, y: head - 100, w: KW, h: KH };
  return { W, head, row, colX, rows, height: head + rows.length * row + 220,
    terminal: { x: W * 0.40, y: 96, w: W * 0.56, h: 100 },
    shPad: { x: colX, y: head - 30 },
    shuttle: { btn: sBtn, mgr: { cx: sBtn.x - 20, cy: head - 27, r: 14 }, mx: { x: colX - 16, y: head - 84, w: 32, h: 32 } }, // mx : étiquette de visite du minibus, au-dessus de son poste
    term: { btn: tBtn, mgr: { cx: tBtn.x - 22, cy: tBtn.y + 21, r: 15 } },
    // position verticale de la navette dans le monde pour sh.pos (-1 = sur son poste en haut, 0..n-1 = à l'abri de la ligne i)
    shY: pos => pos >= 0 ? head + pos * row + row * 0.55 : (head - 30) + (pos + 1) * (row * 0.55 + 30) };
}

// =====================================================================================================
// ===================== v6 PHASE 2 : CONTENU SUR LA DURÉE ==============================================
// =====================================================================================================
// 1. Programme de la compagnie : une nouveauté par jour (événements, décorations, missions de secours, équipage, livrées,
//    mécaniques de base) au lieu de tout montrer la première semaine. Jamais de perte : une absence ne coûte rien.
// 2. Plans d'extension : à chaque agrandissement à partir du 5e, une carte à choisir parmi 3 (bonus de la base).
// 3. Licences : chaque Concession donne des points de licence ; l'arbre débloque des capacités ET du contenu.
// 4. Campagnes saisonnières (date réelle) : 5 étapes, livrée exclusive, décoration, recrue, événement de saison.

// ---------- nouvelles missions de secours (débloquées par le programme) ----------
CFG.sarKinds2 = {
  sea: ['Pêcheur à pied encerclé par la marée', 'Plongeur en difficulté', 'Kitesurfeur emporté au large', 'Enfant sur un matelas dérivant', 'Voilier échoué sur les rochers'],
  mount: ['Parapentiste dans un arbre', 'Cordée bloquée par l\'orage', 'Randonneuse en hypothermie', 'Skieuse emportée par une coulée', 'Grimpeur blessé en falaise'],
  city: ['Ouvrier bloqué sur une tour', 'Malaise dans le désert', 'Équipage de boutre en avarie', 'Pilote de buggy accidenté', 'Évacuation depuis un yacht'],
  north: ['Technicien blessé sur une éolienne', 'Chalutier en avarie', 'Marin malade sur un cargo', 'Kayakiste pris par le courant', 'Évacuation d\'un navire sismique'],
  south: ['Alpiniste au Fitz Roy', 'Voilier au cap Horn', 'Scientifique blessé sur la banquise', 'Gaucho blessé en estancia', 'Trekkeuse au glacier Grey'],
  peak: ['Trekkeur égaré au col', 'Évacuation au camp II', 'Porteur blessé sur un pont suspendu', 'Médecin d\'expédition malade', 'Yak et berger isolés par la neige']
};

// ---------- nouveaux événements (programme, licences, campagnes) ----------
// unl : 'start' (dès le début) | 'prog' (programme) | 'lic:<id>' (licence) | 'camp:<id>' (campagne saisonnière en cours)
const EV_START = ['gala', 'salon', 'ventarr', 'paquebot', 'presse', 'fidele', 'renfort', 'stagiaire', 'ponct', 'ciel', 'drone', 'fod', 'creve', 'oiseau', 'tapis', 'charter', 'hsup', 'everest'];
const evOkPay = (min, ing, xp, txt, extra) => function (S, c, b) { if (!c.pay) return null; if (extra) extra(S, c, b); return { g: evPay(S, b, min), ing: ing ? award(S, ing, 'ev') : 0, xp, txt }; };
const evOffer = (sec) => function (S, c, b, now) { c.st = 'offer'; c.exp = now + (sec || CFG.ev.accept) * 1000; c.def = 'no'; };
const evMission = (act, pauseSec) => function (S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== act) return false; runFor(c, now, pauseSec); evM(S, c, 'pause', 0, pauseSec, c.i, now); c.pay = 1; return { txt: 'Mission en cours' }; };
EVD.push(
  // ---- programme ----
  { id: 'anniv', unl: 'prog', tone: 'pos', w: 1.2, title: 'Anniversaire surprise', text: 'Une passagère fête ses 90 ans au-dessus de {ligne} : toute la famille veut voler. {ligne} ×3 pendant 90 s.', scene: 'Famille avec ballons et gâteau devant l\'aire {ligne}, grand-mère en écharpe rose', acts: {}, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 90); evM(S, c, 'r', 3, 90, c.i, now); }, end(S, c, b) { return { ing: award(S, 1, 'ev'), xp: 20, txt: 'Joyeux anniversaire !' }; } },
  { id: 'classe', unl: 'prog', tone: 'pos', w: 1.2, title: 'Visite d\'une classe', text: 'Des écoliers visitent la base : accueil ×2 pendant 2 min. Touche 3 fois l\'accueil pour leur montrer le cockpit.', scene: 'Groupe d\'enfants en gilets jaunes avec leur maîtresse devant l\'accueil, un enfant assis dans un cockpit', acts: { tap: 'Montrer le cockpit (3)' }, need: 3,
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 't', 2, 120, -1, now); },
    act(S, c, b, a) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; return { xp: 40, ing: award(S, 1, 'ev'), txt: 'Des vocations sont nées !' }; } return { tap: c.got }; } },
  { id: 'averse', unl: 'prog', tone: 'neg', w: 1.2, title: 'Averse orageuse', text: 'Grain sur la base : lignes ×0,7. Maintiens pour déclencher le plan pluie (bâches, tapis, parapluies).', scene: 'Rideau de pluie, flaques sur les aires, passagers sous des parapluies', acts: { hold: 'Plan pluie' },
    start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 'r', 0.7, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'hold' || c.done) return false; c.done = 1; evClearM(S, c.uid); c.end = now + 1000; return { xp: 25, txt: 'Plan pluie en place' }; } },
  { id: 'gpu', unl: 'prog', tone: 'neg', w: 1.2, title: 'Groupe de parc en panne', text: 'Démarrages laborieux : hélicos ×0,6. Touche 4 fois le groupe de parc pour le relancer.', scene: 'Groupe électrique de parc sur roues, capot ouvert, mécanicienne qui tire le lanceur', acts: { tap: 'Relancer (4)' }, need: 4,
    start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 'spd', 0.6, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; evClearM(S, c.uid); c.end = now + 1000; return { xp: 25, txt: 'Moteur relancé' }; } return { tap: c.got }; } },
  { id: 'videaste', unl: 'prog', tone: 'choice', w: 1, title: 'Vidéaste de voyage', text: 'Une vidéaste suivie par des millions de personnes demande un vol gratuit au-dessus de {ligne} (30 s sans vols). En échange : VIP ×3 pendant 5 min.', scene: 'Jeune femme avec caméra stabilisée et micro-cravate sur l\'aire {ligne}', acts: { ok: 'Offrir le vol', no: 'Décliner' }, pick: 'best',
    start: evOffer(), act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; runFor(c, now, 300); evM(S, c, 'pause', 0, 30, c.i, now); evM(S, c, 'vip', 3, 300, -1, now); return { xp: 30, txt: 'Vidéo en ligne : les VIP affluent' }; } },
  { id: 'faon', unl: 'prog', tone: 'pos', w: 0.8, bases: [1, 4, 5], title: 'Sauvetage d\'un faon', text: 'Un jeune animal est coincé près de {ligne}. Touche pour envoyer l\'équipe (1 min) : la vallée entière en parle.', scene: 'Faon (ou guanaco, ou yack) blotti dans la neige, soigneuse avec une couverture', acts: { ok: 'Envoyer l\'équipe' }, pick: 'rand',
    start: evOffer(), act: evMission('ok', 60), end: evOkPay(4, 1, 40, 'Rendu à sa mère') },
  // ---- licences ----
  { id: 'nuitetoile', unl: 'lic:nuit', tone: 'pos', w: 1.5, title: 'Vol sous les étoiles', text: 'Nuit claire, ciel constellé : toute la base ×2 pendant 90 s.', scene: 'Ciel étoilé, Voie lactée, hélicos aux feux de position, passagers qui regardent en l\'air', acts: {},
    cond: (S, b, now) => nightK(S, b.k, now) > 0.5, start(S, c, b, now) { runFor(c, now, 90); evM(S, c, 'all', 2, 90, -1, now); } },
  { id: 'tempete', unl: 'lic:ifr', tone: 'choice', w: 1.2, bases: [3], title: 'Tempête en mer du Nord', text: 'Une plateforme demande une évacuation par gros temps. Maintiens pour décoller aux instruments : {ligne} occupée 60 s, puis 20 min de revenus et 2 lingots.', scene: 'Mer démontée, plateforme sous les rafales, hélico aux phares allumés sous la pluie', acts: { hold: 'Décoller aux instruments', no: 'Décliner' }, pick: 'plat',
    start: evOffer(), act: evMission('hold', 60), end: evOkPay(20, 2, 80, 'Tout le monde est rentré') },
  { id: 'smur', unl: 'lic:hems', tone: 'pos', w: 1.3, title: 'Transfert inter-hôpitaux', text: 'Un patient doit rejoindre un service spécialisé. Touche pour accepter : {ligne} occupée 45 s, puis 8 min de revenus et 1 lingot.', scene: 'Hélico médicalisé, civière et équipe médicale en combinaison verte sur l\'aire {ligne}', acts: { ok: 'Accepter le transfert' }, pick: 'best',
    start: evOffer(), act: evMission('ok', 45), end: evOkPay(8, 1, 50, 'Patient transféré', S => cnt(S, 'lives', 1)) },
  { id: 'refuge', unl: 'lic:mont', tone: 'pos', w: 1.3, bases: [1, 4, 5], title: 'Ravitaillement de refuge', text: 'Le refuge attend ses vivres pour la saison. Touche pour accepter : {ligne} occupée 40 s, puis 8 min de revenus et 1 lingot.', scene: 'Filet de vivres sous l\'hélico, gardienne de refuge qui fait signe sur la terrasse', acts: { ok: 'Livrer le refuge' }, pick: 'rand',
    start: evOffer(), act: evMission('ok', 40), end: evOkPay(8, 1, 40, 'Le refuge est paré') },
  { id: 'levage', unl: 'lic:charge', tone: 'choice', w: 1.2, title: 'Levage sous élingue', text: 'Un chantier demande la pose d\'une charge délicate. Maintiens pour accepter : {ligne} occupée 60 s, puis 15 min de revenus et 1 lingot.', scene: 'Hélico en stationnaire, charge sous élingue au-dessus d\'un toit, chef de manœuvre avec radio', acts: { hold: 'Accepter le levage', no: 'Décliner' }, pick: 'rand',
    start: evOffer(), act: evMission('hold', 60), end: evOkPay(15, 1, 60, 'Charge posée au centimètre') },
  { id: 'pelican', unl: 'lic:feu', tone: 'choice', w: 1, bases: [0, 1, 2, 4], title: 'Écopage d\'urgence', text: 'Départ de feu signalé : 2 appareils écopent pendant 2 min (lignes ×0,6), puis prime d\'État et 2 lingots.', scene: 'Hélico bombardier qui écope dans un lac, panache de fumée au loin', acts: { ok: 'Envoyer les bombardiers', no: 'Décliner' },
    cond: (S, b) => openRoutes(b) >= 2, start(S, c, b, now) { evOffer()(S, c, b, now); const o = pickOpen(b).sort(() => Math.random() - 0.5); c.i = o[0]; c.j = o[1]; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; runFor(c, now, 120); evM(S, c, 'r', 0.6, 120, c.i, now); evM(S, c, 'r', 0.6, 120, c.j, now); c.pay = 1; return { txt: 'Écopages en cours' }; },
    end: evOkPay(14, 2, 90, 'Feu circonscrit', S => cnt(S, 'feu', 1)) },
  { id: 'jetset', unl: 'lic:vip', tone: 'pos', w: 1.3, bases: [0, 1, 2], title: 'Week-end jet-set', text: 'Les grands hôtels sont complets : VIP ×4 pendant 3 min.', scene: 'Berlines de luxe et valises griffées devant l\'accueil, tapis rouge', acts: {},
    start(S, c, b, now) { runFor(c, now, 180); evM(S, c, 'vip', 4, 180, -1, now); } },
  { id: 'brevet', unl: 'lic:ecole', tone: 'pos', w: 1.2, title: 'Remise des brevets', text: 'Les élèves de l\'école reçoivent leur brevet : toute la base ×1,5 pendant 2 min et +60 XP pour l\'équipage présent.', scene: 'Élèves pilotes alignés en uniforme, instructrice qui remet les brevets devant un hélico école', acts: {},
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'all', 1.5, 120, -1, now); if (S.crew) for (const id in S.crew) if (S.crew[id].bk === b.k) crewGainXp(S, id, 60); } },
  { id: 'docu', unl: 'lic:image', tone: 'choice', w: 1, title: 'Documentaire animalier', text: 'Une équipe de tournage veut filmer la faune près de {ligne}. Maintiens pour accepter : 30 s de vol, puis 10 min de revenus et 1 lingot.', scene: 'Caméra gyrostabilisée sous l\'hélico, réalisatrice avec casque audio', acts: { hold: 'Accepter le tournage', no: 'Décliner' }, pick: 'rand',
    start: evOffer(), act: evMission('hold', 30), end: evOkPay(10, 1, 50, 'Images splendides') },
  { id: 'antarct', unl: 'lic:antarc', tone: 'choice', w: 1, bases: [4], title: 'Relève de la base antarctique', text: 'La station scientifique attend sa relève. Maintiens pour affréter {ligne} 3 min : 40 min de revenus et 4 lingots.', scene: 'Banquise, station aux modules rouges, scientifiques avec caisses d\'instruments', acts: { hold: 'Affréter', no: 'Décliner' }, pick: 'rand',
    cond: (S, b) => !!b.rl[9] || openRoutes(b) >= 5, start: evOffer(), act: evMission('hold', 180), end: evOkPay(40, 4, 150, 'Relève assurée') },
  { id: 'panorama', unl: 'lic:tour', tone: 'pos', w: 1.3, title: 'Croisière panoramique', text: 'Un voyagiste réserve toute la flotte pour des vols panoramiques : base ×2 pendant 2 min.', scene: 'Passagers aux hublots, guide avec micro, paysage spectaculaire en contrebas', acts: {},
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'all', 2, 120, -1, now); } },
  // ---- campagnes saisonnières (n'arrivent que pendant leur saison, sur leur base) ----
  { id: 'avalsec', unl: 'camp:hiver', tone: 'pos', w: 3, bases: [1], title: 'Secours en avalanche', text: 'Coulée signalée près de {ligne} : l\'équipe cynophile part au treuil. Touche pour décoller : 60 s, puis 12 min de revenus et 2 lingots.', scene: 'Pente avalancheuse, chien d\'avalanche et maître-chien au treuil, sondeurs en ligne', acts: { ok: 'Décoller' }, pick: 'rand',
    start: evOffer(60), act: evMission('ok', 60), end: evOkPay(12, 2, 80, 'Victime dégagée à temps', S => cnt(S, 'lives', 1)) },
  { id: 'manchots', unl: 'camp:austral', tone: 'pos', w: 3, bases: [4], title: 'Colonie de manchots', text: 'Les manchots de Magellan sont arrivés : vols naturalistes, {ligne} ×3 pendant 2 min.', scene: 'Colonie de manchots sur la plage, touristes aux jumelles derrière une corde', acts: {}, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'r', 3, 120, c.i, now); } },
  { id: 'sherpa', unl: 'camp:expe', tone: 'choice', w: 3, bases: [5], title: 'Rotation au camp de base', text: 'Une expédition demande une rotation de matériel. Maintiens pour accepter : {ligne} occupée 60 s, puis 15 min de revenus et 2 lingots.', scene: 'Tentes jaunes du camp de base, sacs d\'expédition, alpinistes qui saluent', acts: { hold: 'Accepter la rotation', no: 'Décliner' }, pick: 'rand',
    start: evOffer(), act: evMission('hold', 60), end: evOkPay(15, 2, 80, 'Expédition ravitaillée') },
  { id: 'guetfeu', unl: 'camp:feux', tone: 'choice', w: 3, bases: [0], title: 'Guet aérien de l\'été', text: 'Risque incendie très sévère : la préfecture demande un guet armé. Touche pour accepter : lignes ×0,5 pendant 2 min, puis 15 min de revenus et 2 lingots.', scene: 'Massif de l\'Estérel sous le soleil, hélico bombardier en patrouille, vigie dans sa tour', acts: { ok: 'Partir en guet', no: 'Décliner' },
    start: evOffer(), act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a !== 'ok') return false; runFor(c, now, 120); evM(S, c, 'r', 0.5, 120, -1, now); c.pay = 1; return { txt: 'Guet en cours' }; },
    end: evOkPay(15, 2, 80, 'Aucun départ de feu', S => cnt(S, 'feu', 1)) },
  { id: 'grosmer', unl: 'camp:tempetes', tone: 'choice', w: 3, bases: [3], title: 'Évacuation par gros temps', text: 'La tempête d\'automne approche une plateforme. Maintiens pour évacuer : {ligne} occupée 45 s, puis 12 min de revenus et 2 lingots.', scene: 'Creux de huit mètres, plateforme dans les embruns, techniciens en combinaison de survie', acts: { hold: 'Évacuer', no: 'Attendre' }, pick: 'plat',
    start: evOffer(), act: evMission('hold', 45), end: evOkPay(12, 2, 80, 'Évacuation réussie') },
  { id: 'airshow', unl: 'camp:golfe', tone: 'pos', w: 3, bases: [2], title: 'Salon aéronautique', text: 'Le salon aéronautique ouvre ses portes : base ×2,5 et VIP ×3 pendant 2 min.', scene: 'Chalets d\'exposants, patrouille acrobatique qui trace des fumées, foule sous les ombrières', acts: {},
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'all', 2.5, 120, -1, now); evM(S, c, 'vip', 3, 120, -1, now); } }
);
for (const d of EVD) if (!d.unl) d.unl = EV_START.indexOf(d.id) >= 0 ? 'start' : 'prog';
for (const d of EVD) EVD_BY[d.id] = d; CFG.evList = EVD.map(d => d.id);

// ---------- nouvelles décorations ----------
// unl : 'start' | 'prog' | 'camp:<id>' (récompense de campagne) | 'lic:<id>' (récompense de licence)
const DECO_START = ['jardin', 'manche', 'bancs', 'velos', 'parasols'];
CFG.deco.push(
  { id: 'pergola', n: 'Pergola fleurie', bk: null, c: 16, spot: 'accueil', d: 'Pergola en bois couverte de glycine devant l\'entrée' },
  { id: 'ruches', n: 'Ruches de l\'équipe', bk: null, c: 14, spot: 'jardin', d: 'Trois ruches peintes et un massif de fleurs mellifères' },
  { id: 'rose', n: 'Rose des vents', bk: null, c: 22, spot: 'piste', d: 'Grande rose des vents peinte au sol près de l\'aire' },
  { id: 'serre', n: 'Serre d\'agrumes', bk: null, c: 26, spot: 'jardin', d: 'Petite serre vitrée pleine de citronniers' },
  { id: 'bougain', n: 'Bougainvilliers', bk: 0, c: 20, spot: 'accueil', d: 'Bougainvilliers fuchsia qui grimpent sur la façade' },
  { id: 'bassin', n: 'Bassin à jets d\'eau', bk: 2, c: 30, spot: 'jardin', d: 'Bassin turquoise aux jets d\'eau dansants' },
  { id: 'bouees', n: 'Bouées et casiers', bk: 3, c: 16, spot: 'parking', d: 'Bouées colorées et casiers de pêche empilés' },
  { id: 'corral', n: 'Corral d\'estancia', bk: 4, c: 22, spot: 'parking', d: 'Barrière de bois et chevaux criollos' },
  { id: 'moulins', n: 'Moulins à prières', bk: 5, c: 24, spot: 'accueil', d: 'Rangée de moulins à prières en cuivre le long de l\'entrée' },
  { id: 'marche', n: 'Marché de Noël', bk: null, c: 0, spot: 'parking', d: 'Chalets illuminés, vin chaud et santons', unl: 'camp:hiver' },
  { id: 'lupins', n: 'Champ de lupins', bk: null, c: 0, spot: 'jardin', d: 'Lupins violets et roses comme en Patagonie', unl: 'camp:austral' },
  { id: 'cairns', n: 'Cairns d\'expédition', bk: null, c: 0, spot: 'piste', d: 'Cairns de pierres plates ornés de drapeaux', unl: 'camp:expe' },
  { id: 'lavande', n: 'Champ de lavande', bk: null, c: 0, spot: 'jardin', d: 'Rangs de lavande en fleur et ruche bleue', unl: 'camp:feux' },
  { id: 'cloche', n: 'Cloche de quart', bk: null, c: 0, spot: 'accueil', d: 'Cloche de navire en laiton sur un portique en bois', unl: 'camp:tempetes' },
  { id: 'tapisd', n: 'Salon de tapis', bk: null, c: 0, spot: 'accueil', d: 'Tapis tissés, coussins et théière sous une tente ouverte', unl: 'camp:golfe' },
  { id: 'simu', n: 'Simulateur de vol', bk: null, c: 40, spot: 'hangar', d: 'Cabine de simulateur sur vérins, porte ouverte', unl: 'lic:ecole' },
  { id: 'bambi', n: 'Seau bombardier exposé', bk: null, c: 30, spot: 'hangar', d: 'Seau bombardier orange suspendu comme une sculpture', unl: 'lic:feu' }
);
for (const d of CFG.deco) { DECO_BY[d.id] = d; if (!d.unl) d.unl = DECO_START.indexOf(d.id) >= 0 ? 'start' : 'prog'; }

// ---------- nouvel équipage ----------
CFG.crew.push(
  { id: 'zoe', n: 'Zoé', job: 'pilote', f: 1, bk: 0, bio: 'Ancienne championne de voile, elle connaît chaque crique des Calanques.', how: { t: 'prog' } },
  { id: 'louise', n: 'Louise', job: 'meca', f: 1, bk: 1, bio: 'Restaure des hélicos anciens le week-end. Odeur de graisse et de café.', how: { t: 'prog' } },
  { id: 'farah', n: 'Farah', job: 'accueil', f: 1, bk: 2, bio: 'Organise les plus beaux vols de mariage du Golfe, au millimètre.', how: { t: 'prog' } },
  { id: 'astrid', n: 'Astrid', job: 'chef', f: 1, bk: 3, bio: 'Ancienne officière de pont, elle ne perd jamais le nord ni son thermos.', how: { t: 'prog' } },
  { id: 'paz', n: 'Paz', job: 'pilote', f: 1, bk: 4, bio: 'Photographe animalière, elle repère les baleines avant tout le monde.', how: { t: 'prog' } },
  { id: 'nima', n: 'Nima', job: 'accueil', f: 1, bk: 5, bio: 'Ancienne guide de trek, elle accueille chaque groupe avec un thé au beurre.', how: { t: 'prog' } },
  { id: 'antoine', n: 'Antoine', job: 'accueil', f: 0, bk: 0, bio: 'Ancien concierge de palace, il se souvient des préférences de chaque VIP.', how: { t: 'prog' } },
  { id: 'clemence', n: 'Clémence', job: 'treuil', f: 1, bk: 0, bio: 'Médecin urgentiste, elle descend au treuil avec sa sacoche et son sourire.', how: { t: 'lic', v: 'hems' } },
  { id: 'oceane', n: 'Océane', job: 'pilote', f: 1, bk: 0, bio: 'Pilote de bombardier d\'eau, elle lit le vent dans la fumée.', how: { t: 'lic', v: 'feu' } },
  { id: 'solveig', n: 'Solveig', job: 'pilote', f: 1, bk: 3, bio: 'Vole aux instruments dans la purée de pois sans hausser un sourcil.', how: { t: 'lic', v: 'ifr' } },
  { id: 'jules', n: 'Jules', job: 'meca', f: 0, bk: 1, bio: 'Inspecteur d\'atelier : son carnet de travaux est une œuvre d\'art.', how: { t: 'lic', v: 'p145' } },
  { id: 'anouk', n: 'Anouk', job: 'treuil', f: 1, bk: 1, bio: 'Maître-chien d\'avalanche, elle descend au treuil avec Pollux, son berger.', how: { t: 'camp', v: 'hiver' } },
  { id: 'catalina', n: 'Catalina', job: 'accueil', f: 1, bk: 4, bio: 'Raconte les manchots aux enfants des croisières, carnet de croquis en main.', how: { t: 'camp', v: 'austral' } },
  { id: 'lakpa', n: 'Lakpa', job: 'pilote', f: 1, bk: 5, bio: 'Détient le record de posés au-dessus de 7 000 m. Rit tout le temps.', how: { t: 'camp', v: 'expe' } },
  { id: 'manon', n: 'Manon', job: 'meca', f: 1, bk: 0, bio: 'Prépare un seau bombardier en un temps record, même à 40 °C.', how: { t: 'camp', v: 'feux' } },
  { id: 'mads', n: 'Mads', job: 'treuil', f: 0, bk: 3, bio: 'Plongeur de sauvetage, il chante en norvégien pendant les treuillages.', how: { t: 'camp', v: 'tempetes' } },
  { id: 'leila', n: 'Leïla', job: 'chef', f: 1, bk: 2, bio: 'Orchestre le salon aéronautique comme une horlogerie suisse.', how: { t: 'camp', v: 'golfe' } },
  { id: 'helene', n: 'Hélène', job: 'chef', f: 1, bk: 0, bio: 'A fondé une école de pilotage pour lycéennes. Ses anciennes élèves volent partout.', how: { t: 'day', v: 30 } },
  { id: 'yuki', n: 'Yuki', job: 'meca', f: 1, bk: 2, bio: 'Avionicienne et violoniste. Accorde les rotors à l\'oreille.', how: { t: 'day', v: 60 } }
);
for (const c of CFG.crew) CREW_BY[c.id] = c;

// ---------- nouvelles livrées ----------
CFG.liv.push(
  { id: 'cpH', set: 'campagnes', n: 'Neige et sapin', pat: 'chevron', pal: { a: '#f4f7f9', b: '#1f5c3a', c: '#c0392b' }, src: 'Campagne · Hiver alpin' },
  { id: 'cpA', set: 'campagnes', n: 'Été austral', pat: 'swoosh', pal: { a: '#e9f4f8', b: '#2b4c7e', c: '#f2b134' }, src: 'Campagne · Été austral' },
  { id: 'cpE', set: 'campagnes', n: 'Expédition', pat: 'band', pal: { a: '#f2c14e', b: '#2d2a32', c: '#c0392b' }, src: 'Campagne · Expéditions himalayennes' },
  { id: 'cpF', set: 'campagnes', n: 'Bombardier d\'eau', pat: 'split', pal: { a: '#d7261e', b: '#f6c800', c: '#1d2b44' }, src: 'Campagne · Saison des feux' },
  { id: 'cpT', set: 'campagnes', n: 'Tempête', pat: 'checker', pal: { a: '#2f3e46', b: '#f6c800', c: '#e9ecef' }, src: 'Campagne · Tempêtes d\'automne' },
  { id: 'cpS', set: 'campagnes', n: 'Salon du Golfe', pat: 'cheat', pal: { a: '#f7f1e3', b: '#0f6e8c', c: '#c9a227' }, src: 'Campagne · Salon du Golfe' },
  { id: 'lcN', set: 'licences', n: 'Nuit polaire', pat: 'swoosh', pal: { a: '#0b1a2e', b: '#3fb6a8', c: '#e9ecef' }, src: 'Licence vol de nuit niveau 3' },
  { id: 'lcS', set: 'licences', n: 'Secours médical', pat: 'checker', pal: { a: '#f6c800', b: '#1f8a4c', c: '#f4f1ea' }, src: 'Licence secours médical niveau 3' },
  { id: 'lcM', set: 'licences', n: 'Haute montagne', pat: 'band', pal: { a: '#e63946', b: '#f4f1ea', c: '#1d2b44' }, src: 'Licence montagne niveau 3' },
  { id: 'lcF', set: 'licences', n: 'Pélican', pat: 'chevron', pal: { a: '#f4f1ea', b: '#d7261e', c: '#f6c800' }, src: 'Licence lutte anti-incendie niveau 3' },
  { id: 'an45', set: 'anciennete', n: 'Pervenche', pat: 'swoosh', pal: { a: '#f4f1ea', b: '#6c7bd1', c: '#2b2d42' }, src: 'Jalon J45' },
  { id: 'an60', set: 'anciennete', n: 'Cuivre', pat: 'band', pal: { a: '#2b2d42', b: '#b87333', c: '#f4f1ea' }, src: 'Jalon J60' },
  { id: 'an90', set: 'anciennete', n: 'Émeraude', pat: 'split', pal: { a: '#0f5132', b: '#f4f1ea', c: '#c9a227' }, src: 'Jalon J90' },
  { id: 'an120', set: 'anciennete', n: 'Corail', pat: 'chevron', pal: { a: '#fdf0e6', b: '#e76f51', c: '#264653' }, src: 'Jalon J120' },
  { id: 'an180', set: 'anciennete', n: 'Minuit', pat: 'cheat', pal: { a: '#14213d', b: '#e5e5e5', c: '#fca311' }, src: 'Jalon J180' },
  { id: 'an365', set: 'anciennete', n: 'Un an de vols', pat: 'swoosh', pal: { a: '#f7f3ec', b: '#7a1f1f', c: '#d4af37' }, src: 'Jalon J365' },
  { id: 'es1', set: 'escales', n: 'Rivage', pat: 'swoosh', pal: { a: '#fdfcf8', b: '#2a9d8f', c: '#e9c46a' }, src: 'Programme de la compagnie' },
  { id: 'es2', set: 'escales', n: 'Terre de Sienne', pat: 'band', pal: { a: '#f4ede1', b: '#a0522d', c: '#2b2d42' }, src: 'Programme de la compagnie' },
  { id: 'es3', set: 'escales', n: 'Olivier', pat: 'split', pal: { a: '#eef0e5', b: '#6b8e23', c: '#4a4e69' }, src: 'Programme de la compagnie' },
  { id: 'es4', set: 'escales', n: 'Grenadine', pat: 'chevron', pal: { a: '#f4f1ea', b: '#c1121f', c: '#003049' }, src: 'Programme de la compagnie' },
  { id: 'ho1', set: 'horizons', n: 'Brume', pat: 'swoosh', pal: { a: '#e9eef2', b: '#8da9c4', c: '#134074' }, src: 'Programme de la compagnie' },
  { id: 'ho2', set: 'horizons', n: 'Ambre', pat: 'cheat', pal: { a: '#1b1b1e', b: '#ffbf69', c: '#f4f1ea' }, src: 'Programme de la compagnie' },
  { id: 'ho3', set: 'horizons', n: 'Glycine', pat: 'band', pal: { a: '#f7f2fb', b: '#9d79bc', c: '#3c2a4d' }, src: 'Programme de la compagnie' },
  { id: 'ho4', set: 'horizons', n: 'Sapinière', pat: 'split', pal: { a: '#1e3d2f', b: '#e9f5db', c: '#c9a227' }, src: 'Programme de la compagnie' },
  { id: 'rg1', set: 'regates', n: 'Spinnaker', pat: 'chevron', pal: { a: '#ffffff', b: '#0077b6', c: '#ef476f' }, src: 'Programme de la compagnie' },
  { id: 'rg2', set: 'regates', n: 'Ardoise', pat: 'solid', pal: { a: '#4a5759', b: '#b0c4b1', c: '#f4f1ea' }, src: 'Programme de la compagnie' },
  { id: 'rg3', set: 'regates', n: 'Mandarine', pat: 'swoosh', pal: { a: '#f4f1ea', b: '#f77f00', c: '#003049' }, src: 'Programme de la compagnie' },
  { id: 'rg4', set: 'regates', n: 'Opaline', pat: 'checker', pal: { a: '#e0fbfc', b: '#98c1d9', c: '#3d5a80' }, src: 'Programme de la compagnie' }
);
for (const l of CFG.liv) LIV_BY[l.id] = l;
for (const st of ['campagnes', 'licences', 'anciennete', 'escales', 'horizons', 'regates']) if (CFG.livSets.indexOf(st) < 0) CFG.livSets.push(st);
Object.assign(CFG.livSetN, { campagnes: 'Campagnes', licences: 'Licences', anciennete: 'Ancienneté', escales: 'Escales', horizons: 'Horizons', regates: 'Régates' });

// ---------- jalons calendaires prolongés (J1 … J365, puis tous les 100 jours) ----------
CFG.jalons.push(
  { d: 21, n: 'J21 · Trois semaines', ing: 25, x2: 3600 }, { d: 45, n: 'J45 · Six semaines', ing: 45, liv: 'an45' }, { d: 60, n: 'J60 · Deux mois', ing: 60, liv: 'an60', x2: 7200 },
  { d: 75, n: 'J75 · Deux mois et demi', ing: 70, x2: 7200 }, { d: 90, n: 'J90 · Une saison', ing: 90, liv: 'an90' }, { d: 120, n: 'J120 · Quatre mois', ing: 110, liv: 'an120', x2: 10800 },
  { d: 150, n: 'J150 · Cinq mois', ing: 130, x2: 10800 }, { d: 180, n: 'J180 · Six mois', ing: 160, liv: 'an180', x2: 14400 }, { d: 240, n: 'J240 · Huit mois', ing: 200, x2: 14400 },
  { d: 300, n: 'J300 · Dix mois', ing: 240, x2: 14400 }, { d: 365, n: 'J365 · Un an', ing: 365, liv: 'an365', x2: 14400 }
);
CFG.jalons.sort((a, b) => a.d - b.d);
for (let d = 400; d <= 3650; d += 100) CFG.jalons.push({ d, n: 'J' + d + ' · ' + d + ' jours', ing: 100 + Math.round(d / 3), x2: 14400 });

// =====================================================================================================
// 1. PROGRAMME DE LA COMPAGNIE (une nouveauté par jour)
// =====================================================================================================
// k : ev | deco | sar | crew | liv | mech ; base : base ouverte exigée ; prio : passe devant dès qu'elle est possible
CFG.progSlow = 45; // jour à partir duquel le programme passe à une nouveauté tous les deux jours
CFG.prog = (() => {
  const P = [], add = (k, id, base, prio) => P.push({ k, id, base: base === undefined ? -1 : base, prio: !!prio });
  const T = ['sea', 'mount', 'city', 'north', 'south', 'peak'];
  for (let k = 0; k < 6; k++) add('mech', 'b' + k, k, true);
  const seq = [
    ['ev', 'greffon'], ['deco', 'terrasse'], ['ev', 'photo'], ['sar', 'sea:0'], ['ev', 'aide'], ['deco', 'guirlandes'], ['crew', 'zoe'], ['ev', 'anniv'],
    ['ev', 'greve'], ['crew', 'nadia', 1], ['liv', 'es1'], ['ev', 'pieces'], ['ev', 'poudreuse', 1], ['deco', 'potager'], ['sar', 'mount:0', 1], ['ev', 'kero'], ['ev', 'cannes', 0],
    ['ev', 'horspiste'], ['deco', 'chalet', 1], ['ev', 'classe'], ['sar', 'sea:1'], ['ev', 'collec'], ['deco', 'pergola'], ['ev', 'radio'], ['crew', 'louise', 1],
    ['ev', 'tournage'], ['liv', 'es2'], ['ev', 'mariage', 1], ['deco', 'oliviers', 0], ['ev', 'averse'], ['sar', 'mount:1', 1], ['ev', 'dunes', 2], ['deco', 'palmiers', 2],
    ['ev', 'chaleur'], ['crew', 'yasmine', 2], ['ev', 'limaille'], ['crew', 'antoine'], ['deco', 'chat'], ['ev', 'surres'], ['sar', 'city:0', 2], ['ev', 'sable', 2], ['liv', 'es3'],
    ['ev', 'assur'], ['deco', 'sapins', 1], ['ev', 'cortege', 0], ['sar', 'sea:2'], ['ev', 'gpu'], ['deco', 'lanternes', 2], ['crew', 'farah', 2], ['ev', 'videaste'],
    ['ev', 'audit'], ['deco', 'bougain', 0], ['ev', 'aurores', 3], ['sar', 'north:0', 3], ['ev', 'houle', 3], ['deco', 'phare', 3], ['ev', 'jeta1'], ['liv', 'es4'],
    ['ev', 'rachat'], ['deco', 'ruches'], ['sar', 'mount:2', 1], ['ev', 'expedition', 3], ['deco', 'cabanes', 3], ['crew', 'astrid', 3], ['ev', 'balisage'], ['sar', 'city:1', 2],
    ['ev', 'feu', 0], ['deco', 'fresque'], ['ev', 'aog'], ['sar', 'north:1', 3], ['deco', 'bassin', 2], ['ev', 'faon', 1], ['liv', 'ho1'], ['deco', 'rose'],
    ['sar', 'sea:3'], ['deco', 'bouees', 3], ['ev', 'baleines', 4], ['sar', 'south:0', 4], ['deco', 'asado', 4], ['crew', 'paz', 4], ['deco', 'fontaine'], ['sar', 'city:2', 2],
    ['liv', 'ho2'], ['deco', 'refuge', 4], ['sar', 'south:1', 4], ['deco', 'serre'], ['sar', 'north:2', 3], ['deco', 'corral', 4], ['sar', 'mount:3', 1], ['liv', 'ho3'],
    ['deco', 'kiosque'], ['sar', 'south:2', 4], ['sar', 'sea:4'], ['deco', 'musee'], ['liv', 'ho4'], ['sar', 'city:3', 2], ['sar', 'north:3', 3], ['liv', 'rg1'],
    ['deco', 'drapeaux', 5], ['sar', 'peak:0', 5], ['crew', 'nima', 5], ['deco', 'stupa', 5], ['sar', 'peak:1', 5], ['deco', 'moulins', 5], ['sar', 'mount:4', 1], ['liv', 'rg2'],
    ['sar', 'peak:2', 5], ['sar', 'south:3', 4], ['sar', 'city:4', 2], ['liv', 'rg3'], ['sar', 'peak:3', 5], ['sar', 'north:4', 3], ['sar', 'south:4', 4], ['liv', 'rg4'], ['sar', 'peak:4', 5]
  ];
  for (const [k, id, base] of seq) add(k, id, base);
  return P;
})();
function newProg() { return { day: 0, got: {}, n: 0, last: [], lastDay: 0, bonusN: 0 }; }
const progKey = it => it.k + ':' + it.id;
const progHas = (S, key) => !!(S && S.prog && S.prog.got && S.prog.got[key]);
// le contenu est-il débloqué ?
function evUnl(S, id) {
  const d = EVD_BY[id]; if (!d) return false; const u = d.unl || 'start';
  if (u === 'start') return true; if (u === 'prog') return progHas(S, 'ev:' + id);
  if (u.indexOf('lic:') === 0) return licL(S, u.slice(4)) > 0;
  if (u.indexOf('camp:') === 0) { const c = campNow(Date.now()); return !!(c && c.id === u.slice(5)); }
  return true;
}
function decoUnl(S, id) {
  const d = DECO_BY[id]; if (!d) return false; const u = d.unl || 'start';
  if (u === 'start') return true; if (u === 'prog') return progHas(S, 'deco:' + id);
  if (u.indexOf('lic:') === 0) return licL(S, u.slice(4)) >= 2;
  if (u.indexOf('camp:') === 0) return !!(S.campDeco && S.campDeco[id]);
  return true;
}
const mechOn = (S, k) => k === undefined || k === null || !S || !S.prog || progHas(S, 'mech:b' + k) || !!S.prog.all;
// missions de secours disponibles pour un thème
function sarKindsFor(S, theme) {
  const out = (CFG.sarKinds[theme] || ['Évacuation sanitaire']).slice(), x = CFG.sarKinds2[theme] || [];
  for (let i = 0; i < x.length; i++) if (progHas(S, 'sar:' + theme + ':' + i)) out.push(x[i]);
  return out;
}
function progItemName(it) {
  const T = ['sea', 'mount', 'city', 'north', 'south', 'peak'];
  if (it.k === 'ev') { const d = EVD_BY[it.id]; return d ? tt(d.title, it.base >= 0 ? it.base : d.bases ? d.bases[0] : 0) : it.id; }
  if (it.k === 'deco') return DECO_BY[it.id] ? DECO_BY[it.id].n : it.id;
  if (it.k === 'crew') { const d = CREW_BY[it.id]; return d ? d.n + ', ' + crewJobN(d).toLowerCase() : it.id; }
  if (it.k === 'liv') return LIV_BY[it.id] ? LIV_BY[it.id].n : it.id;
  if (it.k === 'mech') { const k = +it.id.slice(1); return CFG.baseMod[k].n + ' (' + BASES[k].n + ')'; }
  if (it.k === 'sar') { const [th, i] = it.id.split(':'); return (CFG.sarKinds2[th] || [])[+i] || it.id; }
  return it.id;
}
const PROG_KN = { ev: 'Nouvel événement', deco: 'Nouvelle décoration', sar: 'Nouvelle mission de secours', crew: 'Nouvelle recrue', liv: 'Nouvelle livrée', mech: 'Nouvelle mécanique de base', bonus: 'Courrier de la compagnie' };
function progTxt(it) {
  const n = progItemName(it);
  if (it.k === 'ev') return 'Le journal de bord s\'enrichit : « ' + n + ' » peut désormais arriver' + (EVD_BY[it.id] && EVD_BY[it.id].bases ? ' (' + EVD_BY[it.id].bases.map(k => BASES[k].n).join(', ') + ')' : '') + '.';
  if (it.k === 'deco') return '« ' + n + ' » rejoint le catalogue de décoration' + (DECO_BY[it.id] && DECO_BY[it.id].bk !== null ? ' (' + BASES[DECO_BY[it.id].bk].n + ')' : '') + '.';
  if (it.k === 'sar') return 'Nouvelle alerte possible : « ' + n + ' ».';
  if (it.k === 'crew') return n + ' rejoint l\'équipage !';
  if (it.k === 'liv') return 'Livrée « ' + n + ' » offerte.';
  if (it.k === 'mech') { const k = +it.id.slice(1); return BASES[k].n + ' : ' + CFG.baseMod[k].d; }
  return n;
}
// prochaine nouveauté possible (sans la donner)
function progPick(S) {
  const got = (S.prog && S.prog.got) || {}, ok = it => !got[progKey(it)] && (it.base < 0 || (S.bases[it.base] && S.bases[it.base].open));
  for (const it of CFG.prog) if (it.prio && ok(it)) return it;
  for (const it of CFG.prog) if (!it.prio && ok(it)) return it;
  return null;
}
function progGive(S, it, now, quiet) {
  const z = S.prog, key = progKey(it); z.got[key] = jalonDay(S) + 1; z.n++;
  let extra = null;
  if (it.k === 'crew') crewAdd(S, it.id, true);
  if (it.k === 'liv') livAdd(S, it.id, 'prog', true);
  if (it.k === 'mech') bxV++;
  if (!quiet) { z.last.push(key); fx({ type: 'unl', key, kind: it.k, kn: PROG_KN[it.k], id: it.id, n: progItemName(it), txt: progTxt(it), bk: it.base, lvl: 2 }); }
  return extra;
}
// appelé à chaque tick : une nouveauté par nouveau jour calendaire (jusqu'à 2 au retour d'une absence ; rien n'est perdu)
const MAILS = ['Une passagère vous remercie pour le vol de sa vie', 'Une école vous envoie les dessins de la classe', 'Un ancien pilote raconte ses années de vol', 'Une cliente fidèle recommande la compagnie à ses amies', 'Le refuge d\'altitude vous écrit pour l\'hiver', 'Un couple remercie l\'équipe pour son vol de mariage', 'La mairie salue le travail de vos équipes de secours', 'Un photographe vous envoie ses plus beaux clichés'];
function progMail(S, d) { const z = S.prog; z.bonusN = (z.bonusN || 0) + 1; const ing = award(S, 3 + Math.min(20, Math.floor(d / 30)), 'prog'), m = MAILS[(z.bonusN - 1) % MAILS.length];
  fx({ type: 'unl', key: 'bonus:' + d, kind: 'bonus', kn: PROG_KN.bonus, id: 'bonus', n: 'Courrier de la compagnie', txt: m + ' : +' + ing + ' lingots.', bk: -1, ing, lvl: 1 }); }
const progDayOn = d => d < (CFG.progSlow || 1e9) || (d - CFG.progSlow) % 2 === 0;
function progTick(S, now) {
  if (!S.prog || typeof S.prog !== 'object') S.prog = newProg(); const z = S.prog, d = jalonDay(S);
  if (!(z.day >= 0)) z.day = d; if (d <= z.day) return;
  if ((S.rank || 1) < 3 && (S.playT || 0) < 600) return; // tout premiers pas : on attend
  let n = 0; for (let dd = z.day + 1; dd <= d && n < 2; dd++) if (progDayOn(dd)) n++; // après J45 : une nouveauté tous les deux jours (le programme dure jusqu'à ~J190), un courrier les autres jours
  z.day = d; z.last = []; z.lastDay = d;
  if (!n) { progMail(S, d); crewCheck(S); return; }
  for (let k = 0; k < n; k++) {
    const it = progPick(S);
    if (it) progGive(S, it, now);
    else { // programme épuisé : courrier de la compagnie (lingots), les campagnes, licences et jalons prennent le relais
      progMail(S, d); break;
    }
  }
  crewCheck(S);
}
// état pour l'interface (page « Nouveautés » / brief) :
// {day, n (nouveautés reçues), tot (taille du programme), today:[{key, kind, kn, n, txt}], list:[…, d (jour)], next:{kind, kn, n, txt, base} | null, nextIn (jours, 1 = demain)}
function progState(S) {
  S = S || curS; const z = (S && S.prog) || newProg(), list = [];
  for (const it of CFG.prog) { const key = progKey(it), g = z.got[key]; if (g) list.push({ key, kind: it.k, kn: PROG_KN[it.k], id: it.id, n: progItemName(it), txt: progTxt(it), bk: it.base, d: g - 1 }); }
  list.sort((a, b) => b.d - a.d);
  const nx = progPick(S), today = list.filter(x => z.last.indexOf(x.key) >= 0);
  const d0 = jalonDay(S); let ni = 1; while (ni < 3 && !progDayOn(d0 + ni)) ni++;
  return { day: d0, n: list.length, tot: CFG.prog.length, today, list, next: nx ? { kind: nx.k, kn: PROG_KN[nx.k], n: progItemName(nx), base: nx.base, txt: PROG_KN[nx.k] + (nx.base >= 0 ? ' · ' + BASES[nx.base].n : '') } : null, nextIn: ni };
}

// =====================================================================================================
// 2. PLANS D'EXTENSION (carte au choix à chaque agrandissement ≥ 5)
// =====================================================================================================
CFG.extFrom = 5;
CFG.ext = [
  { id: 'vit', n: 'Pistes élargies', d: 'Hélicos de la base 4 % plus rapides', max: 8, icon: 'piste' },
  { id: 'bus', n: 'Minibus articulé', d: 'Minibus de la base +25 %', max: 6, icon: 'minibus' },
  { id: 'cpt', n: 'Comptoirs supplémentaires', d: 'Accueil de la base +25 %', max: 6, icon: 'accueil' },
  { id: 'pub', n: 'Campagne d\'affichage', d: 'Toute la base +5 %', max: 20, icon: 'affiche' },
  { id: 'vip', n: 'Salon VIP', d: 'VIP 15 % plus fréquents sur cette base', max: 6, icon: 'vip' },
  { id: 'sec', n: 'Hangar de secours', d: 'Sauvetages +30 % sur cette base', max: 6, icon: 'secours' },
  { id: 'atl', n: 'Atelier agrandi', d: 'Visites d\'entretien 8 % plus courtes', max: 5, icon: 'atelier' },
  { id: 'brf', n: 'Salle de briefing', d: 'Boosts de chef +20 s sur cette base', max: 5, icon: 'briefing' },
  { id: 'com', n: 'Bureau commercial', d: 'Un peu plus d\'événements heureux sur cette base', max: 5, icon: 'bureau' },
  { id: 'nui', n: 'Balisage nocturne', d: 'De nuit, toute la base +20 %', max: 5, icon: 'nuit' }
];
const EXT_BY = {}; for (const e of CFG.ext) EXT_BY[e.id] = e;
const extLv = (b, id) => (b && b.ext && b.ext[id]) || 0;
function extDraw(b) {
  const ok = CFG.ext.filter(e => extLv(b, e.id) < e.max).map(e => e.id), out = [];
  while (out.length < 3 && ok.length) out.push(ok.splice(Math.floor(Math.random() * ok.length), 1)[0]);
  return out;
}
// appelé par prestige() : une carte à choisir à partir de l'agrandissement extFrom
function extGrant(S, b) {
  if (!(b.pres >= CFG.extFrom) || !CFG.ext.some(e => extLv(b, e.id) + (b.extQ || 0) < e.max)) return; // toutes les cartes au maximum : plus de tirage b.extQ = (b.extQ || 0) + 1; if (!Array.isArray(b.extPick) || !b.extPick.length) b.extPick = extDraw(b);
  fx({ type: 'extPick', bk: b.k, n: b.extQ, lvl: 1 });
}
function extApply(S, b, x) {
  if (!b.ext) return; const L = id => extLv(b, id);
  if (L('vit')) x.spd *= 1 + 0.04 * L('vit'); if (L('bus')) x.s *= 1 + 0.25 * L('bus'); if (L('cpt')) x.t *= 1 + 0.25 * L('cpt');
  if (L('pub')) x.all *= 1 + 0.05 * L('pub'); if (L('vip')) x.vip *= 1 + 0.15 * L('vip'); if (L('sec')) x.sar *= 1 + 0.3 * L('sec');
}
// {bk, pending (cartes à choisir), pick:[{id, n, d, lv, max}], have:[{id, n, d, lv, max}], from (5)}
function extState(S, bk) {
  S = S || curS; if (bk === undefined || bk === null) bk = S.cur; const b = S.bases[bk]; if (!b) return null;
  const card = id => { const e = EXT_BY[id]; return { id, n: e.n, d: e.d, lv: extLv(b, id), max: e.max === Infinity ? 0 : e.max, icon: e.icon }; };
  return { bk, pending: b.extQ || 0, pick: (b.extQ ? b.extPick || [] : []).filter(id => EXT_BY[id]).map(card), have: CFG.ext.filter(e => extLv(b, e.id) > 0).map(e => card(e.id)), from: CFG.extFrom };
}
function extChoose(S, bk, id) {
  if (bk === undefined || bk === null) bk = S.cur; const b = S.bases[bk]; if (!b || !(b.extQ > 0) || !Array.isArray(b.extPick) || b.extPick.indexOf(id) < 0 || !EXT_BY[id]) return false;
  if (!b.ext || typeof b.ext !== 'object') b.ext = {}; b.ext[id] = extLv(b, id) + 1; b.extQ--; b.extPick = b.extQ > 0 ? extDraw(b) : [];
  bxV++; cnt(S, 'ext', 1); addXp(S, 40);
  fx({ type: 'ext', bk, id, n: EXT_BY[id].n, lv: b.ext[id], left: b.extQ, lvl: 2 }); return true;
}

// =====================================================================================================
// 3. LICENCES (arbre de capacités permanentes, points gagnés à chaque Concession)
// =====================================================================================================
// lv 1..3 ; coût d'un niveau = niveau visé (1, 2, 3 points) ; req : licences requises (niveau 1)
CFG.lic = [
  { id: 'nuit', n: 'Certification vol de nuit', req: [], lv: ['Vols de nuit +15 % dans toutes les bases', 'Vols de nuit +30 %', 'Vols de nuit +45 % · livrée « Nuit polaire »'], ev: 'nuitetoile', liv: 'lcN' },
  { id: 'hems', n: 'Secours médical', req: [], lv: ['Sauvetages +25 % · transferts inter-hôpitaux · Clémence rejoint l\'équipe', 'Sauvetages +50 %, alertes plus fréquentes', 'Sauvetages +75 % · livrée « Secours médical »'], ev: 'smur', crew: 'clemence', liv: 'lcS' },
  { id: 'charge', n: 'Travail aérien', req: [], lv: ['Levages sous élingue · toute la compagnie +5 %', 'Compagnie +10 %', 'Compagnie +15 %'], ev: 'levage' },
  { id: 'vip', n: 'Aviation d\'affaires', req: [], lv: ['VIP +20 % plus généreux · week-ends jet-set', 'VIP +40 %', 'VIP +60 %'], ev: 'jetset' },
  { id: 'ifr', n: 'IFR offshore', req: ['nuit'], lv: ['Mer du Nord : plus de pénalité par mer forte · tempêtes · Solveig rejoint l\'équipe', 'Plateformes +15 %', 'Plateformes +30 %'], ev: 'tempete', crew: 'solveig' },
  { id: 'mont', n: 'Montagne et treuil long', req: ['hems'], lv: ['Alpes : plus de pénalité par risque fort · ravitaillements de refuge', 'Patagonie : vent jamais défavorable', 'Lignes de montagne +20 % · livrée « Haute montagne »'], ev: 'refuge', liv: 'lcM' },
  { id: 'feu', n: 'Lutte anti-incendie', req: ['charge'], lv: ['Feux de forêt mieux payés, appareils moins immobilisés · écopages · Océane rejoint l\'équipe', 'Primes d\'incendie ×2 · décoration « Seau bombardier »', 'Primes d\'incendie ×3 · livrée « Pélican »'], ev: 'pelican', crew: 'oceane', deco: 'bambi', liv: 'lcF' },
  { id: 'ecole', n: 'École de pilotage', req: ['vip'], lv: ['XP de l\'équipage +25 % · remises de brevets', 'XP +50 % · décoration « Simulateur de vol »', 'XP +75 %'], ev: 'brevet', deco: 'simu' },
  { id: 'p145', n: 'Atelier agréé', req: ['charge'], lv: ['Visites 10 % plus courtes · Jules rejoint l\'équipe', 'Visites 20 % plus courtes', 'Visites 30 % plus courtes'], crew: 'jules' },
  { id: 'image', n: 'Prise de vue aérienne', req: ['vip'], lv: ['Documentaires animaliers · vols photo et tournages ×2', 'Vols photo et tournages ×3', 'Vols photo et tournages ×4'], ev: 'docu' },
  { id: 'antarc', n: 'Logistique polaire', req: ['ifr', 'mont'], lv: ['Relèves de la base antarctique · dépôts de Patagonie +10 %', 'Dépôts +20 %', 'Dépôts +30 %'], ev: 'antarct' },
  { id: 'tour', n: 'Tourisme panoramique', req: ['image', 'feu'], lv: ['Croisières panoramiques · toutes les bases +5 %', 'Bases +10 %', 'Bases +15 %'], ev: 'panorama' }
];
CFG.licExcel = 0.03; // une fois l'arbre complet : « Excellence opérationnelle », +3 % de revenus par point (infini)
const LIC_BY = {}; for (const l of CFG.lic) LIC_BY[l.id] = l;
const licL = (S, id) => (S && S.lic && S.lic[id]) || 0;
const licCost = (S, id) => licL(S, id) + 1;
const licTreeDone = S => CFG.lic.every(l => licL(S, l.id) >= 3);
// points de licence gagnés à une Concession : 2 à la première, puis 1 (+1 toutes les 5 Concessions)
const concLicPts = S => ((S.concN || 0) === 0 ? 2 : 1 + ((S.concN || 0) % 5 === 4 ? 1 : 0));
function licCan(S, id) {
  const l = LIC_BY[id]; if (!l) return false; if (licL(S, id) >= 3) return false;
  if (l.req.some(r => licL(S, r) < 1)) return false; return (S.licPts || 0) >= licCost(S, id);
}
function licBuy(S, id) {
  if (id === 'excel') { if (!licTreeDone(S) || !((S.licPts || 0) >= 1)) return false; S.licPts--; S.licEx = (S.licEx || 0) + 1; bxV++; fx({ type: 'lic', id, n: 'Excellence opérationnelle', lv: S.licEx, lvl: 2 }); return true; }
  if (!licCan(S, id)) return false; const l = LIC_BY[id];
  S.licPts -= licCost(S, id); if (!S.lic || typeof S.lic !== 'object') S.lic = {}; S.lic[id] = licL(S, id) + 1; const lv = S.lic[id]; bxV++; cnt(S, 'lic', 1); addXp(S, 200 * lv);
  const got = { ev: lv === 1 && l.ev ? l.ev : null, crew: null, deco: lv === 2 && l.deco ? l.deco : null, liv: null };
  if (lv === 1 && l.crew && crewAdd(S, l.crew)) got.crew = l.crew;
  if (lv === 3 && l.liv && livAdd(S, l.liv, 'lic')) got.liv = l.liv;
  fx({ type: 'lic', id, n: l.n, lv, txt: l.lv[lv - 1], got, lvl: lv === 3 ? 3 : 2 });
  return true;
}
// [{id, n, lv, max (3), req:[ids], reqOk, can, cost, txt (niveau suivant), lvTxt:[3 textes], ev, crew, deco, liv}] + excel
function licState(S) {
  S = S || curS;
  const list = CFG.lic.map(l => { const lv = licL(S, l.id), reqOk = l.req.every(r => licL(S, r) >= 1); return { id: l.id, n: l.n, lv, max: 3, req: l.req.slice(), reqN: l.req.map(r => LIC_BY[r].n), reqOk, can: licCan(S, l.id), cost: lv < 3 ? lv + 1 : 0, txt: lv < 3 ? l.lv[lv] : 'Licence complète', lvTxt: l.lv.slice(), ev: l.ev || null, crew: l.crew || null, deco: l.deco || null, liv: l.liv || null }; });
  return { pts: S.licPts || 0, list, done: licTreeDone(S), excel: { lv: S.licEx || 0, can: licTreeDone(S) && (S.licPts || 0) >= 1, txt: '+' + Math.round(CFG.licExcel * 100) + ' % de revenus par point' }, next: concLicPts(S) };
}
function licApply(S, b, x) {
  if (!S.lic && !S.licEx) return; const L = id => licL(S, id);
  const m = (1 + 0.05 * L('charge')) * (1 + 0.05 * L('tour')) * (1 + CFG.licExcel * (S.licEx || 0)); if (m !== 1) x.all *= m;
  if (L('hems')) x.sar *= 1 + 0.25 * L('hems');
  if (b.k === 3 && L('ifr') >= 2) for (const i of CFG.plat) x.r[i] *= 1 + 0.15 * (L('ifr') - 1);
  if ((b.k === 1 || b.k === 4 || b.k === 5) && L('mont') >= 3) x.all *= 1.2;
  if (b.k === 4 && L('antarc')) for (let i = CFG.dep.from; i < 10; i++) if (b.dep && b.dep[i]) x.r[i] *= 1 + 0.1 * L('antarc');
}

// =====================================================================================================
// 4. CAMPAGNES SAISONNIÈRES (date réelle, une par période, reviennent chaque année)
// =====================================================================================================
// from/to : [mois 1..12, jour] inclus ; toute l'année est couverte
CFG.camp = [
  { id: 'hiver', n: 'Hiver alpin', bk: 1, from: [12, 1], to: [1, 31], ev: 'avalsec', liv: 'cpH', deco: 'marche', crew: 'anouk', d: 'Neige fraîche, stations pleines et secours en avalanche : la saison des Alpes.' },
  { id: 'austral', n: 'Été austral', bk: 4, from: [2, 1], to: [3, 31], ev: 'manchots', liv: 'cpA', deco: 'lupins', crew: 'catalina', d: 'Les manchots arrivent, les glaciers brillent : la haute saison de Patagonie.' },
  { id: 'expe', n: 'Expéditions himalayennes', bk: 5, from: [4, 1], to: [5, 31], ev: 'sherpa', liv: 'cpE', deco: 'cairns', crew: 'lakpa', d: 'Fenêtre météo du printemps : toutes les expéditions montent vers les sommets.' },
  { id: 'feux', n: 'Saison des feux', bk: 0, from: [6, 1], to: [8, 31], ev: 'guetfeu', liv: 'cpF', deco: 'lavande', crew: 'manon', d: 'Été provençal : guets aériens et bombardiers d\'eau au-dessus de l\'Estérel.' },
  { id: 'tempetes', n: 'Tempêtes d\'automne', bk: 3, from: [9, 1], to: [10, 31], ev: 'grosmer', liv: 'cpT', deco: 'cloche', crew: 'mads', d: 'Les premières tempêtes frappent la mer du Nord : évacuations par gros temps.' },
  { id: 'golfe', n: 'Salon du Golfe', bk: 2, from: [11, 1], to: [11, 30], ev: 'airshow', liv: 'cpS', deco: 'tapisd', crew: 'leila', d: 'Le grand salon aéronautique : patrouilles, exposants et clients prestigieux.' }
];
const CAMP_BY = {}; for (const c of CFG.camp) CAMP_BY[c.id] = c;
const mdOf = now => { const d = new Date(now || Date.now()); return [d.getMonth() + 1, d.getDate(), d.getFullYear()]; };
const mdIn = (m, d, a, b) => { const x = m * 100 + d, lo = a[0] * 100 + a[1], hi = b[0] * 100 + b[1]; return lo <= hi ? x >= lo && x <= hi : x >= lo || x <= hi; };
function campNow(now) { const [m, d] = mdOf(now); return CFG.camp.find(c => mdIn(m, d, c.from, c.to)) || null; }
// clé de saison (une campagne par an) : année de début de la période
function campSeason(c, now) { const [m, d, y] = mdOf(now); return c.from[0] * 100 + c.from[1] > c.to[0] * 100 + c.to[1] && m * 100 + d <= c.to[0] * 100 + c.to[1] ? y - 1 : y; }
function campEnd(c, now) { // horodatage (ms) de fin de la période en cours
  const [m, d, y] = mdOf(now), wrap = c.from[0] * 100 + c.from[1] > c.to[0] * 100 + c.to[1], y2 = wrap && m * 100 + d >= c.from[0] * 100 + c.from[1] ? y + 1 : y;
  return new Date(y2, c.to[0] - 1, c.to[1], 23, 59, 59).getTime();
}
function campNext(now) { // prochaine campagne (après celle en cours)
  const t = now || Date.now(); const cur = campNow(t); for (let k = 1; k <= 370; k++) { const c = campNow(t + k * 864e5); if (c && c !== cur) return { c, days: k }; } return null;
}
// étapes : jours de jeu pendant la saison (jamais consécutifs exigés), événements, sauvetages, événement de saison, jours de jeu
const CAMP_ST = [
  { t: 'days', txt: g => 'Passe à la compagnie ' + g + ' jours pendant la saison' },
  { t: 'ev', txt: g => 'Gère ' + g + ' événements' },
  { t: 'sar', txt: g => 'Réussis ' + g + ' sauvetages' },
  { t: 'spec', txt: (g, c, here) => here ? 'Vis ' + g + ' fois « ' + tt(EVD_BY[c.ev].title, c.bk) + ' »' : 'Honore ' + g + ' contrats' },
  { t: 'days2', txt: g => 'Passe à la compagnie ' + g + ' jours pendant la saison (au total)' }
];
const campVal = (S, z, t) => { const c = S.cnt || {}; switch (t) { case 'days': case 'days2': return z.days || 0; case 'ev': return c.evOk || 0; case 'sar': return (S.sar && S.sar.n) || 0; case 'spec': return z.here ? c['cp_' + z.id] || 0 : c.ct || 0; } return 0; };
// objectifs d'une campagne (calibrés sur le rythme de la joueuse : environ 3 h de jeu pour les vols)
function campGoals(S, c) { const b = S.bases[c.bk], here = !!(b && b.open), len = Math.round((campEnd(c, Date.now()) - Date.now()) / 864e5); return { here, g: [2, 15, 8, here ? 4 : 8, Math.max(6, Math.min(12, Math.round(len * 0.35)))] }; }
function campStart(S, c, now) {
  const cg = campGoals(S, c), here = cg.here;
  const z = { id: c.id, bk: c.bk, y: campSeason(c, now), here, st: 0, done: 0, t0: now, g: cg.g, b0: [], days: 1, dk: dayStr() };
  z.b0 = CAMP_ST.map(s => s.t === 'days' || s.t === 'days2' ? 0 : campVal(S, z, s.t)); S.camp = z; fx({ type: 'camp', ph: 'start', id: c.id, n: c.n, bk: c.bk, lvl: 2 }); return z;
}
const CAMP_RW = ['ing5', 'deco', 'ing10', 'crew', 'liv'];
function campReward(S, c, k, now) {
  const r = { ing: 0, deco: null, crew: null, liv: null, x2: 0 }, again = (S.campN && S.campN[c.id]) > 0;
  const w = CAMP_RW[k];
  if (w === 'ing5') r.ing = award(S, 5, 'camp');
  else if (w === 'ing10') { r.ing = award(S, 10, 'camp'); r.x2 = 3600; grantX2(S, 3600, 'camp', now); }
  else if (w === 'deco') { if (!S.campDeco) S.campDeco = {}; if (!S.campDeco[c.deco]) { S.campDeco[c.deco] = 1; r.deco = c.deco; } else r.ing = award(S, 8, 'camp'); }
  else if (w === 'crew') { if (crewAdd(S, c.crew)) r.crew = c.crew; else r.ing = award(S, 10, 'camp'); }
  else if (w === 'liv') { if (livAdd(S, c.liv, 'camp')) r.liv = c.liv; r.ing += award(S, again ? 30 : 20, 'camp'); }
  return r;
}
function campTick(S, now) {
  now = now || Date.now(); const c = campNow(now); if (!c) return; if ((S.rank || 1) < 5) return;
  let z = S.camp; if (!z || typeof z !== 'object' || z.id !== c.id || z.y !== campSeason(c, now)) z = campStart(S, c, now);
  if (z.dk !== dayStr()) { z.dk = dayStr(); z.days = (z.days || 0) + 1; }
  if (z.done) return;
  if (!z.here && S.bases[c.bk] && S.bases[c.bk].open && z.st <= 3) { z.here = true; z.g[3] = 4; z.b0[3] = campVal(S, z, 'spec'); } // base ouverte entre-temps
  while (z.st < 5 && campVal(S, z, CAMP_ST[z.st].t) - (z.b0[z.st] || 0) >= z.g[z.st]) {
    const k = z.st; z.st++; for (let j = z.st; j < 5; j++) if (CAMP_ST[j].t !== 'days2') z.b0[j] = campVal(S, z, CAMP_ST[j].t); // chaque étape compte à partir de la précédente (le total de jours, depuis le début)
    const rw = campReward(S, c, k, now); fx({ type: 'camp', ph: z.st >= 5 ? 'done' : 'step', id: c.id, n: c.n, step: z.st, rw, lvl: z.st >= 5 ? 4 : k === 3 ? 3 : 2 });
    if (z.st >= 5) { z.done = 1; if (!S.campN) S.campN = {}; S.campN[c.id] = (S.campN[c.id] || 0) + 1; }
  }
}
// {cur:{id, n, d, bk, base, here, left (jours), steps:[{txt, cur, goal, f, done, rw}], st, done, ev, evN, liv, deco, crew, again} | null, next:{id, n, bk, base, in (jours)} | null, list:[6 × {id, n, bk, from, to, done (nombre de fois)}]}
function campState(S, now) {
  S = S || curS; now = now || Date.now(); const c = campNow(now), z = S && S.camp, out = { cur: null, next: null, list: [] };
  const rwTxt = ['+5 lingots', 'Décoration « ' + '%d' + ' »', '+10 lingots et ×2 pendant 1 h', 'Nouvelle recrue', 'Livrée exclusive et +20 lingots'];
  if (c) {
    const live = z && z.id === c.id && z.y === campSeason(c, now) ? z : null, cg = live ? null : campGoals(S, c), here = live ? live.here : cg.here;
    const steps = CAMP_ST.map((s, k) => { const goal = live ? live.g[k] : cg.g[k], cur = live ? (k < live.st ? goal : k === live.st ? Math.max(0, Math.min(goal, campVal(S, live, s.t) - (live.b0[k] || 0))) : 0) : 0;
      return { txt: s.txt(goal || 1, c, here), cur, goal, f: goal ? cur / goal : 0, done: !!(live && k < live.st), rw: rwTxt[k].replace('%d', DECO_BY[c.deco].n).replace('Nouvelle recrue', CREW_BY[c.crew].n + ' rejoint l\'équipe') }; });
    out.cur = { id: c.id, n: c.n, d: c.d, bk: c.bk, base: BASES[c.bk].n, here, left: Math.max(0, Math.ceil((campEnd(c, now) - now) / 864e5)), steps, st: live ? live.st : 0, done: !!(live && live.done), ev: c.ev, evN: tt(EVD_BY[c.ev].title, c.bk), liv: c.liv, livN: LIV_BY[c.liv].n, deco: c.deco, crew: c.crew, again: !!(S.campN && S.campN[c.id]), on: (S.rank || 1) >= 5 };
  }
  const nx = campNext(now); if (nx) out.next = { id: nx.c.id, n: nx.c.n, bk: nx.c.bk, base: BASES[nx.c.bk].n, in: nx.days };
  out.list = CFG.camp.map(x => ({ id: x.id, n: x.n, bk: x.bk, base: BASES[x.bk].n, from: x.from.slice(), to: x.to.slice(), done: (S && S.campN && S.campN[x.id]) || 0, liv: x.liv, livN: LIV_BY[x.liv].n }));
  return out;
}

// =====================================================================================================
// 5. CALENDRIER DE CONTENU (pour l'interface et le simulateur) : ce qui arrive quand
// =====================================================================================================
// {day, bases:[{k, n, open, dayNeed, dayLeft, presNeed}], conc:{dayNeed, dayLeft, presNeed}, prog:{n, tot, next}, camp:{cur, next}, lic:{pts}, jalon:{next}}
function calState(S) {
  S = S || curS; const d = gateDay(S), nj = CFG.jalons.find(j => !(S.jal && S.jal[j.d]));
  return { day: d, bases: BASES.map((B, k) => ({ k, n: B.n, open: !!S.bases[k].open, seen: !!(S.baseSeen && S.baseSeen[k]), dayNeed: baseDayNeed(k), dayLeft: baseDayOk(S, k) ? 0 : Math.max(1, baseDayNeed(k) - d), presNeed: basePresNeed(k) })),
    conc: { dayNeed: CFG.concDay || 0, dayLeft: concDayOk(S) ? 0 : Math.max(1, (CFG.concDay || 0) - d), presNeed: concPresN(S) }, jday: jalonDay(S), prog: { n: (S.prog && S.prog.n) || 0, tot: CFG.prog.length, next: (progState(S).next || null) },
    camp: (() => { const c = campState(S); return { cur: c.cur ? { id: c.cur.id, n: c.cur.n, st: c.cur.st, left: c.cur.left } : null, next: c.next }; })(), lic: { pts: S.licPts || 0 }, jalon: nj ? { d: nj.d, n: nj.n, left: Math.max(0, nj.d - d) } : null };
}

const API = { CFG, BASES, newState, newBase, tick, tickBase, route, shuttle, terminal, rates, lvlCost, maxAfford, mgrCost, routeOpenCost, presCost,
  levelUp, hire, openRoute, tapStage, boost, prestige, openBase, offline, applyOffline, layout, maxRoutes, openRoutes, fullyManaged, gMul, tiers, nextTier,
  migrate, permMul, award, addXp, rankNeed, rankIng, onVip, dailyIng, claimAch, refIncome, ctProg, ctText, ctGen, fillContracts, claimContract, rerollContract,
  shopCost, buyUp, buyInstant, cashPack, drainFx, upL, spdMul, boostLen, offCap, chefMul, vipRate, vipGen,
  ctRefillIn, refillContracts, vipPay, vipDelay, instantPrice, dailyReset, watchAd, adLeft, adFull, chestLeft, openChest,
  COST_CAP: Number.MAX_VALUE, canConcede, concedeGain, concede, starBonus, achTracks, achTrackState, syncLife, lvlCostLog,
  dailyCash, nextBaseInfo,
  livById, livOwn, livBuy, livGrant, livEquip, livFor, livSets, livList, livSetProg, livSeen, livUnseen, livMul, livRankGrant,
  sarTick, sarGo, sarHoist, sarPay, sarState, sarNext, newLiv, newSar,
  // cycle 5
  newMx, mxKind, mxDue, mxBonus, mxBusy, mxStart, mxTick, mxAccrue, mxOffline, mxState, mxDueList, mechCost, hireMech,
  wxSpawn, wxTick, wxState, wxLineMul, nightK, nightMul, nightFrac, nightCost, buyNight, nightInfo, localHour,
  ferMax, ferOffer, ferCan, ferStart, ferTick, ferClaim, ferState, ferReady,
  // v6
  fmt, fmtL, eur, eurL, fmtX, sufN, lgAdd, softL, addCash, grantX2,
  presMul, presMulNext, presCostL, bigTiers, canOpenBase, basePresNeed, concedeMul, concState, concedeGainL, ctSlotsN, shopMul,
  bx, evMul, evAct, evState, evSpawn, evTick, evNext, evFinish, journalList, journalN, EVD,
  baseId, avalancheRisk, seaState, dubaiTemp, patWind, buyDepot, depotCost, buyCeil, ceilCost, ceilM,
  crewList, crewAdd, crewAssign, crewHas, crewCheck, crewNeed, crewGainXp,
  decoList, decoBuy, decoCost, decoHas,
  briefState, briefClaim, briefTick, albumState, albumN, albumMul, albumStarsL, recordsList, jalonList, jalonDay,
  nextGoals, stage, stageInfo,
  // v6 phase 2
  baseDayNeed, baseDayOk, concDayOk, progState, progTick, evUnl, decoUnl, mechOn, sarKindsFor, extState, extChoose, extLv, licState, licBuy, licCan, licL, concLicPts, campState, campNow, campTick, calState };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HTG = API;
})(typeof window !== 'undefined' ? window : globalThis);
