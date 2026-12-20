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
  rTime: 3.5,            // durée ÉCONOMIQUE d'un aller-retour (s)
  noBus: true,          // v7.2 : plus de minibus
  noTerm: true,         // v7.4 : plus d'accueil passagers — chaque rotation encaisse directement dans la caisse de la base
  visSpeed: 3.0,         // v7.6 : 1,9 → 3,0 (vols plus lents à l'écran). v7.1 : lenteur visuelle — à l'écran, tout dure ×visSpeed (vols, minibus, comptoirs) mais chaque cycle rapporte ×visSpeed : revenu par seconde inchangé
  mile: [10], // paliers : production ×2 à chacun (10, puis tous les 25 niveaux à l'infini ; tableau complété plus bas)
  mileStep: 25, bigEvery: 250, bigMul: 5, // v6 : « Grand palier » ×5 tous les 250 niveaux
  heliAt: [1, 10, 25, 50, 100, 200, 400, 600],                     // paliers ÉCONOMIQUES : le nombre d'appareils qui multiplie la valeur du vol (route) — inchangés en v7.7
  heliVisAt: [1, 5, 10, 15, 25, 35, 50, 75, 100, 150, 200, 300, 400, 600, 800], // v7.7 : paliers VISUELS (appareils affichés / flotte) ; inclut tous les paliers économiques, revenus identiques par construction
  exch: { sec: 2700, grow: 1.6, cap: 8, floor: 2000 },            // v7.7 bureau de change : 1 lingot = 45 min de revenus de référence de la base courante (plancher floor×baseF, comme cashPack), ×1,6 par échange du jour, 8/jour max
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
  pCost: 5e11, pGrow: 100,
  pEarly: 6, pEarlyN: 4, // v7.4 : plus d'accueil (les lignes encaissent tout) : les pEarlyN premiers agrandissements de chaque base coûtent ×pEarly (rythme du début recalé au simulateur ; au-delà, inchangé)
  pMul: 5, baseRoutes: 6, // 6 lignes avant le 1er agrandissement, +1 par agrandissement
  pKnee: 4, pMulLate: 8, pGrowLate: 26, pQ: 0, pKnee2: 60, pMulLate2: 3, pGrowLate2: 5.6, // phase 2 : au-delà de 60 agrandissements d'une base, ×3 de gain pour ×5,6 de coût (même rapport coût/gain, ordres de grandeur deux fois plus lents)
  // v6 : au-delà de 4 agrandissements, ×8 de gain pour ×16 de coût, plus un terme doux 10^(pQ·q²) (q = agrandissements après le genou) : ralentissement progressif, jamais de mur
  baseReqPres: [0, 3, 15, 23, 29, 33, 36, 39, 42, 45, 48, 51],     // v6 : agrandissements de la base précédente exigés pour ouvrir la base k
  baseDay: [0, 0, 3, 8, 18, 35, 48, 63, 80, 99, 120, 143],           // v6 phase 2 : « licence d'exploitation » — jours calendaires depuis le début de la partie avant la PREMIÈRE ouverture de la base k (jamais exigé à nouveau après une Concession)
  concDay: 38,                             // v6 phase 2 : jours depuis le début avant la PREMIÈRE Concession (licence de concession)
  // bases : facteur d'échelle et coût d'ouverture (payé avec l'argent de la base précédente)
  baseF: [1, 1e4, 1e8, 1e12, 1e16, 1e20, 1e24, 1e28, 1e32, 1e36, 1e40, 1e44],
  baseOpen: [0, 3e15, 3e22, 1e30, 3e37, 1e45, 3e52, 1e60, 3e67, 1e75, 3e82, 1e90],
  boostMul: 2, boostDur: 60, boostCd: 300,
  offlineCap: 8 * 3600,
  // ===== MÉTA : lingots d'or, contrats, boutique, rang de pilote =====
  ingK: 1 / 3,         // v7.1 (A10) : facteur appliqué aux gains de lingots (voir award)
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
    { id: 'rev', n: 'Turbine haute puissance', d: 'Revenus ×1,25 par niveau', c0: 25, g: 2.2, max: Infinity, mul: 1.25 },
    { id: 'hq', n: 'Boîte de transmission', d: 'Revenus +5 % par niveau', c0: 100, g: 1.6, max: Infinity, mul: 1.05 },
    { id: 'radio', n: 'Coordination radio', d: 'Événements +10 % et soucis −10 % par niveau', c0: 40, g: 2, max: Infinity },
    { id: 'slot', n: 'Console de dispatch', d: '+1 contrat par niveau', c0: 150, g: 4, max: Infinity },
    { id: 'spd', n: 'Pales carbone', d: 'Vitesse +10 % par niveau', c0: 6, g: 2, max: Infinity },
    { id: 'bst', n: 'Pilote automatique', d: 'Régimes optimisés : boosts prolongés +25 % par niveau', c0: 4, g: 1.8, max: Infinity },
    { id: 'off', n: 'Réservoir auxiliaire', d: 'Autonomie + relève programmée : gains d\'absence +2 h par niveau', c0: 5, g: 1.8, max: Infinity },
    { id: 'chf', n: 'Formation des chefs', d: 'Recrutement des chefs −15 % par niveau', c0: 3, g: 1.75, max: Infinity },
    { id: 'vip', n: 'Projecteur et accueil VIP', d: 'Clients VIP +20 %, prime VIP +10 % par niveau', c0: 4, g: 1.8, max: Infinity },
    { id: 'winch', n: 'Treuil rapide', d: 'Primes de sauvetage +12 % par niveau', c0: 12, g: 1.9, max: Infinity },
    { id: 'hook', n: 'Crochet cargo', d: 'Fret +6 % par niveau', c0: 8, g: 1.85, max: Infinity },
    { id: 'float', n: 'Flotteurs de secours', d: 'Lignes offshore/secours +5 % par niveau', c0: 10, g: 1.85, max: Infinity },
    { id: 'ski', n: 'Panier à skis', d: 'Ski/montagne +6 % par niveau', c0: 7, g: 1.8, max: Infinity },
    { id: 'cam', n: 'Caméra thermique', d: 'Primes de sauvetage et sanitaire +5 % par niveau', c0: 14, g: 1.9, max: Infinity },
    { id: 'seat', n: 'Sièges cuir', d: 'VIP +10 % par niveau', c0: 9, g: 1.85, max: Infinity },
    { id: 'radar', n: 'Radar météo', d: 'Routes météo optimisées : vitesse +2 % par niveau', c0: 11, g: 1.9, max: Infinity },
    { id: 'filter', n: 'Filtre à sable', d: 'Revenus +2 % par niveau', c0: 13, g: 1.9, max: Infinity }
  ],
  // v7.7 Boutique : bâtiments de la base (par base, b.bup, prix en caisse = sec de revenus de référence × grow^niveau)
  baseUp: [
    { id: 'term', n: 'Terminal vitré', d: 'Revenus de la base +4 % par niveau', sec: 1200, g: 1.95 },
    { id: 'hang', n: 'Hangar atelier', d: 'Visites plus courtes, revenus +1 % par niveau', sec: 900, g: 1.9 },
    { id: 'tour', n: 'Tour de contrôle', d: 'Vitesse +3 % par niveau', sec: 1500, g: 2 },
    { id: 'fuel', n: 'Cuves JET A-1', d: 'Achats carburant groupés : coûts des niveaux −3 % par niveau', sec: 800, g: 1.85 },
    { id: 'light', n: 'Balisage de piste', d: 'VIP +8 % par niveau', sec: 600, g: 1.85 },
    { id: 'park', n: 'Parking visiteurs', d: 'Revenus de la base +2,5 % par niveau', sec: 700, g: 1.85 },
    { id: 'secours', n: 'Base de secours', d: 'Primes de sauvetage +10 % par niveau', sec: 1800, g: 2.05 },
    { id: 'solaire', n: 'Ombrières solaires', d: 'Revenus de la base +2 % par niveau', sec: 1000, g: 1.9 }
  ],
  instant: [
    { id: 'cash', n: 'Affrètement express', d: '4 h de revenus, tout de suite', c: 8, h: 4 },
    { id: 'turbo', n: 'Surpuissance turbine', d: 'Tout ×3 pendant 15 min', c: 10 }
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
CFG.liv.push(
  { id: 'bq1', set: 'boutique', n: 'Orange sécurité', pat: 'band', pal: { a: '#f4f1ea', b: '#e85d04', c: '#1d2b44' }, src: 'Boutique · 15 lingots', p: 15 },
  { id: 'bq2', set: 'boutique', n: 'Bleu glacier', pat: 'swoosh', pal: { a: '#eaf6fb', b: '#2b7fb8', c: '#ffd84d' }, src: 'Boutique · 25 lingots', p: 25 },
  { id: 'bq3', set: 'boutique', n: 'Rouge pompier', pat: 'split', pal: { a: '#c62828', b: '#f6c800', c: '#1d2b44' }, src: 'Boutique · 35 lingots', p: 35 },
  { id: 'bq4', set: 'boutique', n: 'Vert forêt', pat: 'chevron', pal: { a: '#234434', b: '#c9a227', c: '#f4f1ea' }, src: 'Boutique · 50 lingots', p: 50 },
  { id: 'bq5', set: 'boutique', n: 'Violet crépuscule', pat: 'swoosh', pal: { a: '#3a2a5e', b: '#e07a5f', c: '#ffd84d' }, src: 'Boutique · 80 lingots', p: 80 },
  { id: 'bq6', set: 'boutique', n: 'Or et noir', pat: 'cheat', pal: { a: '#14161a', b: '#d4af37', c: '#f4f1ea' }, src: 'Boutique · 120 lingots', p: 120 }
);
CFG.livBase = ['bcz', 'bal', 'bdu', 'bmn', 'bpa', 'bhi'];
CFG.livSets = ['classique', 'secours', 'atelier', 'saisons', 'rangs', 'prestige', 'evenements', 'calendrier', 'semaines', 'bases', 'boutique'];
CFG.livSetN = { classique: 'Classique', secours: 'Secours', atelier: 'Atelier', saisons: 'Saisons', rangs: 'Rangs', prestige: 'Prestige', evenements: 'Événements', calendrier: 'Calendrier', semaines: 'Semaines', bases: 'Bases', boutique: 'Boutique' };
CFG.livSet = 0.03;        // +3 % de revenus par série complète (6 séries : +18 % au plus), dans permMul
CFG.livPresEvery = 10;    // une livrée « atelier » tous les 10 agrandissements
CFG.livStart = ['std', 'alp', 'mer'];
// ===== ALERTES SECOURS =====
CFG.sar = { unlockRank: 3, first: 480, gapMin: 300, gapMax: 600, accept: 90, out: 10, hoistMax: 20, back: 10, holdMs: 1600, cashSec: 240, ing: 2, ingRankDiv: 20, xp: 30, preciseMul: 1.5, dayFull: 6, livEvery: 10 };
CFG.sarKinds = {
  sea: ['Baigneur en difficulté', 'Voilier démâté'], mount: ['Alpiniste bloqué', 'Skieur blessé hors-piste'], city: ['Évacuation sanitaire', 'Malaise sur un yacht'],
  north: ['Homme à la mer', 'Évacuation plateforme'], south: ['Randonneur égaré sur glacier', 'Kayakiste en détresse'], peak: ['Mal aigu des montagnes au camp IV', 'Sherpa blessé'],
  ice: ['Randonneur perdu sur la lave', 'Évacuation du glacier'], japan: ['Évacuation sanitaire', 'Randonneur égaré en forêt'], canyon: ['Randonneur déshydraté', 'Évacuation du fond du canyon'],
  safari: ['Évacuation du lodge', 'Guide blessé en brousse'], carib: ['Plaisancier en difficulté', 'Évacuation sanitaire'], aus: ['Évacuation du bush', 'Mineur blessé']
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
  north: [{ id: 'gale', n: 'Coup de vent' }], south: [{ id: 'williwaw', n: 'Williwaw' }], peak: [{ id: 'monsoon', n: 'Mousson' }, { id: 'fog', n: 'Brouillard' }],
  ice: [{ id: 'gale', n: 'Vent du nord' }], japan: [{ id: 'fog', n: 'Brouillard' }], canyon: [{ id: 'sand', n: 'Poussière du désert' }], safari: [{ id: 'sand', n: 'Vent de savane' }], carib: [{ id: 'gale', n: 'Grain tropical' }], aus: [{ id: 'sand', n: 'Vent de l\'outback' }] };
// ===== JOUR / NUIT =====
// heure locale réelle de chaque base (décalage UTC en heures) ; crépuscule et aube : transitions douces (heures locales)
CFG.night = { tz: [1, 1, 4, 0, -3, 5.75, 0, 9, -7, 3, -4, 10], dusk: [18.5, 20.5], dawn: [5.5, 7.5], ing: 30 };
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
  { n: 'Himalaya', theme: 'peak', routes: ['Katmandou', 'Lukla', 'Camp de base', 'Annapurna', 'Pokhara', 'Lhotse', 'Mustang', 'K2', 'Bhoutan', 'Sommet de l\'Everest'] },
  // v7.7 tranche C : 6 bases de plus, ajoutées en fin de liste (anciennes sauvegardes intactes)
  { n: 'Islande', theme: 'ice', routes: ['Reykjavik', 'Lagon bleu', 'Cercle d\'or', 'Volcan Fagradalsfjall', 'Chutes de Gullfoss', 'Plage de sable noir', 'Glacier Vatnajökull', 'Aurores de Kirkjufell', 'Îles Vestmann', 'Fjord de l\'Ouest'] },
  { n: 'Japon', theme: 'japan', routes: ['Baie de Tokyo', 'Mont Fuji', 'Temples de Kyoto', 'Osaka', 'Neiges d\'Hokkaido', 'Plages d\'Okinawa', 'Hiroshima', 'Alpes japonaises', 'Île de Sado', 'Ryokan secret'] },
  { n: 'Grand Canyon', theme: 'canyon', routes: ['Bord sud', 'Rivière Colorado', 'Horseshoe Bend', 'Antelope Canyon', 'Monument Valley', 'Lac Powell', 'Bryce Canyon', 'Zion', 'Feux de Sedona', 'Lumière du soir'] },
  { n: 'Safari', theme: 'safari', routes: ['Serengeti', 'Masai Mara', 'Kilimandjaro', 'Cratère du Ngorongoro', 'Zanzibar', 'Delta de l\'Okavango', 'Chutes Victoria', 'Feux du Kruger', 'Lodge des éléphants', 'Migration des gnous'] },
  { n: 'Caraïbes', theme: 'carib', routes: ['La Havane', 'Varadero', 'Saint-Domingue', 'Punta Cana', 'Bahamas', 'Jamaïque', 'Guadeloupe', 'Martinique', 'Îles Caïmans', 'Yacht des Caraïbes'] },
  { n: 'Australie', theme: 'aus', routes: ['Sydney', 'Grande Barrière', 'Uluru', 'Perth', 'Mines du Pilbara', 'Tasmanie', 'Brisbane', 'Darwin', 'Kangaroo Island', 'Outback'] }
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
const fx = e => { if (e.lvl === undefined) e.lvl = e.type === 'mx' && e.kind === 'gv' ? 3 : e.type === 'fer' && e.st === 'arrive' ? 2 : e.type === 'sar' && e.st !== 'alert' ? 1 : FXL[e.type] !== undefined ? FXL[e.type] : 1; if (e.t === undefined) e.t = Date.now(); FX.push(e); if (FX.length > 80) FX.shift(); if (fxHook && !fxIn) { fxIn = 1; try { fxHook(e); } finally { fxIn = 0; } } };
let fxHook = null, fxIn = 0; // v7 : carnet de vol et récompenses croisées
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
    ext: {}, extQ: 0, extPick: [],          // v6 phase 2 : plans d'extension (cartes choisies, cartes en attente, tirage proposé)
    acc: 0,                                 // v7.6 : niveau de l'accueil passagers (0 = de base ; gardé à l'agrandissement)
    bup: {}                                 // v7.7 Boutique : bâtiments améliorés de la base (id -> niveau, sans plafond, gardés)
  };
}
function newState() {
  return { v: 3, cur: 0, bases: BASES.map((b, k) => newBase(k)), life: 0, ach: {}, gold: 0, taps: 0, streak: 0, day: '', adUntil: 0, rushUntil: 0, last: Date.now(), snd: 1, mus: 1, seen: 0,
    ing: 0, ingTot: 0, xp: 0, rank: 1, up: {}, cnt: {}, ct: [], ctN: 0, ctRr: 0, turboUntil: 0, cbUntil: 0, cbMul: 1, buys: 0,
    ctWait: [],                       // horodatages (ms) de remplissage des emplacements de contrat vides
    exch: { day: '', n: 0 },          // v7.7 bureau de change : jour calendaire local (AAAA-MM-JJ) et échanges du jour (global, toutes bases)
    mg: newMg(),                      // v7.7 mini-jeux : { cd: {id: fin d'attente ms}, best: {id: meilleur score}, n: {id: parties jouées} }
    co: newCo(),                      // v7.7 tranche D : réputation, rivale, carburant, marque
    qlt: newQlt(),                    // v7.7 tranche D : mode batterie / qualité
    duel: newDuel(),                  // v7.7 tranche E : défis entre amis par code (sans serveur)
    wxl: newWxLive(),                 // v7.7 tranche E : météo réelle Open-Meteo (cache, repli simulé)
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
    crew: {}, deco: BASES.map(() => []), brief: newBrief(), album: {}, albumB: {}, albumV: 0, recs: newRecs(),
    t0: Date.now(), jal: {}, dripN: 0, everest: 0, presMax: BASES.map(() => 0), baseSeen: { 0: 1 }, idSeen: {}, xpTot: 0, xpRate: 0,
    // v6 phase 2
    prog: newProg(), lic: {}, licPts: 0, licEx: 0, camp: null, campN: {}, campDeco: {},
    // v7
    ...newV7(), v7: 1 };
  // v6 (marqueur de version moteur) est posé par migrate()
  // mv (version méta) est posé par migrate()
}
function newLiv() { const own = {}, seen = {}; for (const id of CFG.livStart) { own[id] = 1; seen[id] = 1; } return { own, eq: {}, seen }; }
// carnet technique : fh heures, mxN visites faites, mxT fin de visite en cours (ms, 0 = aucune), mxB bonus,
// mxS début (ms), mxK type de la visite en cours, mxA visite lancée par le chef mécanicien (pas de lingots)
const MXK = 11;
function newMx() { return { fh: Array(MXK).fill(0), mxN: Array(MXK).fill(0), mxT: Array(MXK).fill(0), mxB: Array(MXK).fill(1), mxS: Array(MXK).fill(0), mxK: Array(MXK).fill(''), mxA: Array(MXK).fill(0), mxPart: Array(MXK).fill(''), mxExt: Array(MXK).fill(0), aog: Array(MXK).fill(0) }; }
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
  if (!isObj(b.bup)) b.bup = {}; for (const id in b.bup) { const v = Math.floor(num(b.bup[id], 0)); if (!CFG.baseUp.some(x => x.id === id) || !(v > 0)) delete b.bup[id]; else b.bup[id] = v; }
  b.ceil = Math.max(0, Math.min(CFG.alt.max, Math.floor(num(b.ceil, 0)))); b.evB = num(b.evB, 1) > 1 ? Math.min(2, num(b.evB, 1)) : 1;
  if (!isObj(b.ext)) b.ext = {}; for (const id in b.ext) { const v = Math.floor(num(b.ext[id], 0)); if (!EXT_BY[id] || !(v > 0)) delete b.ext[id]; else b.ext[id] = Math.min(v, EXT_BY[id].max === Infinity ? 1e6 : EXT_BY[id].max); }
  b.extQ = Math.max(0, Math.min(99, Math.floor(num(b.extQ, 0)))); b.extPick = Array.isArray(b.extPick) ? b.extPick.filter(id => EXT_BY[id]).slice(0, 3) : []; if (b.extQ && !b.extPick.length) b.extPick = extDraw(b);
  return b;
}
function migrate(S) {
  if (!isObj(S)) S = newState();
  const was7 = !!S.v7, wasV6 = !!S.v6; // v7 : sauvegarde antérieure ?
  const f = newState(), hadRun = S.lifeRun !== undefined && S.lifeRun !== null;
  for (const k in f) if (S[k] === undefined || S[k] === null) S[k] = f[k];
  // bases : toujours BASES.length, complètes (les nouvelles arrivent fermées, en fin de liste) ; base affichée valide et ouverte
  if (!Array.isArray(S.bases)) S.bases = [];
  S.bases = BASES.map((x, k) => fixBase(S.bases[k], k));
  S.cur = Math.floor(num(S.cur, 0)); if (!(S.cur >= 0 && S.cur < BASES.length) || !S.bases[S.cur].open) S.cur = 0;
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
    for (let k = 0; k < MXK; k++) { if (!(b.mxB[k] >= 1)) b.mxB[k] = 1; if (!(b.fh[k] >= 0)) b.fh[k] = 0; if (!(b.mxN[k] >= 0)) b.mxN[k] = 0; if (!b.mxT[k]) { b.mxT[k] = 0; b.mxK[k] = ''; b.mxA[k] = 0; b.mxPart[k] = ''; } if (b.mxPart[k] !== 'prem') b.mxPart[k] = b.mxPart[k] === 'std' ? 'std' : ''; if (!(b.mxExt[k] >= 0)) b.mxExt[k] = 0; b.mxExt[k] = Math.min(100, b.mxExt[k]); if (!(b.aog[k] > 0)) b.aog[k] = 0; }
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
  v71Reg(S);
  if (!isObj(S.crew)) S.crew = {}; for (const id in S.crew) { const m = S.crew[id]; if (!CREW_BY[id] || !isObj(m)) { delete S.crew[id]; continue; } m.lv = Math.max(1, Math.min(CFG.crewMax, Math.floor(num(m.lv, 1)))); m.xp = Math.max(0, fin(num(m.xp, 0))); m.bk = Math.floor(num(m.bk, 0)); if (!S.bases[m.bk] || !S.bases[m.bk].open) m.bk = 0; m.ln = Math.floor(num(m.ln, -1)); if (!(m.ln >= 0 && m.ln < 10)) m.ln = -1; m.fat = Math.max(0, Math.min(100, num(m.fat, 0))); m.rest = m.rest ? 1 : 0; }
  if (!Array.isArray(S.deco)) S.deco = []; S.deco = BASES.map((x, k) => (Array.isArray(S.deco[k]) ? S.deco[k] : []).filter((id, j, a) => DECO_BY[id] && (DECO_BY[id].bk === null || DECO_BY[id].bk === k) && a.indexOf(id) === j));
  if (!isObj(S.brief)) S.brief = newBrief(); { const b0 = newBrief(); for (const k in b0) if (S.brief[k] === undefined || S.brief[k] === null) S.brief[k] = b0[k]; }
  if (!Array.isArray(S.brief.g)) S.brief.g = []; S.brief.g = S.brief.g.filter(g => isObj(g) && BRIEF_T[g.t] && num(g.goal, 0) > 0); if (S.brief.g.length !== 3 && S.brief.chest !== 2) S.brief.day = '';
  for (const k of ['chest', 'n', 'row', 'best', 'jk', 'wk']) S.brief[k] = num(S.brief[k], k === 'jk' ? -99 : 0);
  if (!isObj(S.album)) S.album = {}; for (const k in S.album) { const v = num(S.album[k], 0); if (!(v > 0) || !(+k >= 0 && +k < BASES.length * 10)) delete S.album[k]; else S.album[k] = v; } if (!isObj(S.albumB)) S.albumB = {}; S.albumV = num(S.albumV, 0) + 1;
  if (!isObj(S.recs)) S.recs = newRecs(); { const r0 = newRecs(); for (const k in r0) { if (Array.isArray(r0[k])) { const a = Array.isArray(S.recs[k]) ? S.recs[k] : []; S.recs[k] = r0[k].map((d, i) => Math.max(0, fin(num(a[i], 0)))); } else S.recs[k] = Math.max(0, fin(num(S.recs[k], 0))); } }
  if (!(num(S.t0, 0) > 0)) S.t0 = Date.now(); if (!isObj(S.jal)) S.jal = {};
  if (!Array.isArray(S.presMax)) S.presMax = []; S.presMax = BASES.map((x, k) => Math.max(num(S.presMax[k], 0), S.bases[k].pres || 0));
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
      for (let k = 0; k < BASES.length; k++) if (S.baseSeen[k]) g['mech:b' + k] = d1;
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
  // ----- v7 -----
  const tuOld = !S.v72 && isObj(S.tuto) ? Math.floor(num(S.tuto.st, 0)) : -1; // v7.2 : étape de l'ancien tutoriel (24 étapes)
  const tu72 = S.v72 && !S.v74 && isObj(S.tuto) ? Math.floor(num(S.tuto.st, 0)) : -1; // v7.4 : étape du tutoriel v7.2/v7.3 (10 étapes)
  v7Fix(S); v71Fix(S);
  if (!was7) { // sauvegarde v5.4 / v6 : tutoriel passé pour les parties lancées, rattrapage silencieux
    if (wasV6 || (S.life || 0) > 1e4 || S.bases.some(b => b.pres > 0) || (S.rank || 1) > 3) { S.tuto.done = 1; S.tuto.st = CFG.tuto.length; S.tuto.skip = 0; }
    S.v7 = 1;
  }
  v7CatchUp(S);
  v72Fix(S, tuOld); v74Fix(S, tu72); v75Fix(S); v76Fix(S);
  // v7.7 bureau de change : absent des sauvegardes v7.6 (déjà rempli par la boucle des champs ci-dessus), on normalise si corrompu
  if (!isObj(S.exch)) S.exch = { day: '', n: 0 };
  if (typeof S.exch.day !== 'string') S.exch.day = '';
  S.exch.n = Math.max(0, Math.min(CFG.exch.cap, Math.floor(num(S.exch.n, 0))));
  mgFix(S); // v7.7 mini-jeux : absent des anciennes sauvegardes (rempli ci-dessus), normalisé si corrompu
  coFix(S); qltFix(S); // v7.7 tranche D : compagnie + qualité (défauts si absents, normalisés si corrompus)
  duelFix(S); // v7.7 tranche E : défis entre amis (défaut si absent, normalisé si corrompu)
  wxlFix(S); // v7.7 tranche E : météo réelle (défaut si absente, normalisée si corrompue)
  ensureLinePilots(S); // chaque ligne ouverte a son pilote, sauvegarde existante comprise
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
// v7.1 (A3) : facteur de lenteur visuelle (≥ 1) ; les vols comptés (S.cnt.trip, XP, objectifs) restent en « vols économiques » : visSpeed par vol vu
const visK = () => { const v = +CFG.visSpeed; return v >= 1 && v <= 4 ? v : 1; };
function tripCount(S, b, i) {
  S.tripAcc = (+S.tripAcc || 0) + visK(); if (!(S.tripAcc < 100)) S.tripAcc = 1; const n = Math.floor(S.tripAcc + 1e-9); S.tripAcc -= n; if (!(n > 0)) return;
  cnt(S, 'trip', n); S.cnt['tb' + b.k] = (S.cnt['tb' + b.k] || 0) + n; addXp(S, CFG.xpTrip * n); if (S.v71 && i >= 0) v71Trip(S, b, i, n);
}
function route(S, b, i, now) {
  const L = b.rl[i]; if (!L) return null;
  now = now || Date.now();
  const helisEco = tiers(L, CFG.heliAt), helis = tiers(L, CFG.heliVisAt), mx = mxNow(b, i, now), X = bx(S, b, now); // v7.7 : helis = appareils VISIBLES (heliVisAt) ; seuls helisEco (heliAt) multiplient les revenus, comme avant
  const heEco = mx.on ? Math.max(1, helisEco - 1) : helisEco; // visite en cours : un hélico économique à l'atelier (ou la ligne en pause ≤ 20 s s'il est seul, cf. mxNow)
  const he = mx.on ? Math.max(1, helis - 1) : helis;         // appareils visibles restants pendant la visite (rendu)
  const lper = LG(CFG.rv[i]) + LG(L) + tiers(L, CFG.mile) * L2 + bigTiers(L) * L5 + bMulL(S, b, 'r' + i, now) + LG(mx.mul) + LG(X.r[i] || 1e-300) + LG(X.t > 0 ? X.t : 1) + accL(b); // v7.4 : X.t = recettes de la base (ex-accueil) ; v7.6 : accueil améliorable
  const VS = visK(), per = fin(pw(softL(lper)) * VS), ltrip = softL(lper + LG(heEco)), trip = fin(pw(ltrip) * VS); // v7.7 : LG(heEco), pas LG(he) : revenus strictement inchangés
  const Te = CFG.rTime / (spdMul(S) * X.spd), T = Te * VS, paused = mx.pause || X.pause[i];
  return { L, helis, helisEff: he, helisEco, helisEcoEff: heEco, mx: mx.on, mxPause: mx.pause, mxMul: mx.mul, per, trip, T, Te, vis: VS, rate: paused ? 0 : fin(trip / T), next: nextTier(L, CFG.mile), nextHeli: nextTier(L, CFG.heliVisAt), nextHeliEco: nextTier(L, CFG.heliAt), ev: X.r[i], pause: !!X.pause[i], big: bigTiers(L), nextBig: (bigTiers(L) + 1) * CFG.bigEvery }; // v7.7 : nextHeli = prochain appareil VISIBLE ; nextHeliEco = prochain palier de revenus
}
function shuttle(S, b, now) { // v7.2 : minibus supprimé — stub sûr (jamais NaN), ne plus appeler
  return { off: true, L: 1, cap: 0, speed: 0, speedE: 0, round: 0, roundE: 0, vis: visK(), rate: 0, next: 0, mx: false, mxPause: false, mxMul: 1 };
}
function terminal(S, b, now) { // v7.4 : accueil supprimé — stub sûr (débit = revenu des lignes, jamais NaN), ne plus appeler
  let r = 0; for (let i = 0; i < 10; i++) { const x = route(S, b, i, now); if (x) r = fin(r + x.rate); }
  return { off: true, L: 1, agents: 0, thr: fin(r * CFG.tTime), T: CFG.tTime * visK(), Te: CFG.tTime, vis: visK(), rate: r, next: 0 };
}
function terminalOld(S, b, now) { // ancien accueil (conservé pour référence, plus appelé)
  const L = b.tl, t = tiers(L, CFG.teMile); now = now || Date.now();
  const agents = Math.min(6, 1 + t), X = bx(S, b, now);
  const VS = visK(), thr = VS * pw(softL(LG(CFG.tc0) + (L - 1) * LG(CFG.tg) + t * L2 + LG(CFG.baseF[b.k]) + presL(b) + LG(gMul(S, now)) + ((b.bo.t || 0) > now ? LG(CFG.boostMul) : 0) + LG(nightMul(S, b, now)) + LG(X.all) + LG(X.t)));
  return { L, agents, thr: fin(thr), T: CFG.tTime * VS, Te: CFG.tTime, vis: VS, rate: fin(thr / (CFG.tTime * VS)), next: nextTier(L, CFG.teMile) };
}
function rates(S, b, now) {
  let r = 0; for (let i = 0; i < 10; i++) { const x = route(S, b, i, now); if (x) r = fin(r + x.rate); }
  // v7.4 : lignes → caisse (plus de minibus ni d'accueil) ; « shuttle » et « terminal » = sans objet (= routes)
  return { routes: r, shuttle: r, terminal: r, income: r, bottleneck: 'routes' };
}
const fullyManaged = b => b.rl.every((L, i) => !L || b.mr[i]);
const anyChef = b => b.rl.some((L, i) => L && b.mr[i]);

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
  if (kind === 'acc') return accCostLog(b, n);
  const [c0, g, L] = costParams(kind, b, i), lg = LG(g);
  const geo = n * lg > 15 ? n * lg : LG(Math.expm1(n * Math.log(g))); // log10(g^n − 1)
  return LG(CFG.baseF[b.k] * c0 / (g - 1)) + (L - 1) * lg + geo + costL(b);
}
// modificateur de coût (événements « aide », « kérosène ») de la base : log10
function costL(b) { const S = curS; if (!S || !S.evm || !S.evm.length) return 0; return LG(bx(S, b, Date.now()).cost); }
function lvlCost(kind, b, i, n) { // coût de n niveaux
  if (kind === 'acc') { if (!b) return MAXN; const L = accLv(b); n = Math.min(Math.floor(n), CFG.maxLevel - L); if (!(n > 0)) return MAXN; const l = accCostLog(b, n); if (l >= LMAX) return MAXN; const v = 10 ** l; return fin(v < 1e12 ? Math.round(v * 1e3) / 1e3 : v); }
  if (kind !== 'r') return MAXN; // v7.2/v7.4 : plus de minibus ni d'accueil
  const L = costParams(kind, b, i)[2];
  n = Math.min(Math.floor(n), CFG.maxLevel - L); if (!(n > 0)) return MAXN;
  const l = lvlCostLog(kind, b, i, n);
  return l >= LMAX ? MAXN : fin(10 ** l);
}
function maxAfford(kind, b, i) {
  if (kind === 'acc') return accAfford(b);
  if (kind !== 'r') return 0;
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
// ===================== v7.6 : ACCUEIL PASSAGERS AMÉLIORABLE (b.acc) =====================
// +3 % de recettes à toutes les lignes de la base par niveau ; tous les 10 niveaux un équipement visible ×1,25. Gardé à l'agrandissement.
// Coût du niveau L → L+1 : c0 × échelle de la base × multiplicateur d'agrandissement × g^L (log10, jamais ∞). Rien n'en dépend : jamais bloquant.
CFG.acc = { k: 0.03, eq: 1.25, every: 10, c0: 25, g: 4, keep: 1, pres: 1 }; // g = 4 : recalé au simulateur (g 1,5 doublait les agrandissements à J30 ; voir api-v7.6.md §V)
CFG.accEq = ['Bornes d\'enregistrement', 'Salon d\'attente climatisé', 'Café-comptoir', 'Boutique de souvenirs', 'Terrasse panoramique', 'Tapis à bagages', 'Tableau des départs géant',
  'Salon VIP', 'Héliport VIP sur le toit', 'Hall vitré agrandi', 'Consigne à bagages', 'Espace enfants', 'Kiosque presse et cartes postales', 'Restaurant panoramique', 'Salle de briefing sécurité',
  'Station de taxis et navettes', 'Jardin d\'attente ombragé', 'Bar à jus de fruits frais', 'Galerie de photos aériennes', 'Point d\'information multilingue', 'Salle de repos des équipages',
  'Fontaines d\'eau fraîche', 'Pesée automatique des bagages', 'Vestiaire des combinaisons de survie', 'Infirmerie de la base', 'Toit végétalisé', 'Ombrières solaires', 'Bibliothèque de voyage',
  'Salon des grands voyageurs', 'Pavillon d\'accueil des délégations'];
const accLv = b => { const v = b ? Math.floor(+b.acc) : 0; return v > 0 ? Math.min(v, CFG.maxLevel) : 0; };
const accLOf = L => LG(1 + CFG.acc.k * L) + Math.floor(L / CFG.acc.every) * LG(CFG.acc.eq);
const accL = b => accLOf(accLv(b));
function accMul(b) { if (typeof b === 'number') b = curS && curS.bases[b]; return fin(pw(accL(b))); }
function accEqName(lvl) { const j = Math.floor(+lvl / CFG.acc.every) - 1; if (!(j >= 0)) return ''; return j < CFG.accEq.length ? CFG.accEq[j] : 'Rénovation du terminal n° ' + (j - CFG.accEq.length + 1); }
function accCostLog(b, n) { // log10 du coût de n niveaux d'accueil à partir du niveau actuel
  const g = CFG.acc.g, lg = LG(g), L = accLv(b); n = Math.max(1, Math.floor(+n) || 1);
  const geo = n * lg > 15 ? n * lg : LG(Math.expm1(n * Math.log(g)));
  return LG(CFG.baseF[b.k] * CFG.acc.c0 / (g - 1)) + (CFG.acc.pres ? presL(b) : 0) + L * lg + geo + costL(b);
}
function accAfford(b) {
  if (!b) return 0; const g = CFG.acc.g, lg = LG(g), L = accLv(b), cash = fin(b.cash); if (!(cash > 0)) return 0;
  const lFirst = LG(CFG.baseF[b.k] * CFG.acc.c0) + (CFG.acc.pres ? presL(b) : 0) + L * lg + costL(b); if (lFirst >= LMAX) return 0;
  const x = LG(cash) + LG(g - 1) - lFirst;
  let n = x > 15 ? Math.floor(x / lg) : Math.floor(Math.log1p(10 ** x) / Math.log(g));
  n = Math.max(0, Math.min(n, CFG.maxLevel - L));
  for (let k = 0; k < 8 && n > 0 && !(lvlCost('acc', b, 0, n) <= cash); k++) n--;
  return n > 0 && lvlCost('acc', b, 0, n) <= cash ? n : 0;
}
const accBase = (S, b) => { S = S || curS; if (b === undefined || b === null) b = S && S.bases && S.bases[S.cur]; else if (typeof b === 'number') b = S && S.bases && S.bases[Math.floor(b)]; return b && typeof b === 'object' && b.k >= 0 && b.k < BASES.length ? b : null; };
function accUp(S, b, n) {
  S = S || curS; b = accBase(S, b); if (!b || !b.open) return 0;
  if (n === 'max') n = Math.max(1, accAfford(b)); else if (n === undefined || n === null) n = 1;
  n = Math.floor(+n); if (!(n > 0)) return 0; const L0 = accLv(b); n = Math.min(n, CFG.maxLevel - L0); if (!(n > 0)) return 0;
  const c = lvlCost('acc', b, 0, n); if (!(c <= b.cash) || c >= MAXN) return 0;
  b.cash = fin(b.cash - c); b.acc = L0 + n; bxV++;
  const eq = []; for (let t = (Math.floor(L0 / CFG.acc.every) + 1) * CFG.acc.every; t <= L0 + n && eq.length < 50; t += CFG.acc.every) eq.push({ lvl: t, name: accEqName(t) });
  fx({ type: 'acc', bk: b.k, L: b.acc, n, mul: accMul(b), eq, lvl: eq.length ? 2 : 1 });
  cnt(S, 'acc', n); addXp(S, CFG.xpLvl + Math.floor(Math.min(n, CFG.xpLvlCap) / 10));
  return n;
}
function accInfo(S, b, n) {
  S = S || curS; b = accBase(S, b);
  const z = { bk: -1, lvl: 0, n: 1, cost: MAXN, costTxt: '—', canPay: false, mul: 1, mulTxt: '×1', mulN: 1, mulNTxt: '×1', gain: 0, gainTxt: '', next: null, eq: [], eqN: 0, name: 'Accueil passagers', txt: '' };
  if (!b) return z;
  const L = accLv(b); let k = n === 'max' ? Math.max(1, accAfford(b)) : Math.floor(+n); if (!(k > 0)) k = 1; k = Math.max(1, Math.min(k, CFG.maxLevel - L));
  const cost = L >= CFG.maxLevel ? MAXN : lvlCost('acc', b, 0, k), mul = fin(pw(accLOf(L))), mulN = fin(pw(accLOf(L + k)));
  let inc = 0; try { inc = refIncome(S, b); } catch (e) { inc = 0; }
  const gain = fin(Math.max(0, inc * (pw(accLOf(L + k) - accLOf(L)) - 1)));
  const eq = []; for (let t = CFG.acc.every; t <= L && eq.length < 400; t += CFG.acc.every) eq.push({ lvl: t, name: accEqName(t) });
  const nt = (Math.floor(L / CFG.acc.every) + 1) * CFG.acc.every;
  return { bk: b.k, lvl: L, n: k, cost, costTxt: cost >= MAXN ? '—' : eur(cost), canPay: !!b.open && cost < MAXN && cost <= b.cash, mul, mulTxt: fmtX(mul), mulN, mulNTxt: fmtX(mulN), gain, gainTxt: '+' + eur(gain) + '/s',
    next: L < CFG.maxLevel ? { lvl: nt, name: accEqName(nt), left: nt - L } : null, eq, eqN: Math.floor(L / CFG.acc.every), name: 'Accueil passagers', txt: 'Recettes de toutes les lignes ' + fmtX(mul) };
}
const mgrCost = (kind, b, i, S) => chefMul(S || curS) * CFG.baseF[b.k] * (kind === 'r' ? (i === 0 ? CFG.mgr1 : i === 1 ? CFG.mgr2 : CFG.rc[i] * CFG.mgrK) : CFG.mgrS * CFG.scc * (kind === 't' ? 2 : 1));
const routeOpenCost = (b, i) => CFG.ru[i] * CFG.baseF[b.k];
function presCostL(b) { const p = Math.max(0, b.pres || 0), K = CFG.pKnee, K2 = Math.max(K, CFG.pKnee2 || 1e9), q = Math.max(0, p - K); return LG(CFG.pCost * CFG.baseF[b.k]) + (p < (CFG.pEarlyN || 0) && CFG.pEarly > 0 ? LG(CFG.pEarly) : 0) + Math.min(p, K) * LG(CFG.pGrow) + Math.max(0, Math.min(p, K2) - K) * LG(CFG.pGrowLate) + Math.max(0, p - K2) * LG(CFG.pGrowLate2 || CFG.pGrowLate) + CFG.pQ * q * q; }
const presCost = b => pw(presCostL(b));
// multiplicateur d'agrandissement après le prochain agrandissement
const presMulNext = b => pw(presL({ pres: (b.pres || 0) + 1 }));

// ===================== ACTIONS =====================
function levelUp(S, kind, i, n) {
  if (kind === 'acc') return accUp(S, S.bases[S.cur], n);
  if (kind !== 'r') return 0; // v7.2/v7.4 : le minibus et l'accueil n'existent plus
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
  // -60 : un appareil visible de plus = un cockpit de plus, pourvu tout de suite par un pilote
  // persistant (avant : relève éphémère du rendu, matérialisée seulement au rechargement)
  if (kind === 'r' && Math.min(4, tiers(L1, CFG.heliVisAt)) > Math.min(4, tiers(L0, CFG.heliVisAt))) { ensureLinePilots(S); bxV++; }
  cnt(S, 'lvl', n); addXp(S, CFG.xpLvl + Math.floor(Math.min(n, CFG.xpLvlCap) / 10));
  const key = kind === 'r' ? 'r' + i : kind, T = tiers(kind === 'r' ? b.rl[i] : kind === 's' ? b.sl : b.tl, kind === 'r' ? CFG.mile : kind === 's' ? CFG.shMile : CFG.teMile);
  if (T > (b.rec[key] || 0)) { // record de palier : des lingots tous les ingTierEvery records
    const e = CFG.ingTierEvery || 1, n0 = S.tierN || 0; S.tierN = n0 + T - (b.rec[key] || 0); b.rec[key] = T;
    award(S, (Math.floor(S.tierN / e) - Math.floor(n0 / e)) * CFG.ingTier, 'tier'); }
  return n;
}
function hire(S, kind, i) {
  if (kind !== 'r') return false; // v7.2/v7.4 : plus de chef du minibus ni de cheffe d'accueil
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
  b.cash -= c; b.rl[i] = 1; cnt(S, 'open', 1); addXp(S, CFG.xpOpen); ensureLinePilots(S); return true;
}
function tapStage(S, kind, i) { // lancer à la main
  const b = S.bases[S.cur];
  if (kind === 'r') { if (!b.rl[i]) return false; if (b.rr[i]) { if (b.rt[i] > .9) return false; b.rt[i] += .08 / visK(); cnt(S, 'htap', 1); return 'rush'; } b.rr[i] = 1; cnt(S, 'htap', 1); return true; }
  return false; // v7.2/v7.4 : plus de minibus ni d'accueil
}
function boost(S, key, now) { // pouvoir du chef : ×2 pendant 60 s
  now = now || Date.now(); const b = S.bases[S.cur];
  if ((b.cd[key] || 0) > now) return false;
  if (key === 's' || key === 't') return false; // v7.2/v7.4
  const has = key === 't' ? b.mt : b.mr[+key.slice(1)];
  if (!has) return false;
  b.bo[key] = now + (CFG.boostDur * boostLen(S) + 20 * extLv(b, 'brf')) * 1000; b.cd[key] = now + CFG.boostCd * 1000; cnt(S, 'boost', 1); return true;
}
function prestige(S) {
  const b = S.bases[S.cur]; if (b.cash < presCost(b)) return false;
  const inc0 = refIncome(S, b); // v7 : revenu d'avant (prime de relance)
  const nb = newBase(b.k); nb.open = true; nb.pres = b.pres + 1; nb.earned = b.earned;
  nb.mr = b.mr.map((x, i) => (i < 1 ? x : 0)); nb.ms = b.ms; nb.mt = b.mt; // les chefs navette, terminal et ligne 1 restent
  nb.rec = b.rec || {};
  for (const k of ['fh', 'mxN', 'mxT', 'mxB', 'mxS', 'mxK', 'mxA', 'mxPart', 'mxExt', 'mech', 'nvg', 'dep', 'ceil', 'ext', 'extQ', 'extPick', 'bup'].concat(CFG.acc.keep ? ['acc'] : [])) if (b[k] !== undefined) nb[k] = b[k]; // carnet, chef mécanicien, vol de nuit, dépôts, plafond et bâtiments boutique (bup) conservés
  S.bases[S.cur] = nb; bxV++; const pk = presPerks(S, b, nb, inc0); cnt(S, 'pres', 1); addXp(S, CFG.xpPres * (1 + nb.pres));
  if (S.cnt.pres % CFG.livPresEvery === 0) livGrant(S, 'atelier');
  if (!S.presMax) S.presMax = BASES.map(() => 0);
  S.presMax[b.k] = Math.max(S.presMax[b.k] || 0, nb.pres);
  if (nb.pres >= 10 && CFG.livBase[b.k]) livAdd(S, CFG.livBase[b.k], 'base');
  recCheck(S, 'pres', b.k, nb.pres);
  fx({ type: 'pres', bk: b.k, pres: nb.pres, mul: presMul(nb), stage: stage(nb), gain: presMul(nb) / Math.max(1e-300, presMul(b)), inc0, inc1: pk.inc1, rel: pk.rel, start: pk.start, keep: pk.keep, prime: pk.prime, ing: pk.ing, stageNew: pk.stageNew, perks: pk.perks, lvl: 3 });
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
  fx({ type: 'base', bk: k, n: BASES[k].n, first, lvl: 4 }); crewCheck(S); ensureLinePilots(S); bxV++; return true;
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
    b.rt[i] += dt * spdMul(S) * X.spd / (CFG.rTime * visK());
    while (b.rt[i] >= 1) {
      const r = route(S, b, i, now); let trip = r.trip; { const lb = S.v71o && S.v71o.lb, lk = b.k * 10 + i; if (lb && lb[lk]) { trip = fin(trip * lb[lk]); delete lb[lk]; } }
      if (wl) { const x = fin(trip * (CFG.wx.mul - 1)); trip = fin(trip + x); w.bl[i] = Math.max(0, (w.bl[i] || 0) - x); } // fenêtre météo : ×3, l'attente est rendue
      b.rt[i] -= 1; b.cash = fin(b.cash + trip); b.earned = fin(b.earned + trip); S.life = fin(S.life + trip); // v7.4 : la rotation encaisse directement
      if (events) { events.push({ type: 'trip', base: b.k, i, amount: trip, wx: wl ? CFG.wx.mul : undefined }); if (trip > 0) events.push({ type: 'cash', base: b.k, i, amount: trip }); }
      tripCount(S, b, i); mxAdd(S, b, i, CFG.mx.fhTrip * visK());
      if (!b.mr[i] || X.nochef[i]) { b.rr[i] = 0; b.rt[i] = 0; break; }
    }
  }
  // v7.4 : plus de minibus ni d'accueil ; d'anciens passagers en attente (arrêts, file de l'accueil) sont encaissés
  let left = 0; for (let i = 0; i < 10; i++) if (b.rs[i] > 0) { left = fin(left + b.rs[i]); b.rs[i] = 0; }
  if (b.ts > 0) { left = fin(left + b.ts); b.ts = 0; } b.trun = 0; b.tt = 0;
  if (left > 0) { b.cash = fin(b.cash + left); b.earned = fin(b.earned + left); S.life = fin(S.life + left); if (events) events.push({ type: 'cash', base: b.k, i: 0, amount: left }); }
}
function tick(S, dt, events) {
  const now = Date.now(); curS = S;
  if (!(dt >= 0) || dt > 3600) dt = 0; // pas de temps absurde (NaN, négatif, énorme)
  S.playT = (S.playT || 0) + dt;
  for (const b of S.bases) if (b.open) tickBase(S, b, dt, now, b.k === S.cur ? events : null);
  syncLife(S); refillContracts(S, now); updAchT(S); sarTick(S, dt, now);
  mxTick(S, now); aogTick(S, dt, now); wxTick(S, dt, now); ferTick(S, now);
  evTick(S, dt, now); idTick(S, now); crewTick(S, dt, now); briefTick(S, now); jalonTick(S, now); dripTick(S, dt, now); recTick(S, dt, now);
  progTick(S, now); campTick(S, now); v7Tick(S, dt, now); coTick(S, dt, now); duelTick(S, now);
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
// gains pendant l'absence (v6) : chaque base ouverte rapporte. Base gérée (v7.4 : au moins une ligne avec chef) : lignes avec chef à 100 %,
// lignes sans chef à 50 % ; base non gérée : 50 % de son goulot. Rapport détaillé par base pour l'écran de retour.
// renvoie {sec, asked, capped, gains:[{k, n, amount, rate, part, trips, lines, managed}], total, totL, best, xp, text:[...]} (gains ≥ 0, jamais ∞)
function offline(S, sec, now) {
  curS = S; now = now || Date.now(); const asked = Math.max(0, +sec || 0); sec = Math.min(asked, offCap(S)); const out = []; let total = 0, totL = -Infinity, best = -1, bestG = 0, trips = 0;
  for (const b of S.bases) {
    if (!b.open || !(sec > 0)) continue;
    const ref = now + 1e12, managed = anyChef(b); let r = 0, tr = 0, ln = 0;
    for (let i = 0; i < 10; i++) if (b.rl[i]) { const x = route(S, b, i, ref); const k = b.mr[i] ? 1 : 0.5; r = fin(r + x.rate * k); tr += k * sec / x.Te; ln++; }
    const part = managed ? 1 : 0.5; // étiquette « mi-régime » seulement
    const nbo = nightBonusOf(S, b), nf = nbo > 0 ? nightFrac(b.k, now - sec * 1000, now) : 0; // vol de nuit : part de nuit de l'absence
    const rate = fin(r); // -59 : sans chef, la ligne rapporte 50 % (k ci-dessus), une seule fois — plus 25 %
    const g = fin(rate * sec * (1 + nbo * nf));
    if (g > 0) { out.push({ k: b.k, n: BASES[b.k].n, amount: g, rate, part, trips: Math.floor(tr), lines: ln, managed, night: nf > 0 });
      total = fin(total + g); totL = lgAdd(totL, g); trips += Math.floor(tr); if (g > bestG) { bestG = g; best = b.k; } }
  }
  const text = out.map(o => o.n + ' : ' + fmt(o.trips) + ' vols, +' + eur(o.amount) + (o.part < 1 ? ' (à mi-régime)' : ''));
  if (asked >= CFG.ret.min && !S.ret && S.tuto) { S.ret = retMake(S, asked); S.retAt = S.playT || 0; } // v7 : colis de retour (absence > 1 h)
  return { sec, asked, capped: asked > sec, gains: out, total, totL, best, trips, text, gift: S.ret ? Object.assign({}, S.ret) : null };
}
function applyOffline(S, res, mul) {
  if (!res || !Array.isArray(res.gains)) return { mx: [] }; mul = Math.min(Math.max(+mul || 1, 0), 10);
  for (const o of res.gains) { const b = S.bases[o.k]; if (b) addCash(S, b, fin(o.amount * mul)); } syncLife(S);
  // carnet technique : heures de vol des étapes gérées ; avec chef mécanicien, les visites dues sont faites (XP seulement)
  const mx = []; if (res && res.sec > 0 && !res.mxDone) { res.mxDone = 1; for (const b of S.bases) if (b.open && anyChef(b)) { mxAccrue(S, b, res.sec); mx.push(...mxOffline(S, b, res.sec)); } }
  if (S.crew && res.sec > 0) for (const id in S.crew) { const m = S.crew[id]; if (m) m.fat = Math.max(0, (m.fat || 0) - res.sec * 0.01); } bxV++;
  const gift = S.ret ? retClaim(S) : null; // v7 : le colis de retour est ouvert avec l'encaissement
  return { mx, gift };
}

// ===================== MÉTA : LINGOTS, RANG, CONTRATS, BOUTIQUE =====================
function cnt(S, k, n) { if (!S.cnt) S.cnt = {}; S.cnt[k] = (S.cnt[k] || 0) + n; }
// v7.1 (A10) : lingots ÷3 environ. Sources « annoncées à l'avance » (données CFG déjà rééchelonnées au chargement, cf. ING_PRE) : montant exact ;
// autres sources : n × CFG.ingK, la fraction est gardée (S.ingFr) et versée plus tard : jamais rien de perdu.
function award(S, n, why) { n = +n || 0; if (!(n > 0)) return 0;
  if (!ING_PRE[why] && CFG.ingK > 0 && CFG.ingK < 1) { const fr = (+S.ingFr >= 0 && +S.ingFr < 1 ? +S.ingFr : 0) + n * CFG.ingK; n = Math.floor(fr + 1e-9); S.ingFr = Math.max(0, fr - n); }
  n = Math.floor(n); if (!(n > 0)) return 0; S.ing = fin((S.ing || 0) + n); S.ingTot = fin((S.ingTot || 0) + n); fx({ type: 'ing', n, why, lvl: n >= 10 ? 2 : n >= 3 ? 1 : 0 }); return n; }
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
function ctIncome(S, b) { const r = refIncome(S, b); return fullyManaged(b) ? r : r * (anyChef(b) ? 0.6 : 0.3); }
const nice = x => { if (x < 10) return Math.max(1, Math.round(x)); const p = 10 ** Math.floor(Math.log10(x)) / 10; return Math.round(x / p) * p; };
const rnd = (a, b) => a + Math.random() * (b - a);
const STAGE_N = { s: 'le minibus', t: 'l\'accueil passagers' }; // anciens contrats (retirés à la migration v7.4)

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
  if (c.id > 3 && (S.rank || 1) >= 3 && Math.random() < 0.35) { c.rv = Math.round(T * 2.2); c.rv0 = c.rv; } // tranche D : la rivale guette ce contrat (délai en secondes de jeu, affiché)
  c.rw = c.rw || ingQ(CFG.ctIng + Math.floor(T / 240) + Math.floor((S.rank || 1) / 12));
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
  { const opts = []; b.rl.forEach((L, i) => { if (L) opts.push(['r', i]); }); // v7.4 : plus d'accueil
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
    cand.sort((x, y) => x - y);
    let k = 0, sum = 0; for (const c of cand) { if (sum + c > b.cash + I * T * 1.2 || k >= 3) break; sum += c; k++; }
    if (k) C.push(['hire', 3, { goal: k, T }]); }
  { const no = openRoutes(b); if (no < maxRoutes(b) && routeOpenCost(b, no) <= b.cash + I * 480) C.push(['open', 4, { goal: 1, T: 300 }]); }
  if (presCost(b) <= b.cash + I * 600) C.push(['pres', 5, { goal: 1, T: 420, rw: CFG.ctIng + 5 + Math.floor((S.rank || 1) / 5) }]);
  C.push(['vip', 1.2, { goal: Math.random() < 0.5 ? 1 : 2, T: 200 }]);
  { const chefs = b.mr.filter(x => x).length; if (chefs >= 2) C.push(['boost', 1.2, { goal: Math.min(3, chefs), T: 120 }]); }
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
  cnt(S, 'ct', 1); if (c.rv > 0) { coFix(S); S.co.rival.beaten++; repAdd(S, 1, 'Contrat défendu'); } else repAdd(S, 0.6, 'Contrat rempli'); S.ct.splice(idx, 1);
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
// ----- v7.7 : bureau de change (argent de la base courante -> lingots) -----
// 1 lingot coûte 45 min de revenus de référence de la base COURANTE (plancher 2000×baseF, comme cashPack : au tout début,
// refIncome ≈ 1,43×baseF/s donne ≈ 3 857×baseF, le plancher ne sert que si les revenus de référence s'effondrent).
// La valise vend 4 h de revenus pour 8 lingots (1 lingot ≈ 30 min) : à 45 min puis ×1,6 par échange du jour, aucun
// arbitrage valise -> change -> valise n'est possible. Le compteur du jour est GLOBAL (changer de base ne le remet pas
// à zéro) et le coût suit les revenus de la base où l'on paie, avec son argent : pas de farm sur une vieille base riche
// au-delà du plafond quotidien. Reset au changement de jour calendaire LOCAL (now injectable pour l'UI/tests).
const exchDay = now => { const d = new Date(now); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const exchN = (S, now) => (isObj(S.exch) && S.exch.day === exchDay(now) ? Math.max(0, Math.min(CFG.exch.cap, Math.floor(+S.exch.n || 0))) : 0);
// -> {cost, ing:1, n (échanges déjà faits aujourd'hui), cap, nextCost (null si le prochain serait au-delà du plafond), ref, can} ; ne modifie pas S
function exchangeInfo(S, now) {
  S = S || curS; now = now || Date.now(); const b = S.bases[S.cur], ref = refIncome(S, b), n = exchN(S, now);
  const base = fin(Math.max(CFG.exch.floor * CFG.baseF[b.k], ref * CFG.exch.sec));
  const cost = fin(base * CFG.exch.grow ** n);
  return { cost, ing: 1, n, cap: CFG.exch.cap, nextCost: n + 1 < CFG.exch.cap ? fin(base * CFG.exch.grow ** (n + 1)) : null, ref, can: !!(b.open && n < CFG.exch.cap && b.cash >= cost) };
}
// échange 1 lingot contre le coût du moment, prélevé sur la caisse de la base courante ; true si fait, false sans aucun effet sinon
function exchangeGold(S, now) {
  if (!S || !Array.isArray(S.bases) || !S.bases[S.cur]) return false;
  now = now || Date.now(); const info = exchangeInfo(S, now); if (!info.can) return false;
  const b = S.bases[S.cur];
  b.cash = fin(b.cash - info.cost);
  S.ing = fin((S.ing || 0) + 1); S.ingTot = fin((S.ingTot || 0) + 1); // pas award() : son facteur ingK (÷3) ne s'applique pas à un achat
  S.exch = { day: exchDay(now), n: info.n + 1 }; cnt(S, 'exch', 1);
  fx({ type: 'exch', bk: b.k, cost: info.cost, ing: 1, n: info.n + 1, cap: info.cap, lvl: 1 });
  return true;
}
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
const livById = id => LIV_BY[id] || (typeof id === 'string' && /^my[1-6]$/.test(id) ? myLivGet(id) : null) || null; // v7 : livrées de l'atelier (my1..my6)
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
  z.n = (z.n || 0) + 1; z.dayN++; cnt(S, 'sar', 1); repAdd(S, 2, 'Sauvetage réussi');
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
const mxOpen = (b, k) => k === 10 ? false : !!(b.rl && b.rl[k]); // v7.2 : l'appareil 10 (ancien minibus) n'existe plus
const mxNextAt = (b, k) => (((b.mxN && b.mxN[k]) || 0) + 1) * CFG.mx.intv + ((b.mxExt && b.mxExt[k]) || 0);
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
  const on = t > now, solo = k === 10 || tiers(b.rl[k] || 0, CFG.heliAt) <= 1; // v7.7 : solo reste ÉCONOMIQUE (heliAt, pause jusqu'au niveau 10) pour ne pas changer les revenus, même si 2 appareils sont visibles dès le niveau 5
  return { on, pause: on && solo && now - (b.mxS[k] || 0) < CFG.mx.pauseMax * 1000, mul: 1 };
}
const mxBays = b => { let n = 0; if (b.mxT) for (let k = 0; k < MXK; k++) if (b.mxT[k] > 0) n++; return n; };
// étape à l'atelier (-1 : aucune)
function mxBusy(b) { if (b && b.mxT) for (let k = 0; k < MXK; k++) if (b.mxT[k] > 0) return k; return -1; }
function mxAdd(S, b, k, h) { if (!b.fh || !(h > 0)) return; b.fh[k] += h; S.fhTot = (S.fhTot || 0) + h; }
const refIncCache = (S, b) => { const key = bxV + ':' + Math.floor(Date.now() / 1000) + ':' + b.k;
  if (refIncCache._k !== key || refIncCache._S !== S) { refIncCache._k = key; refIncCache._S = S; refIncCache._v = refIncome(S, b); } return refIncCache._v; };
const partCost = (S, b, k) => { const kind = mxKind(((b.mxN && b.mxN[k]) || 0) + 1), f = kind.id === 'gv' ? 8 : kind.id === 'v500' ? 3 : 1;
  return fin(Math.max(200 * CFG.baseF[b.k], refIncCache(S, b) * CFG.mx.parts.prem.costSec) * f); };
const aogCost = (S, b) => fin(Math.max(300 * CFG.baseF[b.k], refIncCache(S, b) * CFG.mx.aog.repairSec));
// les mécaniciens de la base réduisent le risque de panne (effet chiffré affiché dans le planning)
const aogRiskK = (S, b) => Math.max(0.3, 1 - 0.05 * crewLvJob(S, b.k, 'meca'));
function mxStartIn(S, b, k, now, auto, part) {
  const kind = mxKind(b.mxN[k] + 1), fast = (b.mxFast || 0) > now ? 0.25 : 1, prem = !auto && part === 'prem', dur = kind.dur * (prem ? CFG.mx.parts.prem.durK : 1) * (auto ? CFG.mx.autoSlow : 1) * crewMxK(S, b) * fast * Math.max(0.4, 1 - 0.08 * extLv(b, 'atl')) * 0.94 ** baseUpLv(b, 'hang') * (1 - 0.1 * licL(S, 'p145')) * (S.v71 && crewQAt(S, b.k, 'b1') ? 0.85 : 1);
  if (fast < 1) { b.mxFast = 0; b.mxP = 1; } // arrivage de pièces : visite express et bonus +0,25
  b.mxS[k] = now; b.mxT[k] = now + dur * 1000; b.mxK[k] = kind.id; b.mxA[k] = auto ? 1 : 0; if (!b.mxPart) b.mxPart = Array(MXK).fill(''); b.mxPart[k] = prem ? 'prem' : 'std'; if (b.aog) b.aog[k] = 0;
  fx({ type: 'mxStart', bk: b.k, k, kind: kind.id, name: kind.n, dur, auto: !!auto, part: b.mxPart[k] });
  return { bk: b.k, k, kind: kind.id, name: kind.n, dur, end: b.mxT[k], auto: !!auto, part: b.mxPart[k] };
}
// lancer une visite due sur la base affichée (gratuit) ; renvoie {bk, k, kind, name, dur, end, auto} ou false
function mxStart(S, k, now, part) {
  now = now || Date.now(); const b = S.bases[S.cur]; k = Math.floor(+k);
  if (!b || !b.open || !b.mxT || !(k >= 0 && k < MXK) || !mxDue(b, k) || mxBays(b) >= CFG.mx.bays) return false;
  if (part === 'prem') { const c = partCost(S, b, k); if (!(b.cash >= c)) return false; b.cash = fin(b.cash - c); cnt(S, 'mxPrem', 1); }
  cnt(S, 'mxMan', 1); return mxStartIn(S, b, k, now, false, part);
}
function mxDone(S, b, k, off) {
  const kind = mxKindById(b.mxK[k]) || mxKind(b.mxN[k] + 1), man = !b.mxA[k];
  const prem = !!(b.mxPart && b.mxPart[k] === 'prem'); b.mxN[k]++; b.mxB[k] = Math.max(1, kind.mul) + (b.mxP ? 0.25 : 0) + (S.v71 && crewQAt(S, b.k, 'b2') ? 0.1 : 0) + (prem ? CFG.mx.parts.prem.bonus : 0); if (b.mxTap) b.mxTap[k] = 0; b.mxP = 0; b.mxT[k] = 0; if (!b.mxExt) b.mxExt = Array(MXK).fill(0); b.mxExt[k] = prem ? CFG.mx.parts.prem.ext : 0; if (b.mxPart) b.mxPart[k] = ''; if (b.aog) b.aog[k] = 0;
  if (S.crew) for (const id in S.crew) { const d = CREW_BY[id]; if (d && d.job === 'meca' && S.crew[id].bk === b.k) crewGainXp(S, id, 10); } b.mxS[k] = 0; b.mxK[k] = ''; b.mxA[k] = 0;
  addXp(S, kind.xp); const ing = man && !off ? award(S, kind.ing, 'mx') : 0;
  if (man && !off) repAdd(S, prem ? 0.8 : 0.4, prem ? 'Pièces premium' : 'Visite à l\'heure'); // tranche D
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
// risque de panne (AOG) : seulement en jeu, seulement après de longues heures de retard annoncées ;
// la ligne s'arrête 2 min (ou réparation express payée), aucun argent perdu, rien pendant l'absence
function aogTick(S, dt, now) {
  if (!(dt > 0)) return;
  for (const b of S.bases) {
    if (!b.open || !b.fh) continue; if (!b.aog) b.aog = Array(MXK).fill(0);
    for (let k = 0; k < 10; k++) {
      if (!b.rl[k] || b.mxT[k] > 0 || b.aog[k] > now) continue;
      const over = b.fh[k] - mxNextAt(b, k);
      if (over < CFG.mx.aog.from) continue;
      const p = CFG.mx.aog.rate * (1 + over / 100) * aogRiskK(S, b) * dt;
      if (Math.random() < p) { b.aog[k] = now + CFG.mx.aog.dur * 1000; bxV++; cnt(S, 'aog', 1); repAdd(S, -2, 'Panne · attente');
        fx({ type: 'aog', bk: b.k, k, name: BASES[b.k].routes[k], dur: CFG.mx.aog.dur, cost: aogCost(S, b), lvl: 2 }); }
    }
  }
}
// réparation express d'une panne AOG : payée en caisse, la visite due reste à faire (lancée si l'atelier est libre)
function aogRepair(S, bk, k, now) {
  S = S || curS; now = now || Date.now(); bk = bkOf(S, bk); k = Math.floor(+k); const b = S.bases[bk];
  if (!b || !b.open || !(k >= 0 && k < 10) || !b.aog || !(b.aog[k] > now)) return { ok: false, txt: '' };
  const c = aogCost(S, b); if (!(b.cash >= c)) return { ok: false, txt: 'Caisse insuffisante : ' + eur(c) };
  b.cash = fin(b.cash - c); b.aog[k] = 0; bxV++; cnt(S, 'aogFix', 1); repAdd(S, 1, 'Réparation rapide');
  let started = false;
  if (mxDue(b, k) && mxBays(b) < CFG.mx.bays) { mxStartIn(S, b, k, now, false, 'std'); started = true; }
  fx({ type: 'aogFix', bk, k, started, lvl: 1 });
  return { ok: true, started, txt: started ? 'Réparé : visite lancée tout de suite' : 'Réparé : la ligne repart, visite toujours due' };
}
// heures de vol accumulées en sec secondes par les étapes gérées (absence, simulation)
function mxAccrue(S, b, sec) {
  if (!b.fh || !(sec > 0)) return;
  for (let i = 0; i < 10; i++) if (b.rl[i] && b.mr[i]) mxAdd(S, b, i, sec * spdMul(S) / CFG.rTime * CFG.mx.fhTrip);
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
  Object.assign(w, { kind: kd.n, id: kd.id, ph: 'front', left: Math.round(rnd(CFG.wx.frontMin, CFG.wx.frontMax) * (S.v71 && crewQAt(S, b.k, 'ifr') ? 0.7 : 1)), lines: open.slice(0, n).sort((x, y) => x - y), bl: {} }); w.dur = w.left;
  fx({ type: 'wx', phase: 'front', bk: b.k, kind: w.kind, id: w.id, lines: w.lines.slice(), left: w.left }); repAdd(S, -0.8, 'Retard météo');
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
  if (!b) return 1; S = S || curS; const ln = licL(S, 'nuit'), xn = extLv(b, 'nui'), nb = nightBonusOf(S, b); if (!nb && !ln && !xn) return 1; now = now || Date.now(); if (now > Date.now() + 1e11) return 1;
  return nightK(S, b.k, now) > 0.5 ? (1 + nb + 0.15 * ln) * (1 + 0.2 * xn) : 1;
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
  if (S) { crewApply(S, b, x); decoApply(S, b, x); shopExtApply(S, b, x); idPerm(S, b, x); extApply(S, b, x); licApply(S, b, x); v7Perm(S, b, x); if (!ref) { idApply(S, b, x, now); evApply(S, b, x, now); v7Temp(S, b, x, now); } x.all *= repMul(S, ref) * fuelMul(S, now, ref); } // tranche D : réputation et carburant, modestes, jamais punitifs hors-ligne (ref)
  if (!ref && b.aog) for (let i = 0; i < 10; i++) if (b.aog[i] > now) x.pause[i] = true; // panne AOG : ligne au sol le temps de la réparation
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
  { id: 'chaleur', n: 'La chaleur', d: 'Heure dorée à l\'aube et au crépuscule (lignes ×1,5) ; au-delà de 45 °C, recettes au ralenti (×0,8).' },
  { id: 'releve', n: 'Relève offshore', d: 'État de mer 1 à 7 (toutes les 3 h) : mer calme = plateformes ×1,4, mer forte = ×0,75 et secours ×2. Jeudi : jour de relève, recettes ×1,5.' },
  { id: 'depots', n: 'Dépôts de carburant', d: 'Lignes 4 à 10 limitées par l\'autonomie (×0,6) tant qu\'aucun dépôt n\'est construit (×1,25 ensuite). Vent changeant ±30 %.' },
  { id: 'altitude', n: 'Plafond d\'altitude', d: 'Les destinations au-dessus du plafond de la flotte volent en charge réduite (×0,5). Posé au sommet de l\'Everest à 9 000 m.' },
  { id: 'aurores', n: 'Aurores boréales', d: 'La nuit, les aurores attirent les passagers : base ×1,6.' },
  { id: 'ponctuel', n: 'Ponctualité', d: 'Chaque ligne automatisée (chef en poste) rapporte ×1,25.' },
  { id: 'photo', n: 'Tourisme photo', d: 'De 8 h à 18 h, la lumière du canyon remplit les hélicos : base ×1,4.' },
  { id: 'obs', n: 'Observation', d: 'Aube et crépuscule, les animaux sortent : base ×1,5.' },
  { id: 'cyclone', n: 'Saison cyclonique', d: 'Beau temps : base ×1,25. Jour de cyclone : ×0,7, secours ×2.' },
  { id: 'distances', n: 'Longues distances', d: 'Le fret lointain paie très bien : lignes fret ×1,5.' }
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
    else if (t >= 45) Object.assign(o, { label: 'Chaleur extrême · ' + t + ' °C', txt: 'Chaleur écrasante : recettes au ralenti ×0,8', tone: 'neg', mul: 0.8 });
    else Object.assign(o, { label: t + ' °C', txt: 'Conditions normales', tone: 'neutral', mul: 1 });
  } else if (bk === 3) {
    const s = seaState(now), thu = localDate(3, now).getUTCDay() === 4; o.v = s; o.extra = { sea: s, releve: thu };
    const nm = ['', 'calme', 'belle', 'peu agitée', 'agitée', 'forte', 'très forte', 'grosse'][s];
    if (s <= 3) Object.assign(o, { label: 'Mer ' + nm + ' (' + s + '/7)', txt: 'Appontages faciles : plateformes ×1,4', tone: 'pos', mul: 1.4 });
    else if (s <= 5) Object.assign(o, { label: 'Mer ' + nm + ' (' + s + '/7)', txt: 'Appontages normaux', tone: 'neutral', mul: 1 });
    else Object.assign(o, { label: 'Mer ' + nm + ' (' + s + '/7)', txt: 'Pont d\'envol limite : plateformes ×0,75, secours ×2', tone: 'neg', mul: 0.75 });
    if (thu) { o.txt += ' · Jour de relève : recettes ×1,5'; if (o.tone === 'neutral') o.tone = 'pos'; }
  } else if (bk === 4) {
    const w = patWind(now), nd = b ? CFG.dep.from - 0 : 0; let built = 0, need = 0;
    if (b) for (let i = CFG.dep.from; i < 10; i++) if (b.rl[i]) { need++; if (b.dep && b.dep[i]) built++; }
    o.v = w; o.extra = { wind: w, depots: built, need, n: nd };
    Object.assign(o, { label: 'Vent ' + (w >= 1 ? 'portant' : 'de face') + ' ×' + frNum(w, 2) + ' · dépôts ' + built + '/' + need, txt: need > built ? 'Construis des dépôts : lignes lointaines ×0,6 sans dépôt' : 'Toutes les lignes ravitaillées (×1,25)', tone: w >= 1 ? 'pos' : 'neg', mul: w });
  } else if (bk === 5) {
    const c = ceilM(b); let low = 0; if (b) for (let i = 0; i < 10; i++) if (b.rl[i] && CFG.alt.m[i] > c) low++;
    o.v = c; o.extra = { ceil: c, low, everest: !!(S && S.everest), next: b && (b.ceil || 0) < CFG.alt.max ? CFG.alt.cost[b.ceil || 0] : null };
    Object.assign(o, { label: 'Plafond ' + grpInt(c) + ' m', txt: low ? low + ' ligne' + (low > 1 ? 's' : '') + ' en charge réduite (×0,5)' : (S && S.everest ? 'Sommet de l\'Everest conquis' : 'Toute la flotte vole à pleine charge'), tone: low ? 'neg' : 'pos', mul: low ? 0.5 : 1 });
  } else if (bk === 6) {
    const nuit = nightK(S, 6, now) > 0.5; o.v = nuit ? 1 : 0;
    Object.assign(o, nuit ? { label: 'Aurores boréales', txt: 'Nuit d\'aurores : base ×1,6', tone: 'pos', mul: 1.6 } : { label: 'Jour islandais', txt: 'Les aurores reviennent la nuit (×1,6)', tone: 'neutral', mul: 1 });
  } else if (bk === 7) {
    let n = 0; if (b) for (let i = 0; i < 10; i++) if (b.rl[i] && b.mr[i]) n++;
    o.v = n; Object.assign(o, { label: 'Ponctualité · ' + n + ' ligne' + (n > 1 ? 's' : '') + ' auto', txt: 'Lignes automatisées ×1,25', tone: n ? 'pos' : 'neutral', mul: n ? 1.25 : 1 });
  } else if (bk === 8) {
    const h = localHour(8, now), jour = h >= 8 && h < 18; o.v = jour ? 1 : 0;
    Object.assign(o, jour ? { label: 'Lumière du canyon', txt: 'Tourisme photo : base ×1,4', tone: 'pos', mul: 1.4 } : { label: 'Canyon au repos', txt: 'La lumière revient à 8 h (×1,4)', tone: 'neutral', mul: 1 });
  } else if (bk === 9) {
    const h = localHour(9, now), actif = (h >= 5 && h < 8) || (h >= 17 && h < 20); o.v = actif ? 1 : 0;
    Object.assign(o, actif ? { label: 'Animaux actifs', txt: 'Observation : base ×1,5', tone: 'pos', mul: 1.5 } : { label: 'Savane calme', txt: 'Aube et crépuscule : base ×1,5', tone: 'neutral', mul: 1 });
  } else if (bk === 10) {
    const cyc = cycloneDay(now); o.v = cyc ? 1 : 0;
    Object.assign(o, cyc ? { label: 'Cyclone', txt: 'Vols réduits ×0,7 · secours ×2', tone: 'neg', mul: 0.7 } : { label: 'Beau temps', txt: 'Mer turquoise : base ×1,25', tone: 'pos', mul: 1.25 });
  } else if (bk === 11) {
    o.v = 1; Object.assign(o, { label: 'Longues distances', txt: 'Lignes fret ×1,5', tone: 'pos', mul: 1.5 });
  }
  return o;
}
const cycloneDay = now => { const m = localDate(10, now).getUTCMonth() + 1; return m >= 6 && m <= 11 && hash01('cyc' + dayKey(10, now)) < 0.16; }; // Caraïbes : ~1 jour sur 6 en saison
const ceilM = b => CFG.alt.ceil0 + CFG.alt.step * Math.min(CFG.alt.max, (b && b.ceil) || 0);
// permanents : dépôts (Patagonie), plafond (Himalaya), rachat de créneaux (événement)
function idPerm(S, b, x) {
  if (b.k >= 6) for (let i = 0; i < 10; i++) { const tm = CFG.typeMul[missionType(b.k, i)]; if (tm) x.r[i] *= tm; } // tranche C : fret/médical/eau/offshore/VIP rapportent un peu plus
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
  else if (k === 2) { const h = localHour(2, now); if ((h >= 5 && h < 8) || (h >= 17 && h < 20)) for (let i = 0; i < 10; i++) x.r[i] *= 1.5; else if (dubaiTemp(now) >= 45) x.t *= 0.8; }
  else if (k === 3) { const s = seaState(now), m = s <= 3 ? 1.4 : s <= 5 || licL(S, 'ifr') ? 1 : 0.75; for (const i of CFG.plat) x.r[i] *= m; if (s >= 6) x.sar *= 2; if (localDate(3, now).getUTCDay() === 4) x.t *= 1.5; } // v7.4 : x.t = recettes de la base
  else if (k === 4) x.spd *= licL(S, 'mont') >= 2 ? Math.max(1, patWind(now)) : patWind(now);
  else if (k === 6) { if (nightK(S, 6, now) > 0.5) x.all *= 1.6; }
  else if (k === 7) { for (let i = 0; i < 10; i++) if (b.mr[i]) x.r[i] *= 1.25; }
  else if (k === 8) { const h = localHour(8, now); if (h >= 8 && h < 18) x.all *= 1.4; }
  else if (k === 9) { const h = localHour(9, now); if ((h >= 5 && h < 8) || (h >= 17 && h < 20)) x.all *= 1.5; }
  else if (k === 10) { if (cycloneDay(now)) { x.all *= 0.7; x.sar *= 2; } else x.all *= 1.25; }
  else if (k === 11) { for (let i = 0; i < 10; i++) if (missionType(11, i) === 'cargo') x.r[i] *= 1.5; }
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
// v7.7 : negRank 6 -> 4 (négatifs et choix dès le rang 4) ; pity/negCool/shield inchangés. Hors-ligne : evTick n'est
// appelé que par tick() (temps de jeu, dt plafonné, suspension > 2 s = minuteurs décalés), evSpawn vise la base
// affichée, et offline() ne déclenche aucun événement : aucun négatif ne peut punir pendant une absence.
CFG.ev = { first: 150, gapMin: 240, gapMax: 540, unlockRank: 3, negRank: 4, negShare: 0.48, choiceShare: 0.22, pity: 2, negCool: 120, accept: 45, holdMs: 1600, xp: 25, recent: 5 };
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
const negDur = (S, sec) => sec * 0.9 ** upL(S, 'radio'); // v7.7 : radio sans plafond, effet qui continue en douceur
const tt = (v, bk) => Array.isArray(v) ? v[bk] || v[0] : v;
// gabarits pour les effets simples
const runFor = (c, now, sec) => { c.st = 'run'; c.end = now + sec * 1000; c.dur = sec; };
// catalogue : {id, tone, w, bases (null = toutes), minRank, title, text ({ligne}, {ligne2}), scene (ce que le décor montre), acts {act: libellé},
//   pick (ligne : rand|weak|best|plat), cond(S, b, now), start(S, c, b, now), act(S, c, b, act, now, i) -> résultat | false, end(S, c, b, now), tick(S, c, b, now)}
const EVD = [
  // ---------------- POSITIFS ----------------
  { id: 'gala', tone: 'pos', w: 3, title: T6(['Gala à Monaco', 'Coupe du monde de ski', 'Grand Prix de Dubaï', 'Relève d\'équipage géante', 'Croisière expédition', 'Fenêtre de sommet']), text: 'Toute la ville veut voler ! Base ×2 pendant 2 min.', scene: 'Foule et banderoles au bord des aires, projecteurs, halo doré sur la base', acts: {},
    start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'all', 2, 120, -1, now); } },
  { id: 'salon', tone: 'pos', w: 2, title: 'Salon de l\'hélicoptère', text: 'Les visiteurs se pressent sur les aires : recettes ×3. Touche un hélico 5 fois pour prolonger.', scene: 'Stands et kakémonos au bord des aires, file de visiteurs', acts: { tap: 'Touche un hélico (5)' }, need: 5,
    start(S, c, b, now) { runFor(c, now, 60); evM(S, c, 't', 3, 60, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; c.end += 30000; for (const m of S.evm) if (m.uid === c.uid) m.until += 30000; bxV++; return { txt: '+30 s de salon', xp: 15 }; } return { tap: c.got }; } },
  { id: 'ventarr', tone: 'pos', w: 2, title: 'Vent arrière', text: 'Rotors légers, vols express : hélicos ×1,4 pendant 2 min.', scene: 'Manches à air tendues dans le sens du vol, traînées sur les rotors', acts: {},
    cond: (S, b) => !(S.wx && S.wx[b.k] && S.wx[b.k].ph === 'front'), start(S, c, b, now) { runFor(c, now, 120); evM(S, c, 'spd', 1.4, 120, -1, now); } },
  { id: 'paquebot', tone: 'pos', w: 2, title: T6(['Paquebot en escale', 'Car de touristes', 'Croisière de luxe', 'Navire de relève', 'Navire d\'expédition', 'Groupe de trekkeurs']), text: '300 passagers débarquent à {ligne} : recettes ×2 pendant 3 min ; touche l\'hélico pour embarquer un groupe de plus.', scene: 'Grand navire (ou autocar) près de l\'hélisurface {ligne}, longue file de passagers', acts: { tap: 'Embarquer un groupe' }, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 180); addCash(S, b, fin(evR(S, b) * 240)); evM(S, c, 't', 2, 180, -1, now); },
    act(S, c, b, a) { if (a !== 'tap' || c.done) return false; c.done = 1; return { txt: 'Groupe embarqué', xp: 10 }; } },
  { id: 'pieces', tone: 'pos', w: 1.5, title: 'Arrivage de pièces', text: 'Le magasin est plein : la prochaine visite d\'entretien dure 4 fois moins longtemps et rapporte +0,25.', scene: 'Camion de livraison devant le hangar, caisses de pièces sur palettes', acts: {},
    cond: (S, b) => (S.rank || 1) >= 5, start(S, c, b, now) { runFor(c, now, 600); b.mxFast = now + 600000; } },
  { id: 'presse', tone: 'pos', w: 2, title: 'Reportage télé', text: 'Les caméras sont là : VIP ×3 pendant 4 min.', scene: 'Camion régie avec parabole, caméra sur trépied et journaliste près de la piste', acts: {},
    start(S, c, b, now) { runFor(c, now, 240); evM(S, c, 'vip', 3, 240, -1, now); fx({ type: 'vipNow', bk: b.k, lvl: 1 }); } },
  { id: 'aide', tone: 'pos', w: 1.5, title: 'Aide régionale à l\'emploi', text: 'Embauches subventionnées : améliorations −30 % pendant 3 min.', scene: 'Panneau « On recrute » au bord des aires, candidats avec CV', acts: {},
    start(S, c, b, now) { runFor(c, now, 180); evM(S, c, 'cost', 0.7, 180, -1, now); } },
  { id: 'renfort', tone: 'pos', w: 2, title: 'Pilote en renfort', text: 'Une pilote chevronnée en renfort : {ligne} ×5 pendant 2 min.', scene: 'Pilote en combinaison, casque sous le bras, rejoint l\'hélisurface {ligne}', acts: {}, pick: 'weak',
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
  { id: 'cannes', tone: 'pos', w: 1, bases: [0], title: 'Montée des marches', text: 'Soirée de gala au Palais : {ligne} ×3 et VIP ×2 pendant 2 min.', scene: 'Tapis rouge, photographes et flashs près de l\'aire {ligne}', acts: {},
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
  { id: 'creve', special: 1, tone: 'neg', w: 1.5, title: 'Crevaison du minibus', text: 'Roue de secours en cours : minibus ×0,25. Touche 10 fois le minibus (cric).', scene: 'Minibus sur cric, roue posée au sol, chauffeur avec clé en croix', acts: { tap: 'Cric (10)' }, need: 10,
    start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 'sspd', 0.25, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; c.end = now; return { xp: 25, txt: 'Roue changée !' }; } return { tap: c.got }; } },
  { id: 'tapis', tone: 'neg', w: 1.5, title: 'Tapis à bagages en panne', text: 'Les bagages n\'avancent plus : recettes ×0,5. Maintiens pour réparer.', scene: 'Tapis à bagages arrêté, valises entassées, voyant orange', acts: { hold: 'Réparer' },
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
  { id: 'sable', special: 1, tone: 'neg', w: 1.5, bases: [2], title: 'Sable dans les filtres', text: 'Le minibus s\'étouffe (×0,5). Maintiens pour changer les filtres.', scene: 'Capot du minibus ouvert, nuage de sable, filtre encrassé posé au sol', acts: { hold: 'Changer les filtres' },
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
  { id: 'assur', tone: 'choice', w: 0.7, title: 'Renouvellement d\'assurance', text: 'Prime à négocier : 5 min de revenus contre 45 min sans contretemps (+1 lingot). Maintiens pour signer.', scene: 'Courtière en tailleur avec tablette au pied de la tour', acts: { hold: 'Signer', no: 'Plus tard' },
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
  { id: 'cortege', tone: 'choice', w: 1, bases: [0, 2], title: 'Visite officielle', text: 'Zone interdite : {ligne} fermée 3 min. Le cortège cherche un appareil : touche pour le transporter (VIP ×5).', scene: 'Cortège de berlines noires et motards au bord des aires, tapis rouge', acts: { ok: 'Transporter le cortège' }, pick: 'rand',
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
// =====================================================================================================
// v7.7 tranche A : MINI-JEUX (mgState, mgDone) — 5 parties courtes, récompenses modestes, attente anti-farm
// Données : S.mg = { cd: {id: fin d'attente ms}, best: {id: meilleur score 0..100}, n: {id: parties jouées} }
// Score : toujours 0..100 (100 = parfait), calculé par l'interface. Récompense proportionnée au score :
// lingots (annoncés, versés tels quels via ING_PRE.mg) + XP, et revenus ×2 quelques minutes si score >= 70.
// L'attente démarre à la fin de la partie, même si le score est bas : impossible d'enchaîner les parties.
// =====================================================================================================
CFG.mg = { games: [
  { id: 'pose',    n: 'Posé de précision',        cd: 30 * 60, ing: [1, 3], xp: [10, 40], x2: 300 },
  { id: 'treuil',  n: 'Treuil de secours',        cd: 45 * 60, ing: [1, 4], xp: [10, 50], x2: 300 },
  { id: 'puiss',   n: 'Contrôle de puissance',    cd: 30 * 60, ing: [1, 3], xp: [15, 60], x2: 0 },
  { id: 'fod',     n: 'Inspection de la piste',   cd: 30 * 60, ing: [1, 3], xp: [10, 40], x2: 0 },
  { id: 'dispatch', n: 'Embarquement des passagers', cd: 60 * 60, ing: [2, 5], xp: [15, 60], x2: 600 }
], x2From: 70 }; // cd = attente en secondes ; ing/xp = [minimum, maximum] selon le score ; x2 = secondes de revenus ×2 si score >= x2From (0 = jamais)
const MG_BY = {}; for (const g of CFG.mg.games) MG_BY[g.id] = g;
function newMg() { return { cd: {}, best: {}, n: {} }; }
// normalise S.mg (sauvegarde ancienne ou corrompue) : seuls les 5 jeux connus, valeurs bornées
function mgFix(S) {
  if (!isObj(S)) return;
  if (!isObj(S.mg)) S.mg = newMg();
  for (const k of ['cd', 'best', 'n']) if (!isObj(S.mg[k])) S.mg[k] = {};
  for (const k of ['cd', 'best', 'n']) for (const id in S.mg[k]) if (!MG_BY[id]) delete S.mg[k][id];
  for (const g of CFG.mg.games) {
    S.mg.cd[g.id] = Math.max(0, num(S.mg.cd[g.id], 0));
    S.mg.best[g.id] = clamp(Math.floor(num(S.mg.best[g.id], 0)), 0, 100);
    S.mg.n[g.id] = Math.max(0, Math.floor(num(S.mg.n[g.id], 0)));
  }
}
// récompense prévue pour un score (sans rien verser) : sert à annoncer le gain avant et après la partie
function mgReward(g, score) {
  const q = clamp(num(score, 0), 0, 100) / 100;
  return { ing: Math.round(g.ing[0] + (g.ing[1] - g.ing[0]) * q),
           xp: Math.round(g.xp[0] + (g.xp[1] - g.xp[0]) * q),
           x2: g.x2 && q * 100 >= CFG.mg.x2From ? g.x2 : 0 };
}
// état des 5 mini-jeux pour l'interface : prêt ou attente restante (secondes), meilleur score, récompense possible
function mgState(S, now) {
  S = S || curS; now = num(now, Date.now()); if (!S) return [];
  mgFix(S);
  return CFG.mg.games.map(g => {
    const wait = Math.max(0, Math.ceil((S.mg.cd[g.id] - now) / 1000));
    return { id: g.id, n: g.n, ready: wait <= 0, wait, cd: g.cd, best: S.mg.best[g.id], played: S.mg.n[g.id],
             ingMin: g.ing[0], ingMax: g.ing[1], xpMin: g.xp[0], xpMax: g.xp[1], x2: g.x2, x2From: CFG.mg.x2From };
  });
}
// fin de partie : verse la récompense selon le score (0..100) et lance l'attente. Refusé si le jeu attend encore.
function mgDone(S, id, score, now) {
  S = S || curS; now = num(now, Date.now());
  const g = MG_BY[id]; if (!S || !g) return { ok: false, why: 'Jeu inconnu', ing: 0, xp: 0, x2: 0, wait: 0 };
  mgFix(S);
  const wait = Math.max(0, Math.ceil((S.mg.cd[id] - now) / 1000));
  if (wait > 0) return { ok: false, why: 'Encore un peu d\'attente avant de rejouer', ing: 0, xp: 0, x2: 0, wait };
  const sc = clamp(Math.round(num(score, 0)), 0, 100), rw = mgReward(g, sc);
  S.mg.cd[id] = now + g.cd * 1000; S.mg.n[id]++; if (sc > S.mg.best[id]) S.mg.best[id] = sc;
  const ing = award(S, rw.ing, 'mg'); addXp(S, rw.xp);
  const x2 = rw.x2 ? grantX2(S, rw.x2, 'mg', now) : 0;
  cnt(S, 'mg', 1); cnt(S, 'mg_' + id, 1); bxV++;
  repAdd(S, sc >= 70 ? 1.5 : sc >= 40 ? 0.5 : -0.5, sc >= 70 ? 'Équipage entraîné' : 'Vol d\'entraînement'); // tranche D
  const parts = ['+' + ing + ' lingot' + (ing > 1 ? 's' : ''), '+' + rw.xp + ' XP'];
  if (rw.x2) parts.push('revenus ×2 pendant ' + Math.round(rw.x2 / 60) + ' min');
  const txt = g.n + ' · score ' + sc + ' sur 100 · ' + parts.join(' · ');
  fx({ type: 'mg', id, score: sc, ing, xp: rw.xp, x2: rw.x2, txt, lvl: sc >= 70 ? 2 : 1 });
  logAdd(S, 'mg', txt, S.cur);
  return { ok: true, id, n: g.n, score: sc, ing, xp: rw.xp, x2: rw.x2, x2Left: x2, best: S.mg.best[id], wait: g.cd, txt };
}

// =====================================================================================================
// ===================== v7.7 TRANCHE D : SYSTÈMES COMPAGNIE ============================================
// Réputation (note passagers, effet modeste), compagnie rivale (contrats guettés, délai affiché,
// récupération possible), carburant fluctuant (stock acheté bas, jamais bloquant), marque de la
// compagnie (nom, blason, couleurs), détail des revenus, mode batterie/qualité.
// Tout avance en temps de JEU (tick) : rien ne punit pendant une absence. Sauvegarde : S.co + S.qlt,
// défauts à la migration, normalisation si corrompu. Effets chiffrés affichés dans Compagnie.
// =====================================================================================================
CFG.co = { rep0: 70, repMid: 60, repK: 0.002, repMin: -0.06, repMax: 0.08, repHome: 65,
  rivalN: 'Mistral Air', rivalWarn: 180, recT: 600, recSec: 60,
  fuelShare: 0.04, fuelCap: 24 * 3600, fuelPacks: [1800, 7200, 28800],
  logos: ['rotor', 'aile', 'montagne', 'vague', 'etoile', 'bouclier'],
  cols: ['#e4580b', '#b3262d', '#1f7fb6', '#1f7a4f', '#7046b0', '#c9a227', '#1d2b44', '#0f9d94'] };
function newCo() { return { rep: { score: CFG.co.rep0, avis: [], n: 0 },
  rival: { taken: 0, beaten: 0, rec: null },
  fuel: { stock: 0, avg: 1, low: 0 },
  brand: { name: '', logo: 'rotor', c1: CFG.co.cols[0], c2: CFG.co.cols[6], set: 0 } }; }
function newQlt() { return { mode: 'beau', anim: 1, pers: 1, part: 1, canv: 3 }; }
function coFix(S) {
  if (!isObj(S)) return null;
  if (!isObj(S.co)) S.co = newCo();
  const co = S.co, d = newCo();
  for (const k in d) if (!isObj(co[k])) co[k] = d[k];
  co.rep.score = clamp(num(co.rep.score, CFG.co.rep0), 0, 100);
  co.rep.n = Math.max(0, Math.floor(num(co.rep.n, 0)));
  co.rep.avis = (Array.isArray(co.rep.avis) ? co.rep.avis : []).filter(a => isObj(a) && typeof a.txt === 'string').slice(0, 5)
    .map(a => ({ txt: a.txt.slice(0, 40), d: clamp(num(a.d, 0), -5, 5) }));
  co.rival.taken = Math.max(0, Math.floor(num(co.rival.taken, 0)));
  co.rival.beaten = Math.max(0, Math.floor(num(co.rival.beaten, 0)));
  const rc = co.rival.rec;
  if (!isObj(rc) || !isObj(rc.c) || !rc.c.t || !(num(rc.left, 0) > 0)) co.rival.rec = null;
  else { rc.left = Math.min(CFG.co.recT, num(rc.left, 0)); rc.cost = Math.max(0, fin(num(rc.cost, 0))); }
  co.fuel.stock = clamp(num(co.fuel.stock, 0), 0, CFG.co.fuelCap);
  co.fuel.avg = clamp(num(co.fuel.avg, 1), 0.5, 2);
  co.fuel.low = co.fuel.low ? 1 : 0;
  const br = co.brand;
  br.name = typeof br.name === 'string' ? br.name.replace(/[<>{}\[\]"\\`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '';
  if (CFG.co.logos.indexOf(br.logo) < 0) br.logo = 'rotor';
  if (CFG.co.cols.indexOf(br.c1) < 0) br.c1 = CFG.co.cols[0];
  if (CFG.co.cols.indexOf(br.c2) < 0) br.c2 = CFG.co.cols[6];
  br.set = br.set ? 1 : 0;
  return co;
}
function qltFix(S) {
  if (!isObj(S)) return null;
  if (!isObj(S.qlt)) S.qlt = newQlt();
  const q = S.qlt;
  if (['beau', 'equilibre', 'batterie', 'perso'].indexOf(q.mode) < 0) q.mode = 'beau';
  for (const k of ['anim', 'pers', 'part']) q[k] = q[k] === undefined ? 1 : (q[k] ? 1 : 0);
  q.canv = [1, 1.5, 2, 3].indexOf(+q.canv) >= 0 ? +q.canv : 3;
  if (q.mode === 'beau' && q.canv < 3) q.canv = 3; // -61 : « Beau » = pleine résolution native (S20 FE : DPR ~2,6, le plafond 2 rendait la scène floue)
  return q;
}
// ----- réputation : 0..100, note /5, effet revenus −6 %..+8 % (0 % à 60) -----
function repMul(S, ref) {
  const co = S && isObj(S.co) ? S.co : null; if (!co || !isObj(co.rep)) return 1;
  const m = 1 + clamp((clamp(num(co.rep.score, CFG.co.rep0), 0, 100) - CFG.co.repMid) * CFG.co.repK, CFG.co.repMin, CFG.co.repMax);
  return ref ? Math.max(1, m) : m; // hors-ligne / référence : jamais de malus
}
function repAdd(S, delta, txt) {
  if (!S || !isObj(S.bases) && !Array.isArray(S.bases)) return 0;
  const co = coFix(S); if (!co) return 0;
  delta = clamp(num(delta, 0), -5, 5); if (!delta) return co.rep.score;
  co.rep.score = clamp(co.rep.score + delta, 0, 100); co.rep.n++;
  if (txt && Math.abs(delta) >= 0.5) { co.rep.avis.unshift({ txt: String(txt).slice(0, 40), d: delta }); co.rep.avis = co.rep.avis.slice(0, 5); }
  bxV++; return co.rep.score;
}
function repState(S) {
  S = S || curS; const co = coFix(S), sc = co.rep.score, mul = repMul(S, false);
  return { score: Math.round(sc), note: Math.round(sc / 20 * 10) / 10, mul, pct: Math.round((mul - 1) * 1000) / 10,
    word: sc >= 85 ? 'Excellente' : sc >= 70 ? 'Très bonne' : sc >= 55 ? 'Bonne' : sc >= 40 ? 'Moyenne' : 'À redresser',
    avis: co.rep.avis.slice(), n: co.rep.n };
}
// ----- carburant : prix déterministe qui bouge, stock en secondes de vol couvertes -----
// Le carburant coûte fuelShare (4 %) des revenus bruts au prix 1,00 €/L. Stock = prix moyen verrouillé.
// Stock vide : prix du jour, jamais bloquant. Hors-ligne : prix neutre 1,00 (ou stock s'il est bas).
function fuelPrice(now) {
  now = num(now, Date.now());
  return clamp(1.05 + 0.28 * Math.sin(now / 2220000) + 0.12 * Math.sin(now / 660000 + 1.7), 0.65, 1.55);
}
function fuelRatio(S, now, ref) {
  const co = S && isObj(S.co) ? S.co : null;
  const stock = co && isObj(co.fuel) ? num(co.fuel.stock, 0) : 0;
  if (stock > 0) { const avg = clamp(num(co.fuel.avg, 1), 0.5, 2); return ref ? Math.min(avg, 1) : avg; }
  return ref ? 1 : fuelPrice(now);
}
function fuelMul(S, now, ref) { return 1 - CFG.co.fuelShare * fuelRatio(S, now, ref); }
function fuelGross(S) { // revenus bruts toutes bases ouvertes (€/s, avant carburant et réputation neutres)
  let g = 0; for (const b of S.bases) if (b.open) g = fin(g + refIncome(S, b));
  return fin(g / Math.max(0.5, fuelMul(S, Date.now(), true) * repMul(S, true)));
}
function fuelState(S, now) {
  S = S || curS; now = num(now, Date.now()); const co = coFix(S), price = fuelPrice(now), prev = fuelPrice(now - 600000);
  const gross = fuelGross(S), burn = fin(gross * CFG.co.fuelShare), eff = fuelRatio(S, now, false);
  const hist = []; for (let k = 23; k >= 0; k--) hist.push(Math.round(fuelPrice(now - k * 300000) * 100) / 100);
  const b = S.bases[S.cur];
  return { price: Math.round(price * 100) / 100, dir: price > prev + 0.005 ? 1 : price < prev - 0.005 ? -1 : 0,
    hist, stock: Math.floor(co.fuel.stock), avg: Math.round(co.fuel.avg * 100) / 100, eff: Math.round(eff * 100) / 100,
    burn, costS: fin(burn * eff), spotS: fin(burn * price), saveS: fin(burn * (price - eff)),
    packs: CFG.co.fuelPacks.map(sec => { const cost = fin(burn * price * sec);
      return { sec, cost, can: b.cash >= cost && co.fuel.stock + sec <= CFG.co.fuelCap + sec && co.fuel.stock < CFG.co.fuelCap }; }),
    cap: CFG.co.fuelCap, cash: b.cash };
}
function fuelBuy(S, sec, now) {
  S = S || curS; now = num(now, Date.now()); const co = coFix(S);
  sec = Math.floor(num(sec, 0)); if (CFG.co.fuelPacks.indexOf(sec) < 0) return { ok: false, txt: '' };
  const st = fuelState(S, now), pack = st.packs.find(x => x.sec === sec), b = S.bases[S.cur];
  if (co.fuel.stock >= CFG.co.fuelCap) return { ok: false, txt: 'Cuves pleines' };
  if (!(b.cash >= pack.cost)) return { ok: false, txt: 'Caisse insuffisante : ' + eur(pack.cost) };
  const add = Math.min(sec, CFG.co.fuelCap - co.fuel.stock), price = fuelPrice(now);
  b.cash = fin(b.cash - pack.cost);
  co.fuel.avg = (co.fuel.avg * co.fuel.stock + price * add) / Math.max(1, co.fuel.stock + add);
  co.fuel.stock += add; co.fuel.low = 0; bxV++; cnt(S, 'fuel', 1);
  fx({ type: 'fuel', sec: add, price, cost: pack.cost, lvl: 1 });
  return { ok: true, sec: add, price: Math.round(price * 100) / 100, cost: pack.cost, stock: Math.floor(co.fuel.stock) };
}
// ----- rivale : délais en secondes de jeu, avertissement, récupération payée -----
function rivalState(S) {
  S = S || curS; const co = coFix(S), rc = co.rival.rec;
  let warn = 0, next = 0;
  for (const c of S.ct || []) if (c.rv > 0 && !ctProg(S, c).done) { if (!next || c.rv < next) next = c.rv; if (c.rv <= CFG.co.rivalWarn) warn++; }
  return { n: CFG.co.rivalN, taken: co.rival.taken, beaten: co.rival.beaten, warn, next: Math.ceil(next),
    rec: rc ? { left: Math.ceil(rc.left), cost: rc.cost, can: S.bases[S.cur].cash >= rc.cost, txt: ctText(S, rc.c), rw: rc.c.rw } : null };
}
function rivalRecover(S, now) {
  S = S || curS; const co = coFix(S), rc = co.rival.rec, b = S.bases[S.cur];
  if (!rc) return { ok: false, txt: '' };
  if (!(b.cash >= rc.cost)) return { ok: false, txt: 'Caisse insuffisante : ' + eur(rc.cost) };
  b.cash = fin(b.cash - rc.cost);
  const c = rc.c; delete c.rv; delete c.rv0; delete c.rvW; c.rw = (c.rw || 1) + 1; // prime de retour
  // progression repartie proprement (le client revient, le compteur aussi)
  if (c.t === 'earn') c.b0 = S.bases[c.bk].earned; else if (c.t === 'vip') c.b0 = S.gold || 0;
  else if (c.t === 'ev') c.b0 = (S.cnt && S.cnt.evOk) || 0; else if (c.t !== 'lvl') c.b0 = (S.cnt && S.cnt[c.t]) || 0;
  S.ct.push(c); co.rival.rec = null; repAdd(S, 1, 'Client récupéré'); bxV++; cnt(S, 'rivalRec', 1);
  fx({ type: 'rival', ph: 'recover', lvl: 2 });
  return { ok: true, txt: 'Contrat récupéré · prime +1 lingot' };
}
function coTick(S, dt, now) {
  if (!(dt > 0) || !S || !Array.isArray(S.bases)) return;
  const co = coFix(S);
  // réputation : retour lent vers 65, en jeu seulement
  co.rep.score = clamp(co.rep.score + (CFG.co.repHome - co.rep.score) * dt / 7200, 0, 100);
  // carburant : le stock fond en volant (jamais hors-ligne)
  if (co.fuel.stock > 0) {
    co.fuel.stock = Math.max(0, co.fuel.stock - dt);
    if (co.fuel.stock <= 600 && !co.fuel.low) { co.fuel.low = 1; fx({ type: 'fuel', ph: 'low', stock: Math.floor(co.fuel.stock), lvl: 1 }); }
    if (co.fuel.stock === 0) bxV++;
  }
  // rivale : les délais ne tournent qu'en jeu, avertissement à 3 min, prise ensuite
  if (Array.isArray(S.ct)) for (let k = S.ct.length - 1; k >= 0; k--) {
    const c = S.ct[k]; if (!(c.rv > 0) || ctProg(S, c).done) continue;
    c.rv -= dt;
    if (c.rv <= CFG.co.rivalWarn && !c.rvW) { c.rvW = 1; fx({ type: 'rival', ph: 'warn', left: Math.ceil(c.rv), txt: ctText(S, c), lvl: 2 }); }
    if (c.rv <= 0) {
      S.ct.splice(k, 1); co.rival.taken++;
      const b = S.bases[c.bk] || S.bases[S.cur];
      co.rival.rec = { c, left: CFG.co.recT, cost: fin(Math.max(200 * CFG.baseF[b.k], refIncome(S, b) * CFG.co.recSec)) };
      if (!Array.isArray(S.ctWait)) S.ctWait = []; if (!c.x) S.ctWait.push(now + 60000);
      repAdd(S, -2, 'Client parti chez la rivale');
      fx({ type: 'rival', ph: 'taken', txt: ctText(S, c), cost: co.rival.rec.cost, lvl: 2 });
      fillContracts(S);
    }
  }
  if (co.rival.rec) { co.rival.rec.left -= dt; if (co.rival.rec.left <= 0) { co.rival.rec = null; fx({ type: 'rival', ph: 'gone', lvl: 1 }); } }
}
// ----- marque de la compagnie -----
function brandState(S) { S = S || curS; const co = coFix(S); return Object.assign({}, co.brand, { logos: CFG.co.logos.slice(), cols: CFG.co.cols.slice() }); }
function brandSet(S, patch) {
  S = S || curS; const co = coFix(S); if (!isObj(patch)) return brandState(S);
  if (typeof patch.name === 'string') co.brand.name = patch.name.replace(/[<>{}\[\]"\\`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (CFG.co.logos.indexOf(patch.logo) >= 0) co.brand.logo = patch.logo;
  if (CFG.co.cols.indexOf(patch.c1) >= 0) co.brand.c1 = patch.c1;
  if (CFG.co.cols.indexOf(patch.c2) >= 0) co.brand.c2 = patch.c2;
  co.brand.set = 1; bxV++; cnt(S, 'brand', 1);
  fx({ type: 'brand', name: co.brand.name, lvl: 1 });
  return brandState(S);
}
// ----- « Pourquoi je gagne ça » : cascade exacte, ligne par ligne -----
function incomeDetail(S, bk, now) {
  S = S || curS; now = num(now, Date.now()); bk = bkOf(S, bk); const b = S.bases[bk];
  const rep = repMul(S, false), fuel = fuelMul(S, now, false), lines = [];
  const tot = { base: 0, pilot: 0, parts: 0, ev: 0, rep: 0, fuel: 0, rate: 0 };
  for (let i = 0; i < 10; i++) {
    if (!b.rl[i]) continue;
    const r = route(S, b, i, now), rate = r ? r.rate : 0;
    const pilot = pilotMul(S, b, i), parts = r ? Math.max(1, r.mxMul || 1) : 1;
    let ev = wxLineMul(S, b, i);
    if (Array.isArray(S.evm)) for (const m of S.evm) {
      if (!m || m.bk !== bk || !(m.until > now) || (m.from && now < m.from)) continue;
      if (m.tgt === 'pause' && (m.i < 0 || m.i === i)) ev = 0;
      else if (m.tgt === 'r' && (m.i < 0 || m.i === i)) ev *= num(m.mul, 1);
      else if (m.tgt === 'all' || m.tgt === 't') ev *= num(m.mul, 1);
    }
    if (b.aog && b.aog[i] > now) ev = 0;
    const den = pilot * parts * ev * rep * fuel;
    const base = den > 0 ? fin(rate / den) : fin(rate / Math.max(0.01, pilot * parts * rep * fuel));
    const v1 = base * pilot, v2 = v1 * parts, v3 = v2 * ev, v4 = v3 * rep, v5 = v4 * fuel;
    const L = { i, name: BASES[bk].routes[i], rate: fin(rate), base: fin(base),
      pilot: fin(v1 - base), parts: fin(v2 - v1), ev: fin(v3 - v2), rep: fin(v4 - v3), fuel: fin(v5 - v4),
      pilotMul: pilot, partsMul: parts, evMul: ev, paused: !(rate > 0) };
    lines.push(L);
    tot.base = fin(tot.base + L.base); tot.pilot = fin(tot.pilot + L.pilot); tot.parts = fin(tot.parts + L.parts);
    tot.ev = fin(tot.ev + L.ev); tot.rep = fin(tot.rep + L.rep); tot.fuel = fin(tot.fuel + L.fuel); tot.rate = fin(tot.rate + L.rate);
  }
  return { bk, base: BASES[bk].n, lines, tot, repMul: rep, fuelMul: fuel, repPct: Math.round((rep - 1) * 1000) / 10,
    fuelPct: Math.round((fuel - 1) * 1000) / 10 };
}
// ----- mode batterie / qualité -----
function qltState(S) { S = S || curS; return Object.assign({}, qltFix(S)); }
function qltSet(S, patch) {
  S = S || curS; const q = qltFix(S); if (!isObj(patch)) return qltState(S);
  if (patch.mode === 'beau') Object.assign(q, { mode: 'beau', anim: 1, pers: 1, part: 1, canv: 3 });
  else if (patch.mode === 'equilibre') Object.assign(q, { mode: 'equilibre', anim: 1, pers: 1, part: 1, canv: 2 });
  else if (patch.mode === 'batterie') Object.assign(q, { mode: 'batterie', anim: 0, pers: 0, part: 0, canv: 1 });
  for (const k of ['anim', 'pers', 'part']) if (patch[k] !== undefined) q[k] = patch[k] ? 1 : 0;
  if (patch.canv !== undefined && [1, 1.5, 2, 3].indexOf(+patch.canv) >= 0) q.canv = +patch.canv;
  if (patch.mode === undefined && (patch.anim !== undefined || patch.pers !== undefined || patch.part !== undefined || patch.canv !== undefined)) q.mode = 'perso';
  return qltState(S);
}

// =====================================================================================================
// ===================== v7.7 TRANCHE E : DÉFIS ENTRE AMIS PAR CODE (sans serveur) ====================
// Code court copiable : HTD-V500-1J-R6-JULIEN-K7-AB3F
//   lettre = objectif, nombre = but, 1H/1J/7J = durée, R = lingots promis, nom de l'expéditeur,
//   2 lettres = numéro unique du code, 4 lettres = somme de contrôle (signature simple).
// Anti-triche raisonnable sans serveur : somme de contrôle, récompense revérifiée dans la table
// (un code trafiqué est refusé), un code gagné ne peut pas être rejoué, 3 récompenses par jour max.
// Échéance en temps réel ; expiré = aucune pénalité, le même code peut être relevé à nouveau.
// =====================================================================================================
CFG.duel = { cap: 3, durs: [3600, 86400, 604800], ing: [3, 6, 12], x2: [0, 900, 1800], rushIng: 2,
  types: [
    { id: 'vols',     code: 'V', n: 'Vols',         unit: 'vols',        cnt: 'trip',  goals: [100, 500, 2000] },
    { id: 'contrats', code: 'C', n: 'Contrats',     unit: 'contrats',    cnt: 'ct',    goals: [3, 8, 20] },
    { id: 'secours',  code: 'S', n: 'Secours',      unit: 'sauvetages',  cnt: 'sar',   goals: [2, 5, 12] },
    { id: 'visites',  code: 'M', n: 'Visites',      unit: 'visites',     cnt: 'mx',    goals: [3, 8, 20] },
    { id: 'ev',       code: 'E', n: 'Événements',   unit: 'événements',  cnt: 'evOk',  goals: [5, 15, 40] },
    { id: 'jeux',     code: 'J', n: 'Mini-jeux',    unit: 'mini-jeux',   cnt: 'mg',    goals: [3, 6, 12] },
    { id: 'photos',   code: 'P', n: 'Photos',       unit: 'photos',      cnt: 'snap',  goals: [2, 5, 10] },
    { id: 'niveaux',  code: 'N', n: 'Niveaux',      unit: 'niveaux',     cnt: 'lvl',   goals: [50, 200, 1000] }
  ] };
const DUEL_BY = {}, DUEL_CODE = {};
for (const t of CFG.duel.types) { DUEL_BY[t.id] = t; DUEL_CODE[t.code] = t; }
function newDuel() { return { cur: null, done: [], day: '', dayN: 0, won: 0, made: 0 }; }
const duelDurTxt = dur => dur >= 604800 ? '7 jours' : dur >= 86400 ? '1 jour' : '1 h';
const duelDurCode = dur => dur >= 604800 ? '7J' : dur >= 86400 ? '1J' : '1H';
function duelReward(type, goal, dur) { // récompense déterministe : c'est elle que le code annonce (R) et qu'on revérifie
  const t = DUEL_BY[type]; if (!t) return null;
  const gi = t.goals.indexOf(+goal); if (gi < 0 || CFG.duel.durs.indexOf(+dur) < 0) return null;
  return { ing: CFG.duel.ing[gi] + (+dur === 3600 ? CFG.duel.rushIng : 0), x2: CFG.duel.x2[gi] };
}
const duelVal = (S, type) => { const t = DUEL_BY[type]; return t && S && S.cnt ? Math.max(0, Math.floor(num(S.cnt[t.cnt], 0))) : 0; };
const duelTxt = (type, goal, dur) => { const t = DUEL_BY[type]; return t ? goal + ' ' + t.unit + ' en ' + duelDurTxt(dur) : ''; };
function duelSum(body) { let h = Math.floor(hash01('HTD|' + body) * 1048576), out = ''; const A = CFG.chalAbc;
  for (let k = 0; k < 4; k++) { out += A[h % 32]; h = Math.floor(h / 32); } return out; }
function duelName(S) {
  const br = S && S.co && S.co.brand ? S.co.brand.name : '';
  return normName(S && S.pname, '') || normName(br, '') || 'PILOTE';
}
function duelFix(S) {
  if (!isObj(S)) return null;
  if (!isObj(S.duel)) S.duel = newDuel();
  const d = S.duel;
  d.done = (Array.isArray(d.done) ? d.done : []).filter(x => typeof x === 'string' && x.length <= 40).slice(-60);
  d.day = typeof d.day === 'string' ? d.day : '';
  d.dayN = Math.max(0, Math.floor(num(d.dayN, 0)));
  d.won = Math.max(0, Math.floor(num(d.won, 0)));
  d.made = Math.max(0, Math.floor(num(d.made, 0)));
  const c = d.cur;
  if (!isObj(c) || !DUEL_BY[c.type] || !(num(c.goal, 0) > 0) || !(num(c.end, 0) > 0)) d.cur = null;
  else {
    c.goal = Math.floor(num(c.goal, 1)); c.dur = CFG.duel.durs.indexOf(+c.dur) >= 0 ? +c.dur : 86400;
    c.b0 = Math.max(0, Math.floor(num(c.b0, 0))); c.t0 = num(c.t0, Date.now()); c.end = num(c.end, c.t0 + c.dur * 1000);
    const rw = duelReward(c.type, c.goal, c.dur);
    c.ing = rw ? rw.ing : clamp(Math.floor(num(c.ing, 0)), 0, 20); c.x2 = rw ? rw.x2 : 0;
    c.from = normName(c.from, ''); c.code = typeof c.code === 'string' ? c.code.slice(0, 40) : '';
  }
  return d;
}
const duelDayKey = now => { const d = new Date(now); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function duelCreate(S, type, goal, dur, now) {
  S = S || curS; now = num(now, Date.now());
  const t = DUEL_BY[type], rw = duelReward(type, goal, dur);
  if (!S || !t || !rw) return { ok: false, txt: 'Défi impossible' };
  const d = duelFix(S), A = CFG.chalAbc;
  const nonce = A[Math.floor(Math.random() * 32)] + A[Math.floor((now / 1000 + Math.random() * 32) % 32)];
  const body = t.code + (+goal) + '-' + duelDurCode(+dur) + '-R' + rw.ing + '-' + duelName(S) + '-' + nonce;
  const code = 'HTD-' + body + '-' + duelSum(body);
  d.made++; cnt(S, 'duelMade', 1);
  return { ok: true, code, type, goal: +goal, dur: +dur, ing: rw.ing, x2: rw.x2, txt: duelTxt(type, +goal, +dur) };
}
function duelParse(code) {
  const s = String(code || '').toUpperCase().trim().replace(/[\s_.·]+/g, '-').replace(/-+/g, '-');
  const m = s.match(/^HTD-([VC SMEJPN])(\d{1,5})-(1H|1J|7J)-R(\d{1,2})-([A-Z]{1,10})-([2-9A-HJ-NP-Z]{2})-([2-9A-HJ-NP-Z]{4})$/);
  if (!m) return { ok: false, err: 'format', txt: 'Code illisible : vérifie la copie.' };
  const t = DUEL_CODE[m[1]], goal = +m[2], dur = m[3] === '1H' ? 3600 : m[3] === '1J' ? 86400 : 604800, ing = +m[4];
  const body = m[1] + goal + '-' + m[3] + '-R' + ing + '-' + m[5] + '-' + m[6];
  if (duelSum(body) !== m[7]) return { ok: false, err: 'somme', txt: 'Code refusé : il a été modifié ou mal copié.' };
  const rw = duelReward(t.id, goal, dur);
  if (!rw || rw.ing !== ing) return { ok: false, err: 'table', txt: 'Code refusé : récompense hors table.' };
  return { ok: true, code: 'HTD-' + body + '-' + m[7], type: t.id, goal, dur, ing: rw.ing, x2: rw.x2, from: m[5], txt: duelTxt(t.id, goal, dur) };
}
function duelAccept(S, code, now) {
  S = S || curS; now = num(now, Date.now());
  const p = duelParse(code); if (!p.ok) return p;
  const d = duelFix(S);
  if (d.cur) return { ok: false, err: 'cours', txt: 'Un défi est déjà en cours : finis-le ou abandonne-le.' };
  if (d.done.indexOf(p.code) >= 0) return { ok: false, err: 'deja', txt: 'Défi déjà gagné : ce code a déjà payé.' };
  if (d.day !== duelDayKey(now)) { d.day = duelDayKey(now); d.dayN = 0; }
  if (d.dayN >= CFG.duel.cap) return { ok: false, err: 'cap', txt: CFG.duel.cap + ' défis gagnés aujourd\'hui : reviens demain.' };
  d.cur = { code: p.code, type: p.type, goal: p.goal, dur: p.dur, ing: p.ing, x2: p.x2, from: p.from,
            b0: duelVal(S, p.type), t0: now, end: now + p.dur * 1000 };
  cnt(S, 'duel', 1);
  fx({ type: 'duel', ph: 'start', txt: p.txt, from: p.from, lvl: 1 });
  return { ok: true, code: p.code, txt: p.txt, ing: p.ing, x2: p.x2, from: p.from };
}
function duelDrop(S) {
  S = S || curS; const d = duelFix(S); if (!d.cur) return false;
  d.cur = null; fx({ type: 'duel', ph: 'drop', lvl: 0 }); return true;
}
function duelProg(S, now) {
  const d = S && isObj(S.duel) ? S.duel : null, c = d && d.cur; if (!c) return null;
  const cur = Math.max(0, duelVal(S, c.type) - (c.b0 || 0));
  return { cur: Math.min(cur, c.goal), goal: c.goal, f: Math.min(1, cur / Math.max(1, c.goal)),
           left: Math.max(0, Math.ceil((c.end - num(now, Date.now())) / 1000)), done: cur >= c.goal };
}
function duelTick(S, now) {
  if (!S || !isObj(S.duel) || !S.duel.cur) return;
  now = num(now, Date.now());
  const d = duelFix(S), c = d.cur; if (!c) return;
  const pr = duelProg(S, now);
  if (pr.done) {
    d.cur = null; d.won++;
    if (d.day !== duelDayKey(now)) { d.day = duelDayKey(now); d.dayN = 0; }
    d.dayN++;
    if (c.code && d.done.indexOf(c.code) < 0) { d.done.push(c.code); if (d.done.length > 60) d.done = d.done.slice(-60); }
    const ing = award(S, c.ing, 'duel');
    if (c.x2) grantX2(S, c.x2, 'duel', now);
    addXp(S, 20); repAdd(S, 1, 'Défi relevé'); cnt(S, 'duelWon', 1);
    const txt = duelTxt(c.type, c.goal, c.dur);
    logAdd(S, 'duel', 'Défi gagné : ' + txt, S.cur);
    fx({ type: 'duel', ph: 'win', txt, ing, x2: c.x2 || 0, from: c.from, lvl: 3 });
    return;
  }
  if (now >= c.end) {
    d.cur = null;
    fx({ type: 'duel', ph: 'expire', txt: duelTxt(c.type, c.goal, c.dur), from: c.from, lvl: 1 });
  }
}
function duelState(S, now) {
  S = S || curS; now = num(now, Date.now());
  const d = duelFix(S), pr = duelProg(S, now), c = d.cur;
  return {
    cur: c ? { code: c.code, type: c.type, goal: c.goal, dur: c.dur, ing: c.ing, x2: c.x2, from: c.from,
               txt: duelTxt(c.type, c.goal, c.dur), cur: pr.cur, f: pr.f, left: pr.left } : null,
    types: CFG.duel.types.map(t => ({ id: t.id, n: t.n, unit: t.unit,
      goals: t.goals.map(g => ({ goal: g, ing: duelReward(t.id, g, 86400).ing, x2: duelReward(t.id, g, 86400).x2 })) })),
    durs: CFG.duel.durs.slice(), cap: CFG.duel.cap,
    dayN: d.day === duelDayKey(now) ? d.dayN : 0, won: d.won, made: d.made
  };
}

// =====================================================================================================
// ===================== v7.7 TRANCHE E : MÉTÉO RÉELLE (Open-Meteo, sans clé) =========================
// Coordonnées réelles des 12 bases (aérodromes de référence, comme CFG.clim). L'interface récupère
// la météo en une requête groupée, au plus toutes les 30 min, et la dépose ici (wxLiveSet).
// Effet modeste et borné : beau temps réel lignes ×1,05 ; temps difficile ×0,97 et secours ×1,15.
// Hors-ligne, erreur ou données de plus de 6 h : repli propre sur la météo simulée du jeu.
// =====================================================================================================
CFG.wxLive = { cacheSec: 1800, staleSec: 6 * 3600, mulFine: 1.05, mulBad: 0.97, sarBad: 1.15, places: [
  { n: 'Nice',           lat: 43.6653, lon: 7.2150 },
  { n: 'Courchevel',     lat: 45.3967, lon: 6.6347 },
  { n: 'Dubaï',          lat: 25.2532, lon: 55.3657 },
  { n: 'Aberdeen',       lat: 57.2019, lon: -2.1978 },
  { n: 'El Calafate',    lat: -50.2803, lon: -72.0531 },
  { n: 'Lukla',          lat: 27.6878, lon: 86.7314 },
  { n: 'Reykjavik',      lat: 64.1300, lon: -21.9406 },
  { n: 'Tokyo',          lat: 35.5494, lon: 139.7798 },
  { n: 'Grand Canyon',   lat: 35.9524, lon: -112.1469 },
  { n: 'Kilimandjaro',   lat: -3.4294, lon: 37.0745 },
  { n: 'La Havane',      lat: 22.9892, lon: -82.4091 },
  { n: 'Sydney',         lat: -33.9399, lon: 151.1753 }
] };
function newWxLive() { return { on: 1, at: 0, data: {} }; }
function wxlFix(S) {
  if (!isObj(S)) return null;
  if (!isObj(S.wxl)) S.wxl = newWxLive();
  const w = S.wxl;
  w.on = w.on === undefined ? 1 : (w.on ? 1 : 0);
  w.at = Math.max(0, num(w.at, 0));
  if (!isObj(w.data)) w.data = {};
  for (const k in w.data) {
    const x = w.data[k], bk = Math.floor(+k);
    if (!isObj(x) || !(bk >= 0 && bk < BASES.length)) { delete w.data[k]; continue; }
    x.temp = clamp(num(x.temp, 15), -60, 60);
    x.wind = clamp(Math.round(num(x.wind, 0)), 0, 160);
    x.gust = clamp(Math.round(num(x.gust, 0)), 0, 220);
    x.dir = ((Math.round(num(x.dir, 0)) % 360) + 360) % 360;
    x.code = clamp(Math.floor(num(x.code, 0)), 0, 99);
    x.t = Math.max(0, num(x.t, 0));
    if (!x.t) delete w.data[k];
  }
  return w;
}
// code météo WMO (Open-Meteo) -> condition du jeu
function wxLiveCond(code, windKt) {
  code = Math.floor(num(code, 0));
  let cond = 'nuageux';
  if (code === 0) cond = 'clair';
  else if (code === 1) cond = 'voile';
  else if (code === 2) cond = 'nuageux';
  else if (code === 3) cond = 'couvert';
  else if (code === 45 || code === 48) cond = 'brouillard';
  else if (code >= 51 && code <= 57) cond = 'bruine';
  else if (code >= 61 && code <= 67) cond = 'pluie';
  else if (code >= 71 && code <= 77) cond = 'neige';
  else if (code >= 80 && code <= 82) cond = 'averses';
  else if (code === 85 || code === 86) cond = 'neige';
  else if (code >= 95) cond = 'orage';
  if (windKt >= 28 && (cond === 'clair' || cond === 'voile' || cond === 'nuageux' || cond === 'couvert')) cond = 'vent';
  return cond;
}
const WXL_BAD = { orage: 1, neige: 1, brouillard: 1, vent: 1 };
// dépose une mesure réelle (interface) : {temp °C, code WMO, windKmh, gustKmh, dir °}
function wxLiveSet(S, bk, x, now) {
  S = S || curS; bk = Math.floor(+bk); now = num(now, Date.now());
  if (!S || !isObj(x) || !(bk >= 0 && bk < BASES.length)) return false;
  if (!isFinite(+x.temp) || !isFinite(+x.code)) return false;
  const w = wxlFix(S);
  w.data[bk] = {
    temp: clamp(Math.round(+x.temp), -60, 60),
    wind: clamp(Math.round(num(x.windKmh, 0) / 1.852), 0, 160),
    gust: clamp(Math.round(num(x.gustKmh, 0) / 1.852), 0, 220),
    dir: ((Math.round(num(x.dir, 0)) % 360) + 360) % 360,
    code: clamp(Math.floor(+x.code), 0, 99),
    t: now
  };
  w.at = Math.max(w.at, now);
  bxV++;
  return true;
}
// mesure réelle d'une base, ou null si absente / trop vieille / coupée
function wxLiveGet(S, bk, now) {
  S = S || curS; bk = Math.floor(+bk); now = num(now, Date.now());
  if (!S || !(bk >= 0 && bk < BASES.length) || !isObj(S.wxl) || !S.wxl.on) return null;
  const x = isObj(S.wxl.data) ? S.wxl.data[bk] : null;
  if (!x || !(x.t > 0)) return null;
  const age = Math.max(0, (now - x.t) / 1000);
  if (age > CFG.wxLive.staleSec) return null;
  const cond = wxLiveCond(x.code, x.wind), cn = CFG.wxCond[cond] || CFG.wxCond.clair;
  const fine = (cond === 'clair' || cond === 'voile') && x.wind < 20;
  const bad = !!WXL_BAD[cond] || x.wind >= 34 || x.code === 65 || x.code === 82;
  return { bk, place: CFG.wxLive.places[bk].n, temp: x.temp, wind: x.wind, gust: x.gust, dir: x.dir,
    dirTxt: DIRS[Math.round(x.dir / 45) % 8], code: x.code, cond, n: cn[0], icon: cn[1],
    t: x.t, ageMin: Math.floor(age / 60), fresh: age <= CFG.wxLive.staleSec,
    mul: fine ? CFG.wxLive.mulFine : bad ? CFG.wxLive.mulBad : 1,
    sarMul: bad ? CFG.wxLive.sarBad : 1, live: 1 };
}
function wxLiveState(S, now) {
  S = S || curS; now = num(now, Date.now());
  const w = wxlFix(S);
  return { on: w.on, at: w.at, ageMin: w.at ? Math.max(0, Math.floor((now - w.at) / 60000)) : -1,
    cur: wxLiveGet(S, S.cur, now),
    bases: BASES.map((b, k) => wxLiveGet(S, k, now) || { bk: k, place: CFG.wxLive.places[k].n, none: 1 }) };
}
function wxLiveToggle(S, on) {
  S = S || curS; const w = wxlFix(S);
  w.on = on === undefined ? (w.on ? 0 : 1) : (on ? 1 : 0);
  bxV++;
  return w.on;
}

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
  // tranche D : réputation selon la gestion (jamais hors-ligne : evTick = temps de jeu)
  if (c.done || c.pay) repAdd(S, c.tone === 'pos' ? 1 : 2, 'Événement bien géré');
  else if (how === 'decline' || how === 'expire') repAdd(S, -1.5, 'Demande refusée');
  else if (c.tone === 'neg' && how === 'time') repAdd(S, -2, 'Retard subi');
  else if (c.tone === 'pos' && how === 'time') repAdd(S, 0.8, 'Passagers ravis');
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
    left, dur, f: Math.min(1, Math.max(0, 1 - left / dur)), acts: evActs(c), need: c.need || 0, got: c.got || 0, bits: c.bits || 0, done: !!c.done, p: c.p || 0, holdMs: CFG.ev.holdMs, lines: c.lines || null,
    // impact chiffré pour le badge discret et le détail (dérivé de S.evm, rien de nouveau dans la sauvegarde)
    mods: (Array.isArray(S.evm) ? S.evm : []).filter(m => m && m.uid === c.uid).map(m => ({ tgt: m.tgt, i: m.i, mul: m.mul, left: Math.max(0, (m.until - now) / 1000), wait: Math.max(0, ((m.from || now) - now) / 1000) })),
    cost: c.cost || null };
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
CFG.crewJobs = { pilote: ['Pilote', 'Pilote'], meca: ['Mécanicienne', 'Mécanicien'], accueil: ['Hôtesse d\'escale', 'Hôte d\'escale'], chef: ['Cheffe de base', 'Chef de base'], treuil: ['Treuilliste', 'Treuilliste'] };
CFG.crewBonus = { pilote: 'hélicos +1 % de vitesse par niveau', meca: 'visites 3 % plus courtes par niveau', accueil: 'recettes de la base +1 % par niveau', chef: 'toute la base +1 % par niveau', treuil: 'sauvetages +5 % par niveau' };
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
  { id: 'sigrid', n: 'Sigrid', job: 'pilote', f: 1, bk: 6, bio: 'Née face aux volcans, elle lit la météo islandaise comme une carte.', how: { t: 'base', v: 6 } },
  { id: 'yuki', n: 'Yuki', job: 'pilote', f: 1, bk: 7, bio: 'Précise au mètre près, du Fuji aux îles du sud.', how: { t: 'base', v: 7 } },
  { id: 'maya', n: 'Maya', job: 'pilote', f: 1, bk: 8, bio: 'Connaît chaque méandre du Colorado et chaque lumière du soir.', how: { t: 'base', v: 8 } },
  { id: 'zuri', n: 'Zuri', job: 'pilote', f: 1, bk: 9, bio: 'Repère les troupeaux avant tout le monde, sans jamais les déranger.', how: { t: 'base', v: 9 } },
  { id: 'coral', n: 'Coral', job: 'pilote', f: 1, bk: 10, bio: 'Ancienne skippeuse, elle pose entre les alizés comme sur un pont de bateau.', how: { t: 'base', v: 10 } },
  { id: 'billie', n: 'Billie', job: 'pilote', f: 1, bk: 11, bio: 'Pilote de brousse, elle traverse l\'outback sans une hésitation.', how: { t: 'base', v: 11 } },
  { id: 'juliette', n: 'Juliette', job: 'pilote', f: 1, bk: 0, bio: 'Jeune pilote fraîchement brevetée, fière de son premier vol solo chez vous.', how: { t: 'stagiaire', v: 1, alt: { t: 'rank', v: 60 } } },
  { id: 'mei', n: 'Mei', job: 'meca', f: 1, bk: 2, bio: 'Avionicienne, elle lit les calculateurs de bord comme des romans policiers.', how: { t: 'album', v: 150 } }
];
const CREW_BY = {}; for (const c of CFG.crew) CREW_BY[c.id] = c;
const crewNeed = lv => Math.round(60 * 1.5 ** (Math.max(1, lv) - 1));
CFG.crewMax = 25;
const crewHas = (S, id) => !!(S && S.crew && S.crew[id]);
function crewAdd(S, id, quiet) {
  const d = CREW_BY[id]; if (!d || crewHas(S, id)) return false; if (!S.crew || typeof S.crew !== 'object') S.crew = {};
  S.crew[id] = { lv: 1, xp: 0, bk: S.bases[d.bk] && S.bases[d.bk].open ? d.bk : 0, t: Date.now(), ln: -1, fat: 0, rest: 0 }; bxV++;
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
function crewAssign(S, id, bk) { bk = Math.floor(+bk); if (!crewHas(S, id) || !S.bases[bk] || !S.bases[bk].open) return false; S.crew[id].bk = bk; S.crew[id].ln = -1; bxV++; ensureLinePilots(S); fx({ type: 'crewMove', id, bk, lvl: 0 }); return true; } // -60 : relève persistante sur le cockpit libéré
function crewGainXp(S, id, n) {
  if (n > 0 && S && S.lic && S.lic.ecole) n *= 1 + 0.25 * S.lic.ecole;
  const m = S.crew && S.crew[id]; if (!m || !(n > 0)) return; m.xp = fin((m.xp || 0) + n);
  for (let g = 0; g < 30 && m.lv < CFG.crewMax && m.xp >= crewNeed(m.lv); g++) { m.xp -= crewNeed(m.lv); m.lv++; bxV++; const d = CREW_BY[id]; fx({ type: 'crewLv', id, n: d.n, lv: m.lv, lvl: m.lv % 5 === 0 ? 2 : 1 }); }
  if (m.lv >= CFG.crewMax) m.xp = 0;
}
function crewTick(S, dt, now) { if (!S.crew || !(dt > 0)) return; for (const id in S.crew) { const m = S.crew[id]; if (m && m.bk === S.cur && !m.rest) crewGainXp(S, id, dt * 0.2); } teamTick(S, dt); }
function crewEvXp(S, bk) { if (!S.crew) return; for (const id in S.crew) if (S.crew[id].bk === bk) crewGainXp(S, id, 10); }
const crewLvJob = (S, bk, job) => { let n = 0; if (S && S.crew) for (const id in S.crew) { const m = S.crew[id], d = CREW_BY[id]; if (d && m.bk === bk && d.job === job && !m.rest) n += m.lv; } return n; }; // -59 : repos = bonus suspendu
function crewApply(S, b, x) {
  if (!S.crew) return;
  for (const id in S.crew) { const m = S.crew[id], d = CREW_BY[id]; if (!d || !m || m.bk !== b.k || m.rest) continue; // -59 : au repos, aucun bonus
    const lv = Math.min(CFG.crewMax, m.lv || 1);
    if (d.job === 'pilote') x.spd *= 1 + 0.01 * lv; else if (d.job === 'accueil') x.t *= 1 + 0.01 * lv; else if (d.job === 'chef') { x.all *= 1 + 0.01 * lv; x.spd *= 1 + 0.005 * lv; } else if (d.job === 'treuil') x.sar *= 1 + 0.05 * lv; }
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
// spot : piste | hangar | parking | tour | jardin (v7.4 : plus de spot « accueil », devenu « jardin ») (zone du décor où l'objet se pose) ; bk null = toutes les bases ; c = lingots
CFG.decoBonus = 0.02; // +2 % de revenus de la base par décoration (« confort »)
CFG.deco = [
  { id: 'jardin', n: 'Jardinières fleuries', bk: null, c: 8, cashMin: 8, spot: 'jardin', d: 'Bacs de lavande et de géraniums le long des aires' },
  { id: 'manche', n: 'Manche à air colorée', bk: null, c: 6, cashMin: 6, spot: 'piste', d: 'Manche à air rayée sur son mât, au bord de l\'aire' },
  { id: 'bancs', n: 'Bancs et lampadaires', bk: null, c: 10, cashMin: 10, spot: 'parking', d: 'Bancs en bois et lampadaires rétro près des abris' },
  { id: 'terrasse', n: 'Terrasse café', bk: null, c: 18, spot: 'jardin', d: 'Tables, parasols et ardoise du jour au bord des aires' },
  { id: 'guirlandes', n: 'Guirlandes lumineuses', bk: null, c: 14, spot: 'jardin', d: 'Guirlandes d\'ampoules entre le hangar et la tour' },
  { id: 'velos', n: 'Abri à vélos', bk: null, c: 9, cashMin: 8, spot: 'parking', d: 'Abri en bois et vélos de l\'équipe' },
  { id: 'potager', n: 'Potager de l\'équipe', bk: null, c: 12, cashMin: 10, spot: 'jardin', d: 'Carrés de légumes et aromatiques derrière le hangar' },
  { id: 'chat', n: 'Le chat du hangar', bk: null, c: 20, spot: 'hangar', d: 'Un chat roux qui dort sur une caisse d\'outils' },
  { id: 'fresque', n: 'Fresque murale', bk: null, c: 30, spot: 'hangar', d: 'Grande fresque d\'hélicoptères peinte sur le mur du hangar' },
  { id: 'fontaine', n: 'Fontaine', bk: null, c: 35, spot: 'jardin', d: 'Petite fontaine en pierre entourée de massifs' },
  { id: 'kiosque', n: 'Kiosque à musique', bk: null, c: 40, spot: 'jardin', d: 'Kiosque ajouré où l\'équipe joue le vendredi' },
  { id: 'musee', n: 'Vitrine du hangar musée', bk: null, c: 50, spot: 'hangar', d: 'Pale fendue, casque et carnet anciens sous vitrine' },
  { id: 'parasols', n: 'Parasols et transats', bk: 0, c: 15, spot: 'jardin', d: 'Transats rayés et parasols face à la mer' },
  { id: 'oliviers', n: 'Oliviers centenaires', bk: 0, c: 25, spot: 'parking', d: 'Oliviers noueux dans de grands pots en terre cuite' },
  { id: 'chalet', n: 'Chalet des pilotes', bk: 1, c: 30, spot: 'jardin', d: 'Chalet en bois avec cheminée qui fume' },
  { id: 'sapins', n: 'Sapins illuminés', bk: 1, c: 20, spot: 'jardin', d: 'Sapins enneigés décorés de lumières' },
  { id: 'palmiers', n: 'Palmiers dattiers', bk: 2, c: 18, spot: 'parking', d: 'Allée de palmiers aux pieds éclairés' },
  { id: 'lanternes', n: 'Lanternes ciselées', bk: 2, c: 22, spot: 'jardin', d: 'Lanternes en laiton suspendues à l\'entrée' },
  { id: 'phare', n: 'Petit phare', bk: 3, c: 30, spot: 'jardin', d: 'Phare rouge et blanc qui balaie la nuit' },
  { id: 'cabanes', n: 'Cabanes de pêcheurs', bk: 3, c: 20, spot: 'parking', d: 'Cabanes colorées sur pilotis' },
  { id: 'asado', n: 'Coin asado', bk: 4, c: 18, spot: 'jardin', d: 'Grill en plein air et bancs pour l\'équipe' },
  { id: 'refuge', n: 'Refuge en bois', bk: 4, c: 28, spot: 'jardin', d: 'Refuge au toit de tôle rouge, poêle allumé' },
  { id: 'drapeaux', n: 'Drapeaux de prière', bk: 5, c: 15, spot: 'piste', d: 'Guirlandes de drapeaux colorés au vent' },
  { id: 'stupa', n: 'Petit stupa', bk: 5, c: 35, spot: 'jardin', d: 'Stupa blanc aux yeux peints, entouré de pierres mani' }
];
const DECO_BY = {}; for (const d of CFG.deco) DECO_BY[d.id] = d;
const decoHas = (S, bk, id) => !!(S && Array.isArray(S.deco) && Array.isArray(S.deco[bk]) && S.deco[bk].indexOf(id) >= 0);
// prix en lingots : c × (1 + 0,25 × décorations déjà posées sur cette base), arrondi
const decoCostIng = (S, id, bk) => { const d = DECO_BY[id]; if (!d) return Infinity; const n = (S && S.deco && S.deco[bk] && S.deco[bk].length) || 0; return Math.ceil(d.c * (1 + 0.25 * n)); };
// v7.7 : monnaie d'une décoration — 'cash' si elle a un cashMin (payée avec l'argent de SA base), sinon 'ing' (lingots)
const decoCur = id => (DECO_BY[id] && DECO_BY[id].cashMin > 0 ? 'cash' : 'ing');
// v7.7 : prix en argent du jeu = cashMin minutes de revenus de référence de la base (même escalade +25 %/déco posée,
// plancher 800×baseF pour le tout début) : proportionné à chaque base, là où un prix fixe ×baseF serait écrasant à
// l'ouverture d'une base et dérisoire après ses agrandissements. 0 si la décoration se paie en lingots.
function decoCostCash(S, id, bk) {
  const d = DECO_BY[id]; if (!d || !(d.cashMin > 0)) return 0;
  if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk); const b = S.bases[bk]; if (!b) return Infinity;
  const n = (S.deco && S.deco[bk] && S.deco[bk].length) || 0;
  return fin(Math.max(800 * CFG.baseF[b.k], refIncome(S, b) * d.cashMin * 60) * (1 + 0.25 * n));
}
// prix dans SA monnaie (voir decoCur) : lingots pour la plupart, argent de la base pour les décos cashMin
const decoCost = (S, id, bk) => (decoCur(id) === 'cash' ? decoCostCash(S, id, bk) : decoCostIng(S, id, bk));
function decoBuy(S, id, bk) {
  if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk); const d = DECO_BY[id], b = S.bases[bk];
  if (!d || !b || !b.open || (d.bk !== null && d.bk !== bk) || decoHas(S, bk, id) || !decoUnl(S, id)) return false;
  const cur = decoCur(id), c = decoCost(S, id, bk);
  if (cur === 'cash' ? !(b.cash >= c) : !((S.ing || 0) >= c)) return false;
  if (!Array.isArray(S.deco)) S.deco = []; while (S.deco.length < BASES.length) S.deco.push([]);
  if (cur === 'cash') b.cash = fin(b.cash - c); else S.ing -= c;
  S.deco[bk].push(id); S.buys = (S.buys || 0) + 1; bxV++; cnt(S, 'deco', 1); addXp(S, 20);
  fx({ type: 'deco', id, bk, n: d.n, spot: d.spot, cur, cost: c, lvl: 2 }); return true;
}
function decoApply(S, b, x) { const n = (S.deco && Array.isArray(S.deco[b.k]) && S.deco[b.k].length) || 0; if (n) x.all *= 1 + CFG.decoBonus * n; }
// catalogue pour une base : [{...deco, have, cost, can}]
function decoList(S, bk, o) { S = S || curS; if (bk === undefined || bk === null) bk = S.cur; const all = !!(o && o.all); return CFG.deco.filter(d => (d.bk === null || d.bk === bk) && (all || decoUnl(S, d.id) || decoHas(S, bk, d.id))).map(d => { const lock = !decoUnl(S, d.id) && !decoHas(S, bk, d.id); const cur = decoCur(d.id), cost = decoCost(S, d.id, bk), have = decoHas(S, bk, d.id); return Object.assign({}, d, { have, cur, cost, costCash: cur === 'cash' ? cost : 0, costIng: cur === 'ing' ? cost : 0, can: !lock && !have && (cur === 'cash' ? (S.bases[bk] && S.bases[bk].cash >= cost) : (S.ing || 0) >= cost), lock, src: d.unl === 'start' || d.unl === 'prog' ? '' : d.unl.indexOf('camp:') === 0 ? 'Campagne « ' + (CAMP_BY[d.unl.slice(5)] || {}).n + ' »' : 'Licence « ' + (LIC_BY[d.unl.slice(4)] || {}).n + ' » niveau 2' }); }); }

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
  if (z.row > 0 && z.row % 7 === 0 && z.wk !== z.row) { z.wk = z.row; r.week = true; const wkI = award(S, ingQ(15), 'week'); r.ing += wkI; grantX2(S, 3600, 'week', now); r.x2 += 3600; const l = livGrant(S, 'semaines'); if (l) r.liv = l; r.txt.push('Semaine complète : +' + wkI + ' lingots, ×2 pendant 1 h' + (l ? ', livrée' : '')); fx({ type: 'week', row: z.row, liv: l, lvl: 3 }); }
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
function newRecs() { const z = () => BASES.map(() => 0); return { inc: z(), pres: z(), lvl: 0, conc: 0, evDay: 0, sarDay: 0, ann: 0, annInc: z() }; }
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
  for (const k of ['inc', 'pres']) for (let bk = 0; bk < BASES.length; bk++) if (R[k][bk] > 0) out.push({ kind: k, n: CFG.recN[k], v: R[k][bk], bk, base: BASES[bk].n });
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
  { t: 210, xp: 40, txt: 'Félicitations de la tour' }, { t: 300, ing: 2, txt: 'Carte postale d\'un client' }, { t: 380, x2: 90, txt: 'Brise favorable : ×2 pendant 90 s' },
  { t: 470, ing: 2, txt: 'Prime de mise en service' }, { t: 520, xp: 30, txt: 'Thermos de café de la tour' }, { t: 610, xp: 80, txt: 'Note de service élogieuse' }, { t: 660, ing: 3, txt: 'Cadeau de bienvenue de la mairie' },
  { t: 705, ing: 1, txt: 'Dessin d\'enfant reçu par la poste' }, { t: 780, xp: 50, txt: 'Bravo des contrôleurs aériens' }]; // v7.4 : deux petits cadeaux de plus (premier quart d'heure sans accueil)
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
    const nt = nextTier(L, CFG.mile), nb = (bigTiers(L) + 1) * CFG.bigEvery, nh = nextTier(L, CFG.heliVisAt); // v7.7 : objectif « +1 hélico » = prochain appareil visible (plus proche, plus motivant)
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
  { at: 6, id: 'terminal2', n: 'Salle d\'embarquement' }, { at: 8, id: 'secours', n: 'Base de secours' }, { at: 10, id: 'signature', n: 'Bâtiment signature' }, { at: 15, id: 'ecole', n: 'École de pilotage' }, { at: 20, id: 'musee', n: 'Hangar musée' }];
CFG.signature = ['Héliport panoramique sur la mer', 'Chalet-héliport suspendu', 'Tour-héliport de verre', 'Plateforme-hôtel offshore', 'Station australe aux toits rouges', 'Monastère-héliport'];
function stage(b) { if (typeof b === 'number') b = curS && curS.bases[b]; return Math.max(0, Math.floor((b && b.pres) || 0)); }
function stageInfo(b) { if (typeof b === 'number') b = curS && curS.bases[b]; const st = stage(b), k = b ? b.k : 0; return { stage: st, items: CFG.stages.filter(x => st >= x.at).map(x => x.id), next: CFG.stages.find(x => st < x.at) || null, signature: st >= 10 ? CFG.signature[k] : '', label: st >= 10 ? 'Base de référence' : st >= 4 ? 'Base régionale' : st >= 1 ? 'Base en extension' : 'Base de départ' }; }

// ===================== MISE EN PAGE DU MONDE (partagée par le dessin et les touches) =====================
// Coordonnées en pixels CSS, y vers le bas, monde défilant verticalement.
function layout(W, b) {
  // v7.4 : plus d'accueil ni d'allée. En haut, une bande de CIEL (sky) où l'interface écrit l'argent et le revenu ; dessous, les lignes en pleine
  // largeur (band). Chaque ligne, de gauche à droite : aire de l'hélisurface (nom peint au sol, étiquette de visite sur son potelet) | chef debout |
  // cabine d'exploitation (= bouton d'amélioration). Mêmes x qu'en v7.2/v7.3 ; y décalés de −160 px. Rectangles = zones de toucher, ≥ 6 px entre eux.
  const head = 132, row = 128, KW = 56, KH = 42;
  W = +W > 0 ? +W : 390;
  const n = b ? openRoutes(b) : 1, showLocked = b && n < maxRoutes(b) ? 1 : 0;
  const rows = [];
  for (let i = 0; i < n + showLocked; i++) {
    const y = head + i * row, info = { x: 84, y: y + 92, w: 80, h: 20 }, mx = { x: info.x + info.w + 6, y: info.y + 2, w: 32, h: 32 };
    // bouton niveau/prix d'origine v7.6 (demande de Julien) : cabine 56×42, enseigne prix + plaque niveau ;
    // « Détails » discret à sa droite, zones tactiles sans recouvrement et priorité tactile conservée.
    const dxS = Math.min(0, W - 375); // petit écran : chef + cabine + Détails glissent à gauche, rien ne déborde
    const mgr = { cx: mx.x + mx.w + 6 + 15 + dxS, cy: y + 101, r: 15 }, bt = { x: mgr.cx + mgr.r + 17, y: y + 80, w: KW, h: KH };
    const detW = Math.max(36, Math.min(48, W - 6 - (bt.x + bt.w + 8)));
    const det = { x: bt.x + bt.w + 8, y: bt.y, w: detW, h: KH };
    rows.push({ i, y, h: row, locked: i >= n, padX: 126, padY: y + row * 0.62, destX: W - 46,
      band: { x: 0, y, w: W, h: row }, // v7.4 : la rangée occupe toute la largeur (décor naturel continu de la ligne)
      btn: bt, mgr, det, // chef debout devant sa cabine ; la cabine elle-même est le bouton
      open: { x: Math.round(W / 2 - 78), y: y + 40, w: 156, h: 36 }, // plaque « Ouvrir » sur la barrière de chantier
      info, // ancienne zone du nom sous la piste (le nom est maintenant tracé dans le sable de la plage, voir render.js)
      mx, // étiquette de visite accrochée à un potelet, à droite du nom
      wait: { x: 20, y: y + 6, w: 60, h: 46 }, // v7.6 : salle d'attente vitrée (décor, à gauche, haut de la rangée ; ne dessiner que si la ligne est ouverte)
      dest: { x: Math.round(W * 0.6), y: y + 4, w: W - Math.round(W * 0.6), h: 72 } }); // v7.6 : destination agrandie (décor), au-dessus du chef et de la cabine
  }
  // v7.6 : parcours passager — accueil en bas du ciel à gauche (cabine « Niv. » = seule nouvelle zone de toucher), navette sur le bord gauche
  let lastOpen = 0; for (const r of rows) if (!r.locked) lastOpen = r.i;
  const acc = { x: 2, y: 76, w: 56, h: 56, btn: { x: 4, y: 48, w: 56, h: KH } }; // colonne de bâtiments alignée à gauche (x=2, 56 px) // prix + niveau en plaque au-dessus du terminal (plus de cabine à côté)
  const rail = { x: 10, y0: 128, y1: rows.length ? rows[lastOpen].y + 52 : head };
  const OFF = -1000; // leurres hors écran (dépréciés) : du code non migré ne plante pas, rien n'apparaît ni ne se touche
  return { W, head, row, rows, height: head + rows.length * row + 220, noBus: true, noTerm: true,
    sky: { x: 0, y: 0, w: W, h: head, horizon: head - 28, money: { x: 12, y: 8, w: W - 24, h: 64 }, acc }, rail,
    terminal: { x: OFF, y: OFF, w: 1, h: 1, gone: true },
    term: { btn: { x: OFF, y: OFF, w: KW, h: KH }, mgr: { cx: OFF - 32, cy: OFF + 21, r: 15 }, gone: true },
    walk: { x: OFF, y0: OFF, y1: OFF, door: { x: OFF, y: OFF }, gone: true },
    deco: [],
    colX: -400, shPad: { x: -400, y: -400 }, shY: () => -400,
    shuttle: { btn: { x: -460, y: -400, w: KW, h: KH }, mgr: { cx: -480, cy: -400, r: 14 }, mx: null, gone: true },
    gone: ['colX', 'shPad', 'shY', 'shuttle', 'terminal', 'term', 'walk', 'deco', 'rows[].gate'] };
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
  { id: 'classe', unl: 'prog', tone: 'pos', w: 1.2, title: 'Visite d\'une classe', text: 'Des écoliers visitent la base : recettes ×2 pendant 2 min. Touche 3 fois un hélico pour leur montrer le cockpit.', scene: 'Groupe d\'enfants en gilets jaunes avec leur maîtresse au bord d\'une aire, un enfant assis dans un cockpit', acts: { tap: 'Montrer le cockpit (3)' }, need: 3,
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
  { id: 'jetset', unl: 'lic:vip', tone: 'pos', w: 1.3, bases: [0, 1, 2], title: 'Week-end jet-set', text: 'Les grands hôtels sont complets : VIP ×4 pendant 3 min.', scene: 'Berlines de luxe et valises griffées au bord des aires, tapis rouge', acts: {},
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
const DECO_START = ['jardin', 'manche', 'bancs', 'velos', 'parasols', 'terrasse', 'guirlandes', 'potager', 'pergola', 'ruches', 'chat', 'rose', 'hamac', 'pingpong', 'horloge', 'drapeau']; // v7.7 : 5 -> 12 décos dès le début (les moins chères, toutes bases sauf parasols) ; progPick saute celles-ci dans le programme quotidien
CFG.deco.push(
  { id: 'pergola', n: 'Pergola fleurie', bk: null, c: 16, spot: 'jardin', d: 'Pergola en bois couverte de glycine devant l\'entrée' },
  { id: 'ruches', n: 'Ruches de l\'équipe', bk: null, c: 14, spot: 'jardin', d: 'Trois ruches peintes et un massif de fleurs mellifères' },
  { id: 'rose', n: 'Rose des vents', bk: null, c: 22, spot: 'piste', d: 'Grande rose des vents peinte au sol près de l\'aire' },
  { id: 'serre', n: 'Serre d\'agrumes', bk: null, c: 26, spot: 'jardin', d: 'Petite serre vitrée pleine de citronniers' },
  { id: 'bougain', n: 'Bougainvilliers', bk: 0, c: 20, spot: 'jardin', d: 'Bougainvilliers fuchsia qui grimpent sur la façade' },
  { id: 'bassin', n: 'Bassin à jets d\'eau', bk: 2, c: 30, spot: 'jardin', d: 'Bassin turquoise aux jets d\'eau dansants' },
  { id: 'bouees', n: 'Bouées et casiers', bk: 3, c: 16, spot: 'parking', d: 'Bouées colorées et casiers de pêche empilés' },
  { id: 'corral', n: 'Corral d\'estancia', bk: 4, c: 22, spot: 'parking', d: 'Barrière de bois et chevaux criollos' },
  { id: 'moulins', n: 'Moulins à prières', bk: 5, c: 24, spot: 'jardin', d: 'Rangée de moulins à prières en cuivre le long de l\'entrée' },
  { id: 'marche', n: 'Marché de Noël', bk: null, c: 0, spot: 'parking', d: 'Chalets illuminés, vin chaud et santons', unl: 'camp:hiver' },
  { id: 'lupins', n: 'Champ de lupins', bk: null, c: 0, spot: 'jardin', d: 'Lupins violets et roses comme en Patagonie', unl: 'camp:austral' },
  { id: 'cairns', n: 'Cairns d\'expédition', bk: null, c: 0, spot: 'piste', d: 'Cairns de pierres plates ornés de drapeaux', unl: 'camp:expe' },
  { id: 'lavande', n: 'Champ de lavande', bk: null, c: 0, spot: 'jardin', d: 'Rangs de lavande en fleur et ruche bleue', unl: 'camp:feux' },
  { id: 'cloche', n: 'Cloche de quart', bk: null, c: 0, spot: 'jardin', d: 'Cloche de navire en laiton sur un portique en bois', unl: 'camp:tempetes' },
  { id: 'tapisd', n: 'Salon de tapis', bk: null, c: 0, spot: 'jardin', d: 'Tapis tissés, coussins et théière sous une tente ouverte', unl: 'camp:golfe' },
  { id: 'simu', n: 'Simulateur de vol', bk: null, c: 40, spot: 'hangar', d: 'Cabine de simulateur sur vérins, porte ouverte', unl: 'lic:ecole' },
  { id: 'bambi', n: 'Seau bombardier exposé', bk: null, c: 30, spot: 'hangar', d: 'Seau bombardier orange suspendu comme une sculpture', unl: 'lic:feu' },
  { id: 'hamac', n: 'Hamac de l\'équipage', bk: null, c: 12, cashMin: 9, spot: 'jardin', d: 'Hamac rayé entre deux mâts, sieste entre deux vols' },
  { id: 'pingpong', n: 'Table de ping-pong', bk: null, c: 14, cashMin: 10, spot: 'jardin', d: 'Table extérieure, tournoi du vendredi' },
  { id: 'horloge', n: 'Horloge de piste', bk: null, c: 18, spot: 'tour', d: 'Grande horloge double face au bord de l\'aire' },
  { id: 'drapeau', n: 'Drapeau de la compagnie', bk: null, c: 16, spot: 'piste', d: 'Mât et drapeau orange qui claque au vent' }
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
  for (let k = 0; k < BASES.length; k++) add('mech', 'b' + k, k, true);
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
  if (it.k === 'v7') return CFG.v7.by[it.id] ? CFG.v7.by[it.id].n : it.id;
  if (it.k === 'sar') { const [th, i] = it.id.split(':'); return (CFG.sarKinds2[th] || [])[+i] || it.id; }
  return it.id;
}
const PROG_KN = { v7: 'Nouveauté à la base', ev: 'Nouvel événement', deco: 'Nouvelle décoration', sar: 'Nouvelle mission de secours', crew: 'Nouvelle recrue', liv: 'Nouvelle livrée', mech: 'Nouvelle mécanique de base', bonus: 'Courrier de la compagnie' };
function progTxt(it) {
  const n = progItemName(it);
  if (it.k === 'ev') return 'Le journal de bord s\'enrichit : « ' + n + ' » peut désormais arriver' + (EVD_BY[it.id] && EVD_BY[it.id].bases ? ' (' + EVD_BY[it.id].bases.map(k => BASES[k].n).join(', ') + ')' : '') + '.';
  if (it.k === 'deco') return '« ' + n + ' » rejoint le catalogue de décoration' + (DECO_BY[it.id] && DECO_BY[it.id].bk !== null ? ' (' + BASES[DECO_BY[it.id].bk].n + ')' : '') + '.';
  if (it.k === 'sar') return 'Nouvelle alerte possible : « ' + n + ' ».';
  if (it.k === 'crew') return n + ' rejoint l\'équipage !';
  if (it.k === 'liv') return 'Livrée « ' + n + ' » offerte.';
  if (it.k === 'mech') { const k = +it.id.slice(1); return BASES[k].n + ' : ' + CFG.baseMod[k].d; }
  if (it.k === 'v7') return CFG.v7.by[it.id] ? CFG.v7.by[it.id].txt : n;
  return n;
}
// prochaine nouveauté possible (sans la donner)
function progPick(S) {
  const got = (S.prog && S.prog.got) || {}, gd = gateDay(S), ok = it => !got[progKey(it)] && (it.base < 0 || (S.bases[it.base] && S.bases[it.base].open)) && !(it.d > gd) && !(it.k === 'deco' && DECO_BY[it.id] && DECO_BY[it.id].unl === 'start'); // v7.7 : déco de départ = pas une nouveauté du programme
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
  if (!n) { const v = progPick(S); if (v && v.k === 'v7') progGive(S, v, now); else progMail(S, d); crewCheck(S); return; } // v7 : une nouveauté v7 en attente passe avant le courrier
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
  { id: 'bus', n: 'Billetterie en ligne', d: 'Recettes de la base +10 %', max: 6, icon: 'billet' },
  { id: 'cpt', n: 'Personnel d\'escale', d: 'Recettes de la base +10 %', max: 6, icon: 'escale' },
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
  if (L('vit')) x.spd *= 1 + 0.04 * L('vit'); if (L('bus')) x.t *= 1 + 0.1 * L('bus'); if (L('cpt')) x.t *= 1 + 0.1 * L('cpt');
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


// =====================================================================================================
// ===================== v7 : CONTENUS (données) ========================================================
// =====================================================================================================
// Tout ce qui suit est AJOUTÉ (aucune fonction v6 retirée ni renommée). Doc : heli-tycoon-studio/v7/api-v7.md

// ---------- 0. Calendrier des nouveautés v7 (entrent dans CFG.prog, une par jour comme le reste) ----------
// d : jour d'exploitation minimal (gateDay) ; le programme les fait passer en priorité, sans en donner plus d'une par jour
CFG.v7 = { items: [
  { id: 'cafe', d: 1, n: 'Le café du matin', txt: 'Chaque jour, à ta première visite, l\'équipe t\'attend autour de la cafetière : un moment doux, un petit coup de pouce.' },
  { id: 'chat', d: 2, n: 'Biscotte, le chat de la base', txt: 'Un chat roux a adopté la base. Il se promène partout ; une caresse par jour lui fait très plaisir (et à l\'équipe aussi).' },
  { id: 'carnet', d: 3, n: 'Ton carnet de vol', txt: 'Heures de vol, plus beaux moments, records : ton carnet de pilote se remplit tout seul, à feuilleter quand tu veux.' },
  { id: 'cartes', d: 4, n: 'L\'album de cartes postales', txt: 'Une carte postale par destination, envoyée par les passagers. Ta boîte aux lettres vient d\'arriver.' },
  { id: 'fideles', d: 5, n: 'Clientes et clients fidèles', txt: 'Des habitués reviennent voler avec toi. Accueille-les bien : ils laissent des avis… et parfois des cadeaux.' },
  { id: 'histoire', d: 6, n: 'Les lettres de l\'équipage', txt: 'L\'équipage te confie ses histoires, au fil des jours : lettres, petites scènes, grands moments.' },
  { id: 'defi', d: 7, n: 'Le défi de la semaine', txt: 'Chaque semaine, le même défi pour tout le monde. Partage ton code de score avec tes amis et compare-vous.' },
  { id: 'missions', d: 8, n: 'Missions spéciales', txt: 'Des missions en plusieurs étapes, avec une vraie histoire et une récompense unique à la clé.' },
  { id: 'hangar', d: 9, n: 'Le hangar des appareils d\'exception', txt: 'Le vieux hangar est rangé : il accueille désormais tes appareils d\'exception et les pièces de musée.' },
  { id: 'atelier', d: 11, n: 'L\'atelier de livrée', txt: 'Compose ta propre livrée (couleurs, bandes, motif) et baptise tes appareils : immatriculation et surnom.' },
  { id: 'meteo', d: 13, n: 'Le bulletin météo', txt: 'Chaque base vit sa vraie météo, selon son climat et la saison. Par beau temps, les lignes volent un peu mieux.' },
  { id: 'saisons', d: 15, n: 'Saisons et fêtes', txt: 'Les saisons suivent le calendrier réel de chaque base (la Patagonie vit l\'été pendant notre hiver). Les fêtes arrivent avec leurs surprises.' }
] };
CFG.v7.by = {}; for (const x of CFG.v7.items) CFG.v7.by[x.id] = x;

// ---------- 1. Agrandissements : gain perçu ----------
// keep : chefs conservés (lignes 1..keep) ; start : lignes rouvertes d'office (niveau 1) ; prime : secondes du revenu d'avant offertes au départ
// relFrom : à partir de cet agrandissement, « relance » (désactivée) : la base repart avec ses lignes, ses chefs et des niveaux réduits juste assez pour garder le revenu d'avant (relK) — plus jamais de chute du compteur
CFG.presV7 = { startEvery: 3, primeSec: 30, primeCap: 0.25, bonusEvery: 5, bonusIng: 3, relFrom: Infinity, relK: 1 }; // relance complète testée au simulateur : économie ×2 trop rapide (Concessions bloquées vers J60) → désactivée (relFrom: Infinity)
// éléments de décor débloqués au-delà du stade 20 (un tous les 5 agrandissements jusqu'à 60, puis tous les 10)
CFG.stages.push(
  { at: 25, id: 'phare', n: 'Phare de balisage' }, { at: 30, id: 'jardin2', n: 'Jardin de l\'équipage' }, { at: 35, id: 'atelier2', n: 'Grand atelier vitré' },
  { at: 40, id: 'monument', n: 'Monument aux pionniers' }, { at: 45, id: 'hotel', n: 'Hôtel des équipages' }, { at: 50, id: 'tour2', n: 'Seconde tour de contrôle' },
  { at: 55, id: 'kiosque2', n: 'Belvédère des visiteurs' }, { at: 60, id: 'drapeaux2', n: 'Allée des pavillons' }, { at: 70, id: 'fresque2', n: 'Fresque monumentale' },
  { at: 80, id: 'serre2', n: 'Serre tropicale' }, { at: 90, id: 'obs', n: 'Observatoire' }, { at: 100, id: 'arc', n: 'Arche du centenaire' }
);

// ---------- 2. Tutoriel diégétique (premier quart d'heure, porté par Camille) ----------
// tgt : élément à montrer (voir api-v7 § 2) ; c(S, b) : condition de validation ; ack : la joueuse touche la bulle pour continuer (ou auto après « auto » s)
// rw : petite récompense à la validation (ing lingots, xp, x2 secondes)
CFG.tuto = [ // v7.4 : tutoriel guidé sans minibus ni accueil (8 étapes, Camille et Léa, dans le décor) ; chaque étape non « ack » passe seule après 4 min
  { id: 'vol', who: 'camille', tgt: 'heli:0', txt: 'Bienvenue chez nous ! Je suis Camille, la cheffe de base. Touche l\'hélico de la Plage de Nice pour lancer ton premier vol. À chaque retour, les billets tombent directement dans la caisse de la base.', c: (S, b) => (S.cnt.trip || 0) >= 1 || b.earned > 0, rw: { ing: 1 }, skip: 240 },
  { id: 'niv', who: 'camille', tgt: 'line:0', txt: 'Nos premiers euros ! Touche la cabine de la Plage de Nice pour acheter un niveau : chaque vol rapportera davantage.', c: (S, b) => b.rl[0] >= 2, rw: { xp: 20 }, skip: 240 },
  { id: 'chef', who: 'camille', tgt: 'chef:r0', txt: 'Tu ne vas pas toucher l\'hélico toute la journée : embauche la cheffe de ligne, debout devant sa cabine. La ligne volera seule.', c: (S, b) => !!b.mr[0], rw: { ing: 1 }, skip: 240 },
  { id: 'lea', who: 'lea', kind: 'meet', tgt: 'crew:lea', ack: 1, auto: 12, txt: 'Salut, moi c\'est Léa, pilote. Trois mille heures de vol, et toujours le trac au premier décollage du matin. La Plage de Nice, c\'est moi : compte sur moi.', rw: { ing: 1 } },
  { id: 'ligne2', who: 'camille', tgt: 'open:1', txt: 'Les Îles de Lérins nous font de l\'œil. Touche la barrière « Ouvrir » pour lancer une deuxième ligne.', c: (S, b) => b.rl[1] >= 1, rw: { xp: 30, x2: 30 }, skip: 240 },
  { id: 'visite', who: 'lea', tgt: 'mx:0', txt: 'Mon hélico a ses heures : visite 100 h ! Touche-le pour l\'envoyer au hangar. La mécanicienne fait le reste, et la ligne rapportera ×1,25 ensuite.', c: (S, b) => (b.mxT && b.mxT[0] > 0) || (S.cnt.mx || 0) >= 1 || mxBays(b) > 0, mx: 1, rw: { ing: 1 }, skip: 240 },
  { id: 'agrandir', who: 'camille', tgt: 'pres', ack: 1, auto: 25, dyn: 'pres', txt: 'Le hangar, c\'est « Agrandir » : quand la caisse de la base atteint le prix des travaux, tout ce que la base produit rapporte bien plus et la base grandit à l\'écran. Niveaux et argent repartent de zéro ; tu gardes les cheffes, l\'équipage, les lingots et le décor.', rw: { xp: 30 } },
  { id: 'acc', who: 'camille', tgt: 'acc', txt: 'Une dernière chose : l\'accueil passagers, là-haut à gauche. Touche sa cabine pour l\'améliorer : +3 % sur toutes nos lignes à chaque niveau, et un nouvel équipement tous les 10 niveaux.', c: (S, b) => (+b.acc || 0) >= 1, rw: { xp: 20 }, skip: 60 }, // v7.6
  { id: 'fin', who: 'camille', kind: 'end', tgt: 'crew:camille', ack: 1, auto: 12, txt: 'Je te laisse les commandes. Désormais, c\'est toi qui décides : je suis au bureau si tu veux bavarder. Bienvenue dans la famille.', rw: { ing: 2 } }
];

// ---------- 3. Appareils d'exception (types génériques, sans marque) ----------
// rar : 1 Rare, 2 Exceptionnel, 3 Légendaire ; ty : silhouette de repli du rendu (l, t, o, r, v) ; shape : silhouette dédiée (art v7)
// src : comment on l'obtient (quest:<id>, ev:collec, everest, jalon:<j>, conc:<n>, story:<id>) ; liv : livrée exclusive ; r : bonus de la ligne d'affectation
CFG.rareN = ['', 'Rare', 'Exceptionnel', 'Légendaire'];
CFG.rare = [
  { id: 'ambu', n: 'Biturbine sanitaire', role: 'Ambulance aérienne', rar: 2, ty: 't', shape: 'ambu', src: 'quest:greffon', liv: 'xamb', r: 1.35, sar: 1.15, d: 'Cabine médicalisée, couveuse de transport, deux sièges d\'infirmière. L\'appareil qui ramène des vies.', mus: 'Le brancard repliable posé à côté, avec la couverture de survie pliée au carré.' },
  { id: 'camera', n: 'Monoturbine de prise de vue', role: 'Tournage et prise de vue', rar: 1, ty: 'l', shape: 'camera', src: 'quest:tournage', liv: 'xcin', r: 1.2, vip: 1.1, d: 'Boule gyrostabilisée sous le nez, portière déposée, harnais de cadreuse. Il a filmé les plus belles calanques.', mus: 'Une claquette de cinéma dédicacée par toute l\'équipe du film.' },
  { id: 'garde', n: 'Biturbine de sauvetage en mer', role: 'Recherche et sauvetage', rar: 2, ty: 'o', shape: 'sar', src: 'quest:evac', liv: 'xsar', r: 1.35, sar: 1.25, d: 'Treuil double, projecteur de recherche, caméra thermique. Il a fait toute la nuit de la Vésubie.', mus: 'Le gilet de treuillage, encore taché de boue.' },
  { id: 'lourd', n: 'Biturbine lourd offshore', role: 'Relève des plateformes', rar: 2, ty: 'o', shape: 'lourd', src: 'quest:releve', liv: 'xoff', r: 1.35, d: 'Dix-neuf places, flotteurs de secours, radar météo. Il ne craint ni la houle ni la nuit.', mus: 'Les gilets de survie rangés par tailles, comme à la relève.' },
  { id: 'bombardier', n: 'Hélicoptère bombardier d\'eau', role: 'Lutte anti-incendie', rar: 2, ty: 't', shape: 'feu', src: 'quest:feu', liv: 'xfeu', r: 1.35, d: 'Réservoir ventral de 3 000 litres, pompe d\'écopage, livrée rouge et jaune bien visible dans la fumée.', mus: 'Le seau de secours, cabossé, qui a servi tout l\'été.' },
  { id: 'altitude', n: 'Monoturbine de haute altitude', role: 'Secours en haute montagne', rar: 2, ty: 'r', shape: 'altitude', src: 'quest:lhotse', liv: 'xalt', r: 1.35, sar: 1.15, d: 'Turbine surpuissante, pales allégées, oxygène de bord. À l\'aise là où l\'air manque.', mus: 'Un piolet de l\'expédition, la dragonne encore nouée.' },
  { id: 'polaire', n: 'Biturbine polaire à skis', role: 'Logistique antarctique', rar: 3, ty: 't', shape: 'polaire', src: 'quest:antarctique', liv: 'xpol', r: 1.5, d: 'Patins à skis, réchauffeurs de batterie, orange vif pour être vu sur la glace. Il a ravitaillé la base australe.', mus: 'Un thermos cabossé et la carte de navigation annotée au crayon gras.' },
  { id: 'vip', n: 'Biturbine d\'affaires', role: 'Transport de prestige', rar: 2, ty: 'v', shape: 'vip', src: 'quest:gala', liv: 'xvip', r: 1.35, vip: 1.2, d: 'Cuir crème, vitres teintées, train rentrant. Le plus silencieux de la flotte.', mus: 'Un carton d\'invitation au gala, signé de la main de la marraine.' },
  { id: 'grue', n: 'Hélicoptère-grue', role: 'Levage lourd', rar: 3, ty: 't', shape: 'grue', src: 'quest:refuge', liv: 'xgru', r: 1.5, d: 'Cabine arrière vitrée pour le pilote de levage, crochet de cinq tonnes. Il a posé le refuge pièce par pièce.', mus: 'Le crochet d\'origine, peint en jaune.' },
  { id: 'heritage', n: 'Monoturbine « Héritage »', role: 'Le tout premier appareil de la base', rar: 3, ty: 'l', shape: 'heritage', src: 'quest:heritage', liv: 'xher', r: 1.5, d: 'Remis en état par Inès, boulon par boulon. Il vole à nouveau, aux couleurs de ses débuts.', mus: 'La plaque constructeur d\'origine, vissée sur un socle en bois.' },
  { id: 'piston', n: 'Biplace à pistons restauré', role: 'Appareil de collection', rar: 2, ty: 'l', shape: 'piston', src: 'ev:collec', liv: 'xpis', r: 1.35, d: 'Bulle en plexiglas, moteur à pistons, poutre en treillis. Un morceau d\'histoire qui sent l\'huile chaude.', mus: 'Le manuel de vol d\'époque, aux pages jaunies.' },
  { id: 'coax', n: 'Coaxial de très haute altitude', role: 'Posé au sommet du monde', rar: 3, ty: 'r', shape: 'coax', src: 'everest', liv: 'xsom', r: 1.5, d: 'Deux rotors superposés, aucun rotor de queue. Celui qui a touché le toit du monde.', mus: 'Un caillou du sommet, dans une boîte en verre.' },
  { id: 'proto', n: 'Prototype hybride silencieux', role: 'Essais en vol', rar: 3, ty: 'v', shape: 'proto', src: 'jalon:120', liv: 'xpro', r: 1.5, d: 'Propulsion hybride, rotor caréné, si discret que les mouettes ne s\'envolent plus. Confié à la base pour ses essais.', mus: 'Le cahier d\'essais, couvert de courbes et de petites notes.' },
  { id: 'gyro', n: 'Autogire de découverte', role: 'Vols de découverte', rar: 1, ty: 'l', shape: 'gyro', src: 'jalon:60', liv: 'xgyr', r: 1.2, d: 'Rotor libre, hélice propulsive, deux places en tandem. Pour voler cheveux au vent (avec un casque).', mus: 'Une paire de lunettes de vol à l\'ancienne.' },
  { id: 'tandem', n: 'Birotor en tandem', role: 'Transport lourd et expéditions', rar: 3, ty: 'o', shape: 'tandem', src: 'conc:10', liv: 'xtan', r: 1.5, d: 'Deux grands rotors, rampe arrière, soute immense. Il déménage un refuge en une matinée.', mus: 'La sangle de chargement d\'origine, enroulée avec soin.' },
  { id: 'ecole', n: 'Biplace école', role: 'Formation des jeunes pilotes', rar: 1, ty: 'l', shape: 'ecole', src: 'story:lea5', liv: 'xeco', r: 1.2, d: 'Double commande, instruments simples, un siège passager toujours occupé par quelqu\'un qui a le trac.', mus: 'Le tableau blanc de la première salle de cours de Léa.' },
  { id: 'hydro', n: 'Monoturbine à flotteurs', role: 'Baptêmes au-dessus de l\'eau', rar: 1, ty: 'l', shape: 'hydro', src: 'quest:baleines', liv: 'xflo', r: 1.2, d: 'Flotteurs gonflables, peinture anti-sel. Il se pose sur l\'eau calme pour écouter les baleines.', mus: 'Un hydrophone et l\'enregistrement du chant des baleines.' }
];
CFG.liv.push(
  { id: 'xamb', set: 'exception', n: 'Croix de vie', pat: 'band', pal: { a: '#f4f6f5', b: '#1f8a5b', c: '#f2c14e' }, src: 'Biturbine sanitaire' },
  { id: 'xcin', set: 'exception', n: 'Clap de fin', pat: 'cheat', pal: { a: '#1b1b1f', b: '#f4f1ea', c: '#c9a227' }, src: 'Monoturbine de prise de vue' },
  { id: 'xsar', set: 'exception', n: 'Sauvetage en mer', pat: 'split', pal: { a: '#f4f1ea', b: '#e4580b', c: '#1d2b44' }, src: 'Biturbine de sauvetage en mer' },
  { id: 'xoff', set: 'exception', n: 'Relève', pat: 'band', pal: { a: '#f6c800', b: '#2f3a44', c: '#f4f1ea' }, src: 'Biturbine lourd offshore' },
  { id: 'xfeu', set: 'exception', n: 'Braises', pat: 'chevron', pal: { a: '#c8102e', b: '#ffcd00', c: '#1a1a1a' }, src: 'Hélicoptère bombardier d\'eau' },
  { id: 'xalt', set: 'exception', n: 'Haute altitude', pat: 'swoosh', pal: { a: '#f4f1ea', b: '#b3262d', c: '#1d2b44' }, src: 'Monoturbine de haute altitude' },
  { id: 'xpol', set: 'exception', n: 'Polaire', pat: 'split', pal: { a: '#ff6b1a', b: '#f4f6f8', c: '#1d2b44' }, src: 'Biturbine polaire à skis' },
  { id: 'xvip', set: 'exception', n: 'Nuit de gala', pat: 'cheat', pal: { a: '#101418', b: '#c9a227', c: '#e9dcc0' }, src: 'Biturbine d\'affaires' },
  { id: 'xgru', set: 'exception', n: 'Levage', pat: 'checker', pal: { a: '#f2b705', b: '#222629', c: '#f4f1ea' }, src: 'Hélicoptère-grue' },
  { id: 'xher', set: 'exception', n: 'Héritage', pat: 'band', pal: { a: '#efe6d2', b: '#2e5e4e', c: '#b0713a' }, src: 'Monoturbine « Héritage »' },
  { id: 'xpis', set: 'exception', n: 'Aluminium poli', pat: 'cheat', pal: { a: '#c9ccd1', b: '#a4161a', c: '#f4f1ea' }, src: 'Biplace à pistons restauré' },
  { id: 'xsom', set: 'exception', n: 'Sommet', pat: 'swoosh', pal: { a: '#13294b', b: '#f2c14e', c: '#eaf2f8' }, src: 'Coaxial de très haute altitude' },
  { id: 'xpro', set: 'exception', n: 'Prototype', pat: 'split', pal: { a: '#5c6670', b: '#2ec4b6', c: '#e9ecef' }, src: 'Prototype hybride silencieux' },
  { id: 'xgyr', set: 'exception', n: 'Coquelicot', pat: 'swoosh', pal: { a: '#f3ead8', b: '#d62828', c: '#2b2d42' }, src: 'Autogire de découverte' },
  { id: 'xtan', set: 'exception', n: 'Expédition', pat: 'band', pal: { a: '#5a6b47', b: '#e9dcc0', c: '#1a1a1a' }, src: 'Birotor en tandem' },
  { id: 'xeco', set: 'exception', n: 'École', pat: 'chevron', pal: { a: '#ffffff', b: '#2f6db5', c: '#f2c14e' }, src: 'Biplace école' },
  { id: 'xflo', set: 'exception', n: 'Lagon', pat: 'swoosh', pal: { a: '#f4f6f5', b: '#1aa7a1', c: '#0b3954' }, src: 'Monoturbine à flotteurs' },
  // livrées des missions et des défis
  { id: 'xnoc', set: 'missions', n: 'Noces de glace', pat: 'swoosh', pal: { a: '#fbf8f3', b: '#a8c5da', c: '#c9a227' }, src: 'Mission « Oui sur la glace »' },
  { id: 'xbal', set: 'missions', n: 'Chant des baleines', pat: 'split', pal: { a: '#0b3954', b: '#bfd7ea', c: '#f4f1ea' }, src: 'Mission « Le chant des baleines »' },
  { id: 'xbis', set: 'missions', n: 'Biscotte', pat: 'chevron', pal: { a: '#f3ead8', b: '#d97a2b', c: '#5b3a1e' }, src: '30 caresses à Biscotte' },
  { id: 'df1', set: 'defis', n: 'Podium bronze', pat: 'band', pal: { a: '#f4f1ea', b: '#b0713a', c: '#1d2b44' }, src: '1er défi en or' },
  { id: 'df2', set: 'defis', n: 'Podium argent', pat: 'band', pal: { a: '#1d2b44', b: '#c0c6cc', c: '#f4f1ea' }, src: '4 défis en or' },
  { id: 'df3', set: 'defis', n: 'Podium or', pat: 'band', pal: { a: '#111821', b: '#d4af37', c: '#f4f1ea' }, src: '8 défis en or' },
  { id: 'df4', set: 'defis', n: 'Grand chelem', pat: 'checker', pal: { a: '#f4f1ea', b: '#d4af37', c: '#111821' }, src: '12 défis en or' }
);
for (const l of CFG.liv) LIV_BY[l.id] = l;
for (const st of ['exception', 'missions', 'defis']) if (CFG.livSets.indexOf(st) < 0) CFG.livSets.push(st);
Object.assign(CFG.livSetN, { exception: 'Appareils d\'exception', missions: 'Missions', defis: 'Défis' });

// ---------- 4. Pièces de musée (hangar) ----------
CFG.mus = [
  { id: 'helice', n: 'Hélice en bois de 1912', d: 'Lamellé-collé de noyer, bord d\'attaque en laiton. Offerte par un ancien de l\'aéroclub.' },
  { id: 'carnet', n: 'Le carnet de vol du père de Camille', d: 'Couverture en toile bleue, 4 212 heures, et une écriture penchée qui ne tremble jamais.' },
  { id: 'cle', n: 'La clé de la grand-mère d\'Inès', d: 'Clé plate de 13, polie par quarante ans de chaînes de montage.' },
  { id: 'gant', n: 'Le gant de treuilliste de Rose', d: 'Cuir épais, usé au pouce. Vingt ans de câble.' },
  { id: 'glaciere', n: 'Glacière de transport d\'organe', d: 'Retirée du service après le vol du cœur de Lucie. Un dessin d\'enfant est scotché dessus.' },
  { id: 'clap', n: 'Claquette de cinéma dédicacée', d: '« Scène 42, prise 1 : la bonne. » Signée par toute l\'équipe du film.' },
  { id: 'bouquet', n: 'Bouquet de la mariée du glacier', d: 'Edelweiss et brins de lavande séchés, sous une petite cloche de verre.' },
  { id: 'medaille', n: 'Médaille de la Vésubie', d: 'Remise par la commune à toute l\'équipe, après la nuit de la crue.' },
  { id: 'lanterne', n: 'Lanterne de plateforme', d: 'Elle éclairait le pont d\'envol de Bravo par nuit de brouillard.' },
  { id: 'casque', n: 'Casque de feu', d: 'Casque de pilote bombardier, noirci par la fumée de l\'été des braises.' },
  { id: 'piolet', n: 'Piolet de l\'expédition Lhotse', d: 'Manche en frêne, dragonne rouge. Il a dormi au camp III.' },
  { id: 'boussole', n: 'Boussole du cap Horn', d: 'Boussole de cockpit, aiguille encore parfaitement libre.' },
  { id: 'affiche', n: 'Affiche du gala de Monaco', d: 'Grand format, sérigraphie bleu nuit et or.' },
  { id: 'radio', n: 'Radio du refuge de l\'Aiguille', d: 'Poste à lampes qui a appelé la vallée pendant trente hivers.' },
  { id: 'hydrophone', n: 'Hydrophone de Valdés', d: 'Avec l\'enregistrement du chant d\'une baleine franche et de son petit.' },
  { id: 'drapeau', n: 'Drapeau de prière de Pema', d: 'Cinq couleurs délavées par le vent du camp de base.' },
  { id: 'collier', n: 'Le premier collier de Biscotte', d: 'Rouge, avec une petite médaille en forme d\'hélice.' },
  { id: 'cafetiere', n: 'La cafetière italienne de l\'équipe', d: 'Elle a fait plus de cafés que d\'heures de vol. Le joint siffle un peu.' },
  { id: 'boule', n: 'Boule à neige de la base', d: 'Une minuscule base et son hélico sous la neige. Cadeau de Noël de l\'équipe.' },
  { id: 'maquette', n: 'Maquette au 1/20', d: 'Montée par Paul, 9 ans, pendant les vacances. Toutes les pièces y sont.' }
];

// ---------- 5. Fil rouge : histoires de l'équipage ----------
// d : jour d'exploitation minimal ; req : condition ({crew, base, quest, story}) ; kind : lettre | scene ; emo : moment fort ; rw : {ing, mus, rare, liv}
CFG.arcs = [
  { id: 'camille', who: 'camille', n: 'Camille, cheffe de base' }, { id: 'lea', who: 'lea', n: 'Léa, pilote' }, { id: 'ines', who: 'ines', n: 'Inès, mécanicienne' },
  { id: 'rose', who: 'rose', n: 'Rose, treuilliste' }, { id: 'margaux', who: 'margaux', n: 'Margaux, pilote de montagne' }, { id: 'aicha', who: 'aicha', n: 'Aïcha, pilote du désert' },
  { id: 'ingrid', who: 'ingrid', n: 'Ingrid, pilote offshore' }, { id: 'pema', who: 'pema', n: 'Pema, pilote de l\'Himalaya' }
];
CFG.story = [
  { id: 'cam1', arc: 'camille', d: 1, kind: 'lettre', n: 'Le carnet à spirale', txt: 'Je note tout dans ce carnet : les prénoms des passagers, la météo du matin, le nombre de cafés. Le premier jour, j\'y ai écrit une seule phrase : « Tenir jusqu\'à l\'été. » Aujourd\'hui, j\'ai envie d\'écrire autre chose. Merci d\'être là.', sign: 'Camille', rw: { ing: 3 } },
  { id: 'lea1', arc: 'lea', d: 2, kind: 'lettre', n: 'Le trac', txt: 'Tu sais pourquoi j\'ai encore le trac après trois mille heures ? Parce que le jour où je ne l\'aurai plus, je deviendrai dangereuse. Mon instructeur me disait ça. Maintenant, c\'est moi qui le dis aux jeunes.', sign: 'Léa', rw: { ing: 3 } },
  { id: 'ines1', arc: 'ines', d: 4, req: { crew: 'ines' }, kind: 'scene', n: 'La caisse à outils', txt: 'Inès ouvre une vieille caisse en bois : des clés usées, polies par les mains. « Celles de ma grand-mère. Elle était ajusteuse sur les chaînes d\'avions, à Toulouse. Elle n\'a jamais eu le droit de signer une remise en service. Moi, si. »', rw: { ing: 3 } },
  { id: 'cam2', arc: 'camille', d: 5, kind: 'scene', n: 'La photo du bureau', txt: 'Sur le bureau de Camille, une photo jaunie : un homme en combinaison devant un petit hélico à bulle. « Mon père. Il faisait les évacuations sanitaires dans l\'arrière-pays, dans les années quatre-vingt. C\'est lui qui m\'a appris à lire un ciel. » Elle repose le cadre, bien droit.', rw: { ing: 3 } },
  { id: 'rose1', arc: 'rose', d: 6, req: { crew: 'rose' }, kind: 'scene', n: 'Respirer', txt: 'Rose resserre son harnais en souriant. « On ne s\'habitue jamais au moment où les pieds quittent le patin. On apprend juste à respirer pendant. »', rw: { ing: 3 } },
  { id: 'mar1', arc: 'margaux', d: 8, req: { crew: 'margaux' }, kind: 'scene', n: 'Lire la neige', txt: 'Chaque matin, Margaux passe une heure à regarder les pentes à la jumelle avant de dire oui à un vol. Les clients râlent un peu. Puis, un jour, ils comprennent.', rw: { ing: 3 } },
  { id: 'lea2', arc: 'lea', d: 9, kind: 'scene', n: 'Le premier solo', txt: 'Léa observe la stagiaire depuis la fenêtre de la tour, une tasse à la main. Elle ne dit rien pendant tout le vol. Quand l\'hélico se pose, elle sourit : « Elle a posé mieux que moi à mon premier solo. Ne lui répète pas. »', rw: { ing: 4 } },
  { id: 'aic1', arc: 'aicha', d: 10, req: { crew: 'aicha' }, kind: 'scene', n: 'Le nom des dunes', txt: 'Aïcha donne un nom à chaque dune qu\'elle survole. « Elles bougent avec le vent, alors il faut leur trouver un nouveau nom à chaque saison. » Celle de ce matin s\'appelle Patience.', rw: { ing: 4 } },
  { id: 'ing1', arc: 'ingrid', d: 12, req: { crew: 'ingrid' }, kind: 'scene', n: 'Bravo, finale', txt: 'Ingrid parle peu à la radio. « Bravo, finale. » « Posée. » Les équipes des plateformes disent que sa voix les rassure plus qu\'un bulletin météo.', rw: { ing: 4 } },
  { id: 'cam3', arc: 'camille', d: 14, kind: 'lettre', n: 'Les comptes', txt: 'Hier soir, j\'ai refait les comptes trois fois, pour être sûre. Pour la première fois depuis l\'ouverture, la base gagne plus qu\'elle ne dépense. J\'ai appelé ma mère. Elle a pleuré, moi aussi. Ne le répète à personne.', sign: 'Camille', rw: { ing: 5 } },
  { id: 'ines2', arc: 'ines', d: 18, req: { crew: 'ines' }, kind: 'lettre', n: 'Qualification turbine', txt: 'J\'ai réussi la qualification turbine. Je ne savais pas à qui le dire en premier, alors je te l\'écris. Ma grand-mère aurait dit : « Bon. Et maintenant, au travail. » Alors au travail.', sign: 'Inès', rw: { ing: 5 } },
  { id: 'lea3', arc: 'lea', d: 20, kind: 'lettre', n: 'Une offre', txt: 'Une grande école de pilotage m\'a proposé un poste d\'instructrice, à Paris. Le salaire, les horaires : tout est mieux. Mais ici, je vois la mer en décollant. Je te dirai ce que je décide.', sign: 'Léa', rw: { ing: 5 } },
  { id: 'mar2', arc: 'margaux', d: 24, req: { crew: 'margaux' }, kind: 'lettre', n: 'Le refuge de l\'Aiguille', txt: 'Mon amie Claire tient le refuge de l\'Aiguille, à 2 800 mètres. Le vieux bâtiment ne passera pas un hiver de plus et la route est coupée jusqu\'en juin. Si un jour on peut l\'aider, je serai la première volontaire.', sign: 'Margaux', rw: { ing: 5 } },
  { id: 'rose2', arc: 'rose', d: 25, req: { crew: 'rose' }, kind: 'lettre', n: 'La petite fille du cap', txt: 'Il y a quinze ans, j\'ai treuillé une petite fille tombée d\'un voilier, au large du cap d\'Antibes. Elle avait sept ans et elle n\'a pas lâché mon gilet de tout le vol. Je pense à elle chaque fois que la mer est grise.', sign: 'Rose', rw: { ing: 5 } },
  { id: 'aic2', arc: 'aicha', d: 28, req: { crew: 'aicha' }, kind: 'lettre', n: 'Ma petite sœur', txt: 'Ma petite sœur veut devenir pilote. Mon père dit que c\'est un métier trop dur. Je lui ai répondu que c\'était justement pour ça qu\'elle devait le faire.', sign: 'Aïcha', rw: { ing: 5 } },
  { id: 'cam4', arc: 'camille', d: 30, req: { base: 1 }, kind: 'scene', n: 'Sous la bâche', txt: 'Camille t\'emmène au fond du vieux hangar et soulève une bâche : la carcasse d\'un monoturbine des années soixante-dix, sans rotor. « L\'appareil de mon père. Je l\'ai racheté à la casse. Un jour, il revolera. » Derrière vous, Inès fait semblant de ne pas avoir entendu. Mais elle prend des notes.', rw: { ing: 6 } },
  { id: 'ing2', arc: 'ingrid', d: 32, req: { crew: 'ingrid' }, kind: 'lettre', emo: 1, n: 'Les premiers pas', txt: 'Ma fille a fait ses premiers pas hier soir. J\'étais sur la plateforme Bravo, bloquée par le brouillard. Mon mari m\'a envoyé la vidéo ; je l\'ai regardée quarante fois dans la cabine. Ce soir, je rentre. Et demain, je pose le casque une semaine.', sign: 'Ingrid', rw: { ing: 6 } },
  { id: 'lea4', arc: 'lea', d: 35, kind: 'scene', n: 'La décision', txt: 'Léa a refusé l\'offre de Paris. À la place, elle a demandé à Camille un coin du hangar, deux chaises et un tableau blanc. « On va former nos pilotes nous-mêmes. » La pancarte « École » est écrite à la main, un peu de travers. Personne n\'ose la redresser.', rw: { ing: 6 } },
  { id: 'pem1', arc: 'pema', d: 36, req: { crew: 'pema' }, kind: 'scene', n: 'Lukla', txt: 'Pema est née au bout de la piste de Lukla. Petite, elle comptait les avions qui se posaient. Aujourd\'hui, ce sont les enfants du village qui comptent ses hélicos.', rw: { ing: 6 } },
  { id: 'ines3', arc: 'ines', d: 40, req: { crew: 'ines' }, kind: 'scene', n: 'L\'oreille', txt: 'En pleine nuit, Inès débarque au hangar, le pyjama sous son blouson : « La turbine de la trois faisait un bruit bizarre hier. » Elle avait raison : un roulement fatigué, trouvé trois cents heures avant qu\'il ne lâche. Elle est repartie se coucher sans un mot de plus.', rw: { ing: 6 } },
  { id: 'pem2', arc: 'pema', d: 45, req: { crew: 'pema' }, kind: 'lettre', n: 'Des cahiers pour l\'école', txt: 'Avec une partie de ma prime, j\'ai acheté des cahiers et des crayons pour l\'école de mon village. Les enfants m\'ont envoyé un dessin : un hélicoptère avec un grand sourire. Je te l\'envoie. Accroche-le au hangar, s\'il te plaît.', sign: 'Pema', rw: { ing: 7 } },
  { id: 'rose3', arc: 'rose', d: 50, req: { crew: 'rose', story: 'rose2' }, kind: 'scene', emo: 1, n: 'Une visite', txt: 'Une jeune femme en tenue de secouriste se présente à la tour et demande Rose. « Vous ne vous souvenez sûrement pas de moi. Cap d\'Antibes, il y a quinze ans. » Rose ne dit rien. Elle la prend dans ses bras, très longtemps. Sofia, à l\'escale, a dû aller chercher des mouchoirs pour tout le monde.', rw: { ing: 8 } },
  { id: 'mar3', arc: 'margaux', d: 55, req: { crew: 'margaux' }, kind: 'scene', n: 'Risque 4', txt: 'Un matin de risque 4, Margaux refuse une dépose hors-piste malgré un très gros pourboire. Le soir, la pente a lâché. Le client revient le lendemain, sans un mot, avec des croissants pour toute l\'équipe.', rw: { ing: 8 } },
  { id: 'cam5', arc: 'camille', d: 60, req: { story: 'cam4' }, kind: 'lettre', emo: 1, n: 'Mon père', txt: 'Mon père est parti cette nuit, doucement, à l\'hôpital de Nice. La dernière chose qu\'il m\'a demandée, c\'est si les hélicos volaient bien aujourd\'hui. Je lui ai dit que oui, qu\'il y en avait partout dans le ciel, et que c\'était un peu grâce à lui. Je reviens dans quelques jours. L\'équipe sait quoi faire.', sign: 'C.' },
  { id: 'aic3', arc: 'aicha', d: 60, req: { crew: 'aicha', story: 'aic2' }, kind: 'scene', n: 'Le baptême', txt: 'Aïcha a emmené sa petite sœur voler au-dessus des dunes, à l\'heure dorée. Leur père est venu. Il a regardé tout le vol depuis le parking, les bras croisés. Au retour, il a seulement demandé combien coûtait une licence.', rw: { ing: 8 } },
  { id: 'ing3', arc: 'ingrid', d: 65, req: { crew: 'ingrid' }, kind: 'scene', n: 'Le casque jaune', txt: 'Ingrid a installé un coin enfant dans la salle des pilotes, « au cas où ». Les jours de relève, sa fille vient voir maman décoller, un casque anti-bruit jaune sur les oreilles, le pouce levé comme les grands.', rw: { ing: 8 } },
  { id: 'lea5', arc: 'lea', d: 70, req: { story: 'lea4' }, kind: 'lettre', emo: 1, n: 'Monsieur Ferrand', txt: 'Mon instructeur, Monsieur Ferrand, est venu voir l\'école aujourd\'hui. Il a quatre-vingt-quatre ans. Il s\'est assis au fond, il a écouté tout le cours sans rien dire, puis il m\'a serré la main très longtemps. Il a juste demandé : « Tu as toujours le trac, j\'espère ? » J\'ai dit oui. Il a eu l\'air rassuré. On a reçu un biplace pour l\'école : il est à toi aussi.', sign: 'Léa', rw: { rare: 'ecole' } },
  { id: 'pem3', arc: 'pema', d: 70, req: { crew: 'pema' }, kind: 'scene', emo: 1, n: 'Une petite Pema', txt: 'Un matin de mousson, Pema a posé l\'hélico sur un replat minuscule pour évacuer une femme sur le point d\'accoucher. La petite est née à Katmandou deux heures plus tard. Ses parents l\'ont appelée Pema.', rw: { ing: 10 } },
  { id: 'rose4', arc: 'rose', d: 75, req: { crew: 'rose', story: 'rose3' }, kind: 'lettre', n: 'La relève', txt: 'Elle s\'appelle Maëlle. Elle a terminé sa formation de treuilliste. Je lui ai demandé si elle voulait venir chez nous ; elle a dit oui avant que je finisse ma phrase. Je t\'offre mon vieux gant : il a fait son temps, il a sa place au musée.', sign: 'Rose', rw: { mus: 'gant' } },
  { id: 'ines4', arc: 'ines', d: 80, req: { crew: 'ines' }, kind: 'lettre', n: 'La clé', txt: 'Je t\'ai laissé un paquet sur le bureau. Dedans, la plus vieille clé de la caisse de ma grand-mère. Elle a assez travaillé : elle mérite le musée du hangar. Moi, je garde les autres.', sign: 'Inès', rw: { mus: 'cle' } },
  { id: 'mar4', arc: 'margaux', d: 90, req: { crew: 'margaux' }, kind: 'scene', emo: 1, n: 'Le bureau de Margaux', txt: 'Margaux a emmené sa mère, soixante-dix ans, voir le Mont-Blanc d\'en haut pour la première fois. En redescendant, sa mère a simplement dit : « Alors c\'est ça, ton bureau. » Margaux a dû fixer l\'altimètre un long moment.', rw: { ing: 12 } },
  { id: 'cam6', arc: 'camille', d: 100, req: { quest: 'heritage' }, kind: 'scene', emo: 1, n: 'Premier vol', txt: 'L\'« Héritage » décolle au lever du soleil, repeint aux couleurs de ses débuts. Camille est aux commandes, Léa à sa gauche. Toute l\'équipe est sur l\'aire, même Biscotte. En revenant, Camille dit seulement : « Il aurait adoré. » Puis elle rouvre son carnet à spirale, et écrit longtemps.', rw: { mus: 'carnet' } },
  { id: 'pem4', arc: 'pema', d: 110, req: { crew: 'pema' }, kind: 'lettre', n: 'Le drapeau de prière', txt: 'Je t\'ai rapporté un drapeau de prière du camp de base. Accroche-le près des hélicos : le vent portera nos vœux à tous les équipages, partout où ils volent.', sign: 'Pema', rw: { mus: 'drapeau' } }
];

// ---------- 6. Missions à histoire (plusieurs étapes, récompense unique) ----------
// étapes : t = tap (toucher le marqueur de mission dans le décor), trip (vols sur la base bk), lvl (ligne i de bk au niveau g), ev (événements gérés),
// sar (sauvetages), vip, mx (visites d'entretien), wait (secondes de jeu)
CFG.quests = [
  { id: 'greffon', n: 'Le cœur de Lucie', bk: 0, d: 8, who: 'camille', intro: 'L\'hôpital appelle : un cœur arrive de Marseille pour Lucie, douze ans. Il nous faut un appareil prêt, un créneau dégagé et une équipe au complet.',
    steps: [{ t: 'tap', txt: 'Prépare l\'appareil sanitaire : touche le hangar.' }, { t: 'trip', g: 30, txt: 'Libère le créneau : 30 vols sur la base.' }, { t: 'wait', g: 90, txt: 'Le bloc opératoire se prépare…' }, { t: 'tap', txt: 'Feu vert ! Touche l\'hélico pour décoller.' }],
    end: 'Le cœur est arrivé avec onze minutes d\'avance. Lucie va bien. Sa mère a laissé un dessin à la tour : un hélico avec un cœur à la place du rotor.', rw: { rare: 'ambu', mus: 'glaciere', ing: 10 } },
  { id: 'tournage', n: 'Silence, on tourne', bk: 0, d: 16, who: 'sofia', intro: 'Une réalisatrice veut tourner la dernière scène de son film au-dessus des calanques, à l\'heure dorée. Elle a besoin d\'un pilote, d\'un appareil et de beaucoup de patience.',
    steps: [{ t: 'tap', txt: 'Accueille l\'équipe de tournage : touche l\'hélico.' }, { t: 'ev', g: 2, txt: 'La météo fait des siennes : gère 2 événements.' }, { t: 'trip', g: 50, txt: 'Repérages : 50 vols sur la base.' }, { t: 'wait', g: 60, txt: 'On attend la lumière…' }, { t: 'tap', txt: 'Moteur… action ! Touche l\'hélico.' }],
    end: 'La scène est dans la boîte en une seule prise. La réalisatrice vous offre l\'appareil de prise de vue « pour les prochains films ».', rw: { rare: 'camera', mus: 'clap', ing: 10 } },
  { id: 'mariage', n: 'Oui sur la glace', bk: 1, d: 22, who: 'margaux', intro: 'Thibault veut demander Clara en mariage sur le glacier d\'Aletsch, au lever du jour. Margaux connaît le replat parfait, encore faut-il que tout soit prêt.',
    steps: [{ t: 'tap', txt: 'Rencontre Thibault près de l\'hélico (il est très nerveux) : touche l\'hélico.' }, { t: 'trip', g: 40, txt: 'Reconnaissances : 40 vols sur la base.' }, { t: 'lvl', i: 2, g: 25, txt: 'Glacier d\'Aletsch au niveau 25.' }, { t: 'tap', txt: 'Lever du soleil : touche l\'hélico.' }],
    end: 'Elle a dit oui avant même qu\'il ait fini sa phrase. Le bouquet de la mariée est accroché dans le hangar.', rw: { liv: 'xnoc', mus: 'bouquet', ing: 12 } },
  { id: 'evac', n: 'La nuit de la Vésubie', bk: 0, d: 28, who: 'rose', intro: 'Orage historique dans l\'arrière-pays : la rivière est sortie de son lit et des villages sont coupés du monde. Toute la base est mobilisée cette nuit.',
    steps: [{ t: 'tap', txt: 'Alerte ! Touche le hangar pour armer les appareils.' }, { t: 'sar', g: 1, txt: 'Réussis un sauvetage.' }, { t: 'trip', g: 60, txt: 'Ravitaillements : 60 vols sur la base.' }, { t: 'mx', g: 1, txt: 'Fais une visite d\'entretien des appareils.' }, { t: 'tap', txt: 'Dernière rotation au petit matin : touche l\'hélico.' }],
    end: 'Cent douze personnes hélitreuillées en une nuit. La commune vous remet une médaille, et un appareil de sauvetage en mer rejoint la flotte.', rw: { rare: 'garde', mus: 'medaille', ing: 12 } },
  { id: 'releve', n: 'Relève par gros temps', bk: 3, d: 30, who: 'ingrid', intro: 'Une tempête approche de la plateforme Bravo et quarante techniciens doivent rentrer à terre avant la nuit. Ingrid est prête, il lui faut un gros porteur.',
    steps: [{ t: 'tap', txt: 'Briefing météo avec Ingrid : touche l\'hélico.' }, { t: 'trip', g: 50, txt: 'Rotations : 50 vols sur la base.' }, { t: 'ev', g: 2, txt: 'Gère 2 événements.' }, { t: 'tap', txt: 'Dernier appontage : touche l\'hélico.' }],
    end: 'Tout le monde est rentré pour le dîner. L\'exploitant vous confie un biturbine lourd offshore.', rw: { rare: 'lourd', mus: 'lanterne', ing: 12 } },
  { id: 'feu', n: 'L\'été des braises', bk: 0, d: 40, who: 'oceane', intro: 'Le massif des Maures brûle depuis trois jours. La préfecture demande des renforts : chaque rotation compte.',
    steps: [{ t: 'tap', txt: 'Réquisition : touche le hangar.' }, { t: 'wait', g: 120, txt: 'Installation du réservoir ventral…' }, { t: 'trip', g: 80, txt: 'Largages : 80 vols sur la base.' }, { t: 'ev', g: 1, txt: 'Gère un événement.' }, { t: 'tap', txt: 'Le feu est fixé : touche l\'hélico pour rentrer.' }],
    end: 'Le feu est éteint, pas une maison n\'a brûlé. Un bombardier d\'eau reste à la base pour les prochains étés.', rw: { rare: 'bombardier', mus: 'casque', ing: 14 } },
  { id: 'lhotse', n: 'Expédition Lhotse', bk: 5, d: 45, who: 'pema', intro: 'Une cordée de quatre alpinistes prépare le Lhotse. Ils comptent sur vous pour les dépôts de matériel et, peut-être, pour redescendre.',
    steps: [{ t: 'tap', txt: 'Rencontre la cordée à Katmandou : touche l\'hélico.' }, { t: 'trip', g: 40, txt: 'Dépôts de matériel : 40 vols sur la base.' }, { t: 'lvl', i: 5, g: 25, txt: 'Lhotse au niveau 25.' }, { t: 'wait', g: 120, txt: 'Fenêtre météo : on attend…' }, { t: 'tap', txt: 'Sommet atteint ! Touche l\'hélico pour les redescendre.' }],
    end: 'Les quatre sont au sommet, et redescendus sains et saufs. Ils vous offrent leur piolet et un appareil de haute altitude.', rw: { rare: 'altitude', mus: 'piolet', ing: 14 } },
  { id: 'antarctique', n: 'Cap au Sud', bk: 4, d: 60, who: 'valentina', intro: 'La base scientifique antarctique attend son ravitaillement d\'hiver. Valentina veut tenter la traversée du passage de Drake.',
    steps: [{ t: 'tap', txt: 'Charge le matériel : touche le hangar.' }, { t: 'trip', g: 60, txt: 'Navettes : 60 vols sur la base.' }, { t: 'lvl', i: 2, g: 50, txt: 'Ushuaïa au niveau 50.' }, { t: 'mx', g: 1, txt: 'Révision complète avant la traversée.' }, { t: 'tap', txt: 'Cap au Sud : touche l\'hélico.' }],
    end: 'La base australe est ravitaillée pour tout l\'hiver. Les scientifiques vous laissent un biturbine polaire à skis.', rw: { rare: 'polaire', mus: 'boussole', ing: 16 } },
  { id: 'gala', n: 'Une nuit à Monaco', bk: 0, d: 70, who: 'sofia', intro: 'Le grand gala de charité de Monaco cherche une compagnie pour accueillir ses invités. Sofia a déjà sorti ses cinq langues.',
    steps: [{ t: 'tap', txt: 'Rencontre la marraine du gala : touche l\'hélico.' }, { t: 'vip', g: 3, txt: 'Attrape 3 clients VIP.' }, { t: 'trip', g: 100, txt: 'Navettes : 100 vols sur la base.' }, { t: 'tap', txt: 'Le dernier invité : touche l\'hélico.' }],
    end: 'Le gala a battu son record de dons. La marraine vous confie un biturbine d\'affaires… et une invitation pour l\'an prochain.', rw: { rare: 'vip', mus: 'affiche', ing: 16 } },
  { id: 'refuge', n: 'Le refuge de l\'Aiguille', bk: 1, d: 80, req: 'mar2', who: 'margaux', intro: 'Le nouveau refuge de Claire est prêt en kit, au fond de la vallée. Il faut le monter à 2 800 mètres, pièce par pièce, avant les premières neiges.',
    steps: [{ t: 'tap', txt: 'Retrouve Claire sur l\'aire : touche l\'hélico.' }, { t: 'trip', g: 80, txt: 'Héliportages : 80 vols sur la base.' }, { t: 'mx', g: 1, txt: 'Contrôle des élingues : visite d\'entretien.' }, { t: 'wait', g: 90, txt: 'Montage du toit…' }, { t: 'tap', txt: 'Dernière poutre : touche l\'hélico.' }],
    end: 'Le refuge est debout, la cheminée fume déjà. Claire vous donne la vieille radio du refuge, et la société de levage vous laisse sa grue volante.', rw: { rare: 'grue', mus: 'radio', ing: 16 } },
  { id: 'baleines', n: 'Le chant des baleines', bk: 4, d: 95, who: 'catalina', intro: 'Une biologiste veut enregistrer le chant des baleines franches de la péninsule Valdés, sans les déranger. Il faut voler haut, lentement, et se poser sur l\'eau.',
    steps: [{ t: 'tap', txt: 'Accueille la biologiste : touche l\'hélico.' }, { t: 'trip', g: 60, txt: 'Survols : 60 vols sur la base.' }, { t: 'ev', g: 2, txt: 'Gère 2 événements.' }, { t: 'wait', g: 90, txt: 'Silence, on écoute…' }, { t: 'tap', txt: 'Enregistrement terminé : touche l\'hélico.' }],
    end: 'Une mère et son petit ont chanté pendant vingt minutes. La biologiste vous laisse son hydrophone et un monoturbine à flotteurs.', rw: { rare: 'hydro', liv: 'xbal', mus: 'hydrophone', ing: 16 } },
  { id: 'heritage', n: 'L\'hélico de Camille', bk: 0, d: 100, req: 'cam5', who: 'ines', intro: 'Inès a un plan : remettre en vol l\'appareil du père de Camille, en secret, pour son anniversaire. Toute l\'équipe est dans la confidence.',
    steps: [{ t: 'tap', txt: 'Inès a trouvé un rotor : touche le hangar.' }, { t: 'mx', g: 2, txt: 'Deux visites d\'entretien pour tout vérifier.' }, { t: 'trip', g: 100, txt: 'Financer les pièces : 100 vols sur la base.' }, { t: 'wait', g: 180, txt: 'Peinture aux couleurs d\'origine…' }, { t: 'tap', txt: 'Surprise ! Touche le hangar pour ouvrir les portes.' }],
    end: 'Quand les portes s\'ouvrent, Camille reste longtemps immobile. Puis elle pose la main sur la porte du cockpit, comme on salue un vieil ami.', rw: { rare: 'heritage', mus: 'helice', ing: 20 } }
];

// ---------- 7. Clientes et clients fidèles ----------
// bk/i : base et ligne préférée ; d : jour d'arrivée (gateDay) ; gift : cadeau au seuil d'humeur 100 ; rev : 3 avis (humeur 40, 70, 100)
CFG.regs = [
  { id: 'colette', n: 'Colette', f: 1, bk: 0, i: 1, d: 5, bio: 'Soixante-dix-huit ans, va voir sa sœur aux îles de Lérins chaque mardi depuis cinquante ans.', gift: 'une boîte de calissons faits maison', rev: ['« Ponctuel, et le pilote m\'a aidée à monter. Je reviendrai mardi. »', '« Je connais tout l\'équipage par son prénom maintenant. Comme à la maison. »', '« Ma sœur dit que je ne parle plus que de vous. Elle a raison. »'] },
  { id: 'paul', n: 'Paul', f: 0, bk: 0, i: 0, d: 5, bio: 'Neuf ans, fan absolu d\'hélicoptères, vient chaque samedi avec son papa regarder les décollages.', gift: 'une maquette au 1/20 montée pendant les vacances', mus: 'maquette', rev: ['« Le pilote m\'a montré le tableau de bord !!! »', '« Quand je serai grand je serai mécanicien comme Inès. »', '« C\'est la meilleure compagnie du monde. Signé : Paul (9 ans et demi). »'] },
  { id: 'nora', n: 'Nora', f: 1, bk: 0, i: 2, d: 10, bio: 'Architecte, fait la navette vers Monaco pour ses chantiers et dessine les toits pendant le vol.', gift: 'un croquis de la base vue du ciel, encadré', rev: ['« Huit minutes pour Monaco, et une vue qui vaut tous les cafés. »', '« J\'ai dessiné le nouveau terminal de tête en volant. Merci pour l\'inspiration. »', '« Je ne prends plus la route. Plus jamais. »'] },
  { id: 'beatrice', n: 'Béatrice', f: 1, bk: 1, i: 0, d: 14, bio: 'Guide de haute montagne à la retraite. Monte une fois par mois saluer « son » Mont-Blanc.', gift: 'un vieux mousqueton porte-bonheur', rev: ['« La pilote connaît la montagne. Ça se sent dès le décollage. »', '« Margaux m\'a laissée choisir le passage. Quelle délicatesse. »', '« À mon âge, revoir les séracs de près, c\'est un cadeau immense. »'] },
  { id: 'salma', n: 'Salma', f: 1, bk: 2, i: 6, d: 18, bio: 'Médecin, assure chaque semaine la consultation du dispensaire de l\'oasis de Liwa.', gift: 'une jarre de dattes du dispensaire', rev: ['« Rapide et sûr. Mes patients ne m\'attendent plus. »', '« Aïcha a fait un détour pour me montrer les dunes au lever du jour. »', '« Grâce à vous, le dispensaire ouvre deux jours de plus par semaine. »'] },
  { id: 'hans', n: 'Hans', f: 0, bk: 1, i: 3, d: 22, bio: 'Photographe de montagne, toujours en quête de la lumière parfaite sur le Cervin.', gift: 'un tirage grand format du Cervin au lever du soleil', rev: ['« Porte ouverte, harnais solide, pilote patiente. Parfait. »', '« J\'ai enfin eu ma lumière. Trois ans que je l\'attendais. »', '« Mon exposition porte le nom de votre compagnie. C\'est la moindre des choses. »'] },
  { id: 'kirsty', n: 'Kirsty', f: 1, bk: 3, i: 0, d: 26, bio: 'Ingénieure de production sur la plateforme Alpha, deux semaines en mer, deux semaines à terre.', gift: 'un pot de confiture de mûres des Shetland', rev: ['« Appontage tout en douceur malgré la houle. Chapeau. »', '« Ingrid me dépose comme si c\'était un ascenseur. »', '« Mes enfants appellent votre hélico "le taxi de maman". »'] },
  { id: 'meriem', n: 'Meriem', f: 1, bk: 2, i: 3, d: 30, bio: 'Ingénieure, installe une centrale solaire en plein désert rouge.', gift: 'un petit panneau solaire pour la cabane du jardin', rev: ['« Pas une minute de retard, même par vent de sable. »', '« Vous transportez mes capteurs mieux que mon transporteur. »', '« La centrale est inaugurée. Votre nom est gravé sur la plaque, juste sous le mien. »'] },
  { id: 'agustina', n: 'Agustina', f: 1, bk: 4, i: 1, d: 34, bio: 'Glaciologue, mesure chaque mois le recul du Perito Moreno.', gift: 'une carotte de glace millénaire (dans un thermos)', rev: ['« Posé au millimètre au bord du front glaciaire. Impressionnant. »', '« Valentina sait exactement où je veux aller avant que je le dise. »', '« Mes mesures n\'ont jamais été aussi précises. Merci à toute l\'équipe. »'] },
  { id: 'olav', n: 'Olav', f: 0, bk: 3, i: 1, d: 40, bio: 'Cuisinier de plateforme, transporte toujours un sac de cannelles maison pour l\'équipage.', gift: 'une fournée de kanelbullar encore tièdes', rev: ['« Le vol est court, les cannelles aussi : tout le monde en voulait. »', '« Freya m\'a appris à attacher mon sac. Je suis devenu un pro. »', '« Je cuisinerai pour votre équipe à chaque relève. C\'est promis. »'] },
  { id: 'dolma', n: 'Dolma', f: 1, bk: 5, i: 1, d: 45, bio: 'Institutrice à Lukla, rapporte des livres de Katmandou pour sa classe.', gift: 'les dessins de toute sa classe', rev: ['« Mes cartons de livres sont arrivés secs. Un miracle de mousson. »', '« Pema a parlé de son métier à mes élèves. Trois veulent devenir pilotes. »', '« Les enfants ont baptisé un hélico en papier avec votre nom. »'] },
  { id: 'rosa', n: 'Rosa', f: 1, bk: 4, i: 6, d: 55, bio: 'Éleveuse en Terre de Feu, fait venir le vétérinaire en hélico quand les routes sont coupées.', gift: 'une écharpe en laine de ses moutons', rev: ['« Le vétérinaire est arrivé à temps. Les agneaux aussi. »', '« Toujours là quand le vent ferme les routes. »', '« Je vous ai tricoté une écharpe pour chaque membre de l\'équipage. »'] },
  { id: 'anjali', n: 'Anjali', f: 1, bk: 5, i: 2, d: 65, bio: 'Alpiniste, prépare son premier huit mille mètres sans oxygène.', gift: 'un foulard de prière de son expédition', rev: ['« Dépose au camp de base impeccable. On sent l\'expérience. »', '« Vous avez ramené mon matériel avant la neige. Merci. »', '« J\'ai réussi. Et c\'est vous que j\'ai appelés en premier. »'] },
  { id: 'yvonne', n: 'Yvonne', f: 1, bk: 0, i: 4, d: 75, bio: 'Peintre, part chaque printemps poser son chevalet au-dessus des Gorges du Verdon.', gift: 'une aquarelle des Gorges du Verdon', rev: ['« La pilote a tourné deux fois pour que je voie la couleur de l\'eau. »', '« Ce turquoise ! Je ne pensais pas qu\'il existait vraiment. »', '« Ma prochaine exposition s\'appelle "Vu d\'en haut". Pour vous. »'] }
];
CFG.regMood = { serve: 14, fly: 3, rare: 6, deco: 4, steps: [40, 70, 100], gapMin: 300, gapMax: 600, stay: 90 };

// ---------- 8. Cartes postales (une par destination, + cartes spéciales) ----------
CFG.postTxt = [
  ['La Baie des Anges, bleue à perte de vue.', 'Les pins parasols de Sainte-Marguerite, juste en dessous de nous.', 'Le Rocher et ses yachts, comme une maquette.', 'Le port de Saint-Tropez au petit matin.', 'Le turquoise du Verdon, entre deux falaises.', 'Les criques de Porquerolles, eau transparente.', 'Les calanques blanches et la mer couleur d\'encre.', 'Les montagnes corses qui plongent dans la mer.', 'Les eaux émeraude de la Sardaigne.', 'Un pont de croisière illuminé, en pleine mer.'],
  ['Le Mont-Blanc dans la lumière rose de l\'aube.', 'Les pistes de Courchevel, damées de frais.', 'Le grand glacier d\'Aletsch, fleuve de glace.', 'Le Cervin, seul au milieu du ciel.', 'Le lac d\'Annecy, bleu lagon au pied des montagnes.', 'Le village de Val d\'Isère sous la neige.', 'La face nord du Cervin, impressionnante.', 'Les tours de pierre pâle des Dolomites.', 'La Jungfrau et son train qui monte au ciel.', 'Un refuge secret que seuls les pilotes connaissent.'],
  ['La plus haute tour du monde, la tête dans les nuages.', 'Le palmier artificiel vu d\'en haut, parfait.', 'Les gratte-ciel de la Marina au coucher du soleil.', 'Les dunes rouges à perte de vue.', 'Les coupoles blanches d\'Abu Dhabi.', 'Un archipel dessiné en forme de monde.', 'L\'oasis de Liwa, îlot vert dans le sable.', 'Un musée en anneau d\'argent.', 'Un yacht royal à l\'ancre, comme un jouet.', 'La tour des records, encore plus haute.'],
  ['La plateforme Alpha sous un ciel de traîne.', 'Les lumières de Bravo dans la nuit.', 'Le grand champ d\'éoliennes en pleine mer.', 'Un navire-usine et ses mouettes.', 'Le port de granit d\'Aberdeen.', 'Les maisons colorées du quai de Bergen.', 'Les falaises des Shetland et leurs macareux.', 'Le géant d\'acier du champ Troll.', 'Un tanker immense vu de très haut.', 'Une base polaire dans la nuit claire.'],
  ['Les aiguilles du Fitz Roy dans les nuages.', 'Le front du Perito Moreno qui craque.', 'Ushuaïa, la ville du bout du monde.', 'Les tours de granit du Paine.', 'Le cap Horn et ses vagues légendaires.', 'Le lac Argentino couleur lait de glacier.', 'La Terre de Feu et ses moutons.', 'Les icebergs bleus du glacier Grey.', 'Les baleines de la péninsule Valdés.', 'La banquise antarctique à l\'infini.'],
  ['Les temples de Katmandou dans la brume.', 'La piste en pente de Lukla.', 'Les tentes jaunes du camp de base.', 'L\'Annapurna au coucher du soleil.', 'Le lac de Pokhara, reflet parfait.', 'La paroi du Lhotse, toute proche.', 'Les falaises ocre du Mustang.', 'La pyramide du K2, au loin.', 'Les monastères perchés du Bhoutan.', 'Le sommet de l\'Everest, le toit du monde.'],
  ['Les toits colorés de Reykjavik.', 'Le Lagon bleu, lait turquoise dans la lave.', 'Le Cercle d\'or, geysers et cascades.', 'La lave rouge du Fagradalsfjall.', 'Gullfoss, la chute d\'or.', 'Le sable noir et les vagues blanches.', 'Le Vatnajökull, glace à perte de vue.', 'Des aurores vertes sur Kirkjufell.', 'Les îles Vestmann dans la brume.', 'Un fjord de l\'Ouest, seul au monde.'],
  ['La baie de Tokyo, immense et calme.', 'Le mont Fuji, cône parfait.', 'Les temples de Kyoto dans les érables.', 'Osaka et ses néons.', 'La poudreuse d\'Hokkaido.', 'Okinawa, mer turquoise.', 'Hiroshima et ses îles.', 'Les Alpes japonaises enneigées.', 'L\'île de Sado, rizières en terrasses.', 'Un ryokan secret, bain fumant.'],
  ['Le bord sud, vertige garanti.', 'Le Colorado, ruban vert au fond.', 'Horseshoe Bend, le fer à cheval.', 'Antelope Canyon, lumière rouge.', 'Monument Valley, buttes rouges.', 'Le lac Powell, bleu dans la roche.', 'Bryce Canyon, cheminées orange.', 'Zion, falaises géantes.', 'La fumée des feux de Sedona.', 'La lumière du soir sur le canyon.'],
  ['Le Serengeti, plaine sans fin.', 'Le Masai Mara au lever du soleil.', 'Le Kilimandjaro, toit de l\'Afrique.', 'Le cratère du Ngorongoro.', 'Zanzibar, île aux épices.', 'L\'Okavango, delta vert.', 'Les chutes Victoria, tonnerre d\'eau.', 'Les feux du Kruger, vus d\'en haut.', 'Des éléphants sous l\'hélico.', 'La migration des gnous, fleuve vivant.'],
  ['La Havane et ses voitures anciennes.', 'Varadero, sable blanc.', 'Saint-Domingue, vieille ville.', 'Punta Cana, cocotiers.', 'Les Bahamas, eau de cristal.', 'La Jamaïque, montagnes vertes.', 'La Guadeloupe, papillon vert.', 'La Martinique, baie des Flamands.', 'Les Caïmans, mer turquoise.', 'Un yacht des Caraïbes à l\'ancre.'],
  ['Sydney et son opéra blanc.', 'La Grande Barrière, corail turquoise.', 'Uluru, rocher rouge immense.', 'Perth, ville de lumière.', 'Les mines du Pilbara, terre rouge.', 'La Tasmanie, forêts sauvages.', 'Brisbane et sa rivière.', 'Darwin, porte du nord.', 'Kangaroo Island, côte sauvage.', 'L\'outback, rouge à perte de vue.']
];
CFG.postSpecial = [
  { id: 'sp_noel', n: 'Joyeux Noël', txt: 'Toute l\'équipe autour du sapin du hangar.' }, { id: 'sp_an', n: 'Bonne année', txt: 'Feux d\'artifice au-dessus de la base.' },
  { id: 'sp_ete', n: 'Solstice d\'été', txt: 'Le plus long jour de l\'année, en vol jusqu\'au soir.' }, { id: 'sp_hiv', n: 'Solstice d\'hiver', txt: 'La nuit la plus longue, balisage allumé dès quinze heures.' },
  { id: 'sp_mus', n: 'Fête de la musique', txt: 'Un concert improvisé dans le hangar.' }, { id: 'sp_14', n: 'Quatorze juillet', txt: 'Feu d\'artifice vu depuis la tour.' },
  { id: 'sp_pq', n: 'Printemps', txt: 'Les jardinières des aires sont en fleurs.' }, { id: 'sp_nat', n: 'Fête nationale', txt: 'Drapeaux et lumières sur la base.' },
  { id: 'sp_trad', n: 'Fête de la tradition', txt: 'Asado et guitares chez les gauchos.' }, { id: 'sp_dash', n: 'Fêtes d\'automne', txt: 'Lampes à huile et cerfs-volants sur les toits.' },
  { id: 'sp_mai', n: 'Fête du 17 mai', txt: 'Défilé d\'enfants sur le quai de Bergen.' }, { id: 'sp_cand', n: 'La Chandeleur', txt: 'Crêpes pour tout l\'équipage.' }
];

// ---------- 9. Saisons et fêtes (date réelle, hémisphère de chaque base) ----------
CFG.hemi = ['N', 'N', 'N', 'N', 'S', 'N', 'N', 'N', 'N', 'S', 'N', 'S'];
CFG.seasonN = { hiver: 'Hiver', printemps: 'Printemps', ete: 'Été', automne: 'Automne' };
// sous-saisons par base (texte du bandeau) : [hiver, printemps, été, automne]
CFG.seasonSub = [
  ['Hiver doux de la Riviera', 'Printemps fleuri', 'Plein été', 'Arrière-saison dorée'],
  ['Saison de ski', 'Fonte des neiges', 'Été d\'alpage', 'Premières neiges'],
  ['Hiver doux, saison idéale', 'Printemps de sable', 'Saison chaude', 'Fin de la chaleur'],
  ['Tempêtes d\'hiver', 'Printemps venteux', 'Été des nuits claires', 'Coups de vent d\'automne'],
  ['Hiver austral', 'Printemps austral', 'Été austral', 'Automne austral'],
  ['Hiver sec et lumineux', 'Saison des expéditions', 'Mousson', 'Automne limpide'],
  ['Nuit polaire et aurores', 'Fonte des neiges', 'Soleil de minuit', 'Premières aurores'],
  ['Neige au nord', 'Cerisiers en fleurs', 'Été humide', 'Érables rouges'],
  ['Hiver sec', 'Printemps du désert', 'Chaleur du canyon', 'Lumière dorée'],
  ['Saison sèche', 'Pluies courtes', 'Grandes pluies', 'Migration'],
  ['Saison sèche', 'Printemps tropical', 'Saison cyclonique', 'Fin des cyclones'],
  ['Été austral', 'Automne doré', 'Hiver doux', 'Printemps austral']
];
// fêtes : m, d (début), len (jours), bases (null = toutes), card (carte postale), ing (cadeau), vip (VIP ×), all (base ×)
CFG.fetes = [
  { id: 'noel', n: 'Noël', m: 12, d: 20, len: 7, bases: [0, 1, 3, 4], card: 'sp_noel', ing: 10, mus: 'boule', all: 1.1, vip: 1.3, txt: 'Sapin dans le hangar, guirlandes sur la tour et chocolat chaud à la tour.' },
  { id: 'fdan', n: 'Fêtes de fin d\'année', m: 12, d: 20, len: 7, bases: [2, 5], ing: 6, all: 1.1, vip: 1.3, txt: 'Lumières sur la base et douceurs pour les passagers.' },
  { id: 'an', n: 'Nouvel An', m: 12, d: 31, len: 2, bases: null, card: 'sp_an', ing: 10, all: 1.15, vip: 1.5, txt: 'Vols panoramiques de minuit et feux d\'artifice.' },
  { id: 'cand', n: 'La Chandeleur', m: 2, d: 2, len: 1, bases: [0, 1], card: 'sp_cand', ing: 4, all: 1.05, vip: 1.2, txt: 'Crêpes pour tout l\'équipage.' },
  { id: 'paques', n: 'Week-end de Pâques', easter: 1, len: 4, bases: [0, 1, 3, 4], card: 'sp_pq', ing: 6, all: 1.1, vip: 1.2, txt: 'Chasse aux œufs pour les enfants des passagers.' },
  { id: 'mai17', n: 'Fête nationale norvégienne', m: 5, d: 17, len: 1, bases: [3], card: 'sp_mai', ing: 5, all: 1.1, vip: 1.2, txt: 'Drapeaux, fanfares et défilé d\'enfants sur les quais.' },
  { id: 'musique', n: 'Fête de la musique', m: 6, d: 21, len: 1, bases: [0, 1], card: 'sp_mus', ing: 5, all: 1.1, vip: 1.2, txt: 'Concert improvisé dans le hangar.' },
  { id: 'solN', n: 'Solstice d\'été', m: 6, d: 20, len: 3, bases: [3], card: 'sp_ete', ing: 5, all: 1.1, vip: 1.2, txt: 'Le jour ne se couche presque pas : vols jusqu\'à minuit.' },
  { id: 'solS', n: 'Solstice d\'hiver austral', m: 6, d: 20, len: 3, bases: [4], card: 'sp_hiv', ing: 5, all: 1.1, vip: 1.2, txt: 'La nuit la plus longue : feux de camp et maté chaud.' },
  { id: 'q14', n: 'Quatorze juillet', m: 7, d: 14, len: 1, bases: [0, 1], card: 'sp_14', ing: 6, all: 1.1, vip: 1.3, txt: 'Bal populaire et feu d\'artifice vu de la tour.' },
  { id: 'dashain', n: 'Fêtes d\'automne himalayennes', m: 10, d: 5, len: 10, bases: [5], card: 'sp_dash', ing: 6, all: 1.1, vip: 1.2, txt: 'Cerfs-volants, lampes à huile et retrouvailles en famille.' },
  { id: 'trad', n: 'Fête de la tradition', m: 11, d: 10, len: 1, bases: [4], card: 'sp_trad', ing: 5, all: 1.1, vip: 1.2, txt: 'Asado, guitares et chevaux chez les gauchos.' },
  { id: 'natae', n: 'Fête nationale', m: 12, d: 2, len: 2, bases: [2], card: 'sp_nat', ing: 6, all: 1.1, vip: 1.3, txt: 'Drapeaux, illuminations et feux d\'artifice sur la Marina.' },
  { id: 'eteS', n: 'Été austral', m: 12, d: 21, len: 1, bases: [4], card: 'sp_ete', ing: 5, all: 1.1, vip: 1.2, txt: 'Le plus long jour de l\'année au bout du monde.' }
];

// ---------- 10. Météo réaliste (climatologie simplifiée par base) ----------
// t : température moyenne mensuelle (°C) ; a : amplitude jour/nuit ; p : probabilité de précipitations ; w : vent moyen (kt) ; f : brouillard (matin)
// oaci : indicatif d'aérodrome (affichage METAR) ; elev : altitude de référence (m)
CFG.clim = [
  { oaci: 'LFMN', elev: 4, t: [9, 10, 12, 14, 18, 22, 25, 25, 22, 18, 13, 10], a: 8, p: [.25, .22, .22, .25, .2, .12, .06, .1, .18, .28, .3, .25], w: [9, 9, 10, 10, 9, 8, 8, 8, 8, 9, 9, 9], f: .03, storm: [0, 0, 0, .1, .2, .3, .3, .4, .4, .3, .1, 0] },
  { oaci: 'LFLJ', elev: 1050, t: [-3, -2, 2, 6, 10, 14, 16, 16, 12, 8, 2, -2], a: 10, p: [.35, .32, .35, .38, .42, .4, .38, .38, .32, .35, .38, .37], w: [7, 7, 8, 8, 7, 6, 6, 6, 6, 7, 7, 7], f: .12, storm: [0, 0, 0, .1, .3, .5, .6, .5, .3, .1, 0, 0] },
  { oaci: 'OMDB', elev: 5, t: [20, 21, 24, 28, 33, 35, 37, 37, 35, 31, 26, 22], a: 10, p: [.06, .08, .06, .03, .01, 0, 0, 0, 0, .01, .03, .06], w: [9, 10, 11, 11, 11, 12, 12, 11, 10, 9, 9, 9], f: .06, storm: [.1, .1, .1, 0, 0, 0, 0, 0, 0, 0, 0, .1], sand: [.04, .06, .1, .12, .12, .14, .12, .1, .08, .05, .04, .04] },
  { oaci: 'EGPD', elev: 65, t: [4, 4, 6, 8, 10, 13, 15, 15, 13, 10, 7, 5], a: 6, p: [.55, .5, .5, .45, .45, .45, .45, .5, .5, .55, .58, .58], w: [19, 18, 17, 14, 12, 11, 11, 11, 13, 15, 17, 18], f: .1, storm: [.05, .05, 0, 0, 0, .05, .05, .05, 0, .05, .05, .05] },
  { oaci: 'SAWC', elev: 204, t: [13, 13, 11, 7, 3, 1, 0, 2, 5, 8, 10, 12], a: 11, p: [.25, .2, .22, .25, .25, .28, .25, .25, .2, .2, .2, .22], w: [21, 20, 17, 14, 12, 11, 11, 12, 15, 18, 21, 22], f: .04, storm: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { oaci: 'VNLK', elev: 2860, t: [2, 4, 7, 10, 13, 15, 15, 15, 14, 10, 6, 3], a: 12, p: [.08, .12, .18, .3, .5, .85, .95, .95, .7, .2, .06, .05], w: [8, 9, 10, 10, 9, 7, 6, 6, 7, 8, 8, 8], f: .2, storm: [0, 0, .1, .2, .3, .4, .4, .4, .3, .1, 0, 0] },
  { oaci: 'BIRK', elev: 15, t: [0, 0, 1, 3, 6, 9, 11, 11, 8, 5, 2, 0], a: 5, p: [.45, .42, .42, .38, .35, .32, .35, .38, .42, .45, .45, .45], w: [16, 16, 15, 13, 11, 10, 10, 11, 13, 15, 16, 16], f: .06, storm: [.1, .1, .05, 0, 0, 0, 0, 0, 0, .05, .1, .1] },
  { oaci: 'RJTT', elev: 6, t: [6, 7, 10, 15, 19, 22, 26, 27, 24, 19, 13, 8], a: 8, p: [.25, .28, .35, .38, .4, .55, .45, .42, .5, .4, .3, .25], w: [10, 10, 11, 11, 10, 9, 9, 9, 10, 10, 10, 10], f: .05, storm: [0, 0, 0, .05, .1, .2, .3, .4, .5, .3, .05, 0] },
  { oaci: 'KGCN', elev: 2010, t: [1, 3, 6, 10, 15, 21, 24, 23, 19, 13, 6, 2], a: 14, p: [.18, .16, .14, .1, .06, .04, .18, .2, .12, .1, .12, .18], w: [9, 9, 11, 12, 12, 11, 9, 8, 8, 8, 8, 8], f: .02, storm: [0, 0, 0, .05, .05, 0, .4, .45, .25, .05, 0, 0] },
  { oaci: 'HTKJ', elev: 900, t: [25, 26, 26, 25, 23, 21, 21, 22, 24, 25, 25, 25], a: 11, p: [.3, .32, .45, .5, .25, .08, .05, .08, .15, .3, .42, .38], w: [8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 8, 8], f: .04, storm: [.3, .3, .4, .4, .15, 0, 0, 0, .1, .25, .35, .35] },
  { oaci: 'MUHA', elev: 64, t: [22, 23, 25, 26, 28, 29, 29, 29, 28, 27, 25, 23], a: 7, p: [.18, .16, .18, .22, .32, .42, .35, .4, .45, .42, .28, .2], w: [11, 11, 11, 11, 10, 10, 10, 10, 10, 10, 11, 11], f: .03, storm: [0, 0, 0, 0, .1, .25, .3, .45, .55, .4, .1, 0] },
  { oaci: 'YSSY', elev: 6, t: [23, 23, 22, 19, 16, 13, 12, 14, 17, 19, 21, 22], a: 8, p: [.35, .38, .4, .35, .32, .38, .3, .28, .28, .3, .32, .33], w: [11, 11, 10, 10, 10, 11, 11, 12, 12, 12, 11, 11], f: .04, storm: [.3, .3, .25, .15, .08, .05, .05, .08, .15, .2, .25, .3] }
];
// conditions : id → [libellé, icône (pour l'art)]
CFG.wxCond = {
  clair: ['Grand beau', 'soleil'], voile: ['Voile d\'altitude', 'voile'], nuageux: ['Nuageux', 'nuages'], couvert: ['Couvert', 'couvert'],
  brume: ['Brume', 'brume'], brouillard: ['Brouillard', 'brouillard'], bruine: ['Bruine', 'bruine'], pluie: ['Pluie', 'pluie'], averses: ['Averses', 'averses'],
  orage: ['Orage', 'orage'], neige: ['Neige', 'neige'], vent: ['Vent fort', 'vent'], sable: ['Vent de sable', 'sable'], mousson: ['Pluie de mousson', 'pluie'], nuit: ['Nuit claire', 'lune']
};

// ---------- 11. Défi hebdomadaire (même défi pour tout le monde, graine = semaine ISO) ----------
CFG.chal = [
  { id: 'ev', n: 'La semaine des imprévus', d: 'Gère un maximum d\'événements', unit: 'événements', g: [10, 25, 45] },
  { id: 'vip', n: 'Chasse aux VIP', d: 'Attrape un maximum de clients VIP dorés', unit: 'VIP', g: [15, 40, 80] },
  { id: 'sar', n: 'La semaine du secours', d: 'Réussis un maximum de sauvetages', unit: 'sauvetages', g: [3, 8, 15] },
  { id: 'mx', n: 'La semaine de l\'atelier', d: 'Fais un maximum de visites d\'entretien', unit: 'visites', g: [8, 20, 40] },
  { id: 'ct', n: 'Contrats en série', d: 'Honore un maximum de contrats', unit: 'contrats', g: [5, 12, 25] },
  { id: 'act', n: 'Réflexes de cheffe', d: 'Réagis à un maximum d\'événements dans le décor', unit: 'actions', g: [15, 40, 80] }
];
CFG.chalRw = [{ n: 'Bronze', ing: 5 }, { n: 'Argent', ing: 10, x2: 1800 }, { n: 'Or', ing: 20, x2: 3600 }];
CFG.chalAbc = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

// ---------- 12. Atelier de livrée ----------
CFG.palette = [
  { id: 'blanc', n: 'Blanc nacré', c: '#f4f6f5' }, { id: 'creme', n: 'Crème', c: '#efe6d2' }, { id: 'sable', n: 'Sable', c: '#d9c7a3' }, { id: 'acier', n: 'Gris acier', c: '#8a949c' },
  { id: 'ardoise', n: 'Ardoise', c: '#4a5759' }, { id: 'carbone', n: 'Noir carbone', c: '#1b1d21' }, { id: 'nuit', n: 'Bleu nuit', c: '#13294b' }, { id: 'saphir', n: 'Saphir', c: '#2f6db5' },
  { id: 'glacier', n: 'Bleu glacier', c: '#a8c5da' }, { id: 'turquoise', n: 'Turquoise', c: '#1aa7a1' }, { id: 'menthe', n: 'Menthe', c: '#9ed8b8' }, { id: 'celadon', n: 'Céladon', c: '#2a6f6b' },
  { id: 'sapin', n: 'Vert sapin', c: '#1e3d2f' }, { id: 'olive', n: 'Olive', c: '#6b7340' }, { id: 'or', n: 'Or', c: '#c9a227' }, { id: 'jaune', n: 'Jaune signal', c: '#f6c800' },
  { id: 'balise', n: 'Orange balise', c: '#e4580b' }, { id: 'corail', n: 'Corail', c: '#ef8354' }, { id: 'terracotta', n: 'Terracotta', c: '#c0583b' }, { id: 'rouge', n: 'Rouge secours', c: '#c8102e' },
  { id: 'bordeaux', n: 'Bordeaux', c: '#6d1a2a' }, { id: 'prune', n: 'Prune', c: '#5b2a45' }, { id: 'lavande', n: 'Lavande', c: '#8e7cc3' }, { id: 'poudre', n: 'Rose poudré', c: '#e3b5b0' }
];
CFG.livPats = [{ id: 'solid', n: 'Uni' }, { id: 'band', n: 'Bande' }, { id: 'cheat', n: 'Liseré' }, { id: 'split', n: 'Deux tons' }, { id: 'chevron', n: 'Chevron' }, { id: 'swoosh', n: 'Vague' }, { id: 'checker', n: 'Damier' }];
CFG.myLivSlots = [{ n: 1, why: 'Atelier de livrée' }, { n: 2, d: 20, why: 'Jour 20' }, { n: 3, d: 45, why: 'Jour 45' }, { n: 4, d: 90, why: 'Jour 90' }, { n: 5, d: 150, why: 'Jour 150' }, { n: 6, d: 240, why: 'Jour 240' }];

// ---------- 13. Rituels, chat, retour ----------
CFG.cafe = { xp: 30, ing: 1, x2: 600 };
CFG.cafeLines = [
  '{a} a fait le café trop fort, comme d\'habitude. {b} fait semblant de ne pas grimacer.',
  '{a} raconte son vol d\'hier soir ; {b} écoute, les mains autour de sa tasse.',
  '{a} a apporté des croissants. {b} en a déjà mangé deux.',
  '{a} et {b} refont la météo du jour sur un coin de nappe.',
  '{a} annonce le planning ; {b} propose de prendre la première rotation.',
  '{a} montre une photo de la base au lever du soleil. Tout le monde veut la même.',
  '{a} a trouvé Biscotte endormi dans son casque. {b} prend une photo.',
  '{a} offre la tournée de café ; {b} offre la tournée de bonne humeur.',
  'On fête l\'anniversaire de {a}. {b} a caché une bougie dans un pain au chocolat.',
  '{a} et {b} se disputent gentiment le dernier sucre. {c} tranche : moitié-moitié.',
  '{a} lit à voix haute la lettre d\'une passagère. {b} fait semblant d\'avoir une poussière dans l\'œil.',
  'Silence paisible : {a}, {b} et {c} regardent le jour se lever sur l\'aire.'
];
CFG.cat = { n: 'Biscotte', d: 'Chat roux tigré, arrivé un matin de mistral et jamais reparti.', spots: ['piste', 'hangar', 'parking', 'jardin', 'tour'], acts: ['dort', 'marche', 'joue', 'observe', 'se lave'], ing: 1, mul: 1.05, sec: 900, bonds: [{ n: 7, mus: 'collier' }, { n: 30, liv: 'xbis' }, { n: 100, ing: 30 }] };
CFG.catLines = ['Biscotte ronronne comme une turbine au ralenti.', 'Biscotte s\'étire, puis se rendort aussitôt.', 'Biscotte te suit jusqu\'à la tour, la queue en point d\'interrogation.', 'Biscotte frotte sa tête contre ta main.', 'Biscotte fait semblant de chasser une manche à air.', 'Biscotte s\'installe sur le planning du jour. Personne n\'ose le déranger.'];
CFG.ret = { min: 3600, capH: 72, ingBase: 2, ingPerH: 0.35, ingCap: 20, x2Base: 300, x2PerH: 90, x2Cap: 3600 };
CFG.retLines = [
  'L\'équipe t\'a gardé un croissant (Biscotte a voulu le surveiller).', 'Camille a laissé un mot sur le bureau : « Contente de te revoir. »', 'La base a tourné comme une horloge. Bon retour parmi nous !',
  'Léa t\'a gardé la meilleure place à la fenêtre de la tour.', 'Un passager a laissé un petit colis pour toi à la tour.', 'Les hélicos sont pleins, les tasses aussi. Bon retour !'
];


// =====================================================================================================
// ===================== v7 : LOGIQUE ===================================================================
// =====================================================================================================
const v7Day = S => gateDay(S);
// nouveauté v7 débloquée par le programme (ou S.prog.all pour les tests)
const v7On = (S, id) => !!(S && S.prog && (S.prog.all || (S.prog.got && S.prog.got['v7:' + id])));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const RARE_BY = {}; for (const r of CFG.rare) RARE_BY[r.id] = r;
const MUS_BY = {}; for (const m of CFG.mus) MUS_BY[m.id] = m;
const STORY_BY = {}; for (const c of CFG.story) STORY_BY[c.id] = c;
const QUEST_BY = {}; for (const q of CFG.quests) QUEST_BY[q.id] = q;
const REG_BY = {}; for (const r of CFG.regs) REG_BY[r.id] = r;
const CHAL_BY = {}; for (const c of CFG.chal) CHAL_BY[c.id] = c;
const PAL_BY = {}; for (const p of CFG.palette) PAL_BY[p.id] = p;
const PAL_HEX = {}; for (const p of CFG.palette) PAL_HEX[p.c] = p;
const PAT_OK = {}; for (const p of CFG.livPats) PAT_OK[p.id] = 1;
const crewName = id => (CREW_BY[id] ? CREW_BY[id].n : id === 'camille' ? 'Camille' : id);
// cartes postales : 60 destinations + spéciales
CFG.post = [];
for (let k = 0; k < BASES.length; k++) for (let i = 0; i < 10; i++) CFG.post.push({ id: 'p' + k + i, bk: k, i, n: BASES[k].routes[i], txt: CFG.postTxt[k][i], sp: 0 });
for (const x of CFG.postSpecial) CFG.post.push({ id: x.id, bk: -1, i: -1, n: x.n, txt: x.txt, sp: 1 });
const POST_BY = {}; for (const p of CFG.post) POST_BY[p.id] = p;

// ---------- état v7 (complété par migrate) ----------
function newV7() {
  return { tuto: { st: 0, t0: 0, done: 0, ev: 0, skip: 0, at: 0 }, rare: {}, mus: {}, post: {}, story: { got: {}, read: {}, day: -1 },
    quest: { cur: null, done: {} }, reg: {}, regc: null, regT: 240, logb: { m: [], days: 0, lastDay: '', first: 0 }, myLiv: [], names: {},
    ret: null, retN: 0, cat: { day: '', n: 0, until: 0 }, cafe: { day: '', n: 0 }, chal: null, friends: [], pname: '', fete: {}, seasonSeen: {}, wxSeen: {}, presB: 0 };
}
function v7Fix(S) {
  const z = newV7();
  for (const k in z) if (S[k] === undefined || S[k] === null || typeof S[k] !== typeof z[k] || Array.isArray(S[k]) !== Array.isArray(z[k])) { if (!(k === 'ret' || k === 'regc' || k === 'chal') || (S[k] !== null && typeof S[k] !== 'object')) S[k] = z[k]; }
  for (const k of ['ret', 'regc', 'chal']) if (S[k] !== null && !isObj(S[k])) S[k] = null;
  // tutoriel
  if (!isObj(S.tuto)) S.tuto = z.tuto; for (const k in z.tuto) S.tuto[k] = num(S.tuto[k], z.tuto[k]); S.tuto.st = clamp(Math.floor(S.tuto.st), 0, CFG.tuto.length);
  // collections (id → horodatage)
  for (const [k, by] of [['rare', RARE_BY], ['mus', MUS_BY], ['post', POST_BY]]) { if (!isObj(S[k])) S[k] = {}; for (const id in S[k]) if (!by[id]) delete S[k][id]; }
  for (const id in S.rare) { let r = S.rare[id]; if (!isObj(r)) r = S.rare[id] = { t: Date.now() }; r.t = num(r.t, Date.now()); r.bk = Math.floor(num(r.bk, -1)); r.i = Math.floor(num(r.i, -1)); if (!(r.bk >= 0 && r.bk < BASES.length && r.i >= 0 && r.i < 10)) { r.bk = -1; r.i = -1; } }
  for (const k of ['mus', 'post']) for (const id in S[k]) S[k][id] = num(S[k][id], Date.now());
  // un seul appareil d'exception par ligne
  { const seen = {}; for (const id in S.rare) { const r = S.rare[id]; if (r.bk < 0) continue; const key = r.bk * 10 + r.i; if (seen[key]) { r.bk = -1; r.i = -1; } else seen[key] = 1; } }
  if (!isObj(S.story)) S.story = z.story; if (!isObj(S.story.got)) S.story.got = {}; if (!isObj(S.story.read)) S.story.read = {}; S.story.day = num(S.story.day, -1);
  for (const id in S.story.got) if (!STORY_BY[id]) delete S.story.got[id]; else S.story.got[id] = num(S.story.got[id], 0);
  if (!isObj(S.quest)) S.quest = z.quest; if (!isObj(S.quest.done)) S.quest.done = {}; for (const id in S.quest.done) if (!QUEST_BY[id]) delete S.quest.done[id];
  { const c = S.quest.cur; if (c && (!isObj(c) || !QUEST_BY[c.id] || S.quest.done[c.id])) S.quest.cur = null; else if (c) { c.st = clamp(Math.floor(num(c.st, 0)), 0, QUEST_BY[c.id].steps.length - 1); c.b0 = num(c.b0, 0); c.t0 = num(c.t0, 0); } }
  if (!isObj(S.reg)) S.reg = {}; for (const id in S.reg) { const r = S.reg[id]; if (!REG_BY[id] || !isObj(r)) { delete S.reg[id]; continue; } r.v = Math.max(0, Math.floor(num(r.v, 0))); r.m = clamp(num(r.m, 0), 0, 100); r.g = clamp(Math.floor(num(r.g, 0)), 0, 3); }
  if (S.regc && (!REG_BY[S.regc.id] || !S.bases[S.regc.bk])) S.regc = null; S.regT = num(S.regT, 240);
  if (!isObj(S.logb)) S.logb = z.logb; if (!Array.isArray(S.logb.m)) S.logb.m = []; S.logb.m = S.logb.m.filter(x => isObj(x) && typeof x.txt === 'string').slice(-200); S.logb.days = Math.max(0, num(S.logb.days, 0)); if (typeof S.logb.lastDay !== 'string') S.logb.lastDay = ''; S.logb.first = num(S.logb.first, 0);
  if (!Array.isArray(S.myLiv)) S.myLiv = []; S.myLiv = S.myLiv.filter(l => isObj(l) && /^my[1-6]$/.test(l.id)).map(l => myLivClean(l)).filter(Boolean).slice(0, 6);
  if (!isObj(S.names)) S.names = {}; for (const key in S.names) { const n = S.names[key]; if (!nameKeyOk(key) || !isObj(n)) { delete S.names[key]; continue; } const r = regCheck(n.reg); n.reg = r.ok ? r.reg : ''; n.nick = nickClean(n.nick); if (!n.reg && !n.nick) delete S.names[key]; }
  if (S.ret) { S.ret.sec = num(S.ret.sec, 0); S.ret.ing = Math.max(0, Math.floor(num(S.ret.ing, 0))); S.ret.x2 = Math.max(0, num(S.ret.x2, 0)); if (typeof S.ret.txt !== 'string') S.ret.txt = CFG.retLines[0]; }
  S.retN = Math.max(0, num(S.retN, 0));
  if (!isObj(S.cat)) S.cat = z.cat; S.cat.n = Math.max(0, num(S.cat.n, 0)); S.cat.until = num(S.cat.until, 0); if (typeof S.cat.day !== 'string') S.cat.day = '';
  if (!isObj(S.cafe)) S.cafe = z.cafe; S.cafe.n = Math.max(0, num(S.cafe.n, 0)); if (typeof S.cafe.day !== 'string') S.cafe.day = '';
  if (S.chal && (!CHAL_BY[S.chal.id] || typeof S.chal.wk !== 'string' || !isObj(S.chal.b0))) S.chal = null; if (S.chal) { S.chal.got = clamp(Math.floor(num(S.chal.got, 0)), 0, 3); S.chal.golds = Math.max(0, num(S.chal.golds, 0)); S.chal.best = Math.max(0, num(S.chal.best, 0)); }
  if (!Array.isArray(S.friends)) S.friends = []; S.friends = S.friends.filter(f => isObj(f) && typeof f.n === 'string' && /^\d{4}$/.test(String(f.wk)) && num(f.score, -1) >= 0).slice(-60);
  if (typeof S.pname !== 'string') S.pname = ''; S.pname = normName(S.pname, '');
  for (const k of ['fete', 'seasonSeen', 'wxSeen']) if (!isObj(S[k])) S[k] = {};
  S.presB = Math.max(0, num(S.presB, 0));
}

// ---------- outils dates ----------
// semaine ISO (UTC) : {y, w, wk ('2651' = année 26, semaine 51), key ('2026-W51'), start, end (ms)}
function isoWeek(now) {
  const d = new Date(now || Date.now()), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), wd = (new Date(t).getUTCDay() + 6) % 7; // lundi = 0
  const thu = new Date(t - wd * 864e5 + 3 * 864e5), y = thu.getUTCFullYear(), jan4 = Date.UTC(y, 0, 4), wd4 = (new Date(jan4).getUTCDay() + 6) % 7;
  const w = 1 + Math.round((thu.getTime() - (jan4 - wd4 * 864e5 + 3 * 864e5)) / (7 * 864e5)), start = t - wd * 864e5;
  return { y, w, wk: String(y % 100).padStart(2, '0') + String(w).padStart(2, '0'), key: y + '-W' + String(w).padStart(2, '0'), start, end: start + 7 * 864e5 };
}
// dimanche de Pâques (calendrier grégorien) → [mois, jour]
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return [mo, da]; }
const toMs = d => (d instanceof Date ? d.getTime() : typeof d === 'number' && isFinite(d) ? d : typeof d === 'string' && isFinite(Date.parse(d)) ? Date.parse(d) : Date.now());

// =====================================================================================================
// A. AGRANDISSEMENTS : GAIN PERÇU (appelé par prestige)
// =====================================================================================================
const presStartN = p => Math.min(10, 1 + Math.floor(Math.max(0, p) / CFG.presV7.startEvery));
// aperçu de ce que rapporte le prochain agrandissement (feuille « Agrandir »)
function presPreview(S, bk) {
  S = S || curS; if (bk === undefined || bk === null) bk = S.cur; const b = S.bases[bk]; if (!b) return null;
  const p = (b.pres || 0) + 1, mul = presMulNext(b) / Math.max(1e-300, presMul(b)), inc = refIncome(S, b), open = openRoutes(b);
  const start = Math.min(open, presStartN(p), maxRoutes({ pres: p })), keep = start, prime = presPrime(S, b, inc), cost = presCost(b);
  const st = CFG.stages.find(x => x.at === p) || null, card = p >= CFG.extFrom, bonus = p % CFG.presV7.bonusEvery === 0, newLine = maxRoutes({ pres: p }) > maxRoutes(b);
  const rel = p >= CFG.presV7.relFrom, perks = [(rel ? 'Tout ce que tu rachètes rapporte ' : 'Revenus de la base ') + fmtX(mul)];
  if (rel) perks.push('Revenu maintenu : la base repart à ' + eur(inc) + '/s, avec ses ' + open + ' lignes et ses chefs');
  else if (start > 1) perks.push(start + ' lignes rouvertes d\'office, avec leurs chefs'); else perks.push('Le chef de la première ligne reste');
  if (prime > 0) perks.push('Prime de relance : +' + eur(prime));
  if (newLine) perks.push('Une ligne de plus (' + maxRoutes({ pres: p }) + ' au total)');
  if (st) perks.push('Nouveau décor : ' + st.n);
  if (card) perks.push('Un plan d\'extension à choisir');
  if (bonus) perks.push('Palier de base : +' + presBonusIng(p) + ' lingots');
  return { bk, p, mul, mulTxt: fmtX(mul), mulTot: presMulNext(b), inc, cost, can: b.cash >= cost, rel, start: rel ? open : start, keep: rel ? open : keep, prime, newLine, stage: st, card, bonus, bonusIng: bonus ? presBonusIng(p) : 0, perks, headline: perks.slice(0, 3).join(' · ') };
}
const presBonusIng = p => ingQ(Math.min(25, CFG.presV7.bonusIng + Math.floor(p / CFG.presV7.bonusEvery)));
// prime de relance : primeSec secondes du revenu de référence d'avant (plafonnée à primeCap × prix du prochain agrandissement)
function presPrime(S, b, inc) { const nb = { k: b.k, pres: (b.pres || 0) + 1 }; const capL = presCostL(nb) + LG(CFG.presV7.primeCap); const g = fin(Math.min(fin((inc || 0) * CFG.presV7.primeSec), pw(capL))); return (b.pres || 0) + 1 >= 2 && g > 0 ? g : 0; }
// appliqué juste après la création de la nouvelle base (nb) ; b = ancienne base ; renvoie le détail pour le FX « pres »
// relance : niveaux de l'ancienne base × f (même f pour tout), f le plus grand possible tel que revenu(nouvelle base) ≤ relK × revenu d'avant
function presRelaunch(S, b, nb, inc0) {
  const lines = []; for (let i = 0; i < maxRoutes(nb); i++) if (b.rl[i]) lines.push(i); if (!lines.length || !(inc0 > 0)) return 0;
  for (const i of lines) nb.mr[i] = b.mr[i] ? 1 : 0;
  const ref = Date.now() + 1e12, tgt = inc0 * CFG.presV7.relK, put = f => { for (const i of lines) nb.rl[i] = Math.max(1, Math.floor(b.rl[i] * f)); nb.sl = Math.max(1, Math.floor(b.sl * f)); nb.tl = Math.max(1, Math.floor(b.tl * f)); bxV++; };
  let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; put(m); if (rates(S, nb, ref).income <= tgt) lo = m; else hi = m; }
  put(lo); return lines.length;
}
function presPerks(S, b, nb, inc0) {
  const p = nb.pres, open = openRoutes(b), rel = p >= CFG.presV7.relFrom ? presRelaunch(S, b, nb, inc0) : 0, start = rel || Math.min(open, presStartN(p), maxRoutes(nb));
  if (!rel) for (let i = 0; i < start; i++) { if (!nb.rl[i]) nb.rl[i] = 1; nb.mr[i] = b.mr[i] ? 1 : nb.mr[i]; }
  const prime = presPrime(S, b, inc0); if (prime > 0) addCash(S, nb, prime);
  let ing = 0; if (p % CFG.presV7.bonusEvery === 0) { ing = award(S, presBonusIng(p), 'pres'); S.presB = (S.presB || 0) + 1; }
  const st = CFG.stages.find(x => x.at === p) || null;
  const perks = ['Tout rapporte ' + fmtX(presMul(nb) / Math.max(1e-300, presMul(b)))]; if (start > 1) perks.push(start + ' lignes rouvertes avec leurs chefs'); if (prime > 0) perks.push('Prime de relance +' + eur(prime)); if (st) perks.push(st.n); if (ing) perks.push('+' + ing + ' lingots');
  if (rel) perks.splice(1, 0, 'Revenu maintenu : ' + eur(rates(S, nb, Date.now() + 1e12).income) + '/s');
  return { start, keep: start, rel: !!rel, inc1: rates(S, nb, Date.now() + 1e12).income, prime, ing, stageNew: st ? st.id : '', perks };
}

// =====================================================================================================
// B. TUTORIEL DIÉGÉTIQUE
// =====================================================================================================
function tutoOn(S) { return !!(S && S.tuto && !S.tuto.done && !S.tuto.skip); }
function tutoState(S) {
  S = S || curS; if (!tutoOn(S)) return null; const z = S.tuto, st = CFG.tuto[z.st]; if (!st) return null; const b = S.bases[0];
  let f = 0, cur = 0, goal = 1;
  if (st.id === 'niv') { cur = Math.min(2, b.rl[0]); goal = 2; }
  else if (st.kind === 'event') { const e = S.ev && S.ev.cur; cur = e && e.uid === z.ev && e.done ? 1 : 0; }
  f = goal > 1 ? Math.min(1, cur / goal) : cur ? 1 : 0;
  const d = CREW_BY[st.who] || null;
  let txt = st.txt;
  if (st.dyn === 'pres') { try { const P = presPreview(S, 0); txt = 'Le hangar, c\'est « Agrandir » : dès que la caisse de la base atteint ' + eur(P.cost) + ', tout ce que la base produit rapporte ' + P.mulTxt + ' et la base grandit à l\'écran. Niveaux et argent repartent de zéro ; tu gardes les cheffes, l\'équipage, les lingots et le décor.'; } catch (e) { txt = st.txt; } }
  return { st: z.st, n: z.st + 1, tot: CFG.tuto.length, id: st.id, who: st.who, whoN: d ? d.n : crewName(st.who), job: d ? crewJobN(d) : '', kind: st.kind || 'step', txt, tgt: st.tgt, ack: !!st.ack, f, cur, goal, rw: st.rw || null, left: st.ack && st.auto ? Math.max(0, st.auto - ((S.playT || 0) - z.t0)) : null };
}
function tutoNext(S, now) {
  const z = S.tuto, st = CFG.tuto[z.st]; if (!st) return;
  let ing = 0, xp = 0, x2 = 0; const rw = st.rw || {};
  if (rw.ing) ing = award(S, rw.ing, 'tuto'); if (rw.xp) { addXp(S, rw.xp); xp = rw.xp; } if (rw.x2) { grantX2(S, rw.x2, 'tuto', now); x2 = rw.x2; }
  z.st++; z.t0 = S.playT || 0; z.ev = 0;
  const nx = CFG.tuto[z.st];
  if (!nx) { z.done = 1; z.at = Date.now(); fx({ type: 'tuto', ph: 'done', id: st.id, n: z.st, tot: CFG.tuto.length, ing, xp, x2, lvl: 3 }); logAdd(S, 'tuto', 'Premier jour à la base, avec Camille et Léa', 0); return; }
  fx({ type: 'tuto', ph: 'step', id: st.id, n: z.st, tot: CFG.tuto.length, next: nx.id, txt: nx.txt, who: nx.who, tgt: nx.tgt, ing, xp, x2, lvl: 1 });
  if (nx.kind === 'meet') { const d = CREW_BY[nx.who]; fx({ type: 'meet', id: nx.who, n: d ? d.n : nx.who, job: d ? crewJobN(d) : '', bio: d ? d.bio : '', txt: nx.txt, lvl: 2 }); }
}
function tutoTick(S, now) {
  if (!tutoOn(S)) return; const z = S.tuto, st = CFG.tuto[z.st]; if (!st) { z.done = 1; return; } const b = S.bases[0]; if (!b) return;
  if (st.kind === 'event') {
    if (!z.ev) { // événement positif scénarisé : on attend que la bannière soit libre
      if (S.ev && !S.ev.cur && !(S.sar && S.sar.cur) && S.cur === 0) { const c = evSpawn(S, now, st.ev); if (c) z.ev = c.uid; }
      if (!z.ev && (S.playT || 0) - z.t0 > 120) tutoNext(S, now); // jamais bloquant
      return;
    }
    const c = S.ev && S.ev.cur; if (!c || c.uid !== z.ev || c.done) tutoNext(S, now); return;
  }
  if (st.mx && !z.ev && b.fh && b.mxN && !(b.mxT[0] > 0) && mxBays(b) === 0 && b.rl[0]) { z.ev = 1; b.fh[0] = Math.max(b.fh[0], mxNextAt(b, 0)); } // v7.2 : la 1re visite arrive à point nommé pour le tutoriel
  if (st.ack) { if (st.c && !st.c(S, b)) return; if (st.auto && (S.playT || 0) - z.t0 >= st.auto) tutoNext(S, now); return; }
  if ((st.c && st.c(S, b)) || (st.skip && (S.playT || 0) - z.t0 >= st.skip)) tutoNext(S, now); // skip : astuce facultative, jamais bloquante
}
// la joueuse touche la bulle (étapes « ack ») ; renvoie true si l'étape avance
function tutoAck(S, now) { if (!tutoOn(S)) return false; const st = CFG.tuto[S.tuto.st]; if (!st || !st.ack) return false; if (st.c && !st.c(S, S.bases[0])) return false; tutoNext(S, now || Date.now()); return true; }
function tutoSkip(S) { S = S || curS; if (!S || !S.tuto) return false; S.tuto.skip = 1; S.tuto.done = 1; S.tuto.at = S.tuto.at || Date.now(); if (S.v71o) S.v71o.gd = ''; return true; }
// v7.2 : aide affichée seulement pendant le tutoriel (pilule, bulles, halos) ; ensuite plus rien
const helpOn = S => tutoOn(S || curS);
function tutoForce(S, n) { if (!S.tuto) S.tuto = newV7().tuto; S.tuto.done = 0; S.tuto.skip = 0; S.tuto.st = clamp(Math.floor(+n || 0), 0, CFG.tuto.length - 1); S.tuto.t0 = S.playT || 0; S.tuto.ev = 0; return tutoState(S); }
const tutoList = () => CFG.tuto.map((s, n) => ({ n: n + 1, id: s.id, who: s.who, kind: s.kind || 'step', tgt: s.tgt, txt: s.txt, ack: !!s.ack, rw: s.rw || null }));

// =====================================================================================================
// C. APPAREILS D'EXCEPTION ET MUSÉE DU HANGAR
// =====================================================================================================
function rareGive(S, id, how, quiet) {
  const r = RARE_BY[id]; if (!r || !S || (S.rare && S.rare[id])) return false; if (!isObj(S.rare)) S.rare = {};
  S.rare[id] = { t: Date.now(), bk: -1, i: -1 }; if (r.liv) livAdd(S, r.liv, 'rare', true);
  if (!quiet) { fx({ type: 'rare', id, n: r.n, role: r.role, rar: r.rar, rarN: CFG.rareN[r.rar], liv: r.liv, livN: LIV_BY[r.liv] ? LIV_BY[r.liv].n : '', how: how || r.src, lvl: 4 }); logAdd(S, 'rare', 'Nouvel appareil d\'exception : ' + r.n, -1); }
  return true;
}
const rareHas = (S, id) => !!(S && S.rare && S.rare[id]);
// affecte un appareil à la ligne i de la base bk (bk = -1 : retour au hangar). Un seul appareil d'exception par ligne.
function rareAssign(S, id, bk, i) {
  if (!rareHas(S, id)) return false; const r = S.rare[id]; bk = Math.floor(+bk); i = Math.floor(+i);
  if (bk === -1 || !(bk >= 0)) { r.bk = -1; r.i = -1; bxV++; fx({ type: 'rareSet', id, bk: -1, i: -1, lvl: 0 }); return true; }
  const b = S.bases[bk]; if (!b || !b.open || !(i >= 0 && i < 10) || !b.rl[i]) return false;
  for (const o in S.rare) if (o !== id && S.rare[o].bk === bk && S.rare[o].i === i) { S.rare[o].bk = -1; S.rare[o].i = -1; }
  r.bk = bk; r.i = i; bxV++; fx({ type: 'rareSet', id, bk, i, lvl: 0 }); return true;
}
// appareil d'exception affecté à une ligne (pour le rendu) : objet du catalogue + livrée, ou null
function rareFor(S, bk, i) { S = S || curS; if (!S || !S.rare) return null; for (const id in S.rare) { const r = S.rare[id]; if (r.bk === bk && r.i === i) { const d = RARE_BY[id]; return d ? Object.assign({}, d, { liv: d.liv, livObj: LIV_BY[d.liv] || null, name: S.names && S.names['x:' + id] ? S.names['x:' + id] : null }) : null; } } return null; }
function rareApply(S, b, x) { if (!S.rare) return; for (const id in S.rare) { const r = S.rare[id], d = RARE_BY[id]; if (!d || r.bk !== b.k || !(r.i >= 0) || !b.rl[r.i]) continue; x.r[r.i] *= d.r || 1; if (d.sar) x.sar *= d.sar; if (d.vip) x.vip *= d.vip; } }
const rareHowTxt = src => { const [k, v] = String(src).split(':'); if (k === 'quest') return 'Mission « ' + (QUEST_BY[v] ? QUEST_BY[v].n : v) + ' »'; if (k === 'ev') return 'Événement « Hélico de collection »'; if (k === 'everest') return 'Posé au sommet de l\'Everest'; if (k === 'jalon') return 'Jalon J' + v; if (k === 'conc') return v + ' Concessions signées'; if (k === 'story') return 'Histoire de ' + crewName((STORY_BY[v] || {}).arc || v); return src; };
function rareList(S) {
  S = S || curS; return CFG.rare.map(d => { const r = S && S.rare && S.rare[d.id]; return { id: d.id, n: d.n, role: d.role, rar: d.rar, rarN: CFG.rareN[d.rar], ty: d.ty, shape: d.shape, d: d.d, mus: d.mus, how: rareHowTxt(d.src), src: d.src, liv: d.liv, livN: LIV_BY[d.liv] ? LIV_BY[d.liv].n : '',
    bonus: 'Ligne ×' + String(d.r).replace('.', ',') + (d.sar ? ' · sauvetages ×' + String(d.sar).replace('.', ',') : '') + (d.vip ? ' · VIP ×' + String(d.vip).replace('.', ',') : ''), have: !!r, t: r ? r.t : 0, bk: r ? r.bk : -1, i: r ? r.i : -1, dest: r && r.bk >= 0 ? BASES[r.bk].routes[r.i] : '', name: S && S.names ? S.names['x:' + d.id] || null : null }; });
}
function musGive(S, id, quiet) { const m = MUS_BY[id]; if (!m || !S || (S.mus && S.mus[id])) return false; if (!isObj(S.mus)) S.mus = {}; S.mus[id] = Date.now(); if (!quiet) { fx({ type: 'mus', id, n: m.n, d: m.d, lvl: 2 }); logAdd(S, 'mus', 'Pièce de musée : ' + m.n, -1); } return true; }
const musList = S => CFG.mus.map(m => ({ id: m.id, n: m.n, d: m.d, have: !!(S && S.mus && S.mus[m.id]), t: (S && S.mus && S.mus[m.id]) || 0 }));
// vue hangar : appareils possédés (avec place), pièces de musée ; slot = position dans la rangée (0..)
function hangarState(S) {
  S = S || curS; const on = v7On(S, 'hangar') || Object.keys((S && S.rare) || {}).length > 0;
  const rares = rareList(S).filter(r => r.have).sort((a, b) => a.t - b.t).map((r, k) => Object.assign(r, { slot: k, out: r.bk >= 0 }));
  const pieces = musList(S).filter(m => m.have).sort((a, b) => a.t - b.t).map((m, k) => Object.assign(m, { slot: k }));
  return { on, rares, pieces, nRare: rares.length, totRare: CFG.rare.length, nMus: pieces.length, totMus: CFG.mus.length, heritage: !!(S && S.story && S.story.got && S.story.got.cam4) && !rareHas(S, 'heritage') };
}

// =====================================================================================================
// D. SAISONS ET FÊTES
// =====================================================================================================
function seasonOf(bk, ms) { const d = localDate(bk, ms), m = d.getUTCMonth(); let q = m === 11 || m <= 1 ? 0 : m <= 4 ? 1 : m <= 7 ? 2 : 3; if (CFG.hemi[bk] === 'S') q = (q + 2) % 4; return { q, m: m + 1, day: d.getUTCDate(), y: d.getUTCFullYear() }; }
const SEAS_IDS = ['hiver', 'printemps', 'ete', 'automne'];
function fetesOn(bk, ms) {
  const d = localDate(bk, ms), y = d.getUTCFullYear(), t = Date.UTC(y, d.getUTCMonth(), d.getUTCDate()), out = [];
  for (const f of CFG.fetes) {
    if (f.bases && f.bases.indexOf(bk) < 0) continue;
    for (const yy of [y - 1, y]) { let m = f.m, dd = f.d; if (f.easter) { const e = easter(yy); m = e[0]; dd = e[1] - 2; } const t0 = Date.UTC(yy, m - 1, dd); if (t >= t0 && t < t0 + f.len * 864e5) { out.push({ f, y: yy }); break; } }
  }
  return out;
}
// saison réelle d'une base : {bk, id, n, sub, hemi, m, fete, fetes[], effects {all, vip, txt}, deco {neige, feuilles, fleurs, chaleur, mousson, nuitsClaires}, on}
function season(S, bk, date) {
  S = S || curS; if (bk === undefined || bk === null) bk = S ? S.cur : 0; bk = clamp(Math.floor(+bk) || 0, 0, BASES.length - 1); const ms = toMs(date), o = seasonOf(bk, ms), id = SEAS_IDS[o.q];
  const fl = fetesOn(bk, ms), on = v7On(S, 'saisons'), fe = fl[0] ? fl[0].f : null;
  const mo = bk === 5 && o.m >= 6 && o.m <= 9, eff = { all: 1, vip: 1, txt: '' };
  if (fe && on) { eff.all = fe.all || 1; eff.vip = fe.vip || 1; eff.txt = fe.n + ' : base ' + fmtX(eff.all) + ', VIP ' + fmtX(eff.vip); }
  const cold = CFG.clim[bk].t[o.m - 1] <= 3;
  return { bk, id, n: CFG.seasonN[id], sub: CFG.seasonSub[bk][o.q], hemi: CFG.hemi[bk], m: o.m, y: o.y, on, fete: fe ? { id: fe.id, n: fe.n, txt: fe.txt, card: fe.card || '' } : null, fetes: fl.map(x => ({ id: x.f.id, n: x.f.n, txt: x.f.txt })), effects: eff,
    deco: { neige: id === 'hiver' && (cold || bk === 1 || bk === 5) || (bk === 1 && o.m <= 4) || bk === 4 && id === 'hiver', feuilles: id === 'automne' && bk !== 2, fleurs: id === 'printemps' && bk !== 2, chaleur: bk === 2 && id === 'ete', mousson: mo, nuitsClaires: bk === 3 && id === 'ete', guirlandes: !!(fe && (fe.id === 'noel' || fe.id === 'fdan' || fe.id === 'an')) } };
}
function feteApply(S, b, x, now) { if (!v7On(S, 'saisons')) return; const fl = fetesOn(b.k, now); if (!fl.length) return; const f = fl[0].f; x.all *= f.all || 1; x.vip *= f.vip || 1; }
// fête vécue (une fois par fête et par an) : cadeau, carte postale, pièce de musée
function feteTick(S, now) {
  if (!v7On(S, 'saisons')) return; const b = S.bases[S.cur]; if (!b) return;
  for (const { f, y } of fetesOn(b.k, now)) {
    const key = f.id + '-' + y; if (S.fete[key]) continue; S.fete[key] = 1;
    const ing = award(S, f.ing || 4, 'fete'); let card = ''; if (f.card && postGive(S, f.card, true)) card = f.card; let mus = ''; if (f.mus && musGive(S, f.mus, true)) mus = f.mus;
    fx({ type: 'fete', id: f.id, n: f.n, txt: f.txt, bk: b.k, ing, card, mus, lvl: 2 }); logAdd(S, 'fete', f.n + ' à la base ' + BASES[b.k].n, b.k);
  }
  const s = seasonOf(b.k, now), key = SEAS_IDS[s.q] + '-' + s.y; if (S.seasonSeen['b' + b.k] !== key) { const first = !S.seasonSeen['b' + b.k]; S.seasonSeen['b' + b.k] = key; if (!first) fx({ type: 'season', bk: b.k, id: SEAS_IDS[s.q], n: CFG.seasonN[SEAS_IDS[s.q]], sub: CFG.seasonSub[b.k][s.q], lvl: 1 }); }
}

// =====================================================================================================
// E. MÉTÉO RÉALISTE (déterministe : même météo pour tout le monde au même moment)
// =====================================================================================================
const noise = (key, t, step) => { const k0 = Math.floor(t / step), u = t / step - k0, a = hash01(key + k0), c = hash01(key + (k0 + 1)), s = u * u * (3 - 2 * u); return a + (c - a) * s; };
const lerpM = (arr, m, day) => { const i = m - 1, j = day < 15 ? (i + 11) % 12 : (i + 1) % 12, f = day < 15 ? (15 - day) / 30 : (day - 15) / 30; return arr[i] + (arr[j] - arr[i]) * f; };
const WXC = {};
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
// {bk, cond, n, icon, temp, tmin, tmax, wind (kt), gust, dir (°), dirTxt, vis (km), cloud (octas 0..8), precip, pop, night, metar, txt, front, mul, eff, season}
function wxCore(bk, now) {
  const slot = Math.floor(now / 6e5), ck = bk + ':' + slot; let w = WXC[ck];
  if (!w) {
    const C = CFG.clim[bk], d = localDate(bk, now), m = d.getUTCMonth() + 1, day = d.getUTCDate(), h = localHour(bk, now), hr = now / 3.6e6;
    const reg = noise('wxr' + bk, hr, 30) * 0.7 + noise('wxs' + bk, hr, 7) * 0.3; // régime : 0 anticyclone … 1 dépression
    const P = lerpM(C.p, m, day), tm = lerpM(C.t, m, day), wm = lerpM(C.w, m, day), stormP = C.storm[m - 1] || 0, sandP = C.sand ? C.sand[m - 1] : 0;
    const diur = -Math.cos((h - 3) / 24 * 2 * Math.PI); // −1 à 3 h, +1 à 15 h
    const anom = (0.5 - reg) * 4 + (noise('wxt' + bk, hr, 48) - 0.5) * 3, th = clamp(0.62 - P, 0.05, 0.6), cloud0 = clamp(Math.round(8 * clamp((reg - th) / (0.92 - th), 0, 1) + (noise('wxc' + bk, hr, 3) - 0.5) * 2.2), 0, 8); // climat sec : ciel plus souvent dégagé
    const temp = tm + diur * C.a / 2 * (1 - cloud0 / 16) + anom, wet = reg > 1 - P * 0.78;
    let wind = Math.max(0, wm * (0.45 + reg * 0.9) + (noise('wxw' + bk, hr, 2) - 0.5) * 6 + (h > 11 && h < 18 ? 3 : 0)), gust = wind > 15 ? wind + 6 + 8 * noise('wxg' + bk, hr, 1) : 0;
    const dir = Math.round((C.oaci === 'SAWC' ? 270 : C.oaci === 'LFMN' && reg < 0.4 ? 320 : 200) + (noise('wxd' + bk, hr, 12) - 0.5) * 120 + 360) % 360;
    let cond = cloud0 <= 1 ? 'clair' : cloud0 <= 3 ? 'voile' : cloud0 <= 6 ? 'nuageux' : 'couvert', precip = 'none', vis = 10;
    const fogP = C.f * (h >= 4 && h <= 10 ? 3 : 0.3) * (wind < 8 ? 1 : 0.2);
    if (wet) { precip = temp <= 1 ? 'neige' : 'pluie'; cond = temp <= 1 ? 'neige' : bk === 5 && m >= 6 && m <= 9 ? 'mousson' : reg > 0.92 ? 'pluie' : cloud0 >= 7 ? 'pluie' : 'averses'; vis = temp <= 1 ? 2 : 6; if (cond === 'averses' && h >= 13 && h <= 20 && hash01('wxo' + bk + slot) < stormP * 1.5) { cond = 'orage'; precip = 'orage'; vis = 4; } }
    else if (hash01('wxf' + bk + Math.floor(hr / 3)) < fogP) { cond = h < 9 ? 'brouillard' : 'brume'; vis = cond === 'brouillard' ? 0.4 : 3; }
    if (sandP && wind > 14 && hash01('wxsa' + Math.floor(hr / 6)) < sandP * 3) { cond = 'sable'; precip = 'sable'; vis = 2; }
    if (!wet && cond !== 'sable' && wind >= 25) cond = 'vent';
    if (precip === 'pluie' && temp > 1 && reg < 0.8 && cloud0 < 7) precip = 'bruine';
    const night = nightK(null, bk, now) > 0.5;
    w = { bk, cond, temp: Math.round(temp), tmin: Math.round(tm - C.a / 2 + anom), tmax: Math.round(tm + C.a / 2 + anom), wind: Math.round(wind), gust: Math.round(gust), dir, dirTxt: DIRS[Math.round(dir / 45) % 8], vis: Math.round(vis * 10) / 10, cloud: cloud0, precip, pop: Math.round(clamp(P * (0.4 + reg), 0, 1) * 100), night };
    WXC[ck] = w; const keys = Object.keys(WXC); if (keys.length > 200) for (const k of keys.slice(0, 100)) delete WXC[k];
  }
  return w;
}
const WXF = { mistral: 'vent', fog: 'brouillard', sand: 'sable', gale: 'vent', williwaw: 'vent', monsoon: 'mousson' };
const WX_BAD = { orage: 1, vent: 1, neige: 1, mousson: 1, brouillard: 1 };
// effet de la météo réelle sur la base (léger, jamais pénalisant) : {cond, front, mul (lignes), sarMul}
function wxEff(S, bk, now) {
  const wv = S && S.wx && S.wx[bk], front = wv && wv.ph === 'front' ? wv.id : '';
  const on = v7On(S, 'meteo');
  const lv = wxLiveGet(S, bk, now); // tranche E : météo réelle fraîche -> effet modeste et borné
  if (lv) return { cond: front ? WXF[front] || lv.cond : lv.cond, front, on, live: 1,
    mul: on ? lv.mul : 1, sarMul: on ? lv.sarMul : 1 };
  const w = wxCore(bk, now); let cond = front ? WXF[front] || w.cond : w.cond;
  const wind = cond === 'vent' ? Math.max(w.wind, 28) : w.wind, fine = (cond === 'clair' || cond === 'voile') && wind < 20;
  return { cond, front, on, mul: on && fine ? 1.1 : 1, sarMul: on && WX_BAD[cond] ? 1.2 : 1 };
}
// {bk, cond, n, icon, temp, tmin, tmax, wind (kt), gust, dir (°), dirTxt, vis (km), cloud (octas 0..8), precip, pop, night, metar, txt, front, mul, sarMul, eff, on, season}
function wxReal(S, bk, now) {
  S = S || curS; if (bk === undefined || bk === null) bk = S ? S.cur : 0; bk = clamp(Math.floor(+bk) || 0, 0, BASES.length - 1); now = toMs(now);
  const w = Object.assign({}, wxCore(bk, now)), e = wxEff(S, bk, now); w.front = e.front;
  const lv = wxLiveGet(S, bk, now);
  if (lv) { w.live = 1; w.place = lv.place; w.cond = lv.cond; w.temp = lv.temp; w.wind = lv.wind; w.gust = lv.gust;
    w.dir = lv.dir; w.dirTxt = lv.dirTxt; w.cloud = lv.cond === 'clair' ? 0 : lv.cond === 'voile' ? 2 : lv.cond === 'nuageux' ? 5 : 8;
    w.vis = lv.cond === 'brouillard' ? 0.4 : lv.cond === 'neige' || lv.cond === 'orage' ? 2 : lv.cond === 'pluie' ? 6 : 10;
    w.precip = lv.cond === 'neige' ? 'neige' : (lv.cond === 'pluie' || lv.cond === 'averses' || lv.cond === 'orage' || lv.cond === 'bruine') ? 'pluie' : 'none'; }
  if (e.front) { w.cond = e.cond; if (w.cond === 'vent') { w.wind = Math.max(w.wind, 28); w.gust = Math.max(w.gust, 40); } if (w.cond === 'brouillard') w.vis = 0.4; if (w.cond === 'sable') w.vis = 1.5; if (w.cond === 'mousson') w.precip = 'pluie'; }
  if (w.night && w.cond === 'clair') w.cond = 'nuit';
  const cn = CFG.wxCond[w.cond] || CFG.wxCond.clair; w.n = cn[0]; w.icon = cn[1];
  w.mul = e.mul; w.sarMul = e.sarMul; w.on = e.on;
  w.eff = !e.on ? '' : e.live
    ? (e.mul > 1 ? 'Météo réelle : lignes ×1,05' : e.mul < 1 ? 'Météo réelle : lignes ×0,97 · secours ×1,15' : 'Météo réelle : aucun effet')
    : e.mul > 1 ? 'Beau temps : lignes ×1,1' : e.sarMul > 1 ? 'Temps difficile : sauvetages ×1,2' : '';
  const C = CFG.clim[bk], vv = w.vis >= 10 ? '9999' : String(Math.round(w.vis * 1000)).padStart(4, '0'), cl = w.cloud === 0 ? 'NSC' : (w.cloud <= 2 ? 'FEW' : w.cloud <= 4 ? 'SCT' : w.cloud <= 7 ? 'BKN' : 'OVC') + '0' + String(15 + (w.cloud % 4) * 10).padStart(2, '0');
  const ww = { pluie: ' RA', averses: ' SHRA', orage: ' TSRA', neige: ' SN', bruine: ' DZ', brouillard: ' FG', brume: ' BR', sable: ' SA', mousson: ' +RA' }[w.cond] || '';
  const tf = x => (x < 0 ? 'M' : '') + String(Math.abs(x)).padStart(2, '0'), dt = new Date(now);
  w.metar = C.oaci + ' ' + String(dt.getUTCDate()).padStart(2, '0') + String(dt.getUTCHours()).padStart(2, '0') + '00Z ' + String(w.dir).padStart(3, '0') + String(w.wind).padStart(2, '0') + (w.gust ? 'G' + w.gust : '') + 'KT ' + vv + ww + ' ' + cl + ' ' + tf(w.temp) + '/' + tf(w.temp - 4 - Math.round(w.cloud < 4 ? 4 : 1)) + ' Q' + (1013 + Math.round((0.5 - (w.cloud / 8)) * 24));
  w.txt = w.n + ', ' + w.temp + ' °C, vent ' + w.dirTxt + ' ' + w.wind + ' kt' + (w.gust ? ' (rafales ' + w.gust + ')' : '') + ', visibilité ' + (w.vis >= 10 ? 'plus de 10 km' : String(w.vis).replace('.', ',') + ' km');
  w.season = season(S, bk, now).id;
  return w;
}
// prévisions : n créneaux de 6 h
function wxForecast(S, bk, now, n) { now = toMs(now); n = clamp(Math.floor(+n || 4), 1, 8); const out = []; for (let k = 1; k <= n; k++) { const t = now + k * 6 * 3.6e6, w = wxReal(S, bk, t); out.push({ t, h: Math.round(localHour(bk, t)), cond: w.cond, n: w.n, icon: w.icon, temp: w.temp, wind: w.wind }); } return out; }
function wxRealApply(S, b, x, now) { if (!v7On(S, 'meteo')) return; const w = wxEff(S, b.k, now); if (w.mul !== 1) for (let i = 0; i < 10; i++) x.r[i] *= w.mul; if (w.sarMul !== 1) x.sar *= w.sarMul; }
function wxRealTick(S, dt, now) {
  if (!v7On(S, 'meteo')) return; const b = S.bases[S.cur]; if (!b) return; const w = wxReal(S, b.k, now); dt = Math.max(dt, 1);
  if (S.wxSeen['b' + b.k] !== w.cond) { const had = S.wxSeen['b' + b.k]; S.wxSeen['b' + b.k] = w.cond; if (had) fx({ type: 'wxr', bk: b.k, cond: w.cond, n: w.n, icon: w.icon, txt: w.txt, eff: w.eff, lvl: 0 }); }
  // la vraie météo pousse les fronts animés v6 : temps perturbé = front un peu plus tôt (jamais de pénalité nouvelle)
  const v = S.wx && S.wx[b.k]; if (v && v.ph === 'none' && ['pluie', 'orage', 'vent', 'sable', 'mousson', 'brouillard', 'neige'].indexOf(w.cond) >= 0 && v.next > 30) v.next -= dt * 0.5;
}

// =====================================================================================================
// F. DÉFI HEBDOMADAIRE (sans serveur)
// =====================================================================================================
const chalOf = wk => CFG.chal[Math.floor(hash01('defi' + wk) * CFG.chal.length) % CFG.chal.length];
const chalVals = S => ({ ev: (S.cnt && S.cnt.evOk) || 0, vip: S.gold || 0, sar: (S.sar && S.sar.n) || 0, mx: (S.cnt && S.cnt.mx) || 0, ct: (S.cnt && S.cnt.ct) || 0, act: (S.cnt && S.cnt.evAct) || 0 });
function chalScore(S) { const c = S.chal; if (!c) return 0; const v = chalVals(S)[c.id] || 0; return Math.max(0, Math.floor(v - (c.b0[c.id] || 0))); }
function chalTick(S, now) {
  if (!v7On(S, 'defi')) return; const W = isoWeek(now);
  if (!S.chal || S.chal.wk !== W.wk) { const c = chalOf(W.wk), golds = S.chal ? S.chal.golds || 0 : 0; S.chal = { wk: W.wk, id: c.id, b0: chalVals(S), got: 0, golds, best: 0, t: now }; fx({ type: 'chal', ph: 'new', id: c.id, n: c.n, d: c.d, wk: W.wk, lvl: 2 }); }
  const c = S.chal, d = CHAL_BY[c.id], sc = chalScore(S); c.best = Math.max(c.best || 0, sc);
  while (c.got < 3 && sc >= d.g[c.got]) {
    const rw = CFG.chalRw[c.got]; c.got++; const ing = award(S, rw.ing, 'defi'); if (rw.x2) grantX2(S, rw.x2, 'defi', now); let liv = null;
    if (c.got === 3) { c.golds = (c.golds || 0) + 1; const want = c.golds >= 12 ? 'df4' : c.golds >= 8 ? 'df3' : c.golds >= 4 ? 'df2' : 'df1'; for (const id of ['df1', 'df2', 'df3', 'df4']) { if (livAdd(S, id, 'defi', true)) { liv = id; } if (id === want) break; } logAdd(S, 'defi', 'Défi « ' + d.n + ' » réussi en or', -1); }
    fx({ type: 'chal', ph: 'tier', id: c.id, n: d.n, tier: c.got, tierN: rw.n, ing, x2: rw.x2 || 0, liv, lvl: c.got === 3 ? 3 : 2 });
  }
}
const normName = (s, def) => { s = String(s || '').normalize ? String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') : String(s || ''); s = s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10); return s || (def === undefined ? 'PILOTE' : def); };
function chalSum(str) { const h = Math.floor(hash01('HT7|' + str) * 1024), A = CFG.chalAbc; return A[h >> 5] + A[h & 31]; }
// code à partager : « HT-2651-CAMILLE-42-K7 » (année+semaine, nom, score, somme de contrôle)
function challengeCode(S, score, wk) { S = S || curS; const W = isoWeek(Date.now()); wk = wk || (S.chal ? S.chal.wk : W.wk); score = Math.max(0, Math.floor(score === undefined ? (S.chal && S.chal.wk === wk ? Math.max(S.chal.best || 0, chalScore(S)) : 0) : +score || 0)); const n = normName(S.pname); const body = wk + '-' + n + '-' + score; return 'HT-' + body + '-' + chalSum(body); }
// lecture d'un code collé : {ok, nom, score, semaine ('2026-W51'), wk, err ('format'|'somme')}
function challengeParse(code) {
  const s = String(code || '').toUpperCase().trim().replace(/[\s_.·]+/g, '-').replace(/-+/g, '-'), m = s.match(/^HT-?(\d{4})-([A-Z]{1,10})-(\d{1,7})-([2-9A-HJ-NP-Z]{2})$/);
  if (!m) return { ok: false, err: 'format', nom: '', score: 0, semaine: '', wk: '' };
  const body = m[1] + '-' + m[2] + '-' + (+m[3]), wk = m[1], semaine = '20' + wk.slice(0, 2) + '-W' + wk.slice(2), ok = chalSum(body) === m[4] && +wk.slice(2) >= 1 && +wk.slice(2) <= 53;
  return { ok, err: ok ? '' : 'somme', nom: m[2], score: +m[3], semaine, wk };
}
// ajoute le code d'une amie au classement local ; {ok, err, entry}
function challengeAdd(S, code) {
  S = S || curS; const p = challengeParse(code); if (!p.ok) return { ok: false, err: p.err };
  if (!Array.isArray(S.friends)) S.friends = []; let e = S.friends.find(f => f.n === p.nom && f.wk === p.wk);
  if (e) e.score = Math.max(e.score, p.score); else { e = { n: p.nom, score: p.score, wk: p.wk, t: Date.now() }; S.friends.push(e); if (S.friends.length > 60) S.friends.shift(); }
  fx({ type: 'friend', n: p.nom, score: p.score, wk: p.wk, lvl: 0 }); return { ok: true, err: '', entry: e };
}
function challengeBoard(S, wk) { S = S || curS; wk = wk || (S.chal ? S.chal.wk : isoWeek(Date.now()).wk); const me = { n: normName(S.pname), score: S.chal && S.chal.wk === wk ? Math.max(S.chal.best || 0, chalScore(S)) : 0, me: true }; const L = (S.friends || []).filter(f => f.wk === wk).map(f => ({ n: f.n, score: f.score, me: false })).concat([me]); L.sort((a, b) => b.score - a.score || (a.me ? -1 : 1)); return L.map((x, k) => Object.assign(x, { rank: k + 1 })); }
function setName(S, name) { S = S || curS; S.pname = normName(name, ''); return S.pname || 'PILOTE'; }
function challengeState(S, now) {
  S = S || curS; now = now || Date.now(); const W = isoWeek(now), on = v7On(S, 'defi'), c = S.chal && S.chal.wk === W.wk ? S.chal : null, d = chalOf(W.wk), sc = c ? chalScore(S) : 0;
  return { on, wk: W.wk, key: W.key, id: d.id, n: d.n, d: d.d, unit: d.unit, score: sc, best: c ? Math.max(c.best || 0, sc) : 0, tiers: d.g.map((g, k) => ({ n: CFG.chalRw[k].n, goal: g, ing: CFG.chalRw[k].ing, x2: CFG.chalRw[k].x2 || 0, got: !!(c && c.got > k) })), left: Math.max(0, (W.end - now) / 1000), golds: S.chal ? S.chal.golds || 0 : 0, name: normName(S.pname), code: on ? challengeCode(S) : '', board: challengeBoard(S, W.wk) };
}

// =====================================================================================================
// G. FIL ROUGE NARRATIF
// =====================================================================================================
function storyReqOk(S, c) { const r = c.req; if (!r) return true; if (r.crew && !crewHas(S, r.crew)) return false; if (r.base !== undefined && !(S.baseSeen && S.baseSeen[r.base])) return false; if (r.quest && !(S.quest && S.quest.done && S.quest.done[r.quest])) return false; if (r.story && !(S.story.got[r.story])) return false; return true; }
function storyTick(S, now, force) {
  if (!v7On(S, 'histoire') && !force) return null; const z = S.story, d = v7Day(S); if (!force && (z.day >= d || (S.playT || 0) < 600)) return null; // une page par jour au plus
  const c = force ? STORY_BY[force] : CFG.story.find(x => !z.got[x.id] && d >= x.d && storyReqOk(S, x)); if (!c || z.got[c.id]) return null;
  z.got[c.id] = d + 1; if (!force) z.day = d; const who = CFG.arcs.find(a => a.id === c.arc);
  fx({ type: 'story', id: c.id, arc: c.arc, who: who ? who.who : c.arc, whoN: crewName(who ? who.who : c.arc), n: c.n, kind: c.kind, emo: !!c.emo, lvl: c.emo ? 3 : 2 });
  return c;
}
// lire un chapitre : marque lu, donne la récompense (une fois) ; renvoie {id, n, txt, sign, rw:{ing, mus, rare, liv}} ou null
function storyRead(S, id) {
  S = S || curS; const c = STORY_BY[id]; if (!c || !S.story.got[id]) return null; const first = !S.story.read[id]; S.story.read[id] = 1; const rw = {};
  if (first && c.rw) { if (c.rw.ing) rw.ing = award(S, c.rw.ing, 'story'); if (c.rw.mus && musGive(S, c.rw.mus)) rw.mus = c.rw.mus; if (c.rw.rare && rareGive(S, c.rw.rare, 'story:' + id)) rw.rare = c.rw.rare; if (c.rw.liv && livAdd(S, c.rw.liv, 'story')) rw.liv = c.rw.liv; addXp(S, 30); fx({ type: 'storyRw', id, rw, lvl: 1 }); logAdd(S, 'story', c.n + ' (' + crewName((CFG.arcs.find(a => a.id === c.arc) || {}).who || c.arc) + ')', -1); }
  return { id, n: c.n, txt: c.txt, sign: c.sign || '', kind: c.kind, emo: !!c.emo, rw, first };
}
function storyState(S) {
  S = S || curS; const z = S.story, d = v7Day(S);
  const arcs = CFG.arcs.map(a => { const ch = CFG.story.filter(c => c.arc === a.id).map((c, k) => ({ id: c.id, k: k + 1, n: z.got[c.id] ? c.n : '', kind: c.kind, emo: !!c.emo, got: !!z.got[c.id], read: !!z.read[c.id], d: c.d, txt: z.got[c.id] ? c.txt : '', sign: c.sign || '', rw: c.rw || null })); return { id: a.id, who: a.who, n: a.n, ch, got: ch.filter(c => c.got).length, tot: ch.length, done: ch.every(c => c.got) }; });
  const unread = CFG.story.filter(c => z.got[c.id] && !z.read[c.id]).map(c => ({ id: c.id, arc: c.arc, n: c.n, kind: c.kind, emo: !!c.emo }));
  const nx = CFG.story.find(c => !z.got[c.id]);
  return { on: v7On(S, 'histoire'), arcs, unread, n: Object.keys(z.got).length, tot: CFG.story.length, next: nx ? { arc: nx.arc, inDays: Math.max(0, nx.d - d) } : null };
}

// =====================================================================================================
// H. MISSIONS À HISTOIRE
// =====================================================================================================
function questVal(S, q, s) { const b = S.bases[q.bk]; if (s.t === 'trip') return (S.cnt && S.cnt['tb' + q.bk]) || 0; if (s.t === 'ev') return (S.cnt && S.cnt.evOk) || 0; if (s.t === 'sar') return (S.sar && S.sar.n) || 0; if (s.t === 'vip') return S.gold || 0; if (s.t === 'mx') return (S.cnt && S.cnt.mx) || 0; if (s.t === 'wait') return S.playT || 0; if (s.t === 'lvl') return b ? b.rl[s.i] || 0 : 0; return 0; }
function questAvail(S) { const d = v7Day(S); return CFG.quests.filter(q => !S.quest.done[q.id] && d >= q.d && S.bases[q.bk] && S.bases[q.bk].open && (!q.req || (S.story.got[q.req]))); }
function questStart(S, id, now) {
  S = S || curS; if (!v7On(S, 'missions') && !(S.prog && S.prog.all)) return false; if (S.quest.cur) return false; const q = QUEST_BY[id]; if (!q || S.quest.done[id]) return false;
  if (!questAvail(S).some(x => x.id === id)) return false;
  S.quest.cur = { id, st: 0, b0: 0, t0: S.playT || 0 }; questStepInit(S); fx({ type: 'quest', ph: 'start', id, n: q.n, bk: q.bk, who: q.who, txt: q.intro, step: 0, steps: q.steps.length, lvl: 2 }); return true;
}
function questStepInit(S) { const c = S.quest.cur, q = QUEST_BY[c.id], s = q.steps[c.st]; c.b0 = questVal(S, q, s); c.t0 = S.playT || 0; }
function questStepF(S) { const c = S.quest.cur; if (!c) return { cur: 0, goal: 1, f: 0 }; const q = QUEST_BY[c.id], s = q.steps[c.st]; if (s.t === 'tap') return { cur: 0, goal: 1, f: 0 }; const v = questVal(S, q, s), cur = s.t === 'lvl' ? v : v - c.b0; return { cur: Math.max(0, Math.floor(cur)), goal: s.g, f: clamp(cur / s.g, 0, 1) }; }
function questAdvance(S, now) {
  const c = S.quest.cur, q = QUEST_BY[c.id]; c.st++;
  if (c.st >= q.steps.length) {
    S.quest.cur = null; S.quest.done[q.id] = Date.now(); const rw = {}, r = q.rw || {};
    if (r.ing) rw.ing = award(S, r.ing, 'quest'); if (r.rare && rareGive(S, r.rare, 'quest:' + q.id)) rw.rare = r.rare; if (r.liv && livAdd(S, r.liv, 'quest')) rw.liv = r.liv; if (r.mus && musGive(S, r.mus, true)) rw.mus = r.mus; addXp(S, 300);
    fx({ type: 'quest', ph: 'done', id: q.id, n: q.n, bk: q.bk, who: q.who, txt: q.end, rw, lvl: 4 }); logAdd(S, 'quest', 'Mission « ' + q.n + ' » accomplie', q.bk); return;
  }
  questStepInit(S); fx({ type: 'quest', ph: 'step', id: q.id, n: q.n, bk: q.bk, step: c.st, steps: q.steps.length, txt: q.steps[c.st].txt, tgt: questTgt(q.steps[c.st]), lvl: 1 });
}
// cible de l'étape (pour le décor) : 'hangar' | 'terminal' | 'heli' (hélico de la ligne q.i ou 0) | 'line:i' | null
function questTgt(s) { if (s.t !== 'tap') return s.t === 'lvl' ? 'line:' + s.i : null; return /hangar/.test(s.txt) ? 'hangar' : 'heli'; } // v7.4 : plus d'accueil
function questAct(S, now) { S = S || curS; const c = S.quest && S.quest.cur; if (!c) return false; const q = QUEST_BY[c.id], s = q.steps[c.st]; if (s.t !== 'tap') return false; if (S.cur !== q.bk) return false; questAdvance(S, now || Date.now()); return true; }
function questTick(S, now) {
  if (!v7On(S, 'missions')) return; const z = S.quest;
  if (!z.cur) { const av = questAvail(S)[0]; if (av && z.offer !== av.id) { z.offer = av.id; fx({ type: 'quest', ph: 'offer', id: av.id, n: av.n, bk: av.bk, who: av.who, txt: av.intro, lvl: 2 }); } return; }
  const q = QUEST_BY[z.cur.id], s = q.steps[z.cur.st]; if (s.t === 'tap') return; const p = questStepF(S); if (p.cur >= s.g) questAdvance(S, now);
}
function questState(S) {
  S = S || curS; const z = S.quest, c = z.cur, q = c ? QUEST_BY[c.id] : null, p = questStepF(S);
  const cur = q ? { id: q.id, n: q.n, bk: q.bk, base: BASES[q.bk].n, who: q.who, whoN: crewName(q.who), intro: q.intro, st: c.st, here: S.cur === q.bk, tgt: questTgt(q.steps[c.st]),
    steps: q.steps.map((s, k) => ({ k: k + 1, t: s.t, txt: s.txt, done: k < c.st, cur: k === c.st, f: k < c.st ? 1 : k === c.st ? p.f : 0, val: k === c.st ? p.cur : 0, goal: s.g || 1 })), rw: questRwTxt(q) } : null;
  const av = v7On(S, 'missions') ? questAvail(S).map(x => ({ id: x.id, n: x.n, bk: x.bk, base: BASES[x.bk].n, who: x.who, intro: x.intro, rw: questRwTxt(x) })) : [];
  const nx = CFG.quests.find(x => !z.done[x.id] && !av.some(a => a.id === x.id) && !(c && c.id === x.id));
  return { on: v7On(S, 'missions'), cur, avail: av, done: CFG.quests.filter(x => z.done[x.id]).map(x => ({ id: x.id, n: x.n, t: z.done[x.id], rw: questRwTxt(x) })), n: Object.keys(z.done).length, tot: CFG.quests.length, next: nx ? { id: nx.id, n: nx.n, inDays: Math.max(0, nx.d - v7Day(S)), base: BASES[nx.bk].n } : null };
}
const questRwTxt = q => { const r = q.rw || {}, o = []; if (r.rare && RARE_BY[r.rare]) o.push(RARE_BY[r.rare].n); if (r.liv && LIV_BY[r.liv]) o.push('livrée « ' + LIV_BY[r.liv].n + ' »'); if (r.mus && MUS_BY[r.mus]) o.push(MUS_BY[r.mus].n); if (r.ing) o.push(r.ing + ' lingots'); return o.join(' · '); };
function questForce(S, id) { const q = QUEST_BY[id]; if (!q) return false; S.quest.cur = null; delete S.quest.done[id]; S.quest.cur = { id, st: 0, b0: 0, t0: S.playT || 0 }; questStepInit(S); fx({ type: 'quest', ph: 'start', id, n: q.n, bk: q.bk, who: q.who, txt: q.intro, step: 0, steps: q.steps.length, lvl: 2 }); return true; }
// pour tester : termine l'étape en cours
function questSkipStep(S) { if (!S.quest.cur) return false; questAdvance(S, Date.now()); return true; }

// =====================================================================================================
// I. CLIENTES ET CLIENTS FIDÈLES
// =====================================================================================================
const regUnl = (S, r) => v7On(S, 'fideles') && v7Day(S) >= r.d && !!(S.baseSeen && S.baseSeen[r.bk]);
const moodN = (m, f) => m >= 100 ? (f ? 'Fidèle pour la vie' : 'Fidèle pour la vie') : m >= 70 ? (f ? 'Conquise' : 'Conquis') : m >= 40 ? (f ? 'Ravie' : 'Ravi') : m >= 15 ? (f ? 'Contente' : 'Content') : (f ? 'Curieuse' : 'Curieux');
function regMood(S, id, dm) {
  const d = REG_BY[id]; if (!d) return; const r = S.reg[id] || (S.reg[id] = { v: 0, m: 0, g: 0 }); r.m = clamp(r.m + dm, 0, 100);
  while (r.g < 3 && r.m >= CFG.regMood.steps[r.g]) {
    const k = r.g; r.g++; let ing = 0, x2 = 0, mus = '', card = '';
    if (k === 0) ing = award(S, 4, 'regular'); else if (k === 1) { ing = award(S, 6, 'regular'); grantX2(S, 1200, 'regular'); x2 = 1200; const pc = 'p' + d.bk + d.i; if (postGive(S, pc, true)) card = pc; } else { ing = award(S, 15, 'regular'); if (d.mus && musGive(S, d.mus, true)) mus = d.mus; logAdd(S, 'regular', d.n + ' : ' + moodN(100, d.f).toLowerCase(), d.bk); }
    fx({ type: 'regular', ph: 'review', id, n: d.n, f: d.f, bk: d.bk, step: r.g, mood: r.m, moodN: moodN(r.m, d.f), txt: d.rev[k], gift: k === 2 ? d.gift : '', ing, x2, mus, card, lvl: 2 });
  }
}
function regTick(S, dt, now) {
  if (!v7On(S, 'fideles')) return;
  for (const d of CFG.regs) if (regUnl(S, d) && !S.reg[d.id]) { S.reg[d.id] = { v: 0, m: 0, g: 0 }; fx({ type: 'regular', ph: 'new', id: d.id, n: d.n, f: d.f, bk: d.bk, i: d.i, dest: BASES[d.bk].routes[d.i], bio: d.bio, lvl: 2 }); break; }
  const c = S.regc;
  if (c) { if ((S.playT || 0) >= c.until || c.bk !== S.cur) { const r = S.reg[c.id]; if (r) r.v++; regMood(S, c.id, CFG.regMood.fly); fx({ type: 'regular', ph: 'fly', id: c.id, n: REG_BY[c.id].n, bk: c.bk, i: c.i, served: false, lvl: 0 }); S.regc = null; S.regT = rnd(CFG.regMood.gapMin, CFG.regMood.gapMax); } return; }
  S.regT = (S.regT || 0) - dt; if (S.regT > 0) return;
  const here = CFG.regs.filter(d => S.reg[d.id] && d.bk === S.cur && S.bases[d.bk].rl[d.i]); if (!here.length) { S.regT = 60; return; }
  const d = here[Math.floor(Math.random() * here.length)]; S.regc = { id: d.id, bk: d.bk, i: d.i, until: (S.playT || 0) + CFG.regMood.stay };
  fx({ type: 'regular', ph: 'arrive', id: d.id, n: d.n, f: d.f, bk: d.bk, i: d.i, dest: BASES[d.bk].routes[d.i], lvl: 1 });
}
// accueillir la cliente présente (toucher son personnage dans le décor) ; renvoie {ok, mood, moodN, gain} ou false
function regAct(S, id) {
  S = S || curS; const c = S.regc; if (!c || (id && id !== c.id)) return false; const d = REG_BY[c.id], r = S.reg[c.id]; if (!d || !r) return false;
  let dm = CFG.regMood.serve; const b = S.bases[c.bk]; if (rareFor(S, c.bk, c.i) || (S.names && S.names['b' + c.bk + 'r' + c.i])) dm += CFG.regMood.rare; if (S.deco && S.deco[c.bk] && S.deco[c.bk].length >= 3) dm += CFG.regMood.deco;
  r.v++; S.regc = null; S.regT = rnd(CFG.regMood.gapMin, CFG.regMood.gapMax); addXp(S, 15); const g = b ? addCash(S, b, fin(refIncome(S, b) * 20)) : 0;
  fx({ type: 'regular', ph: 'serve', id: c.id, n: d.n, f: d.f, bk: c.bk, i: c.i, served: true, g, lvl: 1 }); regMood(S, c.id, dm);
  return { ok: true, mood: r.m, moodN: moodN(r.m, d.f), gain: g };
}
function regCur(S) { S = S || curS; const c = S && S.regc; if (!c) return null; const d = REG_BY[c.id]; return { id: c.id, n: d.n, f: d.f, bk: c.bk, i: c.i, dest: BASES[c.bk].routes[c.i], left: Math.max(0, c.until - (S.playT || 0)), mood: S.reg[c.id] ? S.reg[c.id].m : 0 }; }
function regState(S) {
  S = S || curS; return CFG.regs.map(d => { const r = S.reg[d.id]; return { id: d.id, n: d.n, f: d.f, bk: d.bk, base: BASES[d.bk].n, i: d.i, dest: BASES[d.bk].routes[d.i], bio: d.bio, have: !!r, d: d.d, visits: r ? r.v : 0, mood: r ? Math.round(r.m) : 0, moodN: moodN(r ? r.m : 0, d.f), revs: r ? d.rev.slice(0, r.g) : [], gifts: r ? r.g : 0, gift: r && r.g >= 3 ? d.gift : '', here: !!(S.regc && S.regc.id === d.id), next: r && r.g < 3 ? CFG.regMood.steps[r.g] : null }; });
}
function regForce(S, id) { const d = REG_BY[id] || CFG.regs[0]; if (!S.reg[d.id]) S.reg[d.id] = { v: 0, m: 0, g: 0 }; S.cur = S.bases[d.bk].open ? d.bk : S.cur; S.regc = { id: d.id, bk: d.bk, i: d.i, until: (S.playT || 0) + CFG.regMood.stay }; fx({ type: 'regular', ph: 'arrive', id: d.id, n: d.n, f: d.f, bk: d.bk, i: d.i, dest: BASES[d.bk].routes[d.i], lvl: 1 }); return regCur(S); }

// =====================================================================================================
// J. CARNET DE VOL
// =====================================================================================================
function logAdd(S, k, txt, bk) { if (!S || !S.logb || !Array.isArray(S.logb.m)) return; S.logb.m.push({ t: Date.now(), k, txt: String(txt), bk: bk === undefined ? -1 : bk, d: jalonDay(S) }); if (S.logb.m.length > 200) S.logb.m.splice(0, S.logb.m.length - 200); }
function logTick(S, now) { const k = dayStr(); if (S.logb.lastDay !== k) { S.logb.lastDay = k; S.logb.days++; if (!S.logb.first) S.logb.first = now; } }
// {on, hours (heures de vol), hoursTxt, flights, days, since, moments:[{t, k, txt, bk, d}] (récents d'abord), pages:[{mois, moments}], records, stats:{…}}
function logState(S) {
  S = S || curS; const m = S.logb.m.slice().reverse(), pages = []; const MO = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  for (const x of m) { const d = new Date(x.t), key = MO[d.getMonth()] + ' ' + d.getFullYear(); let p = pages[pages.length - 1]; if (!p || p.mois !== key) pages.push(p = { mois: key, moments: [] }); p.moments.push(x); }
  const h = S.fhTot || 0;
  return { on: v7On(S, 'carnet'), hours: h, hoursTxt: fmt(Math.floor(h)) + ' h', flights: (S.cnt && S.cnt.trip) || 0, days: S.logb.days || 0, since: S.logb.first || S.t0 || 0, moments: m, pages, records: recordsList(S),
    stats: { sar: (S.sar && S.sar.n) || 0, ev: (S.cnt && S.cnt.evOk) || 0, vip: S.gold || 0, pres: (S.cnt && S.cnt.pres) || 0, conc: S.concN || 0, rares: Object.keys(S.rare || {}).length, cards: Object.keys(S.post || {}).length, quests: Object.keys((S.quest && S.quest.done) || {}).length, pets: (S.cat && S.cat.n) || 0, cafes: (S.cafe && S.cafe.n) || 0, crew: Object.keys(S.crew || {}).length } };
}

// =====================================================================================================
// K. ATELIER DE LIVRÉE ET NOMS D'APPAREILS
// =====================================================================================================
function myLivClean(l) {
  if (!isObj(l)) return null; const col = v => { v = String(v || '').toLowerCase(); if (PAL_BY[v]) return PAL_BY[v].c; return PAL_HEX[v] ? v : null; };
  const a = col(l.a || (l.pal && l.pal.a)), b = col(l.b || (l.pal && l.pal.b)), c = col(l.c || (l.pal && l.pal.c)); if (!a || !b || !c) return null;
  const pat = PAT_OK[l.pat] ? l.pat : 'solid', n = nickClean(l.n) || 'Ma livrée'; const id = /^my[1-6]$/.test(l.id) ? l.id : 'my1';
  return { id, set: 'perso', n, pat, pal: { a, b, c }, src: 'Atelier de livrée' };
}
const myLivSlotsN = S => CFG.myLivSlots.filter(s => !s.d || v7Day(S) >= s.d).length;
// enregistre la livrée de l'emplacement slot (1..6) : spec = {n, a, b, c (id ou #hex de la palette), pat} ; renvoie {ok, err ('slot'|'couleur'), liv}
function myLivSave(S, slot, spec) {
  S = S || curS; slot = Math.floor(+slot); if (!(slot >= 1 && slot <= myLivSlotsN(S)) || !v7On(S, 'atelier')) return { ok: false, err: 'slot' };
  const l = myLivClean(Object.assign({}, spec || {}, { id: 'my' + slot })); if (!l) return { ok: false, err: 'couleur' };
  S.myLiv = (S.myLiv || []).filter(x => x.id !== l.id); S.myLiv.push(l); S.myLiv.sort((x, y) => x.id < y.id ? -1 : 1); S.liv.own[l.id] = 1; S.liv.seen[l.id] = 1; livV++;
  fx({ type: 'myLiv', id: l.id, n: l.n, lvl: 1 }); return { ok: true, liv: l };
}
function myLivList(S) { S = S || curS; const n = myLivSlotsN(S); return CFG.myLivSlots.map((s, k) => { const id = 'my' + (k + 1), l = (S.myLiv || []).find(x => x.id === id) || null; return { slot: k + 1, id, open: k < n && v7On(S, 'atelier'), why: s.why, liv: l }; }); }
function myLivGet(id) { const S = curS; return S && Array.isArray(S.myLiv) ? S.myLiv.find(x => x.id === id) || null : null; }
// immatriculation fictive : « F-H » + 3 lettres (normalisée : « fhabc », « F HABC » → « F-HABC »)
function regCheck(reg) { let s = String(reg || '').toUpperCase().replace(/[^A-Z]/g, ''); if (!s) return { ok: false, reg: '', err: 'vide' }; if (s.indexOf('FH') === 0 && s.length === 5) s = s.slice(2); if (!/^[A-Z]{3}$/.test(s)) return { ok: false, reg: '', err: 'format' }; return { ok: true, reg: 'F-H' + s, err: '' }; }
const nickClean = s => String(s || '').replace(/[\u0000-\u001f<>{}\[\]\\`"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
const nameKeyOk = key => /^b[0-5]r[0-9]$/.test(key) || (/^x:/.test(key) && !!RARE_BY[key.slice(2)]);
// nomme un appareil : key = 'b'+bk+'r'+i (hélico d'une ligne) ou 'x:'+id (appareil d'exception) ; {ok, err ('cle'|'format'|'prise'), reg, nick}
function nameSet(S, key, reg, nick) {
  S = S || curS; if (!nameKeyOk(key)) return { ok: false, err: 'cle' }; const r = reg ? regCheck(reg) : { ok: true, reg: '' }; if (!r.ok) return { ok: false, err: 'format' };
  if (r.reg) for (const k in S.names) if (k !== key && S.names[k].reg === r.reg) return { ok: false, err: 'prise' };
  const n = nickClean(nick); if (!r.reg && !n) { delete S.names[key]; return { ok: true, reg: '', nick: '' }; }
  S.names[key] = { reg: r.reg, nick: n }; fx({ type: 'name', key, reg: r.reg, nick: n, lvl: 0 }); return { ok: true, reg: r.reg, nick: n };
}
const nameGet = (S, key) => { S = S || curS; return (S && S.names && S.names[key]) || null; };
const regFor = (S, bk, i) => { const n = nameGet(S, 'b' + bk + 'r' + i); return n && n.reg ? n.reg : null; };
const nickFor = (S, bk, i) => { const n = nameGet(S, 'b' + bk + 'r' + i); return n && n.nick ? n.nick : null; };
// immatriculation suggérée (libre et lisible)
function regSuggest(S, seed) { S = S || curS; const used = {}; for (const k in (S.names || {})) used[S.names[k].reg] = 1; for (let n = 0; n < 50; n++) { const h = hash01('reg' + (seed || '') + n + (S.t0 || 0)); let s = ''; for (let k = 0; k < 3; k++) s += String.fromCharCode(65 + Math.floor(hash01(h + ':' + k) * 26)); if (!used['F-H' + s]) return 'F-H' + s; } return 'F-HAAA'; }

// =====================================================================================================
// L. CADEAU DE RETOUR (jamais punitif)
// =====================================================================================================
function retMake(S, sec) {
  const C = CFG.ret; if (!(sec >= C.min)) return null; const h = Math.min(C.capH, sec / 3600);
  const ing = Math.min(C.ingCap, Math.floor(C.ingBase + C.ingPerH * h)), x2 = Math.min(C.x2Cap, Math.round(C.x2Base + C.x2PerH * h)), items = [];
  if (h >= 8 && v7On(S, 'cartes')) { const pc = CFG.post.find(p => !p.sp && !S.post[p.id] && S.bases[p.bk] && S.bases[p.bk].rl[p.i]); if (pc) items.push({ k: 'post', id: pc.id, n: pc.n }); }
  if (h >= 24 && !S.mus.cafetiere) items.push({ k: 'mus', id: 'cafetiere', n: MUS_BY.cafetiere.n });
  if (h >= 4) items.push({ k: 'xp', n: Math.round(40 + 10 * h) });
  const txt = CFG.retLines[Math.floor(hash01('ret' + (S.retN || 0)) * CFG.retLines.length)];
  return { sec: Math.round(sec), h: Math.round(h * 10) / 10, ing, x2, items, txt, big: h >= 24 };
}
function retClaim(S, now) {
  S = S || curS; const r = S.ret; if (!r) return null; S.ret = null; S.retN = (S.retN || 0) + 1; now = now || Date.now();
  const ing = award(S, r.ing, 'retour'); if (r.x2) grantX2(S, r.x2, 'retour', now);
  for (const it of r.items || []) { if (it.k === 'post') postGive(S, it.id, true); if (it.k === 'mus') musGive(S, it.id, true); if (it.k === 'xp') addXp(S, it.n); }
  fx({ type: 'retour', sec: r.sec, h: r.h, ing, x2: r.x2, items: r.items, txt: r.txt, lvl: r.big ? 3 : 2 }); return Object.assign({}, r, { ing });
}
const retState = S => { S = S || curS; return S && S.ret ? Object.assign({}, S.ret) : null; };
function retForce(S, sec) { S.ret = retMake(S, Math.max(CFG.ret.min, +sec || 7200)); return retState(S); }

// =====================================================================================================
// M. CARTES POSTALES
// =====================================================================================================
function postGive(S, id, quiet) { const p = POST_BY[id]; if (!p || !S || (S.post && S.post[id])) return false; if (!isObj(S.post)) S.post = {}; S.post[id] = Date.now(); const k = Object.keys(S.post).length; if (!quiet) fx({ type: 'post', id, n: p.n, txt: p.txt, bk: p.bk, i: p.i, sp: p.sp, k, lvl: 1 }); if (k % 10 === 0) award(S, 5, 'post'); return true; }
function postTick(S, now) {
  if (!v7On(S, 'cartes')) return; let pack = 0, last = null;
  for (const p of CFG.post) if (!p.sp && !S.post[p.id] && S.album && (S.album[p.bk * 10 + p.i] || 0) >= 25) { if (postGive(S, p.id, true)) { pack++; last = p; } if (pack >= 12) break; }
  if (pack === 1) fx({ type: 'post', id: last.id, n: last.n, txt: last.txt, bk: last.bk, i: last.i, sp: 0, k: Object.keys(S.post).length, lvl: 1 });
  else if (pack > 1) fx({ type: 'postPack', n: pack, k: Object.keys(S.post).length, lvl: 2 });
}
const postList = S => { S = S || curS; return CFG.post.map(p => Object.assign({}, p, { base: p.bk >= 0 ? BASES[p.bk].n : '', have: !!(S && S.post && S.post[p.id]), t: (S && S.post && S.post[p.id]) || 0 })); };
const postN = S => Object.keys((S && S.post) || {}).length;

// =====================================================================================================
// N. LE CHAT DE LA BASE, LE CAFÉ DU MATIN
// =====================================================================================================
// {on, n, bk, spot, act, x (0..1 sur son trajet), canPet, n (caresses), until (bonus actif jusqu'à, ms), bonus}
function catState(S, now) {
  S = S || curS; now = now || Date.now(); const on = v7On(S, 'chat'), C = CFG.cat, per = Math.floor(now / 45000), sp = C.spots[Math.floor(hash01('cat' + per) * C.spots.length)], act = C.acts[Math.floor(hash01('cata' + per) * C.acts.length)];
  const nxt = C.spots[Math.floor(hash01('cat' + (per + 1)) * C.spots.length)];
  return { on, name: C.n, d: C.d, bk: S ? S.cur : 0, spot: sp, next: nxt, act, x: (now % 45000) / 45000, canPet: on && S.cat.day !== dayStr(), pets: S.cat.n || 0, until: S.cat.until || 0, bonus: (S.cat.until || 0) > now ? C.mul : 1, line: CFG.catLines[Math.floor(hash01('catl' + per) * CFG.catLines.length)] };
}
// caresser : une fois par jour = +1 lingot et base ×1,05 pendant 15 min ; sinon ronronnement (FX lvl 0)
function catPet(S, now) {
  S = S || curS; now = now || Date.now(); if (!v7On(S, 'chat')) return false; const C = CFG.cat, st = catState(S, now);
  if (!st.canPet) { fx({ type: 'cat', ph: 'purr', txt: st.line, lvl: 0 }); return { ok: true, bonus: false, txt: st.line }; }
  S.cat.day = dayStr(); S.cat.n = (S.cat.n || 0) + 1; S.cat.until = now + C.sec * 1000; const ing = award(S, C.ing, 'cat'); bxV++;
  fx({ type: 'cat', ph: 'pet', txt: st.line, ing, mul: C.mul, sec: C.sec, n: S.cat.n, lvl: 1 });
  for (const bd of C.bonds) if (S.cat.n === bd.n) { let liv = '', mus = '', g = 0; if (bd.mus && musGive(S, bd.mus, true)) mus = bd.mus; if (bd.liv && livAdd(S, bd.liv, 'chat', true)) liv = bd.liv; if (bd.ing) g = award(S, bd.ing, 'cat'); fx({ type: 'cat', ph: 'bond', n: S.cat.n, mus, liv, ing: g, lvl: 2 }); logAdd(S, 'cat', 'Biscotte : ' + bd.n + ' caresses', -1); }
  return { ok: true, bonus: true, ing, txt: st.line };
}
function catApply(S, b, x, now) { if (S.cat && S.cat.until > now) x.all *= CFG.cat.mul; }
function cafeState(S, now) {
  S = S || curS; now = now || Date.now(); const on = v7On(S, 'cafe'), dk = dayStr(), h = localHour(0, now), seed = dk;
  const have = Object.keys(S.crew || {}).filter(id => CREW_BY[id]); const pool = have.length >= 3 ? have : ['camille', 'lea', 'ines'].concat(have);
  const pick = []; for (let k = 0; pick.length < 3 && k < 30; k++) { const id = pool[Math.floor(hash01(seed + 'c' + k) * pool.length)]; if (pick.indexOf(id) < 0) pick.push(id); }
  const ln = CFG.cafeLines[Math.floor(hash01(seed + 'l') * CFG.cafeLines.length)].replace('{a}', crewName(pick[0])).replace('{b}', crewName(pick[1] || pick[0])).replace('{c}', crewName(pick[2] || pick[0]));
  return { on, ready: on && S.cafe.day !== dk, title: h < 12 ? 'Café du matin' : h < 18 ? 'Pause café' : 'Tisane du soir', who: pick, whoN: pick.map(crewName), txt: ln, n: S.cafe.n || 0, rw: { xp: CFG.cafe.xp, ing: CFG.cafe.ing, x2: CFG.cafe.x2 } };
}
function cafeTake(S, now) {
  S = S || curS; now = now || Date.now(); const st = cafeState(S, now); if (!st.ready) return false; S.cafe.day = dayStr(); S.cafe.n = (S.cafe.n || 0) + 1;
  for (const id of st.who) if (crewHas(S, id)) crewGainXp(S, id, CFG.cafe.xp); const ing = award(S, CFG.cafe.ing, 'cafe'); grantX2(S, CFG.cafe.x2, 'cafe', now);
  fx({ type: 'cafe', who: st.who, whoN: st.whoN, txt: st.txt, title: st.title, ing, x2: CFG.cafe.x2, xp: CFG.cafe.xp, lvl: 2 }); return { ok: true, ing, x2: CFG.cafe.x2, txt: st.txt, who: st.who };
}
function cafeForce(S) { S.cafe.day = ''; return cafeState(S); }
function catForce(S) { S.cat.day = ''; return catState(S); }

// =====================================================================================================
// O. BRANCHEMENTS (tick, bx, FX, rattrapage)
// =====================================================================================================
let v7Acc = 0;
function v7Tick(S, dt, now) {
  v71Tick(S, dt, now);
  if (!S.tuto) v7Fix(S);
  tutoTick(S, now); regTick(S, dt, now);
  v7Acc += dt; if (v7Acc < 1) return; const acc = v7Acc; v7Acc = 0;
  wxRealTick(S, acc, now); logTick(S, now); questTick(S, now); chalTick(S, now); feteTick(S, now); postTick(S, now); storyTick(S, now);
  if (S.ret && (S.playT || 0) - (S.retAt || 0) > 45) retClaim(S, now); // colis oublié : ouvert pour toi
}
function v7Perm(S, b, x) { rareApply(S, b, x); if (S.v71) { crew71Apply(S, b, x); fleetApply(S, b, x); } occApply(S, b, x); }
function v7Temp(S, b, x, now) { wxRealApply(S, b, x, now); feteApply(S, b, x, now); catApply(S, b, x, now); bladeApply(S, b, x, now); }
// FX → carnet de vol et récompenses croisées (appelé par fx)
function v7Fx(e) {
  const S = curS; if (!S || !S.logb) return;
  const t = e.type;
  if (t === 'base' && e.first) logAdd(S, 'base', 'Ouverture de la base ' + e.n, e.bk);
  else if (t === 'concede') { logAdd(S, 'conc', 'Concession n° ' + (S.concN || 0) + ' signée', -1); if ((S.concN || 0) >= 10) rareGive(S, 'tandem', 'conc:10'); }
  else if (t === 'pres' && e.pres % 10 === 0) logAdd(S, 'pres', BASES[e.bk].n + ' : ' + e.pres + 'e agrandissement', e.bk);
  else if (t === 'everest') { logAdd(S, 'everest', 'Posé au sommet de l\'Everest', 5); rareGive(S, 'coax', 'everest'); }
  else if (t === 'liv' && e.id === 'col') rareGive(S, 'piston', 'ev:collec');
  else if (t === 'jalon') { logAdd(S, 'jalon', e.n, -1); if (e.d === 60) rareGive(S, 'gyro', 'jalon:60'); if (e.d === 120) rareGive(S, 'proto', 'jalon:120'); }
  else if (t === 'crew') logAdd(S, 'crew', e.n + ' rejoint l\'équipage', -1);
  else if (t === 'record' && e.kind === 'conc') logAdd(S, 'record', 'Record : Concession la plus rentable', -1);
  else if (t === 'sarPay' && S.sar && (S.sar.n === 1 || S.sar.n % 25 === 0)) logAdd(S, 'sar', 'Sauvetage n° ' + S.sar.n + ' : ' + (e.kind || ''), e.bk);
}
// rattrapage silencieux (saves anciennes) : récompenses déjà méritées
function v7CatchUp(S) {
  if (S.everest) rareGive(S, 'coax', 'everest', true); if (livOwn(S, 'col')) rareGive(S, 'piston', 'ev:collec', true);
  if (S.jal && S.jal[60]) rareGive(S, 'gyro', 'jalon:60', true); if (S.jal && S.jal[120]) rareGive(S, 'proto', 'jalon:120', true); if ((S.concN || 0) >= 10) rareGive(S, 'tandem', 'conc:10', true);
  for (const id in S.rare) { const r = RARE_BY[id]; if (r && r.liv) livAdd(S, r.liv, 'rare', true); }
  if (S.liv && S.liv.own) for (const l of S.myLiv || []) S.liv.own[l.id] = 1;
}

// =====================================================================================================
// P. ÉTAT GÉNÉRAL v7 + OUTILS DE TEST
// =====================================================================================================
// {day, items:[{id, n, d, on, txt}], next:{id, n, inDays}} : calendrier des nouveautés v7
function v7State(S) { S = S || curS; const d = v7Day(S); const items = CFG.v7.items.map(x => ({ id: x.id, n: x.n, d: x.d, txt: x.txt, on: v7On(S, x.id) })); const nx = items.find(x => !x.on); return { day: d, items, next: nx ? { id: nx.id, n: nx.n, inDays: Math.max(0, nx.d - d) } : null }; }
// débloque une (ou toutes) les nouveautés v7 (tests)
function v7Unlock(S, id) { S = S || curS; if (!S.prog) S.prog = newProg(); const list = id ? [id] : CFG.v7.items.map(x => x.id); for (const k of list) if (CFG.v7.by[k] && !S.prog.got['v7:' + k]) { S.prog.got['v7:' + k] = jalonDay(S) + 1; S.prog.n++; } bxV++; return v7State(S); }
// force une nouveauté pour la QA : what ∈ tuto|rare|mus|quest|story|regular|cat|cafe|retour|fete|chal|post|wx
function v7Force(S, what, id, opt) {
  S = S || curS; const now = Date.now();
  switch (what) {
    case 'tuto': return tutoForce(S, id || 0);
    case 'rare': return rareGive(S, id || CFG.rare[0].id, 'test');
    case 'mus': return musGive(S, id || CFG.mus[0].id);
    case 'quest': v7Unlock(S, 'missions'); return questForce(S, id || CFG.quests[0].id) && questState(S);
    case 'story': v7Unlock(S, 'histoire'); return storyTick(S, now, id || CFG.story[0].id);
    case 'regular': v7Unlock(S, 'fideles'); return regForce(S, id);
    case 'cat': v7Unlock(S, 'chat'); return catForce(S);
    case 'cafe': v7Unlock(S, 'cafe'); return cafeForce(S);
    case 'retour': return retForce(S, id || 7200);
    case 'fete': { v7Unlock(S, 'saisons'); const f = CFG.fetes.find(x => x.id === id) || CFG.fetes[0]; const bk = f.bases ? f.bases[0] : S.cur; for (const k in S.fete) if (k.indexOf(f.id + '-') === 0) delete S.fete[k]; const y = new Date(now).getFullYear(); let m = f.m, d = f.d; if (f.easter) { const e = easter(y); m = e[0]; d = e[1] - 2; } const t = Date.UTC(y, m - 1, d, 12); const k0 = S.cur; if (S.bases[bk].open) S.cur = bk; feteTick(S, t); S.cur = k0; return season(S, bk, t); }
    case 'chal': { v7Unlock(S, 'defi'); chalTick(S, now); if (opt && opt.score) S.chal.b0[S.chal.id] = (chalVals(S)[S.chal.id] || 0) - opt.score; chalTick(S, now); return challengeState(S, now); }
    case 'post': v7Unlock(S, 'cartes'); return postGive(S, id || 'p00');
    case 'wx': v7Unlock(S, 'meteo'); return wxReal(S, id === undefined ? S.cur : id, now);
  }
  return null;
}

// =====================================================================================================
// v7.1 — retours de test (A3…A10) et ajouts (B11…B14)
// =====================================================================================================
// ---------- A10 : lingots ÷3, prix revus ----------
function ingQ(n) { n = +n || 0; const K = CFG.ingK > 0 && CFG.ingK < 1 ? CFG.ingK : 1; return n > 0 ? Math.max(1, Math.round(n * K)) : 0; }
// sources dont le montant est annoncé avant (données rééchelonnées ci-dessous, ou textes d'événements) : versées telles quelles
const ING_PRE = { ct: 1, pres: 1, week: 1, ev: 1, camp: 1, tuto: 1, quest: 1, story: 1, jalon: 1, defi: 1, cafe: 1, cat: 1, fete: 1, retour: 1, fer: 1, mx: 1, qual: 1, v71: 1, away: 1, v75: 1, mg: 1, duel: 1 };
(function ingRescale() {
  const q = (o, k) => { if (o && o[k] > 0) o[k] = ingQ(o[k]); };
  for (const t of CFG.tuto) q(t.rw, 'ing');
  for (const c of CFG.story) q(c.rw, 'ing');
  for (const x of CFG.quests) { q(x.rw, 'ing'); if (Array.isArray(x.steps)) for (const st of x.steps) q(st.rw, 'ing'); }
  for (const j of CFG.jalons) q(j, 'ing');
  for (const r of CFG.chalRw) q(r, 'ing');
  for (const f of CFG.fetes) q(f, 'ing');
  q(CFG.cafe, 'ing'); q(CFG.cat, 'ing'); for (const bd of CFG.cat.bonds) q(bd, 'ing');
  CFG.ret.ingBase = 1; CFG.ret.ingPerH = 0.12; CFG.ret.ingCap = 7;
  CFG.fer.ing = CFG.fer.ing.map(ingQ); q(CFG.fer.trial, 'ing');
  for (const k of CFG.mx.kinds) q(k, 'ing');
  // prix revus (rien n'est retiré aux sauvegardes : seuls les prix futurs changent)
  for (const d of CFG.deco) d.c = Math.max(4, Math.round(d.c * 0.6));
  for (const l of CFG.liv) if (l.p) { l.p = l.p >= 400 ? 250 : l.p >= 40 ? 25 : l.p; l.src = l.src.replace(/· \d+ lingots/, '· ' + l.p + ' lingots'); }
  CFG.alt.cost = [12, 27, 54]; CFG.night.ing = 20;
})();
let v71Trip = () => {};
// ---------- outils v7.1 ----------
const durTxt = s => { s = Math.max(0, +s || 0); if (s < 60) return Math.max(1, Math.round(s)) + ' s'; if (s < 3600) return Math.round(s / 60) + ' min'; if (s < 86400) { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : ''); } const d = Math.round(s / 86400); return d + (d > 1 ? ' jours' : ' jour'); };
const bkOf = (S, bk) => { if (bk && typeof bk === 'object') bk = bk.k; bk = bk === undefined || bk === null ? S.cur : Math.floor(+bk); return bk >= 0 && bk < BASES.length && S.bases[bk] ? bk : S.cur; };
const lineN = (bk, i) => (BASES[bk] && BASES[bk].routes[i]) || '';

// ---------- A5 : Agrandir expliqué par le jeu ----------
// textes prêts : ce qu'on gagne, ce qui repart à zéro, ce qu'on garde, est-ce le bon moment ; plus la base qui grandit (stade actuel → prochain)
function presExplain(S, bk) {
  S = S || curS; bk = bkOf(S, bk); const b = S.bases[bk]; if (!b) return null; const now = Date.now();
  const P = presPreview(S, bk), inc = Math.max(1e-9, rates(S, b, now).income), cost = P.cost, have = Math.max(0, b.cash || 0), can = have >= cost;
  const eta = can ? 0 : (cost - have) / inc, f = Math.min(1, have / Math.max(1e-300, cost)), mulTot = presMulNext(b), p = P.p;
  const st0 = stageInfo(b), stNext = CFG.stages.find(x => x.at > (b.pres || 0)) || null, keepN = P.start;
  const gain = ['Tout ce que la base produit rapporte ' + P.mulTxt + ' (multiplicateur total ' + fmtX(mulTot) + ')'];
  if (P.newLine) gain.push('Une ligne de plus à ouvrir : ' + maxRoutes({ pres: p }) + ' au total');
  if (P.stage) gain.push('La base s\'agrandit à l\'écran : ' + P.stage.n.toLowerCase());
  else if (stNext) gain.push('Prochain chantier visible : ' + stNext.n.toLowerCase() + ' (agrandissement ' + stNext.at + ')');
  if (P.prime > 0) gain.push('Prime de relance : +' + eur(P.prime) + ' tout de suite');
  if (P.card) gain.push('Un plan d\'extension à choisir');
  if (P.bonus) gain.push('Palier de base : +' + P.bonusIng + ' lingots');
  const reset = ['L\'argent de la base (' + eur(have) + ') est réinvesti dans les travaux',
    keepN > 1 ? 'Les niveaux des lignes repartent à 1 ; ' + keepN + ' lignes rouvrent d\'office' : 'Les lignes repartent au niveau 1, sauf la première qui reste ouverte',
    'Les chefs de ligne rentrent (sauf ligne 1)'];
  const keep = ['Cheffe de la ligne 1', 'Équipage, décoration, carnet d\'entretien, flotte choisie', 'Lingots, rang, livrées, collections et les autres bases'];
  // bon moment ? dès qu'on peut payer, on y gagne toujours ; on prévient seulement si une étape très proche (palier ×2, nouvelle ligne) vaut d'attendre quelques secondes
  let k = 'wait', txt;
  if (!can) { k = eta < 120 ? 'soon' : 'wait'; txt = eta < 120 ? 'Presque : encore ' + durTxt(eta) + ' de recettes' : eta < 3 * 86400 ? 'Pas encore : environ ' + durTxt(eta) + ' de recettes (' + Math.floor(f * 100) + ' %)' : 'Pas encore : fais d\'abord grandir tes lignes (' + Math.floor(f * 100) + ' %)'; }
  else { k = 'now'; txt = 'C\'est le bon moment : tu repars ' + P.mulTxt + ' plus fort et tu retrouves ton revenu actuel en quelques minutes'; }
  const short = can ? 'Agrandir : ' + P.mulTxt + ' sur tout' : 'Agrandir ' + Math.floor(f * 100) + ' %';
  return { bk, p, can, cost, have, f, eta: eta < 1e12 ? eta : -1, mul: P.mul, mulTxt: P.mulTxt, mulTot, title: 'Agrandir ' + BASES[bk].n + ' (n° ' + p + ')',
    gain, reset, keep, when: { k, ok: can, txt }, short, stage: { now: st0.stage, label: st0.label, items: st0.items, next: P.stage ? P.stage.id : stNext ? stNext.id : '', nextN: P.stage ? P.stage.n : stNext ? stNext.n : '', nextAt: P.stage ? p : stNext ? stNext.at : 0 },
    sections: [{ h: 'Ce que tu gagnes', l: gain }, { h: 'Ce qui repart à zéro', l: reset }, { h: 'Ce que tu gardes', l: keep }, { h: 'Bon moment ?', l: [txt] }] };
}

// ---------- A7 : vol de nuit fondu dans le jeu ----------
// de nuit, toutes les lignes volent éclairées et touchent une prime de nuit (+nightBase), plus forte avec un·e pilote qualifié·e « vol de nuit »
// à la base (ou l'ancienne qualification de base achetée, conservée), la licence et le plan d'extension Nuit
CFG.nightBase = 0.1; CFG.nightQual = 0.2;
function nightQualOk(S, b) { if (!b) return false; if (b.nvg) return true; if (S && S.crew) for (const id in S.crew) { const m = S.crew[id]; if (m && m.bk === b.k && crewQ(S, id, 'nuit')) return true; } return false; }
function nightState(S, bk, now) {
  S = S || curS; now = now || Date.now(); bk = bkOf(S, bk); const b = S.bases[bk], k = nightK(S, bk, now), night = k > 0.5, I = nightInfo(S, bk, now);
  const mul = night ? nightMul(S, b, now) : 1, q = nightQualOk(S, b), pct = Math.round((mul - 1) * 100);
  const nextQ = q ? '' : 'Qualifie un·e pilote « Vol de nuit » ici : prime portée à +' + Math.round((CFG.nightBase + CFG.nightQual + 0.15 * licL(S, 'nuit')) * 100 * (1 + 0.2 * extLv(b, 'nui'))) + ' %';
  return { bk, k, night, dusk: k > 0 && k < 1, hhmm: I.hhmm, hour: I.hour, lit: k > 0.15, prime: mul, primePct: pct, primeTxt: night ? 'Prime de nuit +' + pct + ' %' : '', qual: q, hint: night ? nextQ : '', tz: I.tz };
}

// ---------- A4 : fil conducteur (un seul objectif courant) ----------
// {id, src: 'tuto'|'mx'|'pres'|'base'|'goal'|'conc'|'quest', txt, tgt, f (0..1), cur, goal, who, eta (s, -1 inconnu), lvl, n (étape), tot}
// cibles : 'heli:i' 'line:i' 'chef:i' 'bus' 'terminal' 'pres' 'base:k' 'mx:i' (i = 10 : minibus) 'hangar' 'crew:id' 'conc' 'map' 'brief' 'open:i'
function guide(S) {
  S = S || curS; if (!S || !S.bases) return null; const b = S.bases[S.cur]; if (!b) return null;
  const T = tutoState(S);
  if (T) return { id: 'tuto:' + T.id, src: 'tuto', txt: T.txt, tgt: T.tgt || '', f: T.f, cur: T.cur, goal: T.goal, who: T.who, whoN: T.whoN, eta: -1, lvl: 1, n: T.n, tot: T.tot, ack: T.ack };
  if (CFG.noBus) return null; // v7.2 : après le tutoriel (fini ou passé), plus aucune aide permanente
  return guide71(S, b);
}
function guide71(S, b) { // ancien fil conducteur v7.1 (conservé, plus appelé)
  const mk = (id, src, txt, tgt, f, o) => Object.assign({ id, src, txt, tgt, f: Math.max(0, Math.min(1, +f || 0)), cur: 0, goal: 1, who: '', whoN: '', eta: -1, lvl: 1, n: 0, tot: 0, ack: false }, o || {});
  const q = S.quest && S.quest.cur && QUEST_BY[S.quest.cur.id]; if (q) { const s = q.steps[S.quest.cur.st], F = questStepF(S); if (s && s.t === 'tap') return mk('quest:' + q.id, 'quest', q.n + ' : ' + s.txt, questTgt(s) || 'map', F.f, { cur: F.cur, goal: F.goal, lvl: 2 }); }
  const due = mxDueList(S, b); if (due.length && mxBays(b) < CFG.mx.bays && !b.mech) { const d = due[0]; return mk('mx:' + d.k, 'mx', (d.k === 10 ? 'Le minibus' : 'L\'appareil de ' + d.name) + ' a ses heures : touche-le pour l\'envoyer au hangar (' + mxKind(b.mxN[d.k] + 1).n + ')', 'mx:' + d.k, 1, { lvl: 2 }); }
  if (canConcede(S) && concedeMul(S) >= 2) return mk('conc', 'conc', 'Concession possible : revenus ×' + fmt(concedeMul(S)) + ' pour toute la compagnie', 'conc', 1, { lvl: 4 });
  if (S.boss && !S.boss.set && S.v71o) { if (!(S.v71o.bt > 0)) S.v71o.bt = Math.max(1, S.playT || 1); if ((S.playT || 0) - S.v71o.bt < 300) return mk('boss', 'boss', 'Présente-toi à l\'équipe : crée ta patronne ou ton patron (apparence, prénom, titre)', 'boss', 0, { who: 'camille', whoN: crewNm(S, 'camille'), lvl: 2 }); }
  const nb = nextBaseInfo(S); if (nb && canOpenBase(S, nb.k)) return mk('base:' + nb.k, 'base', 'Nouvelle base prête : ouvre ' + nb.n + ' !', 'base:' + nb.k, 1, { lvl: 4 });
  const E = presExplain(S, S.cur); if (E && E.can) return mk('pres:' + E.p, 'pres', 'Agrandis ' + BASES[b.k].n + ' : ' + E.mulTxt + ' sur tout ce que la base produit', 'pres', 1, { lvl: 3 });
  const g = nextGoals(S, 1)[0]; if (!g) return E ? mk('pres:' + E.p, 'pres', 'Prochain agrandissement : ' + E.when.txt.toLowerCase(), 'pres', E.f, { eta: E.eta }) : null;
  const tg = { mile: 'line:' + g.i, big: 'line:' + g.i, heli: 'line:' + g.i, star: 'line:' + g.i, chef: 'chef:' + g.i, depot: 'line:' + g.i, open: 'open:' + g.i, pres: 'pres', base: 'base:' + g.bk, rank: '', conc: 'conc', ext: 'pres', lic: 'map', camp: 'map' }[g.kind];
  const verb = { mile: 'Monte ' + lineN(b.k, g.i) + ' jusqu\'au palier ×2', big: 'Monte ' + lineN(b.k, g.i) + ' jusqu\'au grand palier ×5', heli: 'Un hélico de plus sur ' + lineN(b.k, g.i), star: 'Étoile d\'album : ' + lineN(b.k, g.i), chef: 'Embauche le chef de ' + lineN(b.k, g.i) + ' : la ligne volera seule', depot: 'Dépôt de carburant à ' + lineN(b.k, g.i), open: 'Ouvre la ligne ' + lineN(b.k, g.i), pres: g.label, base: g.label, rank: 'Encore un peu de vols : ' + g.label, conc: g.label, ext: g.label, lic: g.label, camp: g.label }[g.kind] || g.label;
  return mk(g.kind + ':' + g.i + ':' + g.bk, 'goal', verb + (g.eta > 0 && g.eta < 86400 && g.kind !== 'rank' ? ' (≈ ' + durTxt(g.eta) + ')' : ''), tg || '', g.f, { eta: g.eta, lvl: g.lvl, cost: g.cost });
}
function guideTick(S) { if (!S.v71o) return; const g = guide(S), id = g ? g.id.replace(/:\d+$/, '') : ''; if (S.v71o.gd !== id) { const was = S.v71o.gd; S.v71o.gd = id; if (was && g) fx({ type: 'guide', id: g.id, src: g.src, txt: g.txt, tgt: g.tgt, lvl: 0 }); } }

// ---------- A6 : entretien joué dans le décor ----------
// Carnet par appareil du pad (ligne i, 10 = minibus) : compteur d'heures, visite 100 h (tour avion, graissage…), 500 h (endoscopie, vidange BTP…),
// grande visite 3 000 h (dépose rotor, structure…). À échéance : « au hangar » (capots ouverts), la mécanicienne travaille ; toucher = lancer, puis accélérer.
CFG.mx.soon = 0.85; CFG.mx.tapCut = 0.12; CFG.mx.tapMax = 5;
// v7.7 tranche B2 : choix de pièces à la visite et risque de panne si on néglige trop longtemps.
// Pièce standard : gratuite, comme avant. Pièce premium : payée en caisse, visite 30 % plus courte,
// bonus +0,15 de plus et 25 h de plus avant la visite suivante. AOG : seulement en jeu, après de
// longues heures de retard annoncées à l'avance ; jamais pendant l'absence, jamais de perte d'argent.
CFG.mx.parts = { std: { id: 'std', n: 'Pièce standard', durK: 1, bonus: 0, ext: 0, txt: 'Gratuite · bonus normal' },
  prem: { id: 'prem', n: 'Pièce premium', durK: 0.7, bonus: 0.15, ext: 25, costSec: 45, txt: 'Visite 30 % plus courte · bonus +0,15 · 25 h de plus avant la suivante' } };
CFG.mx.aog = { warn: 15, from: 30, dur: 120, rate: 1 / 600, repairSec: 60 }; // warn/from : heures de retard ; dur : panne (s) ; rate : risque par seconde de jeu
CFG.mx.why = { v100: 'Visite légère : tour avion, graissage, contrôles des commandes', v500: 'Visite moyenne : endoscopie turbine, vidange de boîte de transmission, équilibrage', gv: 'Grande visite : dépose du rotor, contrôle de structure, révision complète' };
function mxMech(S, bk) { let best = null, lv = -1; if (S && S.crew) for (const id in S.crew) { const m = S.crew[id], d = crewDef(id); if (d && m && m.bk === bk && d.job === 'meca' && (m.lv || 1) > lv) { lv = m.lv || 1; best = id; } } const d = best ? crewDef(best) : null; return { id: best || '', n: d ? d.n : 'la mécanicienne', lv: Math.max(0, lv) }; }
function mxEntry(S, b, k, e, now) {
  const kind = e.kind, intv = CFG.mx.intv + ((b.mxExt && b.mxExt[k]) || 0), nextAt = e.nextAt, toGo = Math.max(0, nextAt - e.fh), pct = Math.min(1, Math.max(0, 1 - toGo / intv));
  const st = e.inProgress ? 'hangar' : e.due ? 'due' : pct >= CFG.mx.soon ? 'soon' : 'ok', name = k === 10 ? 'Minibus' : lineN(b.k, k);
  const mulTxt = fmtX(Math.max(1, kind.mul)), hTxt = (e.fh < 1e6 ? grpInt(Math.floor(e.fh)) : fmt(Math.floor(e.fh))) + ' h';
  e.st = st; e.name = name; e.hTxt = hTxt; e.toGo = toGo; e.pct = pct; e.taps = (b.mxTap && b.mxTap[k]) || 0; e.tapLeft = e.inProgress ? Math.max(0, CFG.mx.tapMax - e.taps) : 0;
  e.act = st === 'due' ? (mxBays(b) < CFG.mx.bays ? 'start' : 'wait') : st === 'hangar' ? (e.tapLeft > 0 ? 'speed' : '') : '';
  e.txt = st === 'hangar' ? kind.n + ' au hangar · encore ' + durTxt(e.left) : st === 'due' ? kind.n + ' due · ' + hTxt : hTxt + ' · ' + kind.n.replace('Visite ', 'visite ') + ' dans ' + fmt(Math.ceil(toGo)) + ' h';
  e.benefit = 'Après la ' + kind.n.toLowerCase() + ' : recettes ' + (k === 10 ? 'du minibus' : 'de la ligne') + ' ' + mulTxt + ' jusqu\'à la visite suivante' + (kind.ing ? ', +' + kind.ing + (kind.ing > 1 ? ' lingots' : ' lingot') : '') + (kind.liv ? ', livrée d\'atelier' : '');
  e.why = CFG.mx.why[kind.id] || ''; e.late = st === 'due' ? 'Visite en retard : le bonus est suspendu, l\'appareil vole quand même (jamais de malus)' : '';
  e.bonusTxt = e.bonus > 1 ? 'Révisé : ' + fmtX(e.bonus) : '';
  // v7.7 tranche B2 : usure et état en mots, choix de pièces, panne AOG
  const over = Math.max(0, e.fh - nextAt), aogOn = !!(b.aog && b.aog[k] > now && k < 10);
  e.wear = pct; e.over = Math.floor(over);
  e.etat = aogOn ? 'En panne (AOG)' : e.inProgress ? 'Au hangar' : e.due ? (over >= CFG.mx.aog.warn ? 'Visite due · risque de panne' : 'Visite due') : pct >= CFG.mx.soon ? 'À surveiller' : 'Bon état';
  e.risk = !aogOn && e.due && over >= CFG.mx.aog.warn ? 'Retard de ' + Math.floor(over) + ' h : une panne peut immobiliser la ligne 2 min. Lance la visite pour écarter le risque.' : '';
  e.part = (b.mxPart && b.mxPart[k]) || '';
  const pc = partCost(S, b, k);
  e.parts = [
    { id: 'std', n: CFG.mx.parts.std.n, cost: 0, costTxt: 'Gratuite', can: true, txt: CFG.mx.parts.std.txt + ' · recettes ' + fmtX(Math.max(1, kind.mul)) + ' après' },
    { id: 'prem', n: CFG.mx.parts.prem.n, cost: pc, costTxt: eur(pc), can: b.cash >= pc, txt: CFG.mx.parts.prem.txt + ' · recettes ' + fmtX(Math.max(1, kind.mul) + CFG.mx.parts.prem.bonus) + ' après' }
  ];
  e.aog = aogOn ? { on: true, left: Math.max(0, (b.aog[k] - now) / 1000), cost: aogCost(S, b), costTxt: eur(aogCost(S, b)), can: b.cash >= aogCost(S, b) } : { on: false, left: 0, cost: 0, costTxt: '', can: false };
  if (aogOn) { e.st = 'aog'; e.act = 'info'; e.txt = 'Panne (AOG) : pièce bloquante, ligne au sol encore ' + durTxt(e.aog.left) + ' (ou réparation express)'; }
  if (k === 10) Object.assign(e, { off: true, st: 'ok', act: '', txt: '', benefit: '', why: '', late: '', bonusTxt: '', due: false, inProgress: false, tapLeft: 0 }); // v7.2 : entrée inerte (ancien minibus)
  return e;
}
const mxState0 = mxState;
mxState = function (S, b, now) {
  S = S || curS; now = now || Date.now(); if (b === undefined || b === null) b = S.cur; const B = typeof b === 'number' ? S.bases[bkOf(S, b)] : b; if (!B) return [];
  const out = mxState0(S, B, now); for (let k = 0; k < out.length; k++) mxEntry(S, B, k, out[k], now);
  const M = mxMech(S, B.k); out.mechId = M.id; out.mechN = M.n; out.mechLv = M.lv; out.hangar = out.busy; out.bk = B.k;
  out.soon = out.filter(x => x.open && x.st === 'soon').map(x => x.k);
  return out;
};
// entretien d'un appareil : act 'start' (l'envoyer au hangar), 'speed' (toucher : la mécanicienne accélère, −12 % du temps, 5 fois au plus), 'info'
// renvoie {ok, act, k, st, left, txt} (ok false : rien fait, txt explique pourquoi) ; FX mxTap à chaque accélération
function mxAct(S, bk, i, act, now, part) {
  S = S || curS; now = now || Date.now(); bk = bkOf(S, bk); const b = S.bases[bk]; const k = Math.floor(+i); if (!b || !b.open || !b.mxT || !(k >= 0 && k < MXK)) return { ok: false, act: act || '', k, st: '', left: 0, txt: '' };
  if (k === 10) return { ok: false, act: act || '', k, st: 'ok', left: 0, txt: '' }; // v7.2 : plus de minibus
  const E = mxState(S, bk, now)[k]; act = act || E.act || 'info';
  if (act === 'repair') { const r = aogRepair(S, bk, k, now); return { ok: r.ok, act, k, st: r.ok ? (r.started ? 'hangar' : 'due') : E.st, left: 0, txt: r.txt }; }
  if (act === 'start') { if (!E.due && !(E.aog && E.aog.on)) return { ok: false, act, k, st: E.st, left: 0, txt: E.txt }; if (mxBays(b) >= CFG.mx.bays) return { ok: false, act, k, st: 'wait', left: 0, txt: 'Le hangar est occupé : une visite à la fois' };
    if (part === 'prem') { const c = partCost(S, b, k); if (!(b.cash >= c)) return { ok: false, act, k, st: E.st, left: 0, txt: 'Caisse insuffisante pour la pièce premium : ' + eur(c) }; b.cash = fin(b.cash - c); cnt(S, 'mxPrem', 1); }
    const r = mxStartIn(S, b, k, now, false, part); cnt(S, 'mxMan', 1); if (!b.mxTap) b.mxTap = Array(MXK).fill(0); b.mxTap[k] = 0; return { ok: true, act, k, st: 'hangar', left: r.dur, part: r.part, txt: r.name + (r.part === 'prem' ? ' (pièce premium)' : '') + ' : au hangar, capots ouverts' }; }
  if (act === 'speed') { if (!E.inProgress) return { ok: false, act, k, st: E.st, left: 0, txt: E.txt }; if (!b.mxTap) b.mxTap = Array(MXK).fill(0); if (b.mxTap[k] >= CFG.mx.tapMax) return { ok: false, act, k, st: 'hangar', left: E.left, txt: 'On ne peut pas aller plus vite sans bâcler le travail' };
    b.mxTap[k]++; const cut = E.dur * CFG.mx.tapCut * 1000; b.mxT[k] = Math.max(now + 500, b.mxT[k] - cut); const M = mxMech(S, bk); if (M.id) crewGainXp(S, M.id, 2, true);
    const left = Math.max(0, (b.mxT[k] - now) / 1000); fx({ type: 'mxTap', bk, k, left, n: b.mxTap[k], max: CFG.mx.tapMax, crewId: M.id, lvl: 0 }); if (M.id) fx({ type: 'xp', crewId: M.id, n: 2, bk, i: k, lvl: 0 });
    return { ok: true, act, k, st: 'hangar', left, txt: 'Coup de main : encore ' + durTxt(left) }; }
  return { ok: false, act: 'info', k, st: E.st, left: E.left, txt: E.txt };
}

// =====================================================================================================
// B11 : ÉQUIPAGE INCARNÉ (apparence, patron·ne, recrutement, XP visible, qualifications, carrières, binômes)
// =====================================================================================================
// look = {skin 0-5, hair 0-7, hairColor 0-7, outfit 0-5, acc 0-5} ; S.crewX[id] = {look?, nn? (prénom choisi), q:{qual:1}, gen? (recrue : {n, job, f, bk, bio})}
CFG.lookMax = { skin: 6, hair: 8, hairColor: 8, outfit: 6, acc: 6 };
CFG.lookN = { skin: ['Très claire', 'Claire', 'Mate', 'Olive', 'Brune', 'Foncée'], hair: ['Court', 'Carré', 'Queue de cheval', 'Chignon', 'Tresses', 'Bouclés', 'Rasé', 'Long'],
  hairColor: ['Noir', 'Brun', 'Châtain', 'Roux', 'Blond', 'Gris', 'Blanc', 'Auburn'], outfit: ['Combinaison de vol', 'Polo et pantalon cargo', 'Bleu de travail', 'Veste d\'escale', 'Combinaison orange offshore', 'Tenue d\'hiver'],
  acc: ['Aucun', 'Casque sous le bras', 'Lunettes de soleil', 'Casque antibruit', 'Bonnet', 'Écharpe'] };
CFG.lookJob = { pilote: 0, meca: 2, accueil: 3, chef: 1, treuil: 4, boss: 1 };
CFG.bossTitles = ['Patronne', 'Patron', 'Directrice', 'Directeur', 'Fondatrice', 'Fondateur', 'Cheffe d\'entreprise', 'Chef d\'entreprise'];
CFG.careers = {
  pilote: [[1, 'Pilote stagiaire', 'Pilote stagiaire'], [3, 'Copilote', 'Copilote'], [6, 'Pilote', 'Pilote'], [10, 'Commandante de bord', 'Commandant de bord'], [15, 'Instructrice', 'Instructeur'], [20, 'Cheffe pilote', 'Chef pilote']],
  meca: [[1, 'Apprentie mécanicienne', 'Apprenti mécanicien'], [3, 'Mécanicienne', 'Mécanicien'], [6, 'Mécanicienne licenciée B1', 'Mécanicien licencié B1'], [10, 'Technicienne B1/B2', 'Technicien B1/B2'], [15, 'Cheffe d\'atelier', 'Chef d\'atelier'], [20, 'Responsable navigabilité', 'Responsable navigabilité']],
  accueil: [[1, 'Agente d\'escale stagiaire', 'Agent d\'escale stagiaire'], [4, 'Agente d\'escale', 'Agent d\'escale'], [8, 'Cheffe d\'escale', 'Chef d\'escale'], [15, 'Responsable d\'escale', 'Responsable d\'escale']],
  chef: [[1, 'Adjointe de base', 'Adjoint de base'], [6, 'Cheffe de base', 'Chef de base'], [15, 'Directrice des opérations', 'Directeur des opérations']],
  treuil: [[1, 'Treuilliste stagiaire', 'Treuilliste stagiaire'], [5, 'Treuilliste', 'Treuilliste'], [10, 'Treuilliste-sauveteuse', 'Treuilliste-sauveteur'], [18, 'Cheffe treuilliste', 'Chef treuilliste']]
};
// qualifications (lingots) : jobs concernés, niveau mini, effet chiffré (appliqué quand la personne est affectée à la base)
CFG.quals = [
  { id: 'mont', n: 'Vol en montagne', jobs: ['pilote'], c: 12, lv: 1, eff: 'Lignes de montagne et d\'héliski de sa base +10 %', on: ['mount', 'ski'], mul: 1.1 },
  { id: 'nuit', n: 'Vol de nuit', jobs: ['pilote'], c: 10, lv: 1, eff: 'Prime de nuit de sa base portée à +30 %' },
  { id: 'treuil', n: 'Hélitreuillage', jobs: ['pilote', 'treuil'], c: 15, lv: 3, eff: 'Sauvetages +15 % et lignes de secours +10 %', on: ['sar'], mul: 1.1, sar: 1.15 },
  { id: 'ifr', n: 'Vol aux instruments (IFR)', jobs: ['pilote'], c: 15, lv: 5, eff: 'Fronts météo 30 % plus courts sur sa base', wx: 0.7 },
  { id: 'off', n: 'Offshore (survie en mer)', jobs: ['pilote', 'treuil'], c: 12, lv: 3, eff: 'Lignes offshore et éoliennes de sa base +10 %', on: ['offshore'], mul: 1.1 },
  { id: 'hems', n: 'Secours médical (HEMS)', jobs: ['pilote', 'treuil'], c: 15, lv: 4, eff: 'Lignes sanitaires de sa base +10 %', on: ['med'], mul: 1.1 },
  { id: 'vipq', n: 'Transport d\'affaires', jobs: ['pilote', 'accueil'], c: 10, lv: 2, eff: 'Lignes VIP de sa base +10 %', on: ['vip'], mul: 1.1 },
  { id: 'instr', n: 'Instruction', jobs: ['pilote', 'meca'], c: 20, lv: 10, eff: 'Toute l\'équipe de sa base gagne 25 % d\'expérience en plus', xp: 1.25 },
  { id: 'b1', n: 'Licence B1 (mécanique)', jobs: ['meca'], c: 12, lv: 1, eff: 'Visites d\'entretien 15 % plus courtes', mx: 0.85 },
  { id: 'b2', n: 'Licence B2 (avionique)', jobs: ['meca'], c: 15, lv: 5, eff: 'Bonus après visite +0,1 de plus', mxb: 0.1 },
  { id: 'lang', n: 'Langues étrangères', jobs: ['accueil', 'chef'], c: 8, lv: 1, eff: 'Recettes +3 %', t: 1.03 },
  { id: 'cargo', n: 'Travail sous élingue', jobs: ['pilote'], c: 12, lv: 4, eff: 'Lignes de fret et de chantier +10 %', on: ['cargo', 'sci'], mul: 1.1 }
];
const QUAL_BY = {}; for (const q of CFG.quals) QUAL_BY[q.id] = q;
// binômes (bonus quand les deux sont affecté·es à la même base)
CFG.pairs = [
  { a: 'lea', b: 'ines', n: 'Copines de promo', mul: 1.05 }, { a: 'camille', b: 'sofia', n: 'Le duo de l\'escale', mul: 1.05 }, { a: 'margaux', b: 'aurore', n: 'Les montagnardes', mul: 1.05 },
  { a: 'aicha', b: 'yasmine', n: 'Dunes et cardamome', mul: 1.05 }, { a: 'ingrid', b: 'freya', n: 'Les filles du Nord', mul: 1.05 }, { a: 'valentina', b: 'lucia', n: 'Brousse et échecs', mul: 1.05 },
  { a: 'pema', b: 'dawa', n: 'Enfants de Lukla', mul: 1.05 }, { a: 'rose', b: 'hugo', n: 'Les anciens de la mer', mul: 1.05 }, { a: 'thomas', b: 'nadia', n: 'Grand froid', mul: 1.05 },
  { a: 'karim', b: 'mei', n: 'Planning et calculateurs', mul: 1.05 }, { a: 'erik', b: 'ingrid', n: 'Fil frein et appontages', mul: 1.04 }, { a: 'juliette', b: 'lea', n: 'L\'élève et la prof', mul: 1.05 }
];
// candidatures : prénoms variés (majorité de femmes)
CFG.recruitNames = { f: ['Alice', 'Chloé', 'Nour', 'Maëlle', 'Zoé', 'Clara', 'Lina', 'Sarah', 'Jade', 'Manon', 'Elsa', 'Anaïs', 'Salomé', 'Leïla', 'Agathe', 'Romane', 'Fatou', 'Hana', 'Marta', 'Sienna', 'Ayla', 'Louise', 'Noémie', 'Yuna', 'Ambre', 'Lou', 'Iris', 'Victoire'],
  m: ['Malik', 'Baptiste', 'Noah', 'Sacha', 'Théo', 'Rayan', 'Lucas', 'Elias', 'Jules', 'Nathan', 'Adam', 'Gabriel', 'Tiago', 'Kenzo'] };
CFG.recruitBio = { pilote: ['Sortie d\'école avec mention, rêve de montagne.', 'Ancienne pilote de travail aérien, précise au mètre près.', 'A fait ses heures en Guyane, ne craint ni la pluie ni la chaleur.', 'Passionnée de météo, lit les nuages comme une carte.'],
  meca: ['Formée sur turbines, aime les carnets bien tenus.', 'Ancienne de l\'aviation légère, très minutieuse.', 'Bricole des moteurs depuis ses douze ans.'],
  accueil: ['Sourire désarmant, cinq ans en escale.', 'Gère les retards avec un calme olympien.', 'Connaît chaque recoin de la région.'],
  chef: ['Ancienne régulatrice, le planning dans le sang.'], treuil: ['Ancienne pompière, calme au bout du câble.', 'Nageuse de sauvetage, ne lâche jamais.'] };
CFG.recruit = { n: 3, max: 40, costSec: 90, jobs: ['pilote', 'pilote', 'meca', 'accueil', 'pilote', 'treuil', 'meca', 'chef'] };
const crewDef = id => CREW_BY[id] || null;
const lookOk = l => isObj(l) && ['skin', 'hair', 'hairColor', 'outfit', 'acc'].every(k => Number.isFinite(+l[k]));
const lookClean = l => { const o = {}; for (const k in CFG.lookMax) o[k] = clamp(Math.floor(+(l && l[k]) || 0), 0, CFG.lookMax[k] - 1); return o; };
function lookDefault(id, job, f) { const h = k => Math.floor(hash01('look' + k + id) * 1e6); return { skin: h(1) % 6, hair: f ? [1, 2, 3, 4, 5, 7][h(2) % 6] : [0, 0, 6, 5][h(2) % 4], hairColor: h(3) % 8, outfit: CFG.lookJob[job] !== undefined ? CFG.lookJob[job] : 0, acc: [1, 2, 3, 0][h(4) % 4] }; }
const crewXOf = (S, id) => { if (!isObj(S.crewX)) S.crewX = {}; return S.crewX[id] || (S.crewX[id] = { q: {} }); };
const crewQ = (S, id, q) => !!(S && S.crewX && S.crewX[id] && S.crewX[id].q && S.crewX[id].q[q]);
const crewNm = (S, id) => { const x = S && S.crewX && S.crewX[id], d = crewDef(id); return (x && x.nn) || (d ? d.n : id); };
function crewLook(S, id) { S = S || curS; if (id === 'boss') return boss(S).look; const d = crewDef(id), x = S && S.crewX && S.crewX[id]; if (x && lookOk(x.look)) return lookClean(x.look); return d ? lookDefault(id, d.job, d.f) : lookDefault(id, 'pilote', 1); }
const nameClean = (n, def) => { const s = String(n === undefined || n === null ? '' : n).replace(/[<>{}\[\]"\\`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); return s || def; };
// personnaliser un membre : look (complet ou partiel), prénom (facultatif, 1–16 caractères). Renvoie la fiche ou false
function crewSetLook(S, id, look, name) {
  S = S || curS; if (id === 'boss') return bossSet(S, look, name); if (!crewHas(S, id)) return false; const x = crewXOf(S, id);
  if (look && isObj(look)) x.look = lookClean(Object.assign(crewLook(S, id), look)); if (name !== undefined && name !== null) { const d = crewDef(id); x.nn = nameClean(name, d ? d.n : id); if (d && x.nn === d.n) delete x.nn; }
  bxV++; fx({ type: 'crewLook', id, lvl: 0 }); return crewCard(S, id);
}
function crewGrade(id, lv, d) { d = d || crewDef(id); const C = CFG.careers[d ? d.job : 'pilote'] || CFG.careers.pilote; let g = C[0], nx = null; for (const c of C) if (lv >= c[0]) g = c; else { nx = c; break; } const f = d ? d.f : 1; return { n: f ? g[1] : g[2], at: g[0], next: nx ? (f ? nx[1] : nx[2]) : '', nextAt: nx ? nx[0] : 0 }; }
// la ou le patron·ne : personnage de la joueuse, créé·e au début (même look), visible sur la base
function boss(S) { S = S || curS; const z = isObj(S.boss) ? S.boss : { n: '', title: '', look: null, set: 0 }; const look = lookOk(z.look) ? lookClean(z.look) : { skin: 2, hair: 1, hairColor: 2, outfit: 1, acc: 2 };
  return { id: 'boss', n: z.n || normName(S.pname || '', '') || 'Toi', title: z.title || 'Patronne', look, set: !!z.set, job: 'boss', jobN: z.title || 'Patronne', post: 'desk', bk: S.cur, titles: CFG.bossTitles.slice() }; }
function bossSet(S, look, name, title) { S = S || curS; if (!isObj(S.boss)) S.boss = { n: '', title: '', look: null, set: 0 }; const z = S.boss;
  if (look && isObj(look)) z.look = lookClean(Object.assign(boss(S).look, look)); if (name !== undefined && name !== null) z.n = nameClean(name, z.n || ''); if (title !== undefined && title !== null) z.title = nameClean(title, z.title || 'Patronne').slice(0, 24);
  const first = !z.set; z.set = 1; if (first) { addXp(S, 20); fx({ type: 'boss', ph: 'new', n: z.n, lvl: 2 }); } bxV++; return boss(S); }
// qualifications
function qualList(S, id) { S = S || curS; const d = id === 'boss' ? null : crewDef(id), m = S.crew && S.crew[id]; if (!d || !m) return [];
  return CFG.quals.filter(q => q.jobs.indexOf(d.job) >= 0).map(q => { const have = crewQ(S, id, q.id), c = qualCost(S, q.id), lvOk = (m.lv || 1) >= q.lv; return { id: q.id, n: q.n, eff: q.eff, c, lv: q.lv, have, lvOk, can: !have && lvOk && (S.ing || 0) >= c, why: have ? 'Obtenue' : !lvOk ? 'Niveau ' + q.lv + ' requis' : (S.ing || 0) < c ? c + ' lingots' : '' }; }); }
const qualCost = (S, q) => { const Q = QUAL_BY[q]; if (!Q) return Infinity; let n = 0; if (S && S.crewX) for (const id in S.crewX) if (S.crewX[id].q && S.crewX[id].q[q]) n++; return Math.ceil(Q.c * (1 + 0.15 * n)); };
function qualBuy(S, id, q) { S = S || curS; const d = crewDef(id), m = S.crew && S.crew[id], Q = QUAL_BY[q]; if (!d || !m || !Q || Q.jobs.indexOf(d.job) < 0 || crewQ(S, id, q) || (m.lv || 1) < Q.lv) return false;
  const c = qualCost(S, q); if (!((S.ing || 0) >= c)) return false; S.ing -= c; S.buys = (S.buys || 0) + 1; crewXOf(S, id).q[q] = Date.now(); bxV++; cnt(S, 'qual', 1); addXp(S, 30); crewGainXp(S, id, 20);
  fx({ type: 'qual', id, q, n: crewNm(S, id), qn: Q.n, eff: Q.eff, lvl: 2 }); logAdd(S, 'qual', crewNm(S, id) + ' obtient la qualification « ' + Q.n + ' »', m.bk); return true; }
// binômes actifs d'une base
function pairState(S, bk) { S = S || curS; bk = bkOf(S, bk); return CFG.pairs.map(p => { const A = S.crew && S.crew[p.a], B = S.crew && S.crew[p.b]; const have = !!(A && B), on = have && A.bk === bk && B.bk === bk;
  return { a: p.a, b: p.b, an: crewNm(S, p.a), bn: crewNm(S, p.b), n: p.n, have, on, mul: p.mul, txt: 'Ensemble à la même base : +' + Math.round((p.mul - 1) * 100) + ' % de revenus' }; }).filter(p => p.have); }
// candidatures (renouvelées chaque jour et après chaque embauche) : [{cid, n, job, jobN, f, bio, look, lv, quals, cost, can, bk}]
function recruitGen(S) { const z = S.rec71, day = dayStr(), out = []; const seed = k => hash01('rec' + day + '|' + z.n + '|' + k + '|' + (S.t0 || 0));
  for (let k = 0; k < CFG.recruit.n; k++) { const f = seed(k + 'f') < 0.7 ? 1 : 0, P = f ? CFG.recruitNames.f : CFG.recruitNames.m, job = CFG.recruit.jobs[Math.floor(seed(k + 'j') * CFG.recruit.jobs.length)];
    const B = CFG.recruitBio[job] || CFG.recruitBio.pilote, n = P[Math.floor(seed(k + 'n') * P.length)], cid = 'r' + day.replace(/\D/g, '').slice(-6) + z.n + k;
    out.push({ cid, n, job, f, bio: B[Math.floor(seed(k + 'b') * B.length)].replace(/Passionnée|Ancienne|Formée|Sortie|Nageuse/g, w => f ? w : { 'Passionnée': 'Passionné', 'Ancienne': 'Ancien', 'Formée': 'Formé', 'Sortie': 'Sorti', 'Nageuse': 'Nageur' }[w]), lv: 1 + Math.floor(seed(k + 'l') * 3), spec: CFG.specIds[Math.floor(seed(k + 's') * CFG.specIds.length)], q: seed(k + 'q') < 0.35 ? (CFG.quals.filter(q => q.jobs.indexOf(job) >= 0 && q.lv <= 1)[0] || {}).id || '' : '' }); }
  z.day = day; z.list = out; }
const recruitOn = S => !tutoOn(S) && (S.rank || 1) >= 4;
function recruitList(S) { S = S || curS; if (!isObj(S.rec71)) S.rec71 = { day: '', n: 0, list: [] }; if (!recruitOn(S)) return []; if (S.rec71.day !== dayStr() || !Array.isArray(S.rec71.list)) recruitGen(S);
  const b = S.bases[S.cur], cost = recruitCost(S), nCrew = Object.keys(S.crew || {}).length;
  return S.rec71.list.map(c => ({ cid: c.cid, n: c.n, job: c.job, jobN: crewJobN({ job: c.job, f: c.f }), f: !!c.f, bio: c.bio, look: lookDefault(c.cid, c.job, c.f), lv: c.lv, spec: c.spec || '', specN: c.job === 'pilote' && CFG.specs[c.spec] ? CFG.specs[c.spec].n : '', quals: c.q ? [c.q] : [], qualsN: c.q && QUAL_BY[c.q] ? [QUAL_BY[c.q].n] : [], cost, costTxt: eur(cost), can: !!b && b.cash >= cost && nCrew < CFG.crewCap, bk: S.cur, grade: crewGrade(c.cid, c.lv, { job: c.job, f: c.f }).n })); }
CFG.crewCap = 60;
const recruitCost = S => { const b = S.bases[S.cur]; return b ? fin(Math.max(500 * CFG.baseF[b.k], refIncome(S, b) * CFG.recruit.costSec)) : Infinity; };
function recruitReg(id, g) { CREW_BY[id] = { id, n: g.n, job: g.job, f: g.f ? 1 : 0, bk: g.bk || 0, bio: g.bio || '', spec: g.spec || '', how: { t: 'recrue' }, gen: 1 }; }
function recruit(S, cid) { S = S || curS; const L = recruitList(S), c = L.find(x => x.cid === cid); if (!c || !c.can) return false; const b = S.bases[S.cur]; b.cash -= c.cost;
  const id = c.cid; const g = { n: c.n, job: c.job, f: c.f ? 1 : 0, bk: S.cur, bio: c.bio, spec: c.spec || '' }; recruitReg(id, g); const x = crewXOf(S, id); x.gen = g; x.look = c.look; if (c.quals[0]) x.q[c.quals[0]] = Date.now();
  if (!S.crew || typeof S.crew !== 'object') S.crew = {}; S.crew[id] = { lv: c.lv, xp: 0, bk: S.cur, t: Date.now(), ln: -1, fat: 0, rest: 0 }; S.rec71.n++; S.rec71.list = S.rec71.list.filter(x => x.cid !== cid); cnt(S, 'recruit', 1); addXp(S, 25); bxV++;
  fx({ type: 'recruit', id, n: c.n, job: c.job, jobN: c.jobN, bk: S.cur, lvl: 2 }); logAdd(S, 'crew', c.n + ' rejoint l\'équipe (' + c.jobN.toLowerCase() + ')', S.cur); return id; }
// fiche d'un membre : {id, n, job, jobN, grade, nextGrade, nextAt, lv, xp, need, bio, look, quals:[{id,n,eff}], pairs, bk, base, post, stories:[{id, n, read}], f, gen}
function crewCard(S, id) { S = S || curS; if (id === 'boss') return Object.assign(boss(S), { lv: S.rank || 1, grade: boss(S).title, bio: 'Fondatrice ou fondateur de la compagnie : chaque appareil, chaque ligne, chaque recrue, c\'est ton histoire.' });
  const d = crewDef(id), m = S.crew && S.crew[id]; if (!d) return null; const lv = m ? m.lv || 1 : 0, G = crewGrade(id, Math.max(1, lv), d), x = S.crewX && S.crewX[id];
  const quals = x && x.q ? Object.keys(x.q).filter(q => QUAL_BY[q]).map(q => ({ id: q, n: QUAL_BY[q].n, eff: QUAL_BY[q].eff })) : [];
  const stories = CFG.story.filter(c => c.arc === id && S.story && S.story.got && S.story.got[c.id]).map(c => ({ id: c.id, n: c.n, read: !!(S.story.read && S.story.read[c.id]) }));
  const at = crewAt(S, m ? m.bk : S.cur).find(p => p.id === id);
  return { id, n: crewNm(S, id), n0: d.n, job: d.job, jobN: crewJobN(d), f: !!d.f, grade: G.n, nextGrade: G.next, nextAt: G.nextAt, lv, xp: m ? m.xp || 0 : 0, need: m ? crewNeed(lv) : 0, have: !!m, bio: d.bio, look: crewLook(S, id), quals, pairs: pairState(S, m ? m.bk : S.cur).filter(p => p.a === id || p.b === id), bk: m ? m.bk : -1, base: m ? BASES[m.bk].n : '', post: at ? at.post : 'rest', i: at ? at.i : -1, stories, gen: !!d.gen, bonus: CFG.crewBonus[d.job] || '' }; }

// v7.7 retour joueuse : chaque ligne ouverte a SON pilote. Les bases sans pilote défini (nouvelles bases,
// pilotes au repos ou déplacés) recevaient des lignes « sans pilote » et un cockpit vide. On matérialise
// des pilotes de ligne (recrues persistantes, formables) pour couvrir toutes les lignes ouvertes.
const LINE_PILOT_N = ['Alice','Chloé','Nour','Maëlle','Zoé','Clara','Lina','Sarah','Jade','Manon','Elsa','Anaïs','Salomé','Leïla','Agathe','Romane','Fatou','Hana','Marta','Sienna','Ayla','Louise','Noémie','Yuna','Ambre','Lou','Iris','Victoire','Malik','Baptiste','Noah','Sacha','Théo','Rayan','Lucas','Elias','Jules','Nathan','Adam','Gabriel'];
const helisVisOf = (b, i) => Math.max(1, Math.min(4, tiers(b.rl[i] || 0, CFG.heliVisAt))); // -59 : appareils visibles = cockpits à pourvoir
function linePilotDef(bk, i, relief, seat) {
  seat = seat || 0;
  const id = 'lp' + bk + '_' + i + (seat ? 'bcd'[seat - 1] : '') + (relief ? 'r' : ''); // relief : pilote de relève distinct (jamais le même id deux fois)
  if (!CREW_BY[id]) { const n = LINE_PILOT_N[(bk * 10 + i + seat * 13 + (relief ? 37 : 0)) % LINE_PILOT_N.length];
    CREW_BY[id] = { id, n, job: 'pilote', f: (bk * 10 + i + seat + (relief ? 1 : 0)) % 3 ? 1 : 0, bk, bio: (relief ? 'Pilote de relève affectée à ' : 'Pilote de ligne affectée à ') + BASES[bk].n + '.', spec: '', how: { t: 'recrue' }, gen: 1 }; }
  return CREW_BY[id];
}
function ensureLinePilots(S) {
  if (!S || !S.bases) return 0; if (!isObj(S.crew)) S.crew = {}; if (!isObj(S.crewX)) S.crewX = {};
  let added = 0;
  for (const b of S.bases) {
    if (!b.open) continue;
    const lines = []; for (let i = 0; i < 10; i++) if (b.rl[i]) lines.push(i);
    const need = lines.reduce((a, i) => a + helisVisOf(b, i), 0); // -59 : 4 hélicos = 4 pilotes
    let avail = 0; for (const id in S.crew) { const m = S.crew[id], d = crewDef(id); if (m && d && d.job === 'pilote' && m.bk === b.k && !m.rest) avail++; }
    // -60 : on pourvoit d'abord les derniers cockpits : les pilotes déjà là (Léa en automatique)
    // gardent les premiers sièges, au lieu d'être repoussés sur la dernière ligne
    for (let li = lines.length - 1; li >= 0; li--) { const i = lines[li]; for (let seat = helisVisOf(b, i) - 1; seat >= 0; seat--) {
      if (avail >= need) break;
      // pilote déplacé au repos/ailleurs par le joueur : on ne le rapatrie pas de force,
      // on recrute la relève persistante à la place
      let d = linePilotDef(b.k, i, 0, seat);
      if (S.crew[d.id] && !S.crew[d.id].rest && S.crew[d.id].bk === b.k) continue;
      if (S.crew[d.id]) d = linePilotDef(b.k, i, 1, seat);
      if (S.crew[d.id] && !S.crew[d.id].rest && S.crew[d.id].bk === b.k) continue;
      if (!S.crew[d.id]) { const x = crewXOf(S, d.id); x.gen = { n: d.n, job: 'pilote', f: d.f, bk: b.k, bio: d.bio, spec: '' };
        S.crew[d.id] = { lv: 1, xp: 0, bk: b.k, t: Date.now(), ln: -1, fat: 0, rest: 0 }; added++; avail++; } // -60 : automatique, les pilotes nommés gardent le premier cockpit
    } }
  }
  if (added) bxV++;
  return added;
}
// qui est où dans la scène de la base bk : [{id, n, job, post 'pad'|'cabin'|'hangar'|'rest' (v7.2 : plus de 'bus' ; v7.4 : plus de 'desk'), i (ligne ; -1), slot (rang sur l'aire), look, lv, grade, f}]
// pilotes (du plus expérimenté) en cabine des lignes ouvertes ; mécanicienne au hangar pendant une visite, sinon tour du mécano sur une aire ;
// accueil au comptoir puis au minibus et en agent de piste ; chef·fe au bureau ; treuillistes sur l'aire pendant un sauvetage ; patron·ne au bureau (base affichée)
const CAT = { v: -1, bk: -1, t: 0, S: null, r: null };
function crewAt(S, bk, now) {
  S = S || curS; now = now || Date.now(); bk = bkOf(S, bk); const b = S.bases[bk]; if (!b) return []; const slot = Math.floor(now / 15000);
  if (CAT.S === S && CAT.v === bxV && CAT.bk === bk && CAT.t === slot && CAT.mx === mxBusy(b) && CAT.no === openRoutes(b)) return CAT.r;
  const by = { pilote: [], meca: [], accueil: [], chef: [], treuil: [] };
  if (S.crew) for (const id in S.crew) { const m = S.crew[id], d = crewDef(id); if (!d || !m || m.bk !== bk || !by[d.job]) continue; by[d.job].push([id, m.lv || 1]); }
  for (const k in by) by[k].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  const out = [], lines = []; for (let i = 0; i < 10; i++) if (b.rl[i]) lines.push(i);
  const put = (id, lv, post, i) => { const d = crewDef(id), m = S.crew[id] || {}; out.push({ id, n: crewNm(S, id), job: d.job, post, i, look: crewLook(S, id), lv, grade: crewGrade(id, lv, d).n, f: !!d.f, fat: Math.round(m.fat || 0), rest: !!m.rest, spec: d.job === 'pilote' ? specOf(S, id) : '' }); };
  { // pilotes : un par cockpit visible (max 4/ligne) ; ligne choisie d'abord, puis expérience ; au repos = hors cabine
    const seats = []; for (const i of lines) for (let s = 0; s < helisVisOf(b, i); s++) seats.push([i, s]);
    const taken = {}, placed = {};
    const seatOf = (i) => seats.find(([li, s]) => li === i && !taken[li + ':' + s]);
    for (const [id, lv] of by.pilote) { const m = S.crew[id]; if (m && !m.rest && m.ln >= 0 && lines.indexOf(m.ln) >= 0) { const st = seatOf(m.ln); if (st) { taken[st[0] + ':' + st[1]] = id; placed[id] = 1; put(id, lv, 'cabin', st[0]); out[out.length - 1].seat = st[1]; } } }
    for (const [id, lv] of by.pilote) { if (placed[id]) continue; placed[id] = 1; const m = S.crew[id];
      const st = m && !m.rest ? seats.find(([li, s]) => !taken[li + ':' + s]) : null;
      if (st) { taken[st[0] + ':' + st[1]] = id; put(id, lv, 'cabin', st[0]); out[out.length - 1].seat = st[1]; } else put(id, lv, 'rest', -1); }
    for (const [i, s] of seats) if (!taken[i + ':' + s]) { let d = linePilotDef(bk, i, 0, s); const mm = S.crew && S.crew[d.id];
      if (placed[d.id] || (mm && (mm.bk !== bk || mm.rest))) d = linePilotDef(bk, i, 1, s);
      put(d.id, (S.crew && S.crew[d.id] && S.crew[d.id].lv) || 1, 'cabin', i); out[out.length - 1].seat = s; } } // relève distincte : jamais un cockpit vide, jamais un id en double
  const mk = mxBusy(b); by.meca.forEach(([id, lv], k) => k === 0 ? (mk >= 0 ? put(id, lv, 'hangar', mk) : put(id, lv, 'pad', lines.length ? lines[(slot + k) % lines.length] : -1)) : put(id, lv, k === 1 && mk >= 0 ? 'hangar' : 'rest', k === 1 && mk >= 0 ? mk : -1));
  // v7.4 : plus d'accueil (poste 'desk' supprimé) : cheffe·chef de base sur l'aire de la ligne 1, agents d'escale sur les aires (accueil des passagers)
  const L0 = lines.length ? lines[0] : 0;
  by.chef.forEach(([id, lv], k) => put(id, lv, k === 0 ? 'pad' : 'rest', k === 0 ? L0 : -1));
  by.accueil.forEach(([id, lv], k) => k < 3 && lines.length ? put(id, lv, 'pad', lines[(slot + k + 1) % lines.length]) : put(id, lv, 'rest', -1));
  const sarOn = !!(S.sar && S.sar.cur && S.cur === bk); by.treuil.forEach(([id, lv], k) => put(id, lv, sarOn && k === 0 ? 'pad' : 'rest', -1));
  if (bk === S.cur) { const B = boss(S); out.push({ id: 'boss', n: B.n, job: 'boss', post: 'pad', i: lines.length > 1 ? lines[1] : L0, look: B.look, lv: S.rank || 1, grade: B.title, f: !/Patron$|Directeur|Fondateur|Chef d/.test(B.title) }); }
  { const nb = {}; for (const m of out) { const key = m.post + ':' + m.i; m.slot = nb[key] || 0; nb[key] = m.slot + 1; } } // v7.4 : rang sur l'aire (0, 1, 2…) pour étaler les personnes
  Object.assign(CAT, { S, v: bxV, bk, t: slot, mx: mk, no: openRoutes(b), r: out }); return out;
}
// rôles visibles et chiffrés du trio de départ (aucune action cachée)
function trioRoles(S, bk) {
  S = S || curS; bk = bkOf(S, bk); const b = S.bases[bk]; if (!b) return [];
  const at = crewAt(S, bk), lea = at.find(p => p.id === 'lea'), cam = at.find(p => p.id === 'camille');
  const lm = S.crew && S.crew.lea, cm = S.crew && S.crew.camille, B = boss(S);
  const leaMul = lea && lea.post === 'cabin' ? pilotMul(S, b, lea.i, 'lea') : 1;
  return [
    { id: 'lea', n: 'Léa', role: 'Pilote', txt: lea && lea.post === 'cabin' ? 'Vole sur ' + BASES[bk].routes[lea.i] + ' · +' + (Math.round((leaMul - 1) * 1000) / 10).toString().replace('.', ',') + ' % de revenus sur la ligne · ' + fatWord(lm ? lm.fat || 0 : 0, !!(lm && lm.rest)) : 'Au repos · bonus pilote 0 %' },
    { id: 'camille', n: 'Camille', role: 'Cheffe de base · coordination', txt: cm ? 'Revenus base +' + (cm.lv || 1) + ' % · rotations +' + (Math.round((cm.lv || 1) * 5) / 10).toString().replace('.', ',') + ' % · gère les événements au terminal' : 'Absente de cette base' },
    { id: 'boss', n: B.n, role: 'Patron', txt: 'Contrats, décisions d\'événements et mini-jeux : à toi de jouer, sur le tarmac' }
  ];
}
const pilotOf = (S, b, i) => { const A = crewAt(S, b.k); for (const p of A) if (p.post === 'cabin' && p.i === i) return p.id; return ''; };

// =====================================================================================================
// v7.7 tranche B1 : PLANNING D'ÉQUIPE (pilotes par ligne, spécialité, fatigue, repos, formation)
// S.crew[id] gagne ln (ligne choisie, -1 = automatique), fat (0..100), rest (au repos). Rien n'est
// obligatoire : sans pilote choisi, l'affectation automatique historique continue ; un pilote fatigué
// rapporte moins de bonus, jamais de malus ; la fatigue ne monte qu'en jeu, jamais pendant l'absence.
// =====================================================================================================
CFG.team = { base: 0.02, perLv: 0.003, spec: 0.03, fatUp: 100 / 1500, fatDown: 100 / 420, fatHalf: 60, fatLow: 85, trainSec: 20, trainGrow: 1.35 };
// spécialités de pilote : bonus quand la mission de la ligne correspond
CFG.specs = {
  mont: { n: 'Montagne', on: ['mount', 'ski'] }, off: { n: 'Offshore', on: ['offshore'] },
  sec: { n: 'Secours', on: ['sar', 'med', 'fire'] }, vip: { n: 'VIP', on: ['vip'] },
  tour: { n: 'Tourisme', on: ['tour'] }, fret: { n: 'Fret', on: ['cargo', 'sci'] }
};
CFG.specIds = Object.keys(CFG.specs);
const SPEC_NAMED = { lea: 'vip', margaux: 'mont', thomas: 'mont', aicha: 'tour', ingrid: 'off', valentina: 'fret', pema: 'mont', juliette: 'tour', zoe: 'tour', paz: 'tour', oceane: 'sec', solveig: 'off', lakpa: 'mont' };
const SPEC_QUAL = { mont: 'mont', off: 'off', hems: 'sec', treuil: 'sec', vipq: 'vip', cargo: 'fret' };
function specOf(S, id) {
  const d = crewDef(id); if (!d || d.job !== 'pilote') return '';
  if (S && S.crewX && S.crewX[id] && S.crewX[id].q) for (const q in SPEC_QUAL) if (S.crewX[id].q[q]) return SPEC_QUAL[q];
  if (d.spec && CFG.specs[d.spec]) return d.spec;
  if (SPEC_NAMED[id]) return SPEC_NAMED[id];
  return CFG.specIds[Math.floor(hash01('spec' + id) * CFG.specIds.length)]; // recrue d'avant la tranche B : stable
}
const specMatch = (spec, bk, i) => !!(spec && CFG.specs[spec] && CFG.specs[spec].on.indexOf(missionType(bk, i)) >= 0);
const fatK = fat => fat >= CFG.team.fatLow ? 0.25 : fat >= CFG.team.fatHalf ? 0.5 : 1; // part du bonus gardée
const fatWord = (fat, rest) => rest ? 'Au repos' : fat >= 85 ? 'Très fatigué' : fat >= 70 ? 'Fatigué' : fat >= 40 ? 'Un peu fatigué' : 'En forme';
// multiplicateur apporté par le pilote de la ligne i (1 si personne) : +2 % +0,3 %/niveau, +3 % si spécialité adaptée, réduit par la fatigue
function pilotMul(S, b, i, id) {
  id = id || pilotOf(S, b, i); if (!id) return 1;
  const m = S.crew && S.crew[id]; if (m && m.rest) return 1;
  const bonus = (CFG.team.base + CFG.team.perLv * Math.min(CFG.crewMax, (m && m.lv) || 1) + (specMatch(specOf(S, id), b.k, i) ? CFG.team.spec : 0)) * fatK((m && m.fat) || 0);
  return 1 + bonus;
}
function pilotApply(S, b, x) {
  if (!S.crew) return;
  const at = crewAt(S, b.k), byLine = {};
  for (const p of at) if (p.post === 'cabin' && p.i >= 0 && b.rl[p.i]) (byLine[p.i] = byLine[p.i] || []).push(pilotMul(S, b, p.i, p.id) - 1);
  for (const i in byLine) x.r[i] *= 1 + byLine[i].reduce((a, v) => a + v, 0) / byLine[i].length; // -59 : bonus moyen de l'équipage de la ligne
}
// fatigue : monte quand la ligne du pilote tourne, redescend au repos ou sans ligne ; seuils = bonus recalculé
function teamTick(S, dt) {
  if (!S.crew || !(dt > 0)) return;
  for (const b of S.bases) {
    if (!b.open) continue;
    const at = crewAt(S, b.k), flying = {};
    for (const p of at) if (p.post === 'cabin' && p.i >= 0 && (b.mr[p.i] || b.rr[p.i])) flying[p.id] = 1;
    for (const id in S.crew) {
      const m = S.crew[id], d = crewDef(id);
      if (!m || !d || d.job !== 'pilote' || m.bk !== b.k) continue;
      const before = fatK(m.fat || 0);
      m.fat = Math.max(0, Math.min(100, (m.fat || 0) + dt * (flying[id] && !m.rest ? CFG.team.fatUp : -CFG.team.fatDown)));
      if (fatK(m.fat) !== before) bxV++;
    }
  }
}
// coût d'une formation (un niveau, payé avec la caisse de la base de la personne)
function trainCost(S, id) {
  const m = S && S.crew && S.crew[id]; if (!m || (m.lv || 1) >= CFG.crewMax) return Infinity;
  const b = S.bases[m.bk] || S.bases[0];
  return fin(Math.max(400 * CFG.baseF[b.k], refIncCache(S, b) * CFG.team.trainSec) * CFG.team.trainGrow ** ((m.lv || 1) - 1));
}
const CHEF_N = ['Marco', 'Elsa', 'Laurent', 'Sarah', 'Anouk', 'Chloé', 'Paoli', 'Lina', 'Bastien', 'Romane']; // chefs de ligne (mêmes prénoms que l'interface)
// planning d'une base : lignes (pilote, chef de ligne, bonus en €/s), pilotes disponibles, atelier, alertes en mots
function teamPlan(S, bk) {
  S = S || curS; bk = bkOf(S, bk); const b = S.bases[bk], ref = Date.now() + 1e12;
  const at = crewAt(S, bk), cabin = {}; for (const p of at) if (p.post === 'cabin') (cabin[p.i] = cabin[p.i] || []).push(p); // -60 : un pilote par cockpit, pas un par ligne
  for (const i in cabin) cabin[i].sort((x, y) => (x.seat || 0) - (y.seat || 0));
  const person = (id) => {
    const d = crewDef(id), m = S.crew[id] || {}, spec = d.job === 'pilote' ? specOf(S, id) : '';
    const tc = trainCost(S, id);
    return { id, n: crewNm(S, id), job: d.job, jobN: crewJobN(d), f: !!d.f, lv: m.lv || 1, grade: crewGrade(id, m.lv || 1, d).n,
      spec, specN: spec ? CFG.specs[spec].n : '', fat: Math.round(m.fat || 0), fatWord: fatWord(m.fat || 0, !!m.rest), rest: !!m.rest,
      ln: m.ln >= 0 ? m.ln : -1, trainCost: tc, trainCan: isFinite(tc) && b.cash >= tc, trainTxt: isFinite(tc) ? eur(tc) : (S.crew && S.crew[id] ? 'Niveau max' : '—') };
  };
  const lines = []; let bonusEur = 0, freePilot = 0, freeChef = 0;
  for (let i = 0; i < 10; i++) {
    if (!b.rl[i]) continue;
    const pilots = (cabin[i] || []).map(x => Object.assign(person(x.id), { seat: x.seat || 0 }));
    const p = pilots[0] || null;
    const mul = pilots.length ? 1 + pilots.reduce((a, x) => a + pilotMul(S, b, i, x.id) - 1, 0) / pilots.length : 1; // -60 : bonus moyen de l'équipage
    const rate = (route(S, b, i, ref) || { rate: 0 }).rate;
    const gain = mul > 1 ? fin(rate * (1 - 1 / mul)) : 0; bonusEur = fin(bonusEur + gain);
    if (!p) freePilot++; if (!b.mr[i]) freeChef++;
    const cc = mgrCost('r', b, i, S);
    lines.push({ i, name: lineN(bk, i), mission: CFG.missionN[missionType(bk, i)] || '', pilot: p, pilots, mul, bonusEur: gain,
      specOk: pilots.some(x => specMatch(x.spec, bk, i)),
      chef: { have: !!b.mr[i], n: CHEF_N[i], cost: cc, costTxt: eur(cc), can: bk === S.cur && b.cash >= cc } });
  }
  const pool = [], meca = [], others = [];
  if (S.crew) for (const id in S.crew) {
    const m = S.crew[id], d = crewDef(id); if (!m || !d || m.bk !== bk) continue;
    if (d.job === 'pilote') { if (!lines.some(l => l.pilots.some(x => x.id === id))) pool.push(person(id)); } // -60 : en cockpit = pas en réserve
    else if (d.job === 'meca') meca.push(person(id));
    else others.push(person(id));
  }
  pool.sort((x, y) => (x.rest - y.rest) || y.lv - x.lv); meca.sort((x, y) => y.lv - x.lv); others.sort((x, y) => y.lv - x.lv);
  const mxK = crewMxK(S, b), mxPct = Math.round((1 - mxK) * 100), riskPct = Math.round((1 - aogRiskK(S, b)) * 100);
  const alerts = [];
  for (const l of lines) for (const p of l.pilots) if (p.fat >= 70) alerts.push({ k: 'fat', txt: 'Pilote fatigué : ' + p.n + ' (' + l.name + ')' });
  for (let k = 0; k < 10; k++) if (b.rl[k] && b.aog && b.aog[k] > Date.now()) alerts.push({ k: 'mx', txt: 'Panne (AOG) : ' + lineN(bk, k) + ' au sol' });
  for (const d of mxDueList(S, b)) { const over = Math.max(0, b.fh[d.k] - mxNextAt(b, d.k));
    alerts.push({ k: 'mx', txt: over >= CFG.mx.aog.warn ? 'Visite due, risque de panne : ' + d.name : 'Visite due : ' + d.name }); }
  if (freePilot) alerts.push({ k: 'free', txt: 'Poste libre : ' + freePilot + (freePilot > 1 ? ' lignes sans pilote' : ' ligne sans pilote') });
  if (freeChef) alerts.push({ k: 'chef', txt: 'Poste libre : ' + freeChef + (freeChef > 1 ? ' lignes sans chef' : ' ligne sans chef') });
  const cand = recruitOn(S) ? recruitList(S).filter(c => c.job === 'pilote').length : 0;
  return { bk, base: BASES[bk].n, cur: bk === S.cur, cash: b.cash, lines, pool, meca, others, alerts, bonusEur,
    mechChief: !!b.mech, mxPct, riskPct, mxTxt: meca.length ? 'Visites ' + mxPct + ' % plus courtes et risque de panne réduit de ' + riskPct + ' % grâce à l’atelier' : 'Pas de mécanicien ici : visites au temps plein, risque de panne entier',
    candPilots: cand, recruitOn: recruitOn(S) };
}
// actions du planning : 'line' (arg = ligne ou -1 auto), 'rest' (repos oui/non), 'train' (former, +1 niveau), 'base' (arg = base)
function teamAct(S, act, id, arg) {
  S = S || curS; const m = S && S.crew && S.crew[id], d = crewDef(id);
  if (!m || !d) return { ok: false, txt: '' };
  if (act === 'line') {
    if (d.job !== 'pilote') return { ok: false, txt: '' };
    const i = Math.floor(+arg), b = S.bases[m.bk];
    if (i >= 0 && (!b || !b.rl[i])) return { ok: false, txt: 'Cette ligne n’est pas ouverte' };
    m.ln = i >= 0 ? i : -1; if (i >= 0) m.rest = 0; bxV++; ensureLinePilots(S); // -60 : aucun cockpit vide après le déplacement
    fx({ type: 'team', act, id, bk: m.bk, i: m.ln, lvl: 0 });
    return { ok: true, txt: i >= 0 ? crewNm(S, id) + ' prend la ligne ' + lineN(m.bk, i) : crewNm(S, id) + ' en affectation automatique' };
  }
  if (act === 'rest') {
    m.rest = m.rest ? 0 : 1; bxV++; if (m.rest) ensureLinePilots(S); // -60 : la relève prend le cockpit, persistante
    fx({ type: 'team', act, id, bk: m.bk, lvl: 0 });
    return { ok: true, txt: m.rest ? crewNm(S, id) + ' se repose : la fatigue redescend' : crewNm(S, id) + ' reprend du service' };
  }
  if (act === 'train') {
    const c = trainCost(S, id), b = S.bases[m.bk];
    if (!isFinite(c)) return { ok: false, txt: 'Niveau maximum atteint' };
    if (!b || b.cash < c) return { ok: false, txt: 'Caisse insuffisante : ' + eur(c) };
    b.cash = fin(b.cash - c); const lv0 = m.lv || 1;
    crewGainXp(S, id, Math.max(1, crewNeed(lv0) - (m.xp || 0)));
    bxV++; cnt(S, 'train', 1);
    fx({ type: 'team', act, id, bk: m.bk, lv: m.lv, lvl: 1 });
    return { ok: true, txt: crewNm(S, id) + ' passe niveau ' + m.lv };
  }
  if (act === 'base') {
    const bk = Math.floor(+arg);
    if (!crewAssign(S, id, bk)) return { ok: false, txt: '' };
    return { ok: true, txt: crewNm(S, id) + ' rejoint ' + BASES[bk].n };
  }
  return { ok: false, txt: '' };
}
// XP visible : réserve par membre, FX « xp » au plus toutes les 3 s par tête
const XPQ = {};
function crewXpVis(S, id, n, bk, i) { if (!id || !(n > 0)) return; const q = XPQ[id] || (XPQ[id] = { a: 0, t: 0 }); q.a += n; const now = Date.now(); if (q.a >= 1 && now - q.t > 8000) { const k = Math.floor(q.a); q.a -= k; q.t = now; if (bk === S.cur) fx({ type: 'xp', crewId: id, n: k, bk, i, lvl: 0 }); } }
// effets chiffrés : qualifications, binômes (dans bx, permanent)
function crew71Apply(S, b, x) {
  if (!S.crew || !S.crewX) return; let inst = false;
  for (const id in S.crew) { const m = S.crew[id]; if (!m || m.bk !== b.k) continue; const X = S.crewX[id]; if (!X || !X.q) continue;
    for (const q in X.q) { const Q = QUAL_BY[q]; if (!Q) continue;
      if (Q.on && Q.mul) for (let i = 0; i < 10; i++) if (b.rl[i] && Q.on.indexOf(missionType(b.k, i)) >= 0) x.r[i] *= Q.mul;
      if (Q.t) x.t *= Q.t; if (Q.sar) x.sar *= Q.sar; if (Q.xp) inst = true; } }
  for (const p of CFG.pairs) { const A = S.crew[p.a], B = S.crew[p.b]; if (A && B && A.bk === b.k && B.bk === b.k) x.all *= p.mul; }
  pilotApply(S, b, x); // v7.7 tranche B : le pilote de la ligne rapporte un petit bonus (spécialité, fatigue)
  b._inst = inst;
}
const crewQAt = (S, bk, q) => { if (S && S.crew && S.crewX) for (const id in S.crew) { const m = S.crew[id]; if (m && m.bk === bk && crewQ(S, id, q)) return true; } return false; };

// =====================================================================================================
// B12 : FLOTTE PAR LIGNE ET BUS DE PISTE   ·   B13 : CHARGE PAR MISSION, CHARGEMENT PARFAIT
// =====================================================================================================
// missions des lignes : [type, distance (km), charge] ; types : tour | vip | med | offshore | sar | mount | ski | cargo | sci
CFG.missions = [
  [['tour', 8], ['tour', 15], ['vip', 20], ['vip', 70], ['tour', 95], ['tour', 85], ['sar', 30], ['tour', 180], ['tour', 260], ['vip', 40]],
  [['mount', 25], ['vip', 120], ['tour', 110], ['ski', 140], ['tour', 45], ['ski', 130], ['mount', 150], ['tour', 380], ['sci', 230], ['cargo', 35]],
  [['vip', 6], ['tour', 10], ['tour', 12], ['tour', 60], ['vip', 130], ['vip', 8], ['med', 190], ['tour', 15], ['vip', 25], ['cargo', 20]],
  [['offshore', 180], ['offshore', 210], ['offshore', 90], ['offshore', 160], ['med', 40], ['tour', 480], ['offshore', 270], ['offshore', 120], ['cargo', 150], ['sci', 900]],
  [['mount', 60], ['tour', 80], ['tour', 320], ['tour', 250], ['sar', 140], ['tour', 30], ['cargo', 200], ['sci', 280], ['tour', 900], ['sci', 1000]],
  [['tour', 10], ['cargo', 140], ['mount', 160], ['mount', 200], ['tour', 140], ['mount', 170], ['tour', 230], ['mount', 1300], ['vip', 600], ['mount', 175]],
  [['tour', 12], ['tour', 40], ['tour', 60], ['sci', 35], ['tour', 90], ['tour', 160], ['sar', 180], ['tour', 140], ['offshore', 110], ['cargo', 260]],
  [['vip', 15], ['tour', 90], ['tour', 370], ['vip', 400], ['ski', 900], ['tour', 1500], ['med', 700], ['mount', 200], ['cargo', 300], ['vip', 90]],
  [['tour', 10], ['tour', 25], ['tour', 120], ['tour', 150], ['tour', 220], ['sar', 180], ['tour', 300], ['tour', 260], ['fire', 200], ['vip', 30]],
  [['tour', 80], ['tour', 120], ['mount', 300], ['tour', 180], ['tour', 700], ['med', 900], ['tour', 1400], ['fire', 600], ['vip', 60], ['sci', 150]],
  [['vip', 20], ['tour', 120], ['tour', 500], ['vip', 600], ['offshore', 800], ['tour', 900], ['med', 6500], ['vip', 6800], ['offshore', 700], ['vip', 50]],
  [['vip', 10], ['tour', 1800], ['tour', 2800], ['cargo', 3300], ['cargo', 1400], ['med', 1100], ['tour', 700], ['cargo', 3200], ['tour', 1100], ['sci', 900]]
];
CFG.typeMul = { cargo: 1.15, med: 1.1, fire: 1.2, offshore: 1.15, vip: 1.25 }; // tranche C : petit bonus propre au type (nouvelles bases)
CFG.missionN = { tour: 'Vols touristiques', vip: 'Transport d\'affaires', med: 'Transport sanitaire', offshore: 'Relève offshore', sar: 'Secours et treuillage', mount: 'Haute montagne', ski: 'Héliski', cargo: 'Fret sous élingue', sci: 'Mission scientifique', fire: 'Bombardier d\'eau' };
// charge propre à la mission (pour l'art) : pax (silhouettes), outfit, bags, sling (fret suspendu), hoist (treuil), door
CFG.missionLoad = {
  tour: { pax: 'touristes', outfit: 'vacances', n: [2, 5], bags: 1, sling: '', hoist: 0, extra: 'appareils photo' },
  vip: { pax: 'affaires', outfit: 'costume', n: [1, 3], bags: 1, sling: '', hoist: 0, extra: 'caisses VIP et tapis' },
  med: { pax: 'brancard', outfit: 'medical', n: [2, 2], bags: 0, sling: '', hoist: 0, extra: 'brancard + médecin + infirmière' },
  offshore: { pax: 'offshore', outfit: 'combinaison orange', n: [4, 12], bags: 1, sling: '', hoist: 0, extra: 'gilets de sauvetage, sacs étanches' },
  sar: { pax: 'sauveteurs', outfit: 'secours', n: [1, 2], bags: 0, sling: '', hoist: 1, extra: 'treuil et civière' },
  mount: { pax: 'alpinistes', outfit: 'montagne', n: [2, 4], bags: 1, sling: '', hoist: 0, extra: 'sacs à dos, piolets' },
  ski: { pax: 'skieurs', outfit: 'ski', n: [3, 5], bags: 0, sling: '', hoist: 0, extra: 'skis dans le panier latéral' },
  cargo: { pax: 'ouvriers', outfit: 'chantier', n: [0, 1], bags: 0, sling: 'fret', hoist: 0, extra: 'filet de fret ou seau d\'eau sous élingue' },
  sci: { pax: 'scientifiques', outfit: 'expédition', n: [2, 4], bags: 1, sling: 'caisse', hoist: 0, extra: 'caisses d\'instruments' },
  fire: { pax: 'pompiers', outfit: 'secours', n: [0, 1], bags: 0, sling: 'seau', hoist: 0, extra: 'seau bombardier sous élingue' }
};
const missionType = (bk, i) => { const m = CFG.missions[bk] && CFG.missions[bk][i]; return m ? m[0] : 'tour'; };
// modèles : ok (missions acceptées), good (où il excelle : ×mul), unl (déblocage : jour, rang, base vue, sauvetages)
CFG.fleet = [
  { id: 'mono5', n: 'Monoturbine 5 places', short: 'Mono 5', eng: 1, seats: 5, kt: 125, ok: ['tour', 'vip', 'mount', 'ski', 'cargo', 'sci'], good: [], mul: 1, unl: {}, d: 'L\'appareil de base, léger et économique.' },
  { id: 'mono7', n: 'Monoturbine 7 places', short: 'Mono 7', eng: 1, seats: 7, kt: 135, ok: ['tour', 'vip', 'mount', 'ski', 'cargo', 'sci'], good: ['tour', 'ski'], mul: 1.15, unl: { d: 1, r: 6 }, d: 'Cabine large et vitres panoramiques : le roi du vol touristique.' },
  { id: 'bi8', n: 'Biturbine léger 8 places', short: 'Bi 8', eng: 2, seats: 8, kt: 140, ok: ['tour', 'vip', 'med', 'offshore', 'sar', 'sci', 'mount'], good: ['vip', 'med'], mul: 1.15, unl: { d: 2, r: 10 }, d: 'Deux turbines : autorisé au-dessus de la mer et des villes.' },
  { id: 'ems', n: 'Biturbine médicalisé', short: 'Sanitaire', eng: 2, seats: 4, kt: 140, ok: ['med', 'sar', 'mount', 'offshore'], good: ['med'], mul: 1.3, unl: { d: 3, r: 12 }, d: 'Brancard, oxygène, moniteur : une ambulance qui vole.' },
  { id: 'bi12', n: 'Biturbine moyen 12 places', short: 'Bi 12', eng: 2, seats: 12, kt: 150, ok: ['tour', 'vip', 'med', 'offshore', 'sci', 'cargo'], good: ['offshore', 'tour'], mul: 1.2, unl: { d: 5, r: 18 }, d: 'Le cheval de trait des longues distances.' },
  { id: 'alt', n: 'Monoturbine haute altitude', short: 'Altitude', eng: 1, seats: 5, kt: 125, ok: ['mount', 'ski', 'sci', 'cargo', 'tour'], good: ['mount', 'ski'], mul: 1.3, unl: { base: 1, d: 4 }, d: 'Turbine surpuissante : pose au-dessus de 6 000 m.' },
  { id: 'sar', n: 'Biturbine de secours treuil', short: 'Secours', eng: 2, seats: 6, kt: 145, ok: ['sar', 'mount', 'med', 'offshore', 'fire'], good: ['sar'], mul: 1.3, unl: { d: 6, r: 20, sar: 3 }, d: 'Treuil, projecteur, caméra thermique.' },
  { id: 'heavy19', n: 'Lourd offshore 19 places', short: 'Lourd 19', eng: 2, seats: 19, kt: 150, ok: ['offshore', 'sci', 'cargo'], good: ['offshore'], mul: 1.35, unl: { base: 3 }, d: 'Flotteurs de secours, autonomie océanique.' },
  { id: 'vip', n: 'Biturbine VIP', short: 'VIP', eng: 2, seats: 6, kt: 155, ok: ['vip', 'tour'], good: ['vip'], mul: 1.3, unl: { d: 10, r: 30 }, d: 'Cuir, insonorisation, minibar : le salon volant.' },
  { id: 'ecole2', n: 'Biplace école', short: 'École 2', eng: 1, seats: 2, kt: 110, ok: ['tour', 'sci'], good: ['sci'], mul: 1.1, unl: {}, d: 'Double commande, instruments simples : baptêmes et photos.' },
  { id: 'cargoBi', n: 'Biturbine cargo', short: 'Cargo', eng: 2, seats: 4, kt: 135, ok: ['cargo', 'sci', 'offshore', 'fire'], good: ['cargo', 'fire'], mul: 1.25, unl: { d: 4, r: 14 }, d: 'Crochet cinq tonnes, soute ventrale : il déménage un refuge.' },
  { id: 'grandTour', n: 'Grand tourisme 10 places', short: 'GT 10', eng: 2, seats: 10, kt: 145, ok: ['tour', 'vip'], good: ['tour', 'vip'], mul: 1.25, unl: { d: 8, r: 24 }, d: 'Baies panoramiques, sièges cuir, silence de cathédrale.' }
];
const FLEET_BY = {}; for (const m of CFG.fleet) FLEET_BY[m.id] = m;
const fleetDef = t => t === 'med' || t === 'offshore' || t === 'sar' ? 'bi8' : 'mono5';
CFG.buses = [
  { id: 'van9', n: 'Minibus 9 places', mul: 1, bases: null, unl: {}, d: 'Le fidèle minibus de piste.' },
  { id: 'bus20', n: 'Bus de piste 20 places', mul: 1.15, bases: null, unl: { d: 2, r: 10 }, d: 'Plus de places, plus de bagages.' },
  { id: 'ebus', n: 'Bus électrique', mul: 1.1, bases: null, unl: { d: 4, r: 16 }, d: 'Silencieux et propre : les passagers adorent.' },
  { id: 'vipcar', n: 'Navette VIP', mul: 1.1, bases: null, t: 1.05, unl: { d: 8, r: 25 }, d: 'Berline allongée (retirée).' },
  { id: 'snow', n: 'Navette chenillée', mul: 1.2, bases: [1, 5], unl: { d: 3 }, d: 'Passe partout dans la neige.' },
  { id: '4x4', n: 'Tout-terrain 4×4', mul: 1.2, bases: [4], unl: { d: 3 }, d: 'Pistes de gravier et gués : aucun souci.' }
];
const BUS_BY = {}; for (const m of CFG.buses) BUS_BY[m.id] = m;
function unlOk(S, u) { if (!u) return true; if (u.d && gateDay(S) < u.d) return false; if (u.r && (S.rank || 1) < u.r) return false; if (u.base !== undefined && !(S.baseSeen && S.baseSeen[u.base]) && !(S.bases[u.base] && S.bases[u.base].open)) return false; if (u.sar && ((S.sar && S.sar.n) || 0) < u.sar && (S.rank || 1) < (u.r || 0) + 10) return false; return true; }
function unlTxt(u) { const p = []; if (u.d) p.push('jour ' + u.d); if (u.r) p.push('rang ' + u.r); if (u.base !== undefined) p.push('ouvrir ' + BASES[u.base].n); if (u.sar) p.push(u.sar + ' sauvetages'); return p.length ? 'Débloqué : ' + p.join(', ') : ''; }
const fleetKey = (bk, i) => bk * 10 + i;
function fleetGet(S, bk, i) { const f = S.fleet71 && S.fleet71[fleetKey(bk, i)]; const t = missionType(bk, i); return f && FLEET_BY[f] && FLEET_BY[f].ok.indexOf(t) >= 0 ? f : fleetDef(t); }
const fleetMul = (id, t) => { const m = FLEET_BY[id]; return m && m.good.indexOf(t) >= 0 ? m.mul : 1; };
// mission d'une ligne : {bk, i, type, typeN, dist, load:{pax, outfit, n, bags, sling, hoist, extra}, name}
function missionFor(S, bk, i) { S = S || curS; bk = bkOf(S, bk); i = clamp(Math.floor(+i || 0), 0, 9); const m = (CFG.missions[bk] || [])[i] || ['tour', 20], L = CFG.missionLoad[m[0]] || CFG.missionLoad.tour;
  const sling = m[0] === 'cargo' ? (bk === 0 || bk === 4 ? 'seau' : 'fret') : L.sling; return { bk, i, type: m[0], typeN: CFG.missionN[m[0]], dist: m[1], name: lineN(bk, i), load: Object.assign({}, L, { n: L.n.slice(), sling }) }; }
// appareil de la ligne : {id, n, short, rare (bool), model, count (appareils de la ligne, un seul sur le pad), seats, eng, mission, mul, mulTxt, good}
function fleetFor(S, bk, i) { S = S || curS; bk = bkOf(S, bk); i = clamp(Math.floor(+i || 0), 0, 9); const b = S.bases[bk], M = missionFor(S, bk, i), L = b ? b.rl[i] || 0 : 0, count = L ? tiers(L, CFG.heliVisAt) : 0; // v7.7 : count = appareils visibles de la flotte (affichage), pas le multiplicateur économique
  const r = rareFor(S, bk, i); if (r) return { id: r.id, n: r.n, short: r.n, rare: true, model: r.shape || r.id, count, seats: 0, eng: 2, mission: M, mul: 1, mulTxt: '', good: false };
  const id = fleetGet(S, bk, i), F = FLEET_BY[id], mul = fleetMul(id, M.type); return { id, n: F.n, short: F.short, rare: false, model: id, count, seats: F.seats, eng: F.eng, kt: F.kt, mission: M, mul, mulTxt: mul > 1 ? 'Recettes ' + fmtX(mul) : '', good: mul > 1 }; }
// modèles proposés pour la ligne (sélecteur léger) : [{id, n, short, ok (compatible), unl, lockTxt, cur, mul, eff, good, def, rare}]
function fleetModels(S, bk, i) { S = S || curS; bk = bkOf(S, bk); i = clamp(Math.floor(+i || 0), 0, 9); const t = missionType(bk, i), cur = fleetFor(S, bk, i).id, def = fleetDef(t);
  const out = CFG.fleet.map(F => { const ok = F.ok.indexOf(t) >= 0, unl = F.id === def || unlOk(S, F.unl), mul = ok ? fleetMul(F.id, t) : 1;
    return { id: F.id, n: F.n, short: F.short, d: F.d, seats: F.seats, eng: F.eng, ok, unl, lockTxt: unl ? '' : unlTxt(F.unl), cur: cur === F.id, mul, good: mul > 1, def: F.id === def, rare: false,
      eff: !ok ? 'Non adapté à « ' + CFG.missionN[t].toLowerCase() + ' »' : mul > 1 ? 'Excelle ici : recettes ' + fmtX(mul) : 'Adapté (recettes ×1)' }; });
  if (S.rare) for (const id in S.rare) { const R = RARE_BY[id]; if (!R) continue; out.push({ id, n: R.n, short: R.n, d: R.d || '', seats: 0, eng: 2, ok: true, unl: true, lockTxt: '', cur: cur === id, mul: R.r || 1, good: true, def: false, rare: true, eff: 'Appareil d\'exception : ' + fmtX(R.r || 1) }); }
  return out; }
function fleetSet(S, bk, i, id) { S = S || curS; bk = bkOf(S, bk); i = Math.floor(+i); const b = S.bases[bk]; if (!b || !b.open || !(i >= 0 && i < 10) || !b.rl[i]) return false;
  if (RARE_BY[id]) return rareAssign(S, id, bk, i) && (fx({ type: 'fleet', bk, i, id, lvl: 1 }), true);
  const m = fleetModels(S, bk, i).find(x => x.id === id && !x.rare); if (!m || !m.ok || !m.unl) return false; const r = rareFor(S, bk, i); if (r) rareAssign(S, r.id, -1, -1);
  if (!isObj(S.fleet71)) S.fleet71 = {}; S.fleet71[fleetKey(bk, i)] = id; bxV++; cnt(S, 'fleet', 1); fx({ type: 'fleet', bk, i, id, n: m.n, mul: m.mul, lvl: 1 }); return true; }
// bus de piste
// v7.2 : plus de minibus — stubs sûrs (le choix éventuel S.bus71 reste dans la save, inerte)
function busFor(S, bk) { return { id: '', n: '', mul: 1, mulTxt: '', t: 1, off: true }; }
function busModels(S, bk) { return []; }
function busSet(S, bk, id) { return false; }
function fleetApply(S, b, x) { for (let i = 0; i < 10; i++) if (b.rl[i] && !rareFor(S, b.k, i)) { const m = fleetMul(fleetGet(S, b.k, i), missionType(b.k, i)); if (m !== 1) x.r[i] *= m; } }
function fleetUnlTick(S) { if (!isObj(S.v71o)) return; const got = S.v71o.fu || (S.v71o.fu = {}); for (const F of CFG.fleet) if (!got[F.id] && unlOk(S, F.unl)) { got[F.id] = 1; if (F.unl && Object.keys(F.unl).length && S.v71o.fuInit) { fx({ type: 'fleetUnl', id: F.id, n: F.n, d: F.d, good: F.good.map(t => CFG.missionN[t]), lvl: 2 }); logAdd(S, 'fleet', 'Nouveau modèle disponible : ' + F.n, S.cur); } }
  for (const B of (CFG.noBus ? [] : CFG.buses)) if (!got['bus:' + B.id] && unlOk(S, B.unl)) { got['bus:' + B.id] = 1; if (Object.keys(B.unl).length && S.v71o.fuInit) fx({ type: 'fleetUnl', id: B.id, n: B.n, d: B.d, bus: true, lvl: 1 }); } S.v71o.fuInit = 1; }
// B13 : fenêtre de chargement (appareil au pad, embarquement) : rt ∈ [0 ; 0,2[ de la rotation ; « parfait » pendant la fermeture de porte rt ∈ [0,08 ; 0,16]
CFG.load = { win: [0, 0.2], perfect: [0.08, 0.16], mul: 1.5, ok: 1.15, cd: 20, xp: 3 };
function loadWin(S, bk, i) { S = S || curS; bk = bkOf(S, bk); const b = S.bases[bk], rt = b && b.rl[i] ? +b.rt[i] || 0 : -1, run = !!(b && b.rl[i] && (b.rr[i] || b.mr[i])), C = CFG.load, cd = Math.max(0, ((S.v71o && S.v71o.lcd && S.v71o.lcd[fleetKey(bk, i)]) || 0) - Date.now()) / 1000;
  const on = run && rt >= C.win[0] && rt < C.win[1] && !(cd > 0); return { on, f: on ? (rt - C.win[0]) / (C.win[1] - C.win[0]) : 0, perfect: on && rt >= C.perfect[0] && rt <= C.perfect[1], pf: [Math.round((C.perfect[0] - C.win[0]) / (C.win[1] - C.win[0]) * 100) / 100, Math.round((C.perfect[1] - C.win[0]) / (C.win[1] - C.win[0]) * 100) / 100], cd }; }
// geste facultatif : toucher l'appareil pendant l'embarquement ; parfait = ce vol rapporte ×1,5 (sinon ×1,15) ; une fois toutes les 20 s par ligne ; jamais de pénalité
function perfectLoad(S, bk, i, now) { S = S || curS; now = now || Date.now(); bk = bkOf(S, bk); i = Math.floor(+i); const W = loadWin(S, bk, i); if (!W.on) return { ok: false, perfect: false, mul: 1, cd: W.cd };
  const b = S.bases[bk], k = fleetKey(bk, i), z = S.v71o; if (!z.lcd) z.lcd = {}; z.lcd[k] = now + CFG.load.cd * 1000; if (!z.lb) z.lb = {}; const mul = W.perfect ? CFG.load.mul : CFG.load.ok; z.lb[k] = mul;
  cnt(S, W.perfect ? 'loadP' : 'loadOk', 1); addXp(S, W.perfect ? CFG.load.xp : 1); const p = pilotOf(S, b, i); if (p) crewXpVis(S, p, W.perfect ? 3 : 1, bk, i), crewGainXp(S, p, W.perfect ? 3 : 1);
  fx({ type: 'load', bk, i, perfect: W.perfect, mul, crewId: p, lvl: W.perfect ? 1 : 0 }); return { ok: true, perfect: W.perfect, mul, cd: CFG.load.cd }; }

// =====================================================================================================
// B14 : NOUVEAUX ÉVÉNEMENTS À ACTION (toucher à temps, choisir, réagir) — ouverts progressivement (jours de jeu), migrations comprises
// =====================================================================================================
// act 'alt' = second choix d'une offre (toucher, comme 'ok') ; 'tap' = toucher l'objet du décor ; les négatifs restent doux (jamais de perte d'argent)
const ev71 = (d, minDay) => Object.assign({ unl: 'start', cond: (S, b, now) => !!S.v71 && gateDay(S) >= minDay && (!d.c2 || d.c2(S, b, now)) }, d);
EVD.push(
  ev71({ id: 'bagages', tone: 'pos', w: 1.3, title: 'Embarquement express', text: 'Un groupe arrive en retard pour {ligne} : touche 3 fois l\'aire pour aider l\'agente de piste à charger les bagages. {ligne} ×2 pendant 90 s si c\'est fait à temps.', scene: 'Agente de piste en gilet fluo poussant un chariot de bagages vers l\'appareil de {ligne}, rotor au ralenti', acts: { tap: 'Charger (3)' }, need: 3, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 25); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; c.end = now + 500; evM(S, c, 'r', 2, 90, c.i, now); c.pay = 1; return { xp: 25, txt: 'Soute fermée, décollage à l\'heure !' }; } return { tap: c.got }; } }, 1),
  ev71({ id: 'chien', tone: 'pos', w: 1, title: 'Un chien sur l\'aire', text: 'Un petit chien s\'est échappé près de {ligne}. Touche-le vite pour le ramener à sa maîtresse avant le prochain posé !', scene: 'Petit chien roux qui gambade au bord de l\'aire {ligne}, sa maîtresse qui court avec une laisse', acts: { tap: 'L\'attraper' }, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 15); evM(S, c, 'pause', 0, 15, c.i, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.done = 1; c.end = now; return { xp: 30, ing: award(S, 1, 'ev'), txt: 'Merci ! Elle offre un pot de miel à l\'équipe' }; } }, 2),
  ev71({ id: 'etourneaux', tone: 'neg', w: 1.2, title: 'Nuée d\'étourneaux', text: 'Une nuée tourne au-dessus de {ligne}. Touche-la dans les 10 s pour déclencher l\'effaroucheur, sinon la ligne vole ×0,5 pendant 1 min.', scene: 'Nuée d\'oiseaux en spirale au-dessus de l\'aire {ligne}, haut-parleur d\'effarouchement sur un mât', acts: { tap: 'Effaroucher' }, pick: 'busy',
    start(S, c, b, now) { runFor(c, now, 10); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.done = 1; c.end = now; return { xp: 25, txt: 'Ciel dégagé, bien vu !' }; },
    end(S, c, b, now) { if (!c.done) { evM(S, c, 'r', 0.5, negDur(S, 60), c.i, now || Date.now()); return { txt: 'Approches prudentes pendant 1 min' }; } return null; } }, 3),
  ev71({ id: 'avitaille', tone: 'neg', w: 1.2, title: 'Camion d\'avitaillement en retard', text: 'Le camion de carburant est coincé au portail : hélicos ×0,7. Touche 5 fois le portail pour guider le chauffeur.', scene: 'Camion-citerne JET A-1 bloqué au portail de la base, agent qui fait de grands gestes', acts: { tap: 'Guider (5)' }, need: 5,
    start(S, c, b, now) { const d = negDur(S, 90); runFor(c, now, d); evM(S, c, 'spd', 0.7, d, -1, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; evClearM(S, c.uid); c.end = now + 500; return { xp: 30, txt: 'Pleins faits, on repart !' }; } return { tap: c.got }; } }, 4),
  ev71({ id: 'fenetre', tone: 'choice', w: 1.1, title: 'Fenêtre météo', text: 'Un grain approche de {ligne}. Partir tout de suite (×2 pendant 1 min) ou attendre l\'éclaircie (×1,4 pendant 3 min) ?', scene: 'Ciel coupé en deux au-dessus de {ligne} : soleil d\'un côté, rideau de pluie de l\'autre ; pilote qui consulte sa tablette', acts: { ok: 'Partir maintenant', alt: 'Attendre l\'éclaircie', no: 'Plus tard' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a === 'ok') { runFor(c, now, 60); evM(S, c, 'r', 2, 60, c.i, now); return { xp: 20, txt: 'Décollage avant le grain' }; } if (a === 'alt') { runFor(c, now, 180); evM(S, c, 'r', 1.4, 180, c.i, now); return { xp: 20, txt: 'Patience récompensée' }; } return false; } }, 5),
  ev71({ id: 'peur', tone: 'choice', w: 1, title: 'Passagère inquiète', text: 'Une passagère a peur de voler vers {ligne}. La faire rassurer par la pilote (ligne ×1,5 pendant 2 min) ou lui offrir une visite de la base avec l\'hôtesse d\'escale (recettes ×1,6 pendant 2 min) ?', scene: 'Dame âgée serrant son sac près de l\'aire {ligne}, pilote accroupie qui lui montre le casque', acts: { ok: 'La rassurer', alt: 'Visite de la base', no: 'Plus tard' }, pick: 'rand',
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; },
    act(S, c, b, a, now) { if (a === 'no') return { txt: '' }; if (a === 'ok') { runFor(c, now, 120); evM(S, c, 'r', 1.5, 120, c.i, now); const p = pilotOf(S, b, c.i); if (p) { crewGainXp(S, p, 15); crewXpVis(S, p, 15, b.k, c.i); } return { xp: 25, txt: 'Elle a adoré : « Je reviendrai ! »' }; }
      if (a === 'alt') { runFor(c, now, 120); evM(S, c, 't', 1.6, 120, -1, now); return { xp: 20, txt: 'Balade panoramique au ras des vagues' }; } return false; } }, 6),
  ev71({ id: 'arcenciel', tone: 'pos', w: 0.9, title: 'Arc-en-ciel', text: 'Un arc-en-ciel au-dessus de {ligne} ! Touche-le dans les 15 s pour la photo : les passagers en raffolent (base ×1,5 pendant 2 min).', scene: 'Arc-en-ciel double au-dessus de l\'aire {ligne}, passagers qui lèvent leurs téléphones', acts: { tap: 'La photo !' }, pick: 'rand',
    start(S, c, b, now) { runFor(c, now, 15); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.done = 1; c.end = now + 500; evM(S, c, 'all', 1.5, 120, -1, now); c.pay = 1; return { xp: 30, txt: 'Photo de l\'année !' }; } }, 7),
  ev71({ id: 'nuitvip', tone: 'choice', w: 1.4, title: 'Vol de nuit aux chandelles', text: 'Un couple veut survoler {ligne} de nuit pour un anniversaire de mariage : {ligne} occupée 45 s, puis une belle prime.', scene: 'Couple en tenue de soirée près de l\'appareil illuminé de {ligne}, guirlandes sur l\'aire, ville scintillante', acts: { ok: 'Accepter', no: 'Refuser' }, pick: 'rand', c2: (S, b, now) => nightK(S, b.k, now) > 0.5,
    start(S, c, b, now) { c.st = 'offer'; c.exp = now + CFG.ev.accept * 1000; c.def = 'no'; },
    act: evMission('ok', 45), end(S, c, b) { if (!c.pay) return null; return { g: evPay(S, b, 12), xp: 40, txt: 'Un « oui » sous les étoiles' }; } }, 3),
  ev71({ id: 'pneu', tone: 'neg', w: 1, title: 'Patin de train à resserrer', text: 'La mécanicienne a repéré un jeu sur le train de {ligne} : touche l\'appareil 2 fois pour l\'aider (sinon la ligne patiente 40 s).', scene: 'Mécanicienne allongée sous l\'appareil de {ligne}, clé dynamométrique en main, caisse à outils ouverte', acts: { tap: 'Passer la clé (2)' }, need: 2, pick: 'rand',
    start(S, c, b, now) { const d = negDur(S, 40); runFor(c, now, d); evM(S, c, 'pause', 0, d, c.i, now); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.got++; if (c.got >= c.need) { c.done = 1; evClearM(S, c.uid); c.end = now + 500; const M = mxMech(S, b.k); if (M.id) { crewGainXp(S, M.id, 10); crewXpVis(S, M.id, 10, b.k, c.i); } return { xp: 25, txt: 'Serré au couple, merci !' }; } return { tap: c.got }; } }, 8),
  ev71({ id: 'candidate', tone: 'pos', w: 0.8, title: 'Candidature spontanée', text: 'Une jeune pilote passe la tête à la tour avec son CV. Touche-la pour l\'accueillir : toute l\'équipe de la base gagne de l\'expérience.', scene: 'Jeune femme en blouson d\'aviateur, CV à la main, au pied de la tour', acts: { tap: 'L\'accueillir' },
    start(S, c, b, now) { runFor(c, now, 45); },
    act(S, c, b, a, now) { if (a !== 'tap' || c.done) return false; c.done = 1; c.end = now + 500; if (S.crew) for (const id in S.crew) if (S.crew[id].bk === b.k) { crewGainXp(S, id, 20); crewXpVis(S, id, 20, b.k, -1); } if (S.rec71) S.rec71.day = ''; return { xp: 30, txt: 'Nouvelles candidatures reçues' }; } }, 9)
);
for (const d of EVD) if (!EVD_BY[d.id]) EVD_BY[d.id] = d;

// =====================================================================================================
// v7.1 : état, migration, tick, effets
// =====================================================================================================
// S.v71 = 1 ; S.v71o = {gd (objectif guide), fu (modèles annoncés), fuInit, lcd {ligne: fin du délai}, lb {ligne: bonus du prochain vol}} ;
// S.crewX {id: {look, nn, q, gen}} ; S.boss {n, title, look, set} ; S.rec71 {day, n, list} ; S.fleet71 {bk*10+i: modèle} ; S.bus71 {bk: bus} ; S.tripAcc ; S.ingFr
function v71Reg(S) { if (!S || !isObj(S.crewX)) return; for (const id in S.crewX) { const x = S.crewX[id]; if (isObj(x) && isObj(x.gen) && /^(r\d+|lp\d+_\d+[bcd]?r?)$/.test(id) && CFG.crewJobs[x.gen.job] && typeof x.gen.n === 'string') { x.gen.n = nameClean(x.gen.n, 'Recrue'); x.gen.bk = clamp(Math.floor(num(x.gen.bk, 0)), 0, BASES.length - 1); x.gen.bio = typeof x.gen.bio === 'string' ? x.gen.bio.slice(0, 160) : ''; if (typeof x.gen.spec !== 'string') x.gen.spec = ''; recruitReg(id, x.gen); } } }
function v71Fix(S) {
  S.v71 = 1;
  if (!isObj(S.v71o)) S.v71o = {}; const o = S.v71o; if (typeof o.gd !== 'string') o.gd = ''; if (!isObj(o.fu)) o.fu = {}; o.fuInit = o.fuInit ? 1 : 0; for (const k of ['lcd', 'lb']) { if (!isObj(o[k])) o[k] = {}; for (const x in o[k]) if (!Number.isFinite(+o[k][x])) delete o[k][x]; }
  if (!isObj(S.crewX)) S.crewX = {}; for (const id in S.crewX) { const x = S.crewX[id]; if (!isObj(x) || !CREW_BY[id]) { delete S.crewX[id]; continue; } if (!isObj(x.q)) x.q = {}; for (const q in x.q) if (!QUAL_BY[q]) delete x.q[q]; else x.q[q] = num(x.q[q], 1); if (x.look !== undefined && !lookOk(x.look)) delete x.look; else if (x.look) x.look = lookClean(x.look); if (x.nn !== undefined) { x.nn = nameClean(x.nn, ''); if (!x.nn) delete x.nn; } }
  if (!isObj(S.boss)) S.boss = { n: '', title: '', look: 0, set: 0 }; { const z = S.boss; z.n = typeof z.n === 'string' ? nameClean(z.n, '') : ''; z.title = typeof z.title === 'string' ? nameClean(z.title, '') : ''; z.look = lookOk(z.look) ? lookClean(z.look) : { skin: 2, hair: 1, hairColor: 2, outfit: 1, acc: 2 }; z.set = z.set ? 1 : 0; }
  if (!isObj(S.rec71)) S.rec71 = { day: '', n: 0, list: [] }; S.rec71.n = Math.max(0, Math.floor(num(S.rec71.n, 0))); if (typeof S.rec71.day !== 'string') S.rec71.day = ''; if (!Array.isArray(S.rec71.list) || S.rec71.list.some(c => !isObj(c) || typeof c.cid !== 'string' || !CFG.crewJobs[c.job])) { S.rec71.list = []; S.rec71.day = ''; }
  if (!isObj(S.fleet71)) S.fleet71 = {}; for (const k in S.fleet71) if (!FLEET_BY[S.fleet71[k]] || !(+k >= 0 && +k < BASES.length * 10)) delete S.fleet71[k];
  if (!isObj(S.bus71)) S.bus71 = {}; for (const k in S.bus71) if (!BUS_BY[S.bus71[k]] || !(+k >= 0 && +k < BASES.length)) delete S.bus71[k];
  S.tripAcc = clamp(num(S.tripAcc, 0), 0, 4); S.ingFr = clamp(num(S.ingFr, 0), 0, 0.999);
  for (const b of S.bases || []) if (b && b.mxTap !== undefined && !(Array.isArray(b.mxTap) && b.mxTap.length === MXK && b.mxTap.every(x => Number.isFinite(x)))) b.mxTap = Array(MXK).fill(0);
}
// ---------- v7.2 : minibus supprimé — conversion équitable d'une ancienne partie (une seule fois) ----------
// S.v72 = 1 ; S.v72r = {cash: [rendu par base], n: nombre de bases concernées}
const TUTO_MAP = [0, 1, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 8, 9]; // ancien index (24 étapes v7) → nouvel index
function v72Fix(S, tuOld) {
  if (!Array.isArray(S.bases)) return;
  for (const b of S.bases) { // à chaque chargement : état du minibus figé
    if (!b) continue; if (!Array.isArray(b.rs)) b.rs = Array(10).fill(0);
    for (let i = 0; i < 10; i++) { const x = fin(+b.rs[i] || 0); if (x > 0) b.ts = fin((+b.ts || 0) + x); b.rs[i] = 0; }
    if (isObj(b.sh)) { const l = fin(+b.sh.load || 0); if (l > 0) b.ts = fin((+b.ts || 0) + l); b.sh.load = 0; b.sh.st = 'idle'; b.sh.pos = -1; b.sh.run = 0; b.sh.stop = 0; b.sh.t = 0; }
    if (!(b.ts >= 0)) b.ts = 0;
    if (b.mxT && b.mxT[10] > 0) { b.mxN[10] = (b.mxN[10] || 0) + 1; b.mxT[10] = 0; b.mxS[10] = 0; b.mxK[10] = ''; b.mxA[10] = 0; }
    if (isObj(b.bo)) delete b.bo.s; if (isObj(b.cd)) delete b.cd.s;
  }
  if (S.v72) { if (S.bases.some(b => b && (b.ms || b.sl > 1))) for (const b of S.bases) if (b) { b.ms = 0; b.sl = 1; } return; }
  const cash = [0, 0, 0, 0, 0, 0]; let n = 0;
  S.bases.forEach((b, k) => {
    if (!b || k > 5) return; let g = 0;
    if (b.ms) g = fin(g + mgrCost('s', b, 0, S)); // chef du minibus : son prix est rendu
    const L = Math.max(1, Math.floor(+b.sl || 1));
    if (L > 1) { const lg = LG(CFG.scg), l = LG(CFG.baseF[b.k] * CFG.scc / (CFG.scg - 1)) + ((L - 1) * lg > 15 ? (L - 1) * lg : LG(Math.expm1((L - 1) * Math.log(CFG.scg)))); g = fin(g + (l >= LMAX ? MAXN : 10 ** l)); } // somme exacte des niveaux achetés
    b.ms = 0; b.sl = 1;
    if (g > 0 && b.open) { b.cash = fin((+b.cash || 0) + g); cash[k] = g; n++; }
  });
  if (Array.isArray(S.ct)) S.ct = S.ct.filter(c => !(c && c.t === 'lvl' && c.kind === 's')); // contrats « minibus » remplacés
  // tutoriel v7 en cours → repris à l'étape équivalente, sans re-verser les récompenses des étapes déjà faites
  if (S.tuto && !S.tuto.done && !S.tuto.skip && tuOld > 0) {
    const z = S.tuto, b0 = S.bases[0]; z.st = TUTO74[TUTO_MAP[Math.min(TUTO_MAP.length - 1, tuOld)] || 0] || 0; z.ev = 0; z.t0 = S.playT || 0;
    for (let g = 0; g < CFG.tuto.length && b0; g++) { const st = CFG.tuto[z.st]; if (!st || st.ack || !st.c || !st.c(S, b0)) break; z.st++; }
    if (z.st >= CFG.tuto.length) { z.done = 1; z.at = Date.now(); }
  }
  S.v72 = 1; S.v72r = { cash, n };
  if (n > 0) fx({ type: 'v72', refund: cash, n, txt: 'Le minibus a pris sa retraite : son prix et ses niveaux sont rendus en caisse', lvl: 2 });
}
// ---------- v7.4 : accueil passagers supprimé — conversion équitable d'une ancienne partie (une seule fois) ----------
// S.v74 = 1 ; S.v74r = {cash: [rendu par base], n: nombre de bases concernées}
const TUTO74 = [0, 1, 1, 2, 3, 4, 5, 5, 6, 7]; // index du tutoriel v7.2/v7.3 (10 étapes) → index v7.4 (8 étapes)
function tlRefund(b) { // somme exacte des niveaux d'accueil achetés (de 1 à b.tl)
  const L = Math.max(1, Math.floor(num(b.tl, 1))); if (!(L > 1)) return 0;
  const lg = LG(CFG.tcg), l = LG(CFG.baseF[b.k] * CFG.tcc / (CFG.tcg - 1)) + ((L - 1) * lg > 15 ? (L - 1) * lg : LG(Math.expm1((L - 1) * Math.log(CFG.tcg))));
  return l >= LMAX ? MAXN : fin(10 ** l);
}
function v74Fix(S, tu72) {
  if (!Array.isArray(S.bases)) return;
  if (S.v74) { for (const b of S.bases) if (b) { b.mt = 0; b.tl = 1; if (b.ts > 0) { b.cash = fin((+b.cash || 0) + b.ts); } b.ts = 0; b.trun = 0; b.tt = 0; if (isObj(b.bo)) delete b.bo.t; if (isObj(b.cd)) delete b.cd.t; } return; }
  const cash = [0, 0, 0, 0, 0, 0]; let n = 0;
  S.bases.forEach((b, k) => {
    if (!b || k > 5) return; let g = 0;
    if (b.mt) g = fin(g + mgrCost('t', b, 0, S)); // cheffe de l'accueil : son prix est rendu
    g = fin(g + tlRefund(b));                     // niveaux de l'accueil : tout l'argent investi est rendu
    const q = fin(Math.max(0, +b.ts || 0));      // passagers en file à l'accueil : encaissés
    b.mt = 0; b.tl = 1; b.ts = 0; b.trun = 0; b.tt = 0; if (isObj(b.bo)) delete b.bo.t; if (isObj(b.cd)) delete b.cd.t;
    if (b.open && g + q > 0) { b.cash = fin((+b.cash || 0) + g + q); if (q > 0) { b.earned = fin((+b.earned || 0) + q); S.life = fin((+S.life || 0) + q); } }
    if (g > 0 && b.open) { cash[k] = g; n++; }
  });
  if (Array.isArray(S.ct)) S.ct = S.ct.filter(c => !(c && c.t === 'lvl' && c.kind !== 'r')); // contrats « accueil » remplacés
  if (S.tuto && !S.tuto.done && !S.tuto.skip && tu72 >= 0) { // tutoriel v7.2/v7.3 en cours → étape équivalente, sans re-verser les récompenses
    const z = S.tuto, b0 = S.bases[0]; z.st = TUTO74[Math.min(TUTO74.length - 1, tu72)] || 0; z.ev = 0; z.t0 = S.playT || 0;
    if (tu72 === 1) award(S, 1, 'tuto'); if (tu72 === 6) grantX2(S, 30, 'tuto', Date.now()); // récompenses d'étapes déplacées : rien de perdu
    for (let g = 0; g < CFG.tuto.length && b0; g++) { const st = CFG.tuto[z.st]; if (!st || st.ack || !st.c || !st.c(S, b0)) break; z.st++; }
    if (z.st >= CFG.tuto.length) { z.done = 1; z.at = Date.now(); }
  }
  { const d = Math.floor(num(S.dripN, 0)); S.dripN = d >= 9 ? CFG.drip.length : d >= 7 ? d + 1 : Math.max(0, d); } // cadeaux de première session : deux de plus en v7.4 (index décalés)
  S.v74 = 1; S.v74r = { cash, n };
  if (n > 0) fx({ type: 'v74', refund: cash, n, txt: 'L\'accueil passagers a fermé ses portes : sa cheffe et ses niveaux sont rendus en caisse', lvl: 2 });
}
let v71T = 0;
function v71Tick(S, dt, now) {
  if (!S.v71 || !isObj(S.v71o)) v71Fix(S);
  v71T += dt; if (v71T < 2) return; v71T = 0;
  fleetUnlTick(S); guideTick(S);
  const o = S.v71o; for (const k in o.lcd) if (o.lcd[k] < now) delete o.lcd[k];
  for (const b of S.bases) if (b.open && b.mxTap) for (let k = 0; k < MXK; k++) if (!(b.mxT[k] > 0)) b.mxTap[k] = 0;
  // nuit : annonce discrète quand la nuit tombe sur la base affichée (prime de nuit)
  { const N = nightState(S, S.cur, now), key = S.cur + ':' + (N.night ? 1 : 0); if (o.nk !== key) { const was = o.nk; o.nk = key; if (was && N.night && was.split(':')[0] === String(S.cur)) fx({ type: 'nightPrime', bk: S.cur, primePct: N.primePct, primeTxt: N.primeTxt, qual: N.qual, hint: N.hint, lvl: 1 }); } }
  // binômes : annonce la première fois qu'un binôme se retrouve
  if (!o.pr) o.pr = {}; for (const p of pairState(S, S.cur)) if (p.on && !o.pr[p.a + p.b]) { o.pr[p.a + p.b] = 1; fx({ type: 'pair', a: p.a, b: p.b, n: p.n, an: p.an, bn: p.bn, mul: p.mul, lvl: 2 }); }
}
v71Trip = function (S, b, i, n) {
  if (b.k !== S.cur) return; const p = pilotOf(S, b, i); if (!p) return; const x = 0.5 * n * (b._inst ? 1.25 : 1); crewGainXp(S, p, x); crewXpVis(S, p, x, b.k, i);
};
// nuit : bonus des bases de la joueuse (base de nuit pour tous en v7.1, qualification = équipage qualifié ou ancienne qualification de base)
const NQC = { v: -1, m: null };
function nightBonusOf(S, b) { if (!S || !S.v71) return b.nvg ? CFG.nightBonus : 0; if (NQC.v !== bxV || NQC.S !== S) { NQC.v = bxV; NQC.S = S; NQC.m = {}; } let q = NQC.m[b.k]; if (q === undefined) q = NQC.m[b.k] = nightQualOk(S, b); return q ? CFG.nightBase + CFG.nightQual : CFG.nightBase; }

// équipe : liste enrichie (recrues, prénom choisi, apparence, grade, qualifications) — mêmes champs v6 + ajouts
const crewList0 = crewList;
crewList = function (S) { S = S || curS; const L = crewList0(S); const ids = {}; for (const x of L) ids[x.id] = 1;
  if (S && S.crew) for (const id in S.crew) if (!ids[id] && CREW_BY[id] && CREW_BY[id].gen) { const d = CREW_BY[id], m = S.crew[id]; L.push({ id, n: d.n, job: d.job, jobN: crewJobN(d), f: !!d.f, bk: d.bk, base: BASES[d.bk].n, at: m.bk, bio: d.bio, have: true, lv: m.lv, xp: m.xp, need: crewNeed(m.lv), how: 'Recrutement', bonus: CFG.crewBonus[d.job], gen: true }); }
  for (const x of L) { const m = S && S.crew && S.crew[x.id]; x.fat = m ? Math.round(m.fat || 0) : 0; x.rest = !!(m && m.rest); x.ln = m && m.ln >= 0 ? m.ln : -1; x.spec = x.job === 'pilote' && x.have ? specOf(S, x.id) : ''; x.specN = x.spec && CFG.specs[x.spec] ? CFG.specs[x.spec].n : ''; x.n0 = CREW_BY[x.id] ? CREW_BY[x.id].n : x.n; x.n = crewNm(S, x.id); x.look = crewLook(S, x.id); x.grade = crewGrade(x.id, Math.max(1, x.lv || 1)).n; x.quals = S && S.crewX && S.crewX[x.id] ? Object.keys(S.crewX[x.id].q || {}) : []; }
  return L; };
const crewGainXp0 = crewGainXp;
crewGainXp = function (S, id, n) { const m = S && S.crew && S.crew[id]; if (m && n > 0 && S.v71 && S.bases[m.bk] && S.bases[m.bk]._inst) n *= 1.25; const lv0 = m ? m.lv || 1 : 0; const r = crewGainXp0(S, id, n);
  if (m && S.v71 && (m.lv || 1) > lv0) { const d = crewDef(id), g0 = crewGrade(id, lv0, d), g1 = crewGrade(id, m.lv || 1, d); if (g1.at !== g0.at) { fx({ type: 'promo', id, n: crewNm(S, id), grade: g1.n, lv: m.lv, bk: m.bk, lvl: 3 }); logAdd(S, 'crew', crewNm(S, id) + ' devient ' + g1.n.toLowerCase(), m.bk); } }
  return r; };

// =====================================================================================================
// v7.5 : VUE D'ENSEMBLE (overview) · MEILLEUR ACHAT (bestBuy) · SUIVRE UN VOL (followSeen) · CONSIGNE D'ABSENCE (S.away)
//        MARCHÉ D'OCCASION (market, buyMarket, occList, occAssign) · ÉQUILIBRAGE DES PALES (bladeJob, bladeVib, bladeDone)
// Données : S.v75 = 1 (migrate) ; S.away ('cash'|'gold'|'crew') ; S.v75o = { fs, mk, occ, bj, bb }
// =====================================================================================================
CFG.away = {
  modes: {
    cash: { id: 'cash', label: 'Recettes', mul: 1, short: 'Recettes ×1', txt: 'Absence classique : les lignes avec chef rapportent normalement.' },
    gold: { id: 'gold', label: 'Lingots', mul: 0.7, short: 'Recettes ×0,7 · lingots', txt: 'Recettes ×0,7, mais une chance d\'1 lingot par tranche de 4 h d\'absence (2 au plus).' },
    crew: { id: 'crew', label: 'Équipage', mul: 0.8, short: 'Recettes ×0,8 · XP', txt: 'Recettes ×0,8, mais l\'équipage s\'entraîne : de l\'XP pour chaque membre pendant l\'absence.' }
  },
  order: ['cash', 'gold', 'crew'], goldP: 0.5, goldEvery: 4 * 3600, goldMax: 2, crewXp: 0.1 // XP par seconde d'absence (plafonnée comme le gain) et par membre
};
CFG.follow = { secs: 30 };
CFG.market = { n: 3, secs: { A: 1500, B: 1000, C: 600 }, mul: { A: 1.3, B: 1.2, C: 1.1 }, stateN: { A: 'Très bon état', B: 'Bon état', C: 'État d\'usage' },
  hours: { A: [300, 2500], B: [2500, 7000], C: [7000, 14000] }, gold: { A: 18, B: 14, C: 10 }, rareP: 0.5, floor: 2000 };
CFG.blade = { tries: 3, step: 2, dur: 2 * 3600, base: 1.1, q: 0.2, xp: [10, 30], gap: 1800, colors: ['rouge', 'bleue', 'jaune'] };
const MK_ORIGIN = [
  'Ancien appareil d\'une école de pilotage près de Toulouse',
  'A servi six saisons au travail aérien dans les Pyrénées (pose de pylônes)',
  'Revient d\'une petite compagnie de vols panoramiques au-dessus des gorges du Verdon',
  'Ex-appareil d\'un aéroclub breton, toujours rentré au hangar',
  'A traité les vignes en Champagne au printemps et filmé des courses l\'été',
  'A assuré la desserte des îles du Ponant pendant huit ans',
  'Utilisé pour la surveillance des lignes électriques dans le Massif central',
  'A ravitaillé des refuges de haute montagne au-dessus de Chamonix',
  'Racheté à un propriétaire privé qui ne volait que l\'été',
  'Ancien appareil de prises de vue aériennes pour le cinéma',
  'A fait la lutte contre les feux de forêt en Provence, seau sous élingue',
  'Ex-appareil de transport de chantier sur les barrages alpins',
  'A servi au relevé topographique des côtes de Corse',
  'Ancien appareil d\'instruction au vol en montagne à Gap'
];
const MK_DETAIL = {
  A: ['carnet de route impeccable, turbine à faible potentiel consommé', 'grande visite faite l\'an dernier, pales neuves', 'peinture d\'origine sans un éclat, avionique refaite', 'toutes les consignes de navigabilité appliquées, dossier complet'],
  B: ['quelques rayures sur les capots, mécanique saine', 'visite 500 h à prévoir dans 80 h', 'sellerie fatiguée mais moteur révisé', 'boîte de transmission principale échangée il y a 600 h'],
  C: ['turbine à mi-potentiel, vibrations à reprendre', 'corrosion légère sur le train, traitée', 'beaucoup d\'heures en atmosphère saline, sans défaut relevé', 'verrière rayée, à prévoir à la prochaine visite']
};
function v75o(S) {
  if (!isObj(S.v75o)) S.v75o = {}; const o = S.v75o;
  if (!isObj(o.fs)) o.fs = {};
  if (!isObj(o.mk)) o.mk = {}; if (typeof o.mk.week !== 'string') o.mk.week = ''; if (!isObj(o.mk.sold)) o.mk.sold = {}; if (!Array.isArray(o.mk.items)) o.mk.items = [];
  if (!Array.isArray(o.occ)) o.occ = [];
  if (!isObj(o.bj)) o.bj = {}; const j = o.bj;
  if (!Array.isArray(j.day)) j.day = []; j.day = BASES.map((x, k) => typeof j.day[k] === 'string' ? j.day[k] : '');
  if (!Array.isArray(j.mx)) j.mx = []; j.mx = BASES.map((x, k) => Array.isArray(j.mx[k]) ? j.mx[k] : null);
  if (!Array.isArray(j.t)) j.t = []; j.t = BASES.map((x, k) => Math.max(0, num(j.t[k], 0)));
  if (!isObj(j.pend)) j.pend = {}; j.n = Math.max(0, Math.floor(num(j.n, 0)));
  if (!Array.isArray(o.bb)) o.bb = [];
  return o;
}
const OCC_ST = { A: 1, B: 1, C: 1 };
// v7.6 : accueil améliorable (b.acc). Première migration : tout le monde repart du niveau 0 (nouveau système, rien n'est remboursé ni repris).
function v76Fix(S) {
  if (!isObj(S) || !Array.isArray(S.bases)) return;
  const first = !S.v76;
  for (const b of S.bases) if (isObj(b)) { const v = Math.floor(+b.acc); b.acc = first || !(v > 0) ? 0 : Math.min(v, CFG.maxLevel); }
  S.v76 = 1; bxV++;
}
function v75Fix(S) {
  if (!isObj(S) || !Array.isArray(S.bases)) return;
  const first = !S.v75; S.away = CFG.away.modes[S.away] ? S.away : 'cash';
  const o = v75o(S), j = o.bj;
  for (const key in o.fs) if (!(+key >= 0 && +key < BASES.length * 10) || !o.fs[key]) delete o.fs[key]; else o.fs[key] = 1;
  for (const id in o.mk.sold) if (!o.mk.sold[id]) delete o.mk.sold[id]; else o.mk.sold[id] = 1;
  o.mk.items = o.mk.items.filter(x => isObj(x) && typeof x.id === 'string' && FLEET_BY[x.model] && OCC_ST[x.state] && (x.cur === 'cash' || x.cur === 'gold')).slice(0, CFG.market.n);
  for (const x of o.mk.items) { x.hours = Math.max(0, Math.floor(num(x.hours, 0))); x.secs = Math.max(1, num(x.secs, 600)); x.gold = Math.max(1, Math.floor(num(x.gold, 10))); if (typeof x.reg !== 'string') x.reg = 'F-HAAA'; if (typeof x.story !== 'string') x.story = ''; }
  if (o.mk.items.length !== CFG.market.n) { o.mk.items = []; o.mk.week = ''; o.mk.sold = {}; }
  const uids = {};
  o.occ = o.occ.filter(x => isObj(x) && typeof x.uid === 'string' && !uids[x.uid] && (uids[x.uid] = 1) && FLEET_BY[x.model] && OCC_ST[x.state]);
  for (const x of o.occ) { x.bk = clamp(Math.floor(num(x.bk, 0)), 0, BASES.length - 1); x.i = Math.floor(num(x.i, -1)); if (!(x.i >= 0 && x.i < 10)) x.i = -1; x.mul = clamp(num(x.mul, CFG.market.mul[x.state]), 1, 1.3);
    x.hours = Math.max(0, Math.floor(num(x.hours, 0))); if (typeof x.reg !== 'string') x.reg = 'F-HAAA'; if (typeof x.story !== 'string') x.story = ''; }
  { const seen = {}; for (const x of o.occ) if (x.i >= 0) { const key = x.bk * 10 + x.i; if (seen[key]) x.i = -1; else seen[key] = 1; } } // une seule occasion par ligne
  j.day = j.day.map(d => (typeof d === 'string' ? d : '')); j.t = j.t.map(t => Math.max(0, num(t, 0)));
  j.mx = j.mx.map(a => (Array.isArray(a) ? a.slice(0, 10).map(v => Math.max(0, num(v, 0))) : null));
  for (const key in j.pend) { const p = j.pend[key]; if (!isObj(p) || !(+key >= 0 && +key < BASES.length) || !(p.i >= 0 && p.i < 10) || !Array.isArray(p.offs) || p.offs.length !== 3 || p.offs.some(v => !Number.isFinite(+v))) delete j.pend[key];
    else { p.k = +key; p.i = Math.floor(p.i); p.t = num(p.t, 0); p.why = p.why === 'visit' ? 'visit' : 'day'; p.offs = p.offs.map(v => clamp(+v, -40, 40)); } }
  o.bb = o.bb.filter(e => isObj(e) && e.bk >= 0 && e.bk < BASES.length && e.i >= 0 && e.i < 10 && Number.isFinite(+e.until) && Number.isFinite(+e.mul)).map(e => ({ bk: Math.floor(e.bk), i: Math.floor(e.i), mul: clamp(+e.mul, 1, 1.3), until: +e.until })).slice(-20);
  if (first) S.bases.forEach((b, k) => { if (b && Array.isArray(b.mxN)) j.mx[k] = b.mxN.slice(0, 10).map(v => Math.max(0, num(v, 0))); }); // les visites passées ne déclenchent rien
  S.v75 = 1; bxV++;
}
// ---------- bonus dans bx : occasion affectée (permanent), équilibrage des pales (temporaire) ----------
function occApply(S, b, x) { const o = S && S.v75o; if (!o || !Array.isArray(o.occ) || !o.occ.length) return;
  for (const c of o.occ) if (c && c.bk === b.k && c.i >= 0 && c.i < 10 && b.rl[c.i] && !rareFor(S, b.k, c.i) && fleetGet(S, b.k, c.i) === c.model && c.mul >= 1) x.r[c.i] *= c.mul; }
function bladeApply(S, b, x, now) { const o = S && S.v75o; if (!o || !Array.isArray(o.bb) || !o.bb.length) return;
  for (const e of o.bb) if (e && e.bk === b.k && e.until > now && e.i >= 0 && e.i < 10 && e.mul >= 1) x.r[e.i] *= e.mul; }

// ---------- A. Vue d'ensemble ----------
let OVC = null;
function overview(S, now) {
  S = S || curS; now = now || Date.now(); if (!S || !Array.isArray(S.bases)) return [];
  if (OVC && OVC.S === S && OVC.v === bxV && OVC.cur === S.cur && Math.abs(now - OVC.t) < 500) return OVC.r;
  const nb = nextBaseInfo(S), E = S.ev && S.ev.cur, A = S.sar && S.sar.cur, out = [];
  for (let k = 0; k < BASES.length; k++) {
    const b = S.bases[k], open = !!(b && b.open); let income = 0;
    if (open) { income = fin(rates(S, b, now).income); if (!(income >= 0)) income = 0; }
    let ev = false, evTxt = '';
    if (open && E && E.bk === k) { ev = true; evTxt = typeof E.title === 'string' ? E.title : 'Événement en cours'; }
    else if (open && A && A.bk === k) { ev = true; evTxt = 'Alerte secours'; }
    let why = '', can = false, next = false;
    if (!open) {
      next = !!(nb && nb.k === k);
      if (next) { can = !!nb.ok && canOpenBase(S, k); why = !nb.dayOk ? 'Ouvre à J' + nb.dayNeed : nb.why || 'Prête à ouvrir'; }
      else why = 'Après ' + BASES[Math.max(0, k - 1)].n;
    }
    const N = nightState(S, k, now);
    out.push({ k, name: BASES[k].n, open, cur: S.cur === k, income, incomeTxt: eur(income) + '/s', ev, evTxt, why, can, next, pres: open ? b.pres || 0 : 0, night: !!(N && N.night), hhmm: (N && N.hhmm) || '' });
  }
  OVC = { S, v: bxV, cur: S.cur, t: now, r: out }; return out;
}

// ---------- n°80. Meilleur achat ----------
function bestBuy(S, b) {
  S = S || curS; if (!S || !Array.isArray(S.bases)) return null; if (b === undefined || b === null) b = S.cur; if (!isObj(b)) b = S.bases[Math.floor(+b)]; if (!b || !b.open) return null;
  const cash = fin(+b.cash || 0); if (!(cash > 0)) return null;
  const ref = Date.now() + 1e12, rate = i => { const r = route(S, b, i, ref); return r ? fin(r.rate) : 0; };
  let best = null;
  const take = (kind, i, n, gain, cost) => { if (!(gain > 0) || !(cost > 0) || !(cost <= cash) || cost >= MAXN) return; const ratio = gain / cost; if (!(ratio > 0) || !Number.isFinite(ratio)) return; if (!best || ratio > best.ratio) best = { kind, i, n, gain, cost, ratio }; };
  for (let i = 0; i < 10; i++) {
    const L = b.rl[i]; if (!L) continue; const r0 = rate(i);
    const tryLv = n => { if (!(n >= 1) || L + n > CFG.maxLevel) return; const c = lvlCost('r', b, i, n); if (!(c <= cash)) return; b.rl[i] = L + n; let r1 = 0; try { r1 = rate(i); } finally { b.rl[i] = L; } take('line', i, n, fin(r1 - r0), c); };
    tryLv(1); const m = nextTier(L, CFG.mile) - L; if (m > 1 && m <= 400) tryLv(m);
    if (!b.mr[i]) take('mgr', i, 1, r0, mgrCost('r', b, i, S));
  }
  const j = openRoutes(b); if (j < 10 && j < maxRoutes(b) && !b.rl[j] && (j === 0 || b.rl[j - 1])) { const c = routeOpenCost(b, j); if (c <= cash) { b.rl[j] = 1; bxV++; let r1 = 0; try { r1 = rate(j); } finally { b.rl[j] = 0; bxV++; } take('open', j, 1, r1, c); } }
  if (!best) return null;
  best.pay = best.ratio > 0 ? Math.min(1e9, 1 / best.ratio) : 1e9; best.bk = b.k;
  best.txt = (best.kind === 'line' ? 'Niv. +' + best.n : best.kind === 'mgr' ? 'Chef' : 'Ouvrir') + ' ' + lineN(b.k, best.i) + ' : +' + eur(best.gain) + '/s';
  return best;
}

// ---------- n°14. Suivre un vol ----------
function followSeen(S, k, i) {
  S = S || curS; if (!S || !Array.isArray(S.bases)) return false; k = Math.floor(+k); i = Math.floor(+i);
  const b = S.bases[k]; if (!b || !b.open || !(i >= 0 && i < 10) || !b.rl[i]) return false;
  const o = v75o(S), key = k * 10 + i; if (o.fs[key]) return false; o.fs[key] = 1;
  let inc = fin(rates(S, b).income); if (!(inc > 0)) inc = fin(refIncome(S, b)); const amount = inc > 0 ? addCash(S, b, fin(inc * CFG.follow.secs)) : 0;
  cnt(S, 'follow', 1); fx({ type: 'follow', bk: k, i, amount, n: lineN(k, i), lvl: 1 }); return true;
}

// ---------- n°1. Consigne d'absence ----------
function awayInfo(S) {
  S = S || curS; const mode = S && CFG.away.modes[S.away] ? S.away : 'cash', M = CFG.away.modes[mode];
  return { mode, label: M.label, short: M.short, txt: M.txt, mul: M.mul, modes: CFG.away.order.map(id => { const x = CFG.away.modes[id]; return { id, label: x.label, short: x.short, txt: x.txt, mul: x.mul, cur: id === mode }; }) };
}
function setAway(S, mode) { S = S || curS; if (!S || !CFG.away.modes[mode]) return false; if (S.away !== mode) { S.away = mode; fx({ type: 'awaySet', mode, label: CFG.away.modes[mode].label, lvl: 0 }); } return true; }
const offline0 = offline;
offline = function (S, sec, now) {
  const res = offline0(S, sec, now); if (!S || !res) return res;
  const mode = CFG.away.modes[S.away] ? S.away : 'cash', M = CFG.away.modes[mode], mul = M.mul;
  if (mul !== 1) { let total = 0, totL = -Infinity, best = -1, bestG = 0;
    for (const o of res.gains) { o.amount = fin(o.amount * mul); o.rate = fin(o.rate * mul); total = fin(total + o.amount); totL = lgAdd(totL, o.amount); if (o.amount > bestG) { bestG = o.amount; best = o.k; } }
    res.total = total; res.totL = totL; res.best = best;
    res.text = res.gains.map(o => o.n + ' : ' + fmt(o.trips) + ' vols, +' + eur(o.amount) + (o.part < 1 ? ' (à mi-régime)' : '')); }
  const asked = Math.max(0, num(res.asked, 0)); let ing = 0, xp = 0, txt = '';
  if (mode === 'gold') {
    const n = Math.min(CFG.away.goldMax, Math.floor(asked / CFG.away.goldEvery)), seed = num(S.last, 0);
    for (let t = 0; t < n; t++) if ((seed > 0 ? hash01('away' + seed + ':' + t) : Math.random()) < CFG.away.goldP) ing++;
    txt = n < 1 ? 'Consigne « Lingots » : absence trop courte (4 h par chance de lingot)' : ing > 0 ? 'Consigne « Lingots » : ' + ing + (ing > 1 ? ' lingots trouvés' : ' lingot trouvé') : 'Consigne « Lingots » : pas de lingot cette fois';
  } else if (mode === 'crew') {
    const nCrew = S.crew ? Object.keys(S.crew).length : 0; xp = Math.floor(CFG.away.crewXp * Math.max(0, num(res.sec, 0)));
    txt = nCrew && xp > 0 ? 'Consigne « Équipage » : +' + fmt(xp, { grp: true }) + ' XP pour chaque membre' : 'Consigne « Équipage » : personne à entraîner';
    if (!nCrew) xp = 0;
  } else txt = 'Consigne « Recettes » : gain normal';
  res.away = { mode, label: M.label, mul, ing, xp, txt };
  return res;
};
const applyOffline0 = applyOffline;
applyOffline = function (S, res, mul) {
  const r = applyOffline0(S, res, mul) || { mx: [] };
  if (S && res && isObj(res.away)) {
    if (!res.awayDone) { res.awayDone = 1; const A = res.away;
      if (A.ing > 0) award(S, Math.min(CFG.away.goldMax, Math.floor(A.ing)), 'away');
      if (A.xp > 0 && S.crew) for (const id in S.crew) crewGainXp(S, id, A.xp);
      if (A.ing > 0 || A.xp > 0) fx({ type: 'away', mode: A.mode, ing: A.ing, xp: A.xp, txt: A.txt, lvl: 1 }); }
    r.away = Object.assign({}, res.away);
  }
  return r;
};

// ---------- n°26. Marché d'occasion ----------
function mkWeek(now) { now = num(now, Date.now()); let off = new Date(now).getTimezoneOffset(); if (!Number.isFinite(off)) off = 0; const loc = now - off * 60000, W = isoWeek(loc); return { key: W.key, seed: W.y * 100 + W.w, next: Math.max(0, W.end - loc) }; }
const mkRng = (seed, s) => hash01('mk' + seed + ':' + s);
function mkGen(S, W) {
  const C = CFG.market, unl = CFG.fleet.filter(F => unlOk(S, F.unl)), lock = CFG.fleet.find(F => !unlOk(S, F.unl)), items = [], used = {};
  const bk = S.cur, types = (CFG.missions[bk] || []).map(m => m[0]);
  const fitsBase = F => types.some(t => F.ok.indexOf(t) >= 0);
  for (let n = 0; n < C.n; n++) {
    const r = s => mkRng(W.seed, n + ':' + s); let F = null, gold = false;
    if (n === C.n - 1 && lock && r('rare') < C.rareP) { F = lock; gold = true; }
    if (!F) { let pool = unl.filter(x => !used[x.id] && fitsBase(x)); if (!pool.length) pool = unl.filter(x => !used[x.id]); if (!pool.length) pool = unl.length ? unl : [CFG.fleet[0]];
      F = pool[Math.min(pool.length - 1, Math.floor(Math.pow(r('m'), 0.7) * pool.length))]; }
    used[F.id] = 1;
    const st = gold ? (r('s') < 0.6 ? 'A' : 'B') : ['A', 'B', 'B', 'C', 'C'][Math.min(4, Math.floor(r('s') * 5))], H = C.hours[st];
    const hours = Math.round((H[0] + r('h') * (H[1] - H[0])) / 10) * 10;
    let reg = 'F-H'; for (let q = 0; q < 3; q++) reg += String.fromCharCode(65 + Math.floor(r('reg' + q) * 26) % 26);
    const story = MK_ORIGIN[Math.floor(r('o') * MK_ORIGIN.length) % MK_ORIGIN.length] + ' ; ' + MK_DETAIL[st][Math.floor(r('d') * MK_DETAIL[st].length) % MK_DETAIL[st].length] + '.';
    items.push({ id: W.key + '-' + n, model: F.id, state: st, hours, reg, story, cur: gold ? 'gold' : 'cash', secs: C.secs[st] * (0.85 + 0.3 * r('p')), gold: C.gold[st] });
  }
  return items;
}
function market(S, now) {
  S = S || curS; now = num(now, Date.now()); const W = mkWeek(now);
  if (!S || !Array.isArray(S.bases)) return { week: W.key, next: W.next, nextTxt: '', bk: 0, open: false, why: '', items: [] };
  const o = v75o(S), mk = o.mk, bk = S.cur, b = S.bases[bk];
  if (mk.week !== W.key || mk.items.length !== CFG.market.n) { mk.week = W.key; mk.sold = {}; mk.items = mkGen(S, W); }
  const open = !S.tuto || !!S.tuto.done || !!S.tuto.skip, inc = Math.max(0, fin(refIncome(S, b))), floor = CFG.baseF[bk] * CFG.market.floor;
  const types = (CFG.missions[bk] || []).map(m => m[0]);
  const items = mk.items.map(x => {
    const F = FLEET_BY[x.model], gold = x.cur === 'gold', price = gold ? x.gold : fin(Math.max(floor, inc * x.secs)), sold = !!mk.sold[x.id];
    const fits = []; for (let i = 0; i < 10; i++) if (b.rl[i] && F.ok.indexOf(types[i]) >= 0) fits.push(i);
    const have = gold ? (S.ing || 0) : (b.cash || 0), can = open && !sold && have >= price;
    const why = sold ? 'Vendu' : !open ? 'Après le tutoriel' : have < price ? (gold ? 'Il manque ' + fmt(Math.ceil(price - have)) + ' lingots' : 'Il manque ' + eur(price - have)) : !fits.length ? 'Aucune ligne adaptée ici : il attendra au hangar' : '';
    return { id: x.id, model: x.model, n: F.n, short: F.short, reg: x.reg, hours: x.hours, hoursTxt: fmt(x.hours, { grp: true }) + ' h', state: x.state, stateN: CFG.market.stateN[x.state], mul: CFG.market.mul[x.state], mulTxt: fmtX(CFG.market.mul[x.state]),
      story: x.story, price, priceTxt: gold ? fmt(price) + (price > 1 ? ' lingots' : ' lingot') : eur(price), cur: x.cur, sold, can, why, fits, locked: !unlOk(S, F.unl) };
  });
  return { week: W.key, next: W.next, nextTxt: 'Nouveaux appareils lundi (dans ' + durTxt(W.next / 1000) + ')', bk, open, why: open ? '' : 'Après le tutoriel', items };
}
function occPlace(S, c, bk, i) { // pose l'occasion c sur la ligne i (sans contrôle de déblocage : l'appareil est à nous)
  const o = v75o(S); for (const x of o.occ) if (x !== c && x.bk === bk && x.i === i) x.i = -1;
  const r = rareFor(S, bk, i); if (r) rareAssign(S, r.id, -1, -1);
  if (!isObj(S.fleet71)) S.fleet71 = {}; S.fleet71[fleetKey(bk, i)] = c.model; c.bk = bk; c.i = i; bxV++;
}
function buyMarket(S, id) {
  S = S || curS; if (!S || typeof id !== 'string') return false; const M = market(S), x = M.items.find(y => y.id === id); if (!x || !x.can) return false;
  const b = S.bases[S.cur]; if (x.cur === 'gold') { if (!((S.ing || 0) >= x.price)) return false; S.ing = Math.max(0, S.ing - x.price); } else { if (!(b.cash >= x.price)) return false; b.cash = fin(b.cash - x.price); }
  const o = v75o(S), raw = o.mk.items.find(y => y.id === id); o.mk.sold[id] = 1;
  const c = { uid: id, model: x.model, n: x.n, reg: x.reg, state: x.state, mul: x.mul, hours: x.hours, story: x.story, bk: b.k, i: -1 }; o.occ.push(c);
  // meilleure ligne compatible : celle où l'appareil gagne le plus par rapport à l'actuel (jamais moins bien)
  let bi = -1, bg = 0, br = -1; const types = (CFG.missions[b.k] || []).map(m => m[0]), ref = Date.now() + 1e12;
  for (const i of x.fits) { if (rareFor(S, b.k, i) || o.occ.some(y => y !== c && y.bk === b.k && y.i === i && fleetGet(S, b.k, i) === y.model)) continue;
    const cur = fleetMul(fleetGet(S, b.k, i), types[i]), nw = fleetMul(x.model, types[i]) * x.mul, g = nw / cur; if (g < 1) continue; const rt = (route(S, b, i, ref) || { rate: 0 }).rate;
    if (g > bg + 1e-9 || (Math.abs(g - bg) <= 1e-9 && rt > br)) { bi = i; bg = g; br = rt; } }
  if (bi >= 0) occPlace(S, c, b.k, bi);
  bxV++; cnt(S, 'occ', 1); addXp(S, 20); if (raw) raw.bought = 1;
  fx({ type: 'market', id, model: x.model, n: x.n, reg: x.reg, bk: b.k, i: bi, mul: x.mul, lvl: 2 });
  logAdd(S, 'fleet', 'Occasion achetée : ' + x.n + ' ' + x.reg + (bi >= 0 ? ' (' + lineN(b.k, bi) + ')' : ' (au hangar)'), b.k);
  return true;
}
function occList(S, bk) {
  S = S || curS; if (!S || !Array.isArray(S.bases)) return []; const o = v75o(S), all = bk === undefined || bk === null || bk === -1; if (!all) bk = bkOf(S, bk);
  return o.occ.filter(c => all || c.bk === bk).map(c => ({ uid: c.uid, model: c.model, n: c.n || (FLEET_BY[c.model] || {}).n || '', reg: c.reg, state: c.state, stateN: CFG.market.stateN[c.state], mul: c.mul, mulTxt: fmtX(c.mul), hours: c.hours, bk: c.bk, i: c.i,
    line: c.i >= 0 ? lineN(c.bk, c.i) : '', on: c.i >= 0 && !!(S.bases[c.bk] && S.bases[c.bk].rl[c.i]) && !rareFor(S, c.bk, c.i) && fleetGet(S, c.bk, c.i) === c.model, story: c.story }));
}
function occAssign(S, uid, bk, i) {
  S = S || curS; if (!S || !Array.isArray(S.bases)) return false; const o = v75o(S), c = o.occ.find(x => x.uid === uid); if (!c) return false;
  bk = Math.floor(+bk); i = Math.floor(+i); if (bk !== c.bk) return false; const b = S.bases[bk];
  if (i === -1) { c.i = -1; bxV++; return true; }
  if (!b || !b.open || !(i >= 0 && i < 10) || !b.rl[i] || FLEET_BY[c.model].ok.indexOf(missionType(bk, i)) < 0) return false;
  occPlace(S, c, bk, i); fx({ type: 'fleet', bk, i, id: c.model, n: c.n, mul: fleetMul(c.model, missionType(bk, i)), occ: c.uid, lvl: 1 }); return true;
}
// modèles : une occasion achetée débloque son modèle pour sa base
const fleetModels0 = fleetModels;
fleetModels = function (S, bk, i) { const out = fleetModels0(S, bk, i); S = S || curS; const o = S && S.v75o; if (!o || !Array.isArray(o.occ) || !o.occ.length) return out; const k = bkOf(S, bk);
  for (const m of out) if (!m.rare && o.occ.some(c => c.bk === k && c.model === m.id)) { m.occ = true; if (!m.unl) { m.unl = true; m.lockTxt = ''; } } return out; };
const fleetSet0 = fleetSet;
fleetSet = function (S, bk, i, id) { S = S || curS; const ok = fleetSet0(S, bk, i, id); if (!ok || !S || !S.v75o) return ok; const k = bkOf(S, bk), j = Math.floor(+i), o = S.v75o;
  for (const c of o.occ) if (c.bk === k && c.i === j && c.model !== id) c.i = -1; // l'occasion retourne au hangar
  if (!o.occ.some(c => c.bk === k && c.i === j)) { const c = o.occ.find(x => x.bk === k && x.i < 0 && x.model === id); if (c) c.i = j; }
  bxV++; return ok; };


// ---------- v7.7 Boutique 6 onglets : bâtiments de base, pièces, achat d'hélico ----------
// Niveaux SANS plafond partout : prix géométrique, effet chiffré qui continue modestement,
// visuel incrémental à chaque niveau (rendu : marques + cycle de prestige tous les 10 niveaux).
const baseUpLv = (b, id) => { const v = b && b.bup ? Math.floor(+b.bup[id]) : 0; return v > 0 ? v : 0; };
function baseUpCost(S, id, bk) { const u = CFG.baseUp.find(x => x.id === id); if (!u) return Infinity;
  if (bk === undefined || bk === null) bk = S.cur; const b = S.bases[Math.floor(+bk)]; if (!b) return Infinity;
  return fin(Math.max(1500 * CFG.baseF[b.k], refIncome(S, b) * u.sec) * u.g ** baseUpLv(b, id)); }
function baseUpList(S, bk) { S = S || curS; if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk); const b = S.bases[bk];
  return CFG.baseUp.map(u => { const L = baseUpLv(b, u.id), cost = baseUpCost(S, u.id, bk);
    return { id: u.id, n: u.n, d: u.d, lvl: L, cost, can: !!(b && b.open && b.cash >= cost) }; }); }
function baseUpBuy(S, id, bk) { S = S || curS; if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk);
  const b = S.bases[bk], u = CFG.baseUp.find(x => x.id === id); if (!b || !b.open || !u) return false;
  const c = baseUpCost(S, id, bk); if (!(b.cash >= c)) return false;
  b.cash = fin(b.cash - c); if (!isObj(b.bup)) b.bup = {}; b.bup[id] = baseUpLv(b, id) + 1;
  S.buys = (S.buys || 0) + 1; bxV++; cnt(S, 'baseUp', 1); addXp(S, 10 * Math.min(b.bup[id], 100));
  fx({ type: 'baseUp', id, bk, L: b.bup[id], lvl: 1 }); return true; }
// effets chiffrés des bâtiments (par base) et des nouvelles pièces (toutes bases), dans bx
function shopExtApply(S, b, x) {
  const bu = id => baseUpLv(b, id), up = id => upL(S, id);
  x.all *= (1 + 0.04 * bu('term')) * (1 + 0.025 * bu('park')) * (1 + 0.02 * bu('solaire')) * (1 + 0.01 * bu('hang')) * (1 + 0.02 * up('filter'));
  x.spd *= (1 + 0.03 * bu('tour')) * (1 + 0.02 * up('radar'));
  x.vip *= (1 + 0.08 * bu('light')) * (1 + 0.1 * up('seat'));
  x.sar *= (1 + 0.1 * bu('secours')) * (1 + 0.12 * up('winch')) * (1 + 0.05 * up('cam'));
  x.cost *= 0.97 ** bu('fuel');
  const hook = up('hook'), fl = up('float'), sk = up('ski'), cam = up('cam');
  if (hook || fl || sk || cam) for (let i = 0; i < 10; i++) { if (!b.rl[i]) continue; const t = missionType(b.k, i);
    if (hook && t === 'cargo') x.r[i] *= 1 + 0.06 * hook;
    if (fl && (t === 'offshore' || t === 'sar')) x.r[i] *= 1 + 0.05 * fl;
    if (sk && (t === 'ski' || t === 'mount')) x.r[i] *= 1 + 0.06 * sk;
    if (cam && t === 'med') x.r[i] *= 1 + 0.05 * cam; }
}
// Achat hélico : catalogue de modèles achetés directement (lingots). L'appareil acheté est neuf
// (état A, +15 % sur sa ligne), affecté à la meilleure ligne compatible, et débloque son modèle
// pour la base — exactement comme une occasion possédée (même stock S.v75o.occ, aucun bonus perdu).
const MODEL_PRICE = { mono5: 25, mono7: 40, bi8: 55, ems: 70, bi12: 80, alt: 65, sar: 75, heavy19: 120, vip: 95, ecole2: 18, cargoBi: 85, grandTour: 90 };
const MODEL_MUL = 1.15; // bonus de l'appareil acheté sur sa ligne
function modelTarget(S, b, model, mul) { // meilleure ligne compatible libre (jamais moins bien), -1 = hangar
  const o = v75o(S), types = (CFG.missions[b.k] || []).map(m => m[0]), ref = Date.now() + 1e12;
  let bi = -1, bg = 0, br = -1;
  for (let i = 0; i < 10; i++) { if (!b.rl[i] || FLEET_BY[model].ok.indexOf(types[i]) < 0) continue;
    if (rareFor(S, b.k, i) || o.occ.some(y => y.bk === b.k && y.i === i && fleetGet(S, b.k, i) === y.model)) continue;
    const cur = fleetMul(fleetGet(S, b.k, i), types[i]), nw = fleetMul(model, types[i]) * mul, g = nw / cur; if (g < 1) continue;
    const rt = (route(S, b, i, ref) || { rate: 0 }).rate;
    if (g > bg + 1e-9 || (Math.abs(g - bg) <= 1e-9 && rt > br)) { bi = i; bg = g; br = rt; } }
  return bi; }
function modelBuyInfo(S, bk) { S = S || curS; if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk); const b = S.bases[bk];
  const o = S.v75o && Array.isArray(S.v75o.occ) ? S.v75o.occ : [];
  return CFG.fleet.map(F => { const owned = o.filter(c => c.bk === bk && c.model === F.id).length;
    const price = Math.ceil((MODEL_PRICE[F.id] || 50) * 1.6 ** owned), i = b && b.open ? modelTarget(S, b, F.id, MODEL_MUL) : -1;
    return { id: F.id, n: F.n, short: F.short, d: F.d, seats: F.seats, eng: F.eng, kt: F.kt, ok: F.ok.slice(), good: F.good.slice(),
      goodN: F.good.map(t => CFG.missionN[t]), mul: F.mul, unl: unlOk(S, F.unl), lockTxt: unlOk(S, F.unl) ? '' : unlTxt(F.unl),
      owned, price, i, line: i >= 0 ? lineN(bk, i) : '', bonus: MODEL_MUL, can: !!(b && b.open && unlOk(S, F.unl) && (S.ing || 0) >= price) }; }); }
function buyModel(S, id, bk) { S = S || curS; if (bk === undefined || bk === null) bk = S.cur; bk = Math.floor(+bk);
  const b = S.bases[bk], F = FLEET_BY[id]; if (!b || !b.open || !F) return false;
  const info = modelBuyInfo(S, bk).find(x => x.id === id); if (!info || !info.can) return false;
  S.ing = Math.max(0, S.ing - info.price);
  const o = v75o(S); let n = o.occ.length + 1, uid = 'buy:' + id + ':' + bk + ':' + n;
  while (o.occ.some(c => c.uid === uid)) uid = 'buy:' + id + ':' + bk + ':' + (++n);
  let reg = 'F-H'; for (let q = 0; q < 3; q++) reg += String.fromCharCode(65 + Math.floor(hash01(uid + q) * 26) % 26);
  const c = { uid, model: id, n: F.n, reg, state: 'A', mul: MODEL_MUL, hours: 0, story: 'Appareil neuf, livré à la base.', bk, i: -1 };
  o.occ.push(c);
  const bi = modelTarget(S, b, id, MODEL_MUL); if (bi >= 0) occPlace(S, c, bk, bi);
  bxV++; cnt(S, 'model', 1); S.buys = (S.buys || 0) + 1; addXp(S, 20);
  fx({ type: 'model', id, n: F.n, reg, bk, i: bi, mul: MODEL_MUL, lvl: 2 });
  logAdd(S, 'fleet', 'Hélico acheté : ' + F.n + ' ' + reg + (bi >= 0 ? ' (' + lineN(bk, bi) + ')' : ' (au hangar)'), bk);
  return true; }

// ---------- n°49. Équilibrage des pales ----------
function bladeVib(offs) {
  if (!Array.isArray(offs) || !offs.length) return 0; const v = offs.slice(0, 3).map(x => clamp(num(x, 0), -50, 50)); const s = Math.max(...v) - Math.min(...v);
  return Math.round(clamp((s - 1) / 29, 0, 1) * 1000) / 1000;
}
const mmTxt = v => (v > 0 ? '+' : v < 0 ? '−' : '') + frNum(Math.abs(v), Math.abs(v) % 1 ? 1 : 0) + ' mm';
function bladeOut(S, p) {
  const b = S.bases[p.k], F = fleetFor(S, p.k, p.i), C = CFG.blade, line = lineN(p.k, p.i);
  return { k: p.k, i: p.i, n: line, model: F.n, offs: p.offs.slice(), vib: bladeVib(p.offs), tries: C.tries, step: C.step, colors: C.colors.slice(),
    why: p.why === 'visit' ? 'Sortie de visite : contrôle du tracking et de l\'équilibrage du rotor principal (' + F.n + ', ' + line + ')' : 'L\'équipage de ' + line + ' signale une vibration 1/rev en stationnaire',
    txt: 'Tracking hors tolérance : ' + p.offs.map((v, q) => 'pale ' + C.colors[q] + ' ' + mmTxt(v)).join(', '),
    tip: 'Règle les biellettes de pas pour aligner les traces des trois pales : la vibration 1/rev tombe. Les masselottes finissent de corriger le balourd.',
    bonus: 'Rotor équilibré : recettes de ' + line + ' ×1,1 à ×1,3 pendant 2 h', mul: [C.base, C.base + C.q], dur: C.dur };
}
function bladeJob(S, now) {
  S = S || curS; if (!S || !Array.isArray(S.bases)) return null; now = num(now, Date.now());
  const bk = S.cur, b = S.bases[bk]; if (!b || !b.open || (S.tuto && !S.tuto.done && !S.tuto.skip)) return null;
  const o = v75o(S), j = o.bj, day = dayKey(bk, now);
  const p0 = j.pend[bk]; if (p0 && b.rl[p0.i] && now - p0.t < 864e5 && !(b.mxT[p0.i] > now)) return bladeOut(S, p0); if (p0) delete j.pend[bk];
  const cur = (Array.isArray(b.mxN) ? b.mxN : []).slice(0, 10).map(v => Math.max(0, num(v, 0))), prev = j.mx[bk];
  if (!prev) { j.mx[bk] = cur; }
  let i = -1, why = '';
  if (prev && now - j.t[bk] > CFG.blade.gap * 1000) for (let k = 0; k < 10; k++) if (b.rl[k] && cur[k] > num(prev[k], 0) && !(b.mxT[k] > now)) { i = k; why = 'visit'; }
  if (i < 0 && j.day[bk] !== day) { let br = -1; const ref = now + 1e12; for (let k = 0; k < 10; k++) if (b.rl[k] && !(b.mxT[k] > now)) { const r = (route(S, b, k, ref) || { rate: 0 }).rate; if (r > br) { br = r; i = k; } } why = 'day'; }
  if (i < 0) return null;
  const r = s => hash01('blade' + bk + day + ':' + i + ':' + j.n + ':' + s); let offs;
  for (let g = 0; g < 6; g++) { offs = [0, 1, 2].map(q => Math.round((r(q + '/' + g) * 2 - 1) * 15)); if (Math.max(...offs) - Math.min(...offs) >= 10) break; }
  if (Math.max(...offs) - Math.min(...offs) < 10) offs = [0, 9, -5];
  j.pend[bk] = { k: bk, i, why, offs, t: now };
  return bladeOut(S, j.pend[bk]);
}
function bladeDone(S, quality, now) {
  S = S || curS; if (!S || !Array.isArray(S.bases)) return { ok: false, k: -1, i: -1, mul: 1, until: 0, txt: '', xp: 0, crewId: '' }; now = num(now, Date.now());
  const o = v75o(S), j = o.bj; let p = j.pend[S.cur]; if (!p) { for (const key in j.pend) if (!p || j.pend[key].t > p.t) p = j.pend[key]; }
  if (!p) return { ok: false, k: -1, i: -1, mul: 1, until: 0, txt: 'Aucun équilibrage en attente', xp: 0, crewId: '' };
  const b = S.bases[p.k]; delete j.pend[p.k]; if (!b || !b.open || !b.rl[p.i]) return { ok: false, k: p.k, i: p.i, mul: 1, until: 0, txt: 'Ligne indisponible', xp: 0, crewId: '' };
  let q = +quality; if (!(q === q)) q = 0; q = clamp(q, 0, 1);
  const C = CFG.blade, mul = Math.round((C.base + C.q * q) * 1000) / 1000, until = now + C.dur * 1000;
  o.bb = o.bb.filter(e => e.until > now && !(e.bk === p.k && e.i === p.i)); o.bb.push({ bk: p.k, i: p.i, mul, until });
  j.day[p.k] = dayKey(p.k, now); j.mx[p.k] = b.mxN.slice(0, 10).map(v => Math.max(0, num(v, 0))); j.t[p.k] = now; j.n++;
  const M = mxMech(S, p.k), xp = Math.round(C.xp[0] + (C.xp[1] - C.xp[0]) * q); if (M.id) { crewGainXp(S, M.id, xp); crewXpVis(S, M.id, xp, p.k, p.i); } addXp(S, 10);
  bxV++; cnt(S, 'blade', 1); fx({ type: 'blade', bk: p.k, i: p.i, mul, q, crewId: M.id, lvl: 1 });
  const line = lineN(p.k, p.i), qt = q >= 0.9 ? 'Traces parfaitement alignées' : q >= 0.5 ? 'Rotor dans les tolérances' : 'Rotor équilibré';
  logAdd(S, 'mx', qt + ' sur ' + line + ' : recettes ' + fmtX(mul) + ' pendant 2 h', p.k);
  return { ok: true, k: p.k, i: p.i, mul, until, txt: qt + ' : ' + line + ' ' + fmtX(mul) + ' pendant 2 h', xp, crewId: M.id };
}
function v75Force(S, what) { S = S || curS; const o = v75o(S); if (what === 'blade') { o.bj.day[S.cur] = ''; delete o.bj.pend[S.cur]; if (S.tuto) S.tuto.done = 1; return bladeJob(S); } if (what === 'market') { o.mk.week = ''; if (S.tuto) S.tuto.done = 1; return market(S); } if (what === 'follow') { o.fs = {}; return true; } return null; }

CFG.evList = EVD.map(d => d.id);
// v7 : programme de la compagnie (nouveautés v7 en priorité, à leur jour)
CFG.prog.splice(6, 0, ...CFG.v7.items.map(x => ({ k: 'v7', id: x.id, base: -1, prio: true, d: x.d })));
fxHook = v7Fx;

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
// ----- v7 (ajouts) -----
Object.assign(API, { presPreview, presPrime, presStartN, tutoState, tutoAck, tutoSkip, tutoForce, tutoList, rareGive, rareHas, rareAssign, rareFor, rareList, musGive, musList, hangarState,
  season, fetesOn, easter, isoWeek, wxReal, wxForecast, wxEff, challengeCode, challengeParse, challengeAdd, challengeBoard, challengeState, setName, storyState, storyRead, questState, questStart, questAct, questForce, questSkipStep,
  regState, regAct, regCur, regForce, logState, logAdd, myLivSave, myLivList, myLivSlotsN, regCheck, nameSet, nameGet, regFor, nickFor, regSuggest, retState, retClaim, retForce,
  postList, postN, postGive, catState, catPet, catForce, cafeState, cafeTake, cafeForce, v7On, v7State, v7Unlock, v7Force });
// ----- v7.1 (ajouts) -----
Object.assign(API, { helpOn, v72Fix, visK, ingQ, presExplain, nightState, guide, mxAct, mxState, crewList, crewGainXp, crewAt, crewLook, crewSetLook, crewCard, crewGrade, boss, bossSet, recruitList, recruit, qualList, qualBuy, qualCost, pairState,
  missionFor, fleetFor, fleetModels, fleetSet, busFor, busModels, busSet, loadWin, perfectLoad, durTxt, v71Fix,
  v71Force(S, what, a) { S = S || curS; if (what === 'mx') { const b = S.bases[S.cur], k = Math.floor(+a || 0); b.fh[k] = Math.max(b.fh[k], ((b.mxN[k] || 0) + 1) * CFG.mx.intv); return mxState(S, S.cur)[k]; } if (what === 'night') { for (const b of S.bases) b.nvg = b.nvg || 0; return nightState(S, S.cur); } if (what === 'ev') return evSpawn(S, Date.now(), a); if (what === 'fleet') { S.rank = Math.max(S.rank || 1, 30); S.dayAdv = Math.max(S.dayAdv || 0, 12); return fleetModels(S, S.cur, 0); } if (what === 'recruit') { S.rank = Math.max(S.rank || 1, 4); if (S.tuto) S.tuto.done = 1; return recruitList(S); } return null; } });
// ----- v7.5 (ajouts) -----
Object.assign(API, { offline, applyOffline, fleetModels, fleetSet, overview, bestBuy, followSeen, awayInfo, setAway, market, buyMarket, occList, occAssign, bladeJob, bladeVib, bladeDone, v75Fix, v75Force });
// ----- v7.6 (ajouts) -----
Object.assign(API, { accInfo, accUp, accMul, accEqName, accCostLog, accAfford, v76Fix });
// ----- v7.7 (ajouts) -----
Object.assign(API, { routeType: (bk, i) => { const t = missionType(bk, i); return { id: t, n: CFG.missionN[t] || t, mul: bk >= 6 ? CFG.typeMul[t] || 1 : 1 }; }, exchangeInfo, exchangeGold, decoCostCash, mgState, mgDone, mgFix, newMg, baseUpList, baseUpBuy, baseUpLv, baseUpCost, modelBuyInfo, buyModel });
// ----- v7.7 tranche B (ajouts) -----
Object.assign(API, { trioRoles, teamPlan, teamAct, trainCost, specOf, pilotMul, partCost, aogCost, aogRepair });
// ----- v7.7 tranche D (ajouts) -----
Object.assign(API, { repState, repAdd, repMul, rivalState, rivalRecover, fuelState, fuelBuy, fuelPrice, fuelMul, brandState, brandSet, incomeDetail, qltState, qltSet, coFix, qltFix });
// ----- v7.7 tranche E (ajouts) -----
Object.assign(API, { duelCreate, duelParse, duelAccept, duelDrop, duelState, duelTick, duelFix, newDuel,
  wxLiveSet, wxLiveGet, wxLiveState, wxLiveToggle, wxLiveCond, wxlFix, newWxLive });
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HTG = API;
})(typeof window !== 'undefined' ? window : globalThis);
