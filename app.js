// ============================================================
//  Jeu 9x9 — tracé L fixe 5 cases (3+2), 2 cibles, départ IA ligne du haut
// ============================================================

let gridSize      = 9
let timeLimit     = 45
let timeElapsed   = 0
let timerId       = null
let score         = 0
let status        = 'idle'
let paused        = false
let obstaclesEnabled = true
let obstacles     = []
let obstacleCount = 6
let audioEnabled  = true
let audioCtx      = null
let winSound      = null
let currentLevel  = 0
let currentMode   = 'chiffres'
let currentTargetIdx = 0

// --- Tracé ---
let startCell      = null   // case imposée par l'IA (ligne du haut)
let trace          = []     // cases du tracé
let tracePhase     = 'idle' // idle | drawing | wrong | correct
let isDragging     = false
let lastDragCell   = null
let attempts       = 0
let traceHistory   = []     // tracés L complétés (chaîne) — affichés en gris

// --- Niveaux ---
const LEVELS = [
  { gridSize:9,  timeLimit:45, obstacleCount:6  },
  { gridSize:11, timeLimit:40, obstacleCount:12 },
  { gridSize:12, timeLimit:35, obstacleCount:18 }
]

// --- Mode Mots ---
const WORD_LISTS = [
  // Niveau 1 : mots de 3 lettres
  ['BUS','SOL','MER','FEU','AIR','EAU','ROI','NID','MUR','LAC','FIL','COQ','VER','COR','NET'],
  // Niveau 2 : mots de 4 lettres
  ['CHAT','LUNE','ROSE','VENT','CIEL','BOIS','PARC','OURS','DENT','NUIT','ANGE','BRAS','DUNE','PIED'],
  // Niveau 3 : mots de 5 lettres
  ['LAPIN','FLEUR','NUAGE','SABLE','POMME','ROUGE','CHIEN','ECOLE','LIVRE','HERBE','SUCRE','MAMAN']
]

let wordMode = {
  active:    false,
  words:     [],
  chosen:    null,
  letterIdx: 0,
  found:     []
}

// État commun aux modes Lettres / Chiffres / Formes (séquence à trouver)
let seqMode = {
  active:    false,
  chosen:    [],    // ex: ['A','B','C'] ou ['3','7','12'] ou ['□','○','△']
  announces: [],    // TTS par item
  idx:       0,     // item en cours
  found:     []
}

// --- Modes éducatifs ---
const MODES = {
  chiffres: {
    label: 'Chiffres',
    items: ['1','2','3','4','5','6','7','8','9','10',
            '11','12','13','14','15','16','17','18','19','20'],
    announces: [
      'le chiffre un','le chiffre deux','le chiffre trois','le chiffre quatre',
      'le chiffre cinq','le chiffre six','le chiffre sept','le chiffre huit',
      'le chiffre neuf','le chiffre dix','le chiffre onze','le chiffre douze',
      'le chiffre treize','le chiffre quatorze','le chiffre quinze','le chiffre seize',
      'le chiffre dix-sept','le chiffre dix-huit','le chiffre dix-neuf','le chiffre vingt'
    ]
  },
  lettres: {
    label: 'Lettres',
    items: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
    announces: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `la lettre ${l}`)
  },
  formes: {
    label: 'Formes',
    items:     ['carre','cercle','triangle','losange','etoile','coeur','rectangle','fleche'],
    symbols:   ['□','○','△','◇','★','♥','▭','→'],
    announces: ['le carre','le cercle','le triangle','le losange',
                "l'etoile",'le coeur','le rectangle','la fleche']
  }
}

const FORME_ANNOUNCES = {
  '□':"le carré", '○':"le cercle", '△':"le triangle", '◇':"le losange",
  '★':"l'étoile", '♥':"le cœur",  '▭':"le rectangle",'→':"la flèche"
}

// Séquences par mode et par niveau
const SEQ_LISTS = {
  chiffres: [
    // Niveau 1 : chiffres 0–9, groupes de 3
    [['0','1','2'],['3','4','5'],['6','7','8'],['7','8','9'],
     ['0','2','4'],['1','3','5'],['5','6','7'],['0','5','9']],
    // Niveau 2 : nombres 10–60, groupes de 3
    [['10','20','30'],['11','22','33'],['5','10','15'],
     ['12','24','36'],['15','30','45'],['20','40','60'],['25','50','75']],
    // Niveau 3 : nombres jusqu'à 100, groupes de 4–5
    [['25','50','75','100'],['10','30','50','70'],
     ['20','40','60','80','100'],['33','66','99','0'],['15','30','45','60','75']]
  ],
  lettres: [
    // Niveau 1 : groupes de 3 lettres
    [['A','B','C'],['D','E','F'],['G','H','I'],['J','K','L'],
     ['M','N','O'],['P','Q','R'],['S','T','U'],['V','W','X']],
    // Niveau 2 : groupes de 4 lettres
    [['A','B','C','D'],['E','F','G','H'],['I','J','K','L'],
     ['M','N','O','P'],['Q','R','S','T'],['U','V','W','X']],
    // Niveau 3 : groupes de 5 lettres
    [['A','E','I','O','U'],['B','C','D','F','G'],['H','J','K','L','M'],
     ['N','P','Q','R','S'],['T','V','W','X','Y'],['Z','A','B','C','D']]
  ],
  formes: [
    // Niveau 1 : groupes de 3 formes
    [['□','○','△'],['◇','★','♥'],['▭','→','□'],['○','△','◇'],['★','♥','□'],['△','▭','→']],
    // Niveau 2 : groupes de 4 formes
    [['□','○','△','◇'],['★','♥','▭','→'],['△','◇','★','♥'],['□','△','★','▭']],
    // Niveau 3 : groupes de 5 formes
    [['□','○','△','◇','★'],['♥','▭','→','□','○'],['△','★','♥','▭','→'],['◇','□','○','△','♥']]
  ]
}

function getSymbol(idx) {
  if (wordMode.active && wordMode.chosen) return wordMode.chosen[wordMode.letterIdx]
  if (wordMode.active) return '?'
  if (seqMode.active && seqMode.chosen.length > 0) return seqMode.chosen[seqMode.idx] || '?'
  if (seqMode.active) return '?'
  const m = MODES[currentMode]
  if (!m) return '?'
  return (m.symbols ? m.symbols : m.items)[idx % m.items.length]
}
function getAnnounce(idx) {
  if (wordMode.active && wordMode.chosen) return `la lettre ${wordMode.chosen[wordMode.letterIdx]}`
  if (wordMode.active) return 'choisir un mot'
  if (seqMode.active && seqMode.announces.length > 0) return seqMode.announces[seqMode.idx] || seqMode.chosen[seqMode.idx] || ''
  if (seqMode.active) return 'choisir une suite'
  const m = MODES[currentMode]
  if (!m) return ''
  return m.announces[idx % m.announces.length]
}

const gameState = { targets: [], status: 'idle', optimalLength: 0 }

// --- DOM ---
const gridEl       = document.getElementById('grid')
const timeEl       = document.getElementById('time')
const limitEl      = document.getElementById('limit')
const statusEl     = document.getElementById('status')
const targetPosEl  = document.getElementById('targetPos')
const startPosEl   = document.getElementById('startPos')
const scoreEl      = document.getElementById('score')
const levelEl      = document.getElementById('level')
const attemptsEl   = document.getElementById('attemptsCount')
const traceCountEl = document.getElementById('traceCount')
const optimalEl    = document.getElementById('optimalDist')
const modeEl       = document.getElementById('modeDisplay')
const soundToggle  = document.getElementById('soundToggle')
const testResultsEl = document.getElementById('testResults')
limitEl.textContent = timeLimit

// ============================================================
//  Grille
// ============================================================
function createGrid() {
  gridEl.style.gridTemplateColumns = `repeat(${gridSize}, 44px)`
  gridEl.style.gridTemplateRows    = `repeat(${gridSize}, 44px)`
  gridEl.innerHTML = ''
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const cell = document.createElement('div')
      cell.className = 'cell'
      cell.dataset.x = x
      cell.dataset.y = y
      gridEl.appendChild(cell)
    }
  }
}

function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a }

function isInside(c) {
  return c.x >= 0 && c.y >= 0 && c.x < gridSize && c.y < gridSize
}
function isObs(x, y) { return obstacles.some(o => o.x === x && o.y === y) }

// Place obstacles stratégiquement : protège y=0, les cibles et leurs voisins,
// et garantit par BFS que chaque cible reste atteignable.
function placeObstaclesForTargets(count, start, targets) {
  obstacles = []
  if (count === 0) return
  const safe = new Set()
  for (let x = 0; x < gridSize; x++) safe.add(`${x},0`)
  targets.forEach(t => {
    safe.add(`${t.x},${t.y}`)
    for (const {dx,dy} of [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}]) {
      safe.add(`${t.x+dx},${t.y+dy}`)
    }
  })
  let tries = 0
  while (obstacles.length < count && tries < 12000) {
    const x = randInt(0, gridSize - 1)
    const y = randInt(1, gridSize - 1)
    const key = `${x},${y}`
    if (safe.has(key) || obstacles.some(o => o.x === x && o.y === y)) { tries++; continue }
    obstacles.push({x, y})
    if (!targets.every(t => hasPath(start, t))) obstacles.pop()
    tries++
  }
}

// ============================================================
//  BFS : vérifie qu'un chemin existe entre deux cases (sans passer par les obstacles)
// ============================================================
function hasPath(from, to) {
  const visited = new Set()
  const queue = [{x: from.x, y: from.y}]
  visited.add(`${from.x},${from.y}`)
  while (queue.length > 0) {
    const cur = queue.shift()
    if (cur.x === to.x && cur.y === to.y) return true
    for (const {dx, dy} of [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}]) {
      const nx = cur.x + dx, ny = cur.y + dy
      const key = `${nx},${ny}`
      if (!isInside({x:nx, y:ny}) || isObs(nx, ny) || visited.has(key)) continue
      visited.add(key)
      queue.push({x: nx, y: ny})
    }
  }
  return false
}

function bfsDistance(from, to) {
  const visited = new Set()
  const queue = [{x: from.x, y: from.y, d: 0}]
  visited.add(`${from.x},${from.y}`)
  while (queue.length > 0) {
    const cur = queue.shift()
    if (cur.x === to.x && cur.y === to.y) return cur.d
    for (const {dx, dy} of [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}]) {
      const nx = cur.x + dx, ny = cur.y + dy
      const key = `${nx},${ny}`
      if (!isInside({x:nx, y:ny}) || isObs(nx, ny) || visited.has(key)) continue
      visited.add(key)
      queue.push({x: nx, y: ny, d: cur.d + 1})
    }
  }
  return Infinity
}

// ============================================================
//  Placement : départ y=0, cible n'importe où (BFS valide le chemin)
// ============================================================
function placeStartAndTarget() {
  gameState.targets = []
  obstacles = []
  // Distance minimale exigée selon le niveau (force des chemins non triviaux)
  const minDist = [3, 5, 7][Math.min(currentLevel, 2)]

  for (let outerTry = 0; outerTry < 400; outerTry++) {
    const sx = randInt(0, gridSize - 1)
    const start = {x: sx, y: 0}

    // Choisir les cibles sans obstacles (garantit qu'elles sont atteignables)
    const targets = []
    for (let i = 0; i < 500 && targets.length < 2; i++) {
      const tx = randInt(0, gridSize - 1)
      const ty = randInt(1, gridSize - 1)
      if (targets.some(t => t.x === tx && t.y === ty)) continue
      targets.push({x: tx, y: ty})
    }
    if (targets.length === 0) continue

    // Placer les obstacles stratégiquement autour de ce départ/cibles
    if (obstaclesEnabled) placeObstaclesForTargets(obstacleCount, start, targets)

    // Vérifier les distances optimales
    const dists = targets.map(t => bfsDistance(start, t))
    if (dists.some(d => d === Infinity || d < minDist)) { obstacles = []; continue }

    startCell = start
    gameState.targets = targets
    gameState.optimalLength = Math.min(...dists)
    targetPosEl.textContent = targets.map(t => `(${t.x},${t.y})`).join(' · ')
    if (startPosEl) startPosEl.textContent = `(${sx}, 0)`
    if (optimalEl)  optimalEl.textContent  = gameState.optimalLength
    trace = [startCell]
    tracePhase = 'drawing'
    updateTraceHUD()
    return
  }
  // Fallback garanti
  obstacles = []
  startCell = {x: 4, y: 0}
  gameState.targets = [{x: 2, y: 6}, {x: 6, y: 4}]
  gameState.optimalLength = 6
  targetPosEl.textContent = `(2,6) · (6,4)`
  if (startPosEl) startPosEl.textContent = `(4, 0)`
  if (optimalEl)  optimalEl.textContent  = 6
  trace = [startCell]
  tracePhase = 'drawing'
  updateTraceHUD()
}

// ============================================================
//  Mécanique de tracé
// ============================================================
function isAdjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
}

// Tracé libre : adjacent, pas d'obstacle, pas déjà visité — longueur illimitée
function canAdd(x, y) {
  if (!isInside({x, y})) return false
  if (isObs(x, y)) return false
  if (trace.some(c => c.x === x && c.y === y)) return false
  if (trace.length === 0) return true
  return isAdjacent(trace[trace.length - 1], {x, y})
}

function addCell(x, y) {
  if (tracePhase !== 'drawing') return
  if (!canAdd(x, y)) return
  trace.push({x, y})
  updateTraceHUD()
  if (gameState.targets.some(t => t.x === x && t.y === y)) {
    tracePhase = 'correct'
    draw()
    setTimeout(triggerWin, 130)
    return
  }
  draw()
}

// Tracé continu — gère le glissé rapide (même ligne/colonne) et le mouvement diagonal
function traceToCell(x, y) {
  if (tracePhase !== 'drawing') return
  if (!isInside({x, y})) return

  // Cas direct : case adjacente disponible
  if (canAdd(x, y)) { addCell(x, y); return }
  if (trace.length === 0) return

  const last = trace[trace.length - 1]
  if (last.x === x && last.y === y) return

  const dx = x - last.x
  const dy = y - last.y

  // Même ligne → interpolation horizontale
  if (dy === 0) {
    const step = dx > 0 ? 1 : -1
    for (let cx = last.x + step; tracePhase === 'drawing' && (step > 0 ? cx <= x : cx >= x); cx += step) {
      if (!canAdd(cx, last.y)) break
      addCell(cx, last.y)
    }
    return
  }
  // Même colonne → interpolation verticale
  if (dx === 0) {
    const step = dy > 0 ? 1 : -1
    for (let cy = last.y + step; tracePhase === 'drawing' && (step > 0 ? cy <= y : cy >= y); cy += step) {
      if (!canAdd(last.x, cy)) break
      addCell(last.x, cy)
    }
    return
  }
  // Mouvement diagonal → voisin qui se rapproche le plus de la cible
  const dirs = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}]
  let best = null, bestDist = Infinity
  for (const d of dirs) {
    const nx = last.x + d.dx, ny = last.y + d.dy
    if (!canAdd(nx, ny)) continue
    const dist = Math.abs(nx - x) + Math.abs(ny - y)
    if (dist < bestDist) { bestDist = dist; best = {x: nx, y: ny} }
  }
  if (best) addCell(best.x, best.y)
}

function undoLast() {
  if (trace.length <= 1 || tracePhase !== 'drawing') return
  trace.pop()
  updateTraceHUD()
  draw()
}

function clearTrace() {
  trace      = startCell ? [{...startCell}] : []
  tracePhase = startCell ? 'drawing' : 'idle'
  updateTraceHUD()
  draw()
}

function updateTraceHUD() {
  if (traceCountEl) traceCountEl.textContent = trace.length
}

// ============================================================
//  Rendu
// ============================================================
function draw() {
  Array.from(gridEl.children).forEach(el => {
    el.className   = 'cell'
    el.textContent = ''
  })

  // Obstacles
  obstacles.forEach(o => {
    if (!isInside(o)) return
    const cell = gridEl.children[o.y * gridSize + o.x]
    if (cell) cell.classList.add('obstacle')
  })

  // Cibles (multiples — proche et loin)
  ;(gameState.targets || []).forEach((t, i) => {
    if (!isInside(t)) return
    const cell = gridEl.children[t.y * gridSize + t.x]
    if (cell) {
      cell.classList.add('target')
      cell.classList.add(i === 0 ? 'target-near' : 'target-far')
      cell.textContent = getSymbol(currentTargetIdx)
    }
  })

  // Guide : cases accessibles depuis la dernière case du tracé
  if (trace.length > 0 && tracePhase === 'drawing') {
    const last = trace[trace.length - 1]
    ;[{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}].forEach(({dx,dy}) => {
      const nx = last.x + dx, ny = last.y + dy
      if (canAdd(nx, ny)) {
        const cell = gridEl.children[ny * gridSize + nx]
        if (cell && !cell.classList.contains('target') && !cell.classList.contains('obstacle')) {
          cell.classList.add('trace-hint')
        }
      }
    })
  }

  // Tracé
  trace.forEach((c, i) => {
    if (!isInside(c)) return
    const cell = gridEl.children[c.y * gridSize + c.x]
    if (!cell) return

    // Style de base selon position
    if (i === 0) {
      cell.classList.add('trace-start')
    } else {
      cell.classList.add('trace')
    }

    // Feedback visuel global
    if (tracePhase === 'wrong')   cell.classList.add('trace-wrong')
    if (tracePhase === 'correct') cell.classList.add('trace-correct')

    // Numéro d'ordre
    cell.textContent = i + 1

    // Connexion vers la case précédente (::before)
    const prev = trace[i - 1]
    if (prev) {
      if      (prev.x < c.x) cell.classList.add('conn-prev-l')
      else if (prev.x > c.x) cell.classList.add('conn-prev-r')
      else if (prev.y < c.y) cell.classList.add('conn-prev-u')
      else                   cell.classList.add('conn-prev-d')
    }
    // Connexion vers la case suivante (::after)
    const next = trace[i + 1]
    if (next) {
      if      (next.x > c.x) cell.classList.add('conn-next-r')
      else if (next.x < c.x) cell.classList.add('conn-next-l')
      else if (next.y > c.y) cell.classList.add('conn-next-d')
      else                   cell.classList.add('conn-next-u')
    }
  })
}

// ============================================================
//  Victoire
// ============================================================
function triggerWin() {
  // ---- Mode Mots : lettre trouvée ----
  if (wordMode.active) {
    wordMode.found[wordMode.letterIdx] = true
    wordMode.letterIdx++
    document.querySelectorAll('.cell.trace, .cell.trace-start').forEach(c => c.classList.add('pulse'))
    playBeep(880, 0.12)
    updateSeqDisplay()
    const spans = document.querySelectorAll('#wordDisplay .word-letter-box')
    if (spans[wordMode.letterIdx - 1]) {
      spans[wordMode.letterIdx - 1].classList.add('just-found')
      setTimeout(() => spans[wordMode.letterIdx - 1].classList.remove('just-found'), 500)
    }
    setTimeout(() => {
      document.querySelectorAll('.cell.trace, .cell.trace-start').forEach(c => c.classList.remove('pulse'))
      if (wordMode.letterIdx >= wordMode.chosen.length) {
        clearInterval(timerId); timerId = null
        status = gameState.status = 'win'
        statusEl.textContent = 'Bravo !'; statusEl.className = 'status-win'
        score = computeScore(); scoreEl.textContent = score
        if (audioEnabled && winSound) { winSound.currentTime = 0; winSound.play().catch(() => {}) }
        showCelebration(() => {
          currentTargetIdx++; trace = []; tracePhase = 'idle'
          showResultOverlay('win')
        })
      } else {
        speak(`la lettre ${wordMode.chosen[wordMode.letterIdx]}`)
        attempts = 0; if (attemptsEl) attemptsEl.textContent = 0
        placeStartAndTarget(); draw()
      }
    }, 420)
    return
  }

  // ---- Mode Séquence (lettres / chiffres / formes) ----
  if (seqMode.active) {
    seqMode.found[seqMode.idx] = true
    seqMode.idx++
    document.querySelectorAll('.cell.trace, .cell.trace-start').forEach(c => c.classList.add('pulse'))
    playBeep(880, 0.12)
    updateSeqDisplay()
    const spans = document.querySelectorAll('#wordDisplay .word-letter-box')
    if (spans[seqMode.idx - 1]) {
      spans[seqMode.idx - 1].classList.add('just-found')
      setTimeout(() => spans[seqMode.idx - 1].classList.remove('just-found'), 500)
    }
    setTimeout(() => {
      document.querySelectorAll('.cell.trace, .cell.trace-start').forEach(c => c.classList.remove('pulse'))
      if (seqMode.idx >= seqMode.chosen.length) {
        // Suite complète → célébration
        clearInterval(timerId); timerId = null
        status = gameState.status = 'win'
        statusEl.textContent = 'Bravo !'; statusEl.className = 'status-win'
        score = computeScore(); scoreEl.textContent = score
        if (audioEnabled && winSound) { winSound.currentTime = 0; winSound.play().catch(() => {}) }
        showCelebration(() => {
          currentTargetIdx++; trace = []; tracePhase = 'idle'
          showResultOverlay('win')
        })
      } else {
        // Élément suivant sans arrêter le timer
        speak(seqMode.announces[seqMode.idx])
        attempts = 0; if (attemptsEl) attemptsEl.textContent = 0
        placeStartAndTarget(); draw()
      }
    }, 420)
    return
  }

  // ---- Mode normal ----
  clearInterval(timerId); timerId = null
  status = gameState.status = 'win'
  statusEl.textContent = 'Bravo !'; statusEl.className = 'status-win'
  score = computeScore(); scoreEl.textContent = score

  document.querySelectorAll('.cell.trace, .cell.trace-start').forEach(c => c.classList.add('pulse'))
  playBeep(880, 0.12)
  if (audioEnabled && winSound) { winSound.currentTime = 0; winSound.play().catch(() => {}) }

  setTimeout(() => {
    document.querySelectorAll('.cell.trace, .cell.trace-start').forEach(c => c.classList.remove('pulse'))
    showCelebration(() => {
      currentTargetIdx++
      trace = []; tracePhase = 'idle'
      showResultOverlay('win')
    })
  }, 400)
}

function computeScore() {
  const extra = Math.max(0, (trace.length - 1) - (gameState.optimalLength || 0))
  return Math.max(0,
    Math.round((timeLimit - timeElapsed) * 100)
    + (currentLevel + 1) * 50
    - extra * 5
  )
}

// ============================================================
//  Audio
// ============================================================
function ensureAudio() {
  if (!audioEnabled || audioCtx) return
  audioCtx = new (window.AudioContext || window.webkitAudioContext)()
}
function loadAudioAssets() {
  winSound = new Audio('assets/win.wav')
  winSound.preload = 'auto'; winSound.volume = 0.36
}
function playBeep(freq = 600, len = 0.08) {
  if (!audioEnabled) return
  ensureAudio()
  const o = audioCtx.createOscillator(), g = audioCtx.createGain()
  o.type = 'sine'; o.frequency.value = freq
  o.connect(g); g.connect(audioCtx.destination)
  const t = audioCtx.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.001)
  o.start(t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.stop(t + len + 0.02)
}
function speak(text) {
  if (!audioEnabled || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utt = new SpeechSynthesisUtterance(text)
  utt.lang = 'fr-FR'; utt.rate = 0.82; utt.pitch = 1.1
  window.speechSynthesis.speak(utt)
}

// ============================================================
//  Timer
// ============================================================
function startTimer() {
  timeElapsed = 0
  status = gameState.status = 'playing'
  statusEl.textContent = 'En cours'; statusEl.className = ''
  paused = false; clearInterval(timerId)
  timerId = setInterval(() => {
    if (paused) return
    timeElapsed = Math.round((timeElapsed + 0.1) * 10) / 10
    timeEl.textContent = timeElapsed.toFixed(1)
    if (timeElapsed >= timeLimit) {
      clearInterval(timerId); timerId = null
      status = gameState.status = 'lose'
      statusEl.textContent = 'Temps écoulé !'; statusEl.className = 'status-lose'
      score = 0; scoreEl.textContent = 0
      showResultOverlay('lose')
    }
  }, 100)
}
function pauseTimer() { paused = true; statusEl.textContent = 'Pause' }

// ============================================================
//  Niveaux / Reset
// ============================================================
function applyLevel(idx, autoStart = false) {
  const L = LEVELS[idx]
  gridSize = L.gridSize; obstacleCount = L.obstacleCount
  attempts = 0; trace = []; tracePhase = 'idle'; traceHistory = []
  wordMode.active = (currentMode === 'mots')
  wordMode.chosen = null; wordMode.letterIdx = 0; wordMode.found = []
  seqMode.active = false; seqMode.chosen = []; seqMode.announces = []; seqMode.idx = 0; seqMode.found = []
  gameState.targets = []

  levelEl.textContent = idx + 1
  if (modeEl)       modeEl.textContent     = wordMode.active ? 'Mots' : (MODES[currentMode] ? MODES[currentMode].label : currentMode)
  if (attemptsEl)   attemptsEl.textContent = 0
  if (traceCountEl) traceCountEl.textContent = '1'
  if (optimalEl)    optimalEl.textContent = '—'

  createGrid()
  obstacles = []
  updateSeqDisplay()
  draw()

  clearInterval(timerId); timerId = null
  timeElapsed = 0; timeEl.textContent = '0.0'

  if (wordMode.active) {
    status = 'ready'; gameState.status = 'ready'
    statusEl.className = ''; statusEl.textContent = 'Choix du mot...'
    showWordSelection(() => {
      timeLimit = Math.round(L.timeLimit * wordMode.chosen.length / 3)
      limitEl.textContent = timeLimit
      placeStartAndTarget()
      updateSeqDisplay()
      draw()
      speak(`Trouve le mot ${wordMode.chosen}`)
      if (autoStart) startTimer()
      else { status = 'ready'; gameState.status = 'ready'; statusEl.textContent = 'Pret' }
    })
  } else {
    // Modes lettres / chiffres / formes : sélection d'une suite
    seqMode.active = true
    status = 'ready'; gameState.status = 'ready'
    statusEl.className = ''; statusEl.textContent = 'Choix de la suite...'
    showSeqSelection(() => {
      timeLimit = Math.round(L.timeLimit * seqMode.chosen.length / 3)
      limitEl.textContent = timeLimit
      placeStartAndTarget()
      updateSeqDisplay()
      draw()
      speak(seqMode.announces[0])
      if (autoStart) startTimer()
      else { status = 'ready'; gameState.status = 'ready'; statusEl.textContent = 'Pret' }
    })
  }
}

function advanceLevel() {
  if (currentLevel < LEVELS.length - 1) currentLevel++
  applyLevel(currentLevel, true)
}

function resetGame() {
  clearInterval(timerId); timerId = null
  currentLevel = 0; currentTargetIdx = 0
  traceHistory = []
  wordMode.active = false; wordMode.chosen = null; wordMode.letterIdx = 0; wordMode.found = []
  seqMode.active = false; seqMode.chosen = []; seqMode.announces = []; seqMode.idx = 0; seqMode.found = []
  applyLevel(0, true)
}

// ============================================================
//  Confettis
// ============================================================
function launchConfetti() {
  const colors = ['#ff4040','#ff9900','#ffe600','#40c040','#4080ff','#cc40ff','#ff40cc','#00cccc']
  for (let i = 0; i < 48; i++) {
    const d = document.createElement('div')
    d.className = 'confetti-piece'
    const size = randInt(6, 14)
    d.style.cssText = [
      `left:${randInt(10, 90)}vw`,
      `top:${randInt(5, 55)}vh`,
      `width:${size}px`,
      `height:${size}px`,
      `background:${colors[i % colors.length]}`,
      `border-radius:${i % 3 === 0 ? '50%' : '2px'}`,
      `animation-delay:${(i * 0.03).toFixed(2)}s`,
      `animation-duration:${(1.2 + Math.random() * 0.8).toFixed(2)}s`
    ].join(';')
    document.body.appendChild(d)
    setTimeout(() => d.remove(), 2400)
  }
}

// ============================================================
//  Overlays
// ============================================================
function showCelebration(onDone) {
  launchConfetti()
  const ov      = document.getElementById('celebOverlay')
  const charEl  = document.getElementById('celebChar')
  const labelEl = document.getElementById('celebLabel')
  if (wordMode.active && wordMode.chosen) {
    charEl.textContent = wordMode.chosen
    charEl.style.fontSize = wordMode.chosen.length <= 4 ? '80px' : '58px'
    charEl.style.color = '#1a4f9a'
    labelEl.textContent = 'Mot trouvé !'
    speak(wordMode.chosen)
  } else if (seqMode.active && seqMode.chosen.length > 0) {
    const joined = seqMode.chosen.join(' · ')
    charEl.textContent = joined
    charEl.style.fontSize = seqMode.chosen.length <= 3 ? '64px' : seqMode.chosen.length <= 5 ? '48px' : '36px'
    charEl.style.color = {lettres:'#1a7f3c', chiffres:'#2a6db5', formes:'#c07000'}[currentMode] || '#2a6db5'
    const label = {lettres:'Lettres trouvées !', chiffres:'Chiffres trouvés !', formes:'Formes trouvées !'}
    labelEl.textContent = label[currentMode] || 'Trouvé !'
    speak(seqMode.chosen.join(', '))
  } else {
    charEl.style.fontSize = ''
    charEl.textContent = getSymbol(currentTargetIdx)
    const announce = getAnnounce(currentTargetIdx)
    labelEl.textContent = announce.charAt(0).toUpperCase() + announce.slice(1) + ' !'
    charEl.style.color = {chiffres:'#2a6db5',lettres:'#1a7f3c',formes:'#c07000'}[currentMode] || '#2a6db5'
    speak(announce)
  }
  ov.hidden = false
  let closed = false
  function close() {
    if (closed) return; closed = true
    clearTimeout(auto); ov.hidden = true; ov.onclick = null; onDone()
  }
  const auto = setTimeout(close, 2800)
  ov.onclick = close
}
// ============================================================
//  Mode Mots
// ============================================================
function pickWords(levelIdx) {
  const list = WORD_LISTS[Math.min(levelIdx, WORD_LISTS.length - 1)]
  return [...list].sort(() => Math.random() - 0.5).slice(0, 3)
}

function showWordSelection(onChosen) {
  const words = pickWords(currentLevel)
  wordMode.words = words
  const ov = document.getElementById('wordSelect')
  ov.querySelector('h2').textContent              = 'Choisis un mot !'
  ov.querySelector('.word-select-sub').textContent = 'Trouve chaque lettre pour épeler le mot.'
  document.getElementById('wordChoices').innerHTML = words.map((w, i) =>
    `<button class="word-choice-btn" data-idx="${i}">${w}</button>`
  ).join('')
  document.querySelectorAll('.word-choice-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const w = words[parseInt(btn.dataset.idx)]
      wordMode.chosen = w
      wordMode.letterIdx = 0
      wordMode.found = new Array(w.length).fill(false)
      ov.hidden = true
      onChosen()
    })
  })
  ov.hidden = false
}

// --- Sélection de séquence (Lettres / Chiffres / Formes) ---
function pickSeqs(levelIdx) {
  const list = SEQ_LISTS[currentMode]
  if (!list) return []
  const lvl = list[Math.min(levelIdx, list.length - 1)]
  return [...lvl].sort(() => Math.random() - 0.5).slice(0, 3)
}

function buildSeqAnnounces(seq) {
  if (currentMode === 'lettres')  return seq.map(l => `la lettre ${l}`)
  if (currentMode === 'chiffres') return seq.map(n => `le chiffre ${n}`)
  if (currentMode === 'formes')   return seq.map(s => FORME_ANNOUNCES[s] || s)
  return seq.map(String)
}

function showSeqSelection(onChosen) {
  const seqs = pickSeqs(currentLevel)
  const ov   = document.getElementById('wordSelect')
  const titles = { lettres:'Choisis un groupe de lettres !', chiffres:'Choisis une suite de chiffres !', formes:'Choisis une suite de formes !' }
  const subs   = { lettres:'Trouve chaque lettre dans l\'ordre.', chiffres:'Trouve chaque chiffre dans l\'ordre.', formes:'Trouve chaque forme dans l\'ordre.' }
  ov.querySelector('h2').textContent              = titles[currentMode] || 'Choisis une suite !'
  ov.querySelector('.word-select-sub').textContent = subs[currentMode]  || 'Trouve chaque élément dans l\'ordre.'
  document.getElementById('wordChoices').innerHTML = seqs.map((seq, i) =>
    `<button class="word-choice-btn" data-idx="${i}">${seq.join(' · ')}</button>`
  ).join('')
  document.querySelectorAll('.word-choice-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const seq = seqs[parseInt(btn.dataset.idx)]
      seqMode.chosen    = seq
      seqMode.announces = buildSeqAnnounces(seq)
      seqMode.idx       = 0
      seqMode.found     = new Array(seq.length).fill(false)
      ov.hidden = true
      onChosen()
    })
  })
  ov.hidden = false
}

function updateSeqDisplay() {
  const el = document.getElementById('wordDisplay')
  if (!el) return
  // Mode Mots
  if (wordMode.active && wordMode.chosen) {
    el.hidden = false
    el.dataset.len = wordMode.chosen.length
    el.innerHTML = wordMode.chosen.split('').map((letter, i) =>
      `<span class="word-letter-box${wordMode.found[i] ? ' found' : ''}">${letter}</span>`
    ).join('')
    return
  }
  // Mode Séquence
  if (seqMode.active && seqMode.chosen.length > 0) {
    el.hidden = false
    el.dataset.len = seqMode.chosen.length
    el.innerHTML = seqMode.chosen.map((item, i) =>
      `<span class="word-letter-box${seqMode.found[i] ? ' found' : ''}">${item}</span>`
    ).join('')
    return
  }
  el.hidden = true
}

function getBestScore() { return parseInt(localStorage.getItem(`best_${currentLevel}`) || '0', 10) }
function setBestScore(v) { localStorage.setItem(`best_${currentLevel}`, String(v)) }
function showResultOverlay(type) {
  const ov    = document.getElementById('overlay')
  const title = document.getElementById('overlayTitle')
  title.textContent = type === 'win' ? 'Niveau termine !' : 'Temps ecoule !'
  title.className   = type === 'win' ? 'overlay-title-win' : 'overlay-title-lose'
  document.getElementById('overlayScore').textContent = score
  const best = getBestScore(); if (score > best) setBestScore(score)
  document.getElementById('bestScore').textContent = Math.max(score, best)
  document.getElementById('nextLevelBtn').style.display = (type === 'win' && currentLevel < LEVELS.length - 1) ? '' : 'none'
  ov.hidden = false
}
function hideResultOverlay() { document.getElementById('overlay').hidden = true }

// ============================================================
//  Interactions — Pointer Events unifiés (souris · tactile · stylet)
// ============================================================
gridEl.addEventListener('pointerdown', e => {
  e.preventDefault()
  if (status !== 'playing' || paused) return
  // Capture : on reçoit les events même si le curseur sort de la grille
  try { gridEl.setPointerCapture(e.pointerId) } catch (_) {}
  isDragging = true
  lastDragCell = null

  const el = document.elementFromPoint(e.clientX, e.clientY)
  const cell = el && el.closest('.cell')
  if (!cell) return
  const x = parseInt(cell.dataset.x), y = parseInt(cell.dataset.y)
  lastDragCell = {x, y}

  if (tracePhase !== 'drawing' && tracePhase !== 'correct') return
  // Clic sur la dernière case → annuler
  if (trace.length > 1 && trace[trace.length - 1].x === x && trace[trace.length - 1].y === y) {
    isDragging = false
    undoLast()
    return
  }
  traceToCell(x, y)
})

gridEl.addEventListener('pointermove', e => {
  if (!isDragging || status !== 'playing' || paused || tracePhase !== 'drawing') return
  const el = document.elementFromPoint(e.clientX, e.clientY)
  const cell = el && el.closest('.cell')
  if (!cell) return
  const x = parseInt(cell.dataset.x), y = parseInt(cell.dataset.y)
  if (lastDragCell && lastDragCell.x === x && lastDragCell.y === y) return
  lastDragCell = {x, y}
  traceToCell(x, y)
})

window.addEventListener('pointerup',     () => { isDragging = false })
window.addEventListener('pointercancel', () => { isDragging = false })

// Clavier : flèches depuis la dernière case
window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) e.preventDefault()
  if (status !== 'playing' || paused || tracePhase !== 'drawing') return
  if (trace.length === 0) return
  const last = trace[trace.length - 1]
  const dirs = {ArrowUp:{dx:0,dy:-1},ArrowDown:{dx:0,dy:1},ArrowLeft:{dx:-1,dy:0},ArrowRight:{dx:1,dy:0}}
  const d = dirs[e.key]
  if (d) addCell(last.x + d.dx, last.y + d.dy)
  if (e.key === 'Backspace' || e.key === 'Delete') undoLast()
  if (e.key === 'Escape') clearTrace()
})

// ============================================================
//  Boutons
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      currentMode = btn.dataset.mode
    })
  })
  document.getElementById('welcomeStartBtn').addEventListener('click', () => {
    document.getElementById('welcome').hidden = true
    currentTargetIdx = 0
    applyLevel(0, true)  // applyLevel gère modeEl selon currentMode
  })

  document.getElementById('startBtn').addEventListener('click', () => {
    if (status === 'ready') startTimer()
    else if (status === 'playing' && paused) { paused = false; statusEl.textContent = 'En cours' }
  })
  document.getElementById('pauseBtn').addEventListener('click', () => {
    if (status === 'playing' && !paused) pauseTimer()
  })
  document.getElementById('resetBtn').addEventListener('click', () => { hideResultOverlay(); resetGame() })
  document.getElementById('clearTraceBtn').addEventListener('click', () => {
    if (status === 'playing' && !paused) clearTrace()
  })
  document.getElementById('newTargetBtn').addEventListener('click', () => {
    if (status === 'playing' && !paused) {
      placeStartAndTarget(); draw()
    }
  })

  const toggleBtn = document.getElementById('toggleObst')
  toggleBtn.addEventListener('click', () => {
    obstaclesEnabled = !obstaclesEnabled
    toggleBtn.textContent = obstaclesEnabled ? 'Desactiver obstacles' : 'Activer obstacles'
    obstacleCount = Math.max(0, parseInt(document.getElementById('obstCount').value) || 0)
    placeStartAndTarget(); draw()
  })

  soundToggle.addEventListener('change', e => { audioEnabled = e.target.checked; if (audioEnabled) ensureAudio() })
  document.getElementById('runTests').addEventListener('click', runTests)
  document.getElementById('nextLevelBtn').addEventListener('click', () => { hideResultOverlay(); advanceLevel() })
  document.getElementById('replayBtn').addEventListener('click', () => { hideResultOverlay(); applyLevel(currentLevel, true) })
})

loadAudioAssets()

// ============================================================
//  Tests
// ============================================================
function runTests() {
  const R = []
  const save = () => ({ obs:[...obstacles], tr:[...trace] })
  const restore = s => { obstacles=s.obs; trace=s.tr }
  R.push({n:'isAdjacent H',                ok: isAdjacent({x:2,y:2},{x:3,y:2}) })
  R.push({n:'isAdjacent V',                ok: isAdjacent({x:2,y:2},{x:2,y:3}) })
  R.push({n:'non adjacent diag',           ok: !isAdjacent({x:2,y:2},{x:3,y:3}) })
  // canAdd : tracé libre
  R.push({n:'canAdd trace vide ok',        ok: (() => { const s=save(); trace=[]; obstacles=[]; const r=canAdd(3,0); restore(s); return r })() })
  R.push({n:'canAdd adjacent ok',          ok: (() => { const s=save(); trace=[{x:2,y:0}]; obstacles=[]; const r=canAdd(3,0); restore(s); return r })() })
  R.push({n:'canAdd non-adjacent refusé',  ok: (() => { const s=save(); trace=[{x:2,y:0}]; obstacles=[]; const r=!canAdd(4,0); restore(s); return r })() })
  R.push({n:'canAdd obstacle refusé',      ok: (() => { const s=save(); trace=[{x:2,y:0}]; obstacles=[{x:3,y:0}]; const r=!canAdd(3,0); restore(s); return r })() })
  R.push({n:'canAdd déjà dans tracé refusé', ok: (() => { const s=save(); trace=[{x:2,y:0},{x:3,y:0}]; obstacles=[]; const r=!canAdd(2,0); restore(s); return r })() })
  R.push({n:'canAdd 10 cases ok',          ok: (() => { const s=save(); trace=[{x:0,y:0},{x:1,y:0},{x:2,y:0},{x:3,y:0},{x:4,y:0},{x:5,y:0},{x:6,y:0},{x:7,y:0},{x:8,y:0}]; obstacles=[]; const r=canAdd(8,1); restore(s); return r })() })
  // hasPath BFS
  R.push({n:'hasPath libre ok',            ok: (() => { const s=save(); obstacles=[]; const r=hasPath({x:0,y:0},{x:4,y:4}); restore(s); return r })() })
  R.push({n:'hasPath bloqué',              ok: (() => { const s=save(); obstacles=[{x:0,y:1},{x:1,y:0}]; const r=!hasPath({x:0,y:0},{x:2,y:2}); restore(s); return r })() })
  testResultsEl.innerHTML = R.map(r =>
    `${r.ok ? '<span style="color:green">PASS</span>':'<span style="color:red">FAIL</span>'} — ${r.n}`
  ).join('<br>')
}
