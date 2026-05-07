const COLS = 10, ROWS = 10;
const LABELS_COL = ['A','B','C','D','E','F','G','H','I','J'];
const LABELS_ROW = ['1','2','3','4','5','6','7','8','9','10'];

const SHIPS_DEF = [
  { name:'PORTAVIONES', size:5, id:'carrier' },
  { name:'ACORAZADO',   size:4, id:'battleship' },
  { name:'CRUCERO',     size:3, id:'cruiser' },
  { name:'SUBMARINO',   size:3, id:'submarine' },
  { name:'DESTRUCTOR',  size:2, id:'destroyer' },
];

// ── State ──
let playerBoard, enemyBoard;
let playerShips, enemyShips;
let placingIdx, placingOrientation;
let selectedCell;
let selectedGridId;
let gamePhase; // 'placing' | 'playing' | 'over'
let turn, hits, misses, sunkCount, cpuLastHit, cpuQueue;
let gameMode = 'cpu'; // 'cpu' | 'local'
let placingPlayer; // 1 | 2
let activePlayer;  // 1 | 2

function initState() {
  playerBoard = Array.from({length:ROWS}, ()=>Array(COLS).fill(null));
  enemyBoard  = Array.from({length:ROWS}, ()=>Array(COLS).fill(null));
  playerShips = SHIPS_DEF.map(s=>({...s, hits:0, cells:[], sunk:false}));
  enemyShips  = SHIPS_DEF.map(s=>({...s, hits:0, cells:[], sunk:false}));
  placingIdx = 0; placingOrientation = 'H';
  selectedCell = null;
  selectedGridId = null;
  gamePhase = 'placing';
  turn = 0; hits = 0; misses = 0; sunkCount = 0;
  cpuLastHit = null; cpuQueue = [];
  placingPlayer = 1;
  activePlayer = 1;
}

function getBoardByType(type){ return type==='player' ? playerBoard : enemyBoard; }
function getShipsByType(type){ return type==='player' ? playerShips : enemyShips; }
function getGridIdByType(type){ return type==='player' ? 'player-grid-wrap' : 'enemy-grid-wrap'; }
function getPlacementBoard(){ return placingPlayer===1 ? playerBoard : enemyBoard; }
function getPlacementShips(){ return placingPlayer===1 ? playerShips : enemyShips; }

function targetTypeForActive(){
  if(gameMode==='local') return activePlayer===1 ? 'enemy' : 'player';
  return 'enemy';
}

// ── Grid builder ──
function buildGrid(wrapperId, board, type) {
  const wrap = document.getElementById(wrapperId);
  wrap.innerHTML = '';

  // col labels
  const colRow = document.createElement('div');
  colRow.className = 'col-labels';
  LABELS_COL.forEach(l=>{
    const d = document.createElement('div');
    d.className = 'col-label'; d.textContent = l;
    colRow.appendChild(d);
  });
  wrap.appendChild(colRow);

  for(let r=0;r<ROWS;r++){
    const row = document.createElement('div');
    row.className = 'grid-row';
    const rl = document.createElement('div');
    rl.className = 'row-label'; rl.textContent = LABELS_ROW[r];
    row.appendChild(rl);
    for(let c=0;c<COLS;c++){
      const cell = document.createElement('div');
      cell.className = 'cell' + (type==='enemy'?' enemy':'');
      cell.dataset.r = r; cell.dataset.c = c;
      const icon = document.createElement('div');
      icon.className = 'icon'; cell.appendChild(icon);
      if(type==='place'){
        cell.addEventListener('mouseover', ()=>previewShip(r,c));
        cell.addEventListener('mouseout',  clearPreview);
        cell.addEventListener('click',     ()=>placeShipAt(r,c));
      } else if(type==='enemy'){
        cell.addEventListener('click',     ()=>selectCell(r,c,'enemy'));
        cell.addEventListener('dblclick',  ()=>doubleFire(r,c,'enemy'));
      } else if(type==='player'){
        cell.addEventListener('click',     ()=>selectCell(r,c,'player'));
        cell.addEventListener('dblclick',  ()=>doubleFire(r,c,'player'));
      }
      row.appendChild(cell);
    }
    wrap.appendChild(row);
  }
}

function getCell(wrapperId, r, c){
  const wrap = document.getElementById(wrapperId);
  return wrap ? wrap.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`) : null;
}

function renderBoard(wrapperId, board, showShips){
  for(let r=0;r<ROWS;r++){
    for(let c=0;c<COLS;c++){
      const cell = getCell(wrapperId, r, c);
      if(!cell) continue;
      const v = board[r][c];
      cell.className = 'cell' + (wrapperId==='enemy-grid-wrap'?' enemy':'');
      if(v==='hit')  cell.classList.add('hit');
      else if(v==='miss') cell.classList.add('miss');
      else if(v==='sunk') cell.classList.add('sunk');
      else if(v && showShips) cell.classList.add('ship');
    }
  }
}

// ── Ship placement ──
function toggleOrientation(){
  placingOrientation = placingOrientation==='H'?'V':'H';
  setStatus(`Orientación: ${placingOrientation==='H'?'HORIZONTAL':'VERTICAL'}`);
}

function shipCells(r,c,size,dir){
  const cells=[];
  for(let i=0;i<size;i++) cells.push(dir==='H'?[r,c+i]:[r+i,c]);
  return cells;
}

function isValidPlacement(board, cells){
  return cells.every(([r,c])=> r>=0&&r<ROWS&&c>=0&&c<COLS && !board[r][c]);
}

function previewShip(r,c){
  clearPreview();
  if(gamePhase!=='placing') return;
  const ship = SHIPS_DEF[placingIdx];
  const cells = shipCells(r,c,ship.size,placingOrientation);
  const valid = isValidPlacement(getPlacementBoard(), cells);
  cells.forEach(([pr,pc])=>{
    const cell = getCell('place-grid-wrap',pr,pc);
    if(cell) cell.classList.add(valid?'ship-placing':'ship-invalid');
  });
}

function clearPreview(){
  document.querySelectorAll('#place-grid-wrap .ship-placing, #place-grid-wrap .ship-invalid')
    .forEach(c=>{ c.classList.remove('ship-placing','ship-invalid'); });
}

function placeShipAt(r,c){
  if(gamePhase!=='placing') return;
  const ship = SHIPS_DEF[placingIdx];
  const cells = shipCells(r,c,ship.size,placingOrientation);
  const board = getPlacementBoard();
  const ships = getPlacementShips();
  if(!isValidPlacement(board,cells)){
    setStatus('¡POSICIÓN INVÁLIDA!', 'red'); return;
  }
  cells.forEach(([pr,pc])=>{ board[pr][pc]=ship.id; });
  ships[placingIdx].cells = cells;
  cells.forEach(([pr,pc])=>{
    const cell = getCell('place-grid-wrap',pr,pc);
    if(cell){ cell.classList.remove('ship-placing'); cell.classList.add('ship'); }
  });
  placingIdx++;
  if(placingIdx >= SHIPS_DEF.length){
    if(gameMode==='local' && placingPlayer===1){
      placingPlayer = 2;
      placingIdx = 0;
      placingOrientation = 'H';
      const first = SHIPS_DEF[0];
      clearPreview();
      buildGrid('place-grid-wrap', enemyBoard, 'place');
      document.getElementById('placing-ship-name').textContent = `${first.name} (${first.size})`;
      document.getElementById('placing-hint').textContent = 'Jugador 2: coloca tu flota';
      setStatus('Jugador 2: coloca tus barcos');
    } else {
      startGame();
    }
  } else {
    const next = SHIPS_DEF[placingIdx];
    document.getElementById('placing-ship-name').textContent = `${next.name} (${next.size})`;
    const who = gameMode==='local' ? `Jugador ${placingPlayer}: coloca` : 'Coloca tu';
    setStatus(`${who} ${next.name} (${next.size} casillas)`);
  }
}

function autoPlace(){
  const board = getPlacementBoard();
  const ships = getPlacementShips();
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) board[r][c]=null;
  ships.forEach(s=>{ s.cells=[]; s.hits=0; s.sunk=false; });
  // Clear grid
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const cell=getCell('place-grid-wrap',r,c);
    if(cell) cell.className='cell';
  }

  SHIPS_DEF.forEach((ship,idx)=>{
    let placed=false;
    let attempts=0;
    while(!placed && attempts<1000){
      attempts++;
      const dir=Math.random()<.5?'H':'V';
      const r=Math.floor(Math.random()*ROWS);
      const c=Math.floor(Math.random()*COLS);
      const cells=shipCells(r,c,ship.size,dir);
      if(isValidPlacement(board,cells)){
        cells.forEach(([pr,pc])=>{ board[pr][pc]=ship.id; });
        ships[idx].cells=cells;
        cells.forEach(([pr,pc])=>{
          const cell=getCell('place-grid-wrap',pr,pc);
          if(cell) cell.classList.add('ship');
        });
        placed=true;
      }
    }
  });
  placingIdx=SHIPS_DEF.length;
  if(gameMode==='local' && placingPlayer===1){
    placingPlayer = 2;
    placingIdx = 0;
    placingOrientation = 'H';
    const first = SHIPS_DEF[0];
    clearPreview();
    buildGrid('place-grid-wrap', enemyBoard, 'place');
    document.getElementById('placing-ship-name').textContent = `${first.name} (${first.size})`;
    document.getElementById('placing-hint').textContent = 'Jugador 2: coloca tu flota';
    setStatus('Jugador 2: coloca tus barcos');
  } else {
    startGame();
  }
}

function placeEnemyShips(){
  SHIPS_DEF.forEach((ship,idx)=>{
    let placed=false;
    while(!placed){
      const dir=Math.random()<.5?'H':'V';
      const r=Math.floor(Math.random()*ROWS);
      const c=Math.floor(Math.random()*COLS);
      const cells=shipCells(r,c,ship.size,dir);
      if(isValidPlacement(enemyBoard,cells)){
        cells.forEach(([pr,pc])=>{ enemyBoard[pr][pc]=ship.id; });
        enemyShips[idx].cells=cells;
        placed=true;
      }
    }
  });
}

// ── Game start ──
function startGame(){
  if(gameMode!=='local') placeEnemyShips();
  gamePhase='playing';
  activePlayer = 1;
  selectedCell = null;
  selectedGridId = null;
  document.getElementById('place-phase').style.display='none';
  document.getElementById('game').style.display='flex';
  buildGrid('player-grid-wrap', playerBoard, 'player');
  buildGrid('enemy-grid-wrap',  enemyBoard,  'enemy');
  renderBoard('player-grid-wrap', playerBoard, true);
  renderBoard('enemy-grid-wrap',  enemyBoard,  false);
  updateFleetStatus();
  updateProgress();
  updateModeLabels();
  setStatus(gameMode==='local' ? 'Jugador 1: selecciona una casilla para atacar.' : '¡BATALLA INICIADA! Selecciona una casilla para atacar.');
  addLog('▶ BATALLA INICIADA', '');
  document.getElementById('turn-badge').textContent='TURNO 1';
}

// ── Fire ──
function selectCell(r,c,gridType){
  if(gamePhase!=='playing') return;
  const targetType = targetTypeForActive();
  if(gridType && gridType!==targetType) return;
  const board = getBoardByType(targetType);
  if(board[r][c]==='hit'||board[r][c]==='miss'||board[r][c]==='sunk') return;
  // Clear prev
  if(selectedCell){
    const prev = getCell(selectedGridId || getGridIdByType(targetType), selectedCell[0], selectedCell[1]);
    if(prev) prev.classList.remove('selected');
  }
  selectedCell=[r,c];
  selectedGridId = getGridIdByType(targetType);
  const cell = getCell(selectedGridId,r,c);
  if(cell) cell.classList.add('selected');
  document.getElementById('btn-fire').disabled=false;
  const who = gameMode==='local' ? `Jugador ${activePlayer}` : 'Jugador';
  setStatus(`Objetivo seleccionado: ${LABELS_COL[c]}${LABELS_ROW[r]} — ${who} dispara`);
}

function fireSelected(){
  if(!selectedCell || gamePhase!=='playing') return;
  const [r,c] = selectedCell;
  selectedCell=null;
  selectedGridId=null;
  document.getElementById('btn-fire').disabled=true;
  playerFire(r,c);
}

function doubleFire(r,c,gridType){
  if(gamePhase!=='playing') return;
  const targetType = targetTypeForActive();
  if(gridType && gridType!==targetType) return;
  const board = getBoardByType(targetType);
  if(board[r][c]==='hit'||board[r][c]==='miss'||board[r][c]==='sunk') return;
  selectCell(r,c,gridType);
  fireSelected();
}

function playerFire(r,c){
  const targetType = targetTypeForActive();
  const board = getBoardByType(targetType);
  const ships = getShipsByType(targetType);
  const gridId = getGridIdByType(targetType);
  const shooter = gameMode==='local' ? `Jugador ${activePlayer}` : 'Tú';
  const prev = getCell(gridId,r,c);
  if(prev) prev.classList.remove('selected');
  const shipId = board[r][c];
  if(shipId && shipId!=='hit'&&shipId!=='miss'&&shipId!=='sunk'){
    board[r][c]='hit';
    hits++;
    const cell=getCell(gridId,r,c);
    if(cell){ cell.classList.remove('enemy'); cell.classList.add('hit'); }
    const ship = ships.find(s=>s.id===shipId);
    if(ship){ ship.hits++; }
    // Check sunk
    const sunkShip = checkSunk(board, ships, gridId);
    if(sunkShip){
      sunkCount++;
      addLog(`⚓ ${shooter} hundió ${sunkShip.name}!`, 'sunk-log');
      setStatus(`¡${shooter} hundió ${sunkShip.name}!`,'green');
    } else {
      addLog(`✕ ${shooter} impactó en ${LABELS_COL[c]}${LABELS_ROW[r]}`, 'hit-log');
      setStatus(`¡${shooter} impactó en ${LABELS_COL[c]}${LABELS_ROW[r]}!`,'green');
    }
    document.getElementById('s-hits').textContent=hits;
    document.getElementById('s-sunk').textContent=sunkCount;
  } else {
    board[r][c]='miss';
    misses++;
    const cell=getCell(gridId,r,c);
    if(cell){ cell.classList.remove('enemy'); cell.classList.add('miss'); }
    addLog(`○ ${shooter} falló en ${LABELS_COL[c]}${LABELS_ROW[r]}`, 'miss-log');
    setStatus(`${shooter} falló en ${LABELS_COL[c]}${LABELS_ROW[r]}`);
    document.getElementById('s-miss').textContent=misses;
  }
  turn++;
  document.getElementById('s-turns').textContent=turn;
  document.getElementById('turn-badge').textContent=`TURNO ${turn+1}`;
  updateFleetStatus();
  updateProgress();
  if(checkWin(ships)){
    endGame(gameMode==='local' ? activePlayer : true);
    return;
  }
  if(gameMode==='local'){
    activePlayer = activePlayer===1 ? 2 : 1;
    selectedCell = null;
    selectedGridId = null;
    document.getElementById('btn-fire').disabled=true;
    setStatus(`Turno de Jugador ${activePlayer}`);
    renderBoard('enemy-grid-wrap', enemyBoard, activePlayer===2);
    renderBoard('player-grid-wrap', playerBoard, activePlayer===1);
    showTurnAnnouncement(activePlayer);
  } else {
    setTimeout(cpuTurn, 900);
  }
}

// ── CPU AI ──
function cpuTurn(){
  if(gamePhase!=='playing') return;
  let r,c;
  if(cpuQueue.length>0){
    [r,c]=cpuQueue.shift();
    while(cpuQueue.length>0 && (playerBoard[r][c]==='hit'||playerBoard[r][c]==='miss'||playerBoard[r][c]==='sunk')){
      [r,c]=cpuQueue.shift();
    }
    if(playerBoard[r][c]==='hit'||playerBoard[r][c]==='miss'||playerBoard[r][c]==='sunk'){
      r=null;
    }
  }
  if(r===null||r===undefined){
    // Random untouched cell
    let attempts=0;
    do {
      r=Math.floor(Math.random()*ROWS);
      c=Math.floor(Math.random()*COLS);
      attempts++;
    } while((playerBoard[r][c]==='hit'||playerBoard[r][c]==='miss'||playerBoard[r][c]==='sunk') && attempts<200);
  }

  const shipId = playerBoard[r][c];
  if(shipId && shipId!=='hit'&&shipId!=='miss'&&shipId!=='sunk'){
    playerBoard[r][c]='hit';
    const cell=getCell('player-grid-wrap',r,c);
    if(cell){ cell.classList.remove('ship'); cell.classList.add('hit'); }
    const ship=playerShips.find(s=>s.id===shipId);
    if(ship) ship.hits++;
    // Queue adjacent
    [[r-1,c],[r+1,c],[r,c-1],[r,c+1]].forEach(([nr,nc])=>{
      if(nr>=0&&nr<ROWS&&nc>=0&&nc<COLS &&
         playerBoard[nr][nc]!=='hit'&&playerBoard[nr][nc]!=='miss'&&playerBoard[nr][nc]!=='sunk'){
        cpuQueue.push([nr,nc]);
      }
    });
    const sunkShip=checkSunk(playerBoard,playerShips,'player-grid-wrap');
    if(sunkShip){
      cpuQueue=[];
      addLog(`☠ CPU HUNDIÓ tu ${sunkShip.name}!`,'cpu-log');
      setStatus(`¡CPU HUNDIÓ TU ${sunkShip.name}!`,'red');
    } else {
      addLog(`☠ CPU impactó en ${LABELS_COL[c]}${LABELS_ROW[r]}`,'cpu-log');
    }
  } else {
    playerBoard[r][c]='miss';
    const cell=getCell('player-grid-wrap',r,c);
    if(cell){ cell.classList.remove('ship'); cell.classList.add('miss'); }
    addLog(`○ CPU falló en ${LABELS_COL[c]}${LABELS_ROW[r]}`,'');
  }
  updateFleetStatus(); updateProgress();
  if(checkWin(playerShips)){ endGame(false); }
}

// ── Sunk detection ──
function checkSunk(board, ships, gridId){
  for(const ship of ships){
    if(ship.sunk) continue;
    const allHit = ship.cells.every(([r,c])=> board[r][c]==='hit'||board[r][c]==='sunk');
    if(allHit && ship.hits>0 && ship.hits>=ship.size){
      ship.sunk=true;
      ship.cells.forEach(([r,c])=>{
        board[r][c]='sunk';
        const cell=getCell(gridId,r,c);
        if(cell){ cell.classList.remove('hit'); cell.classList.add('sunk'); }
      });
      return ship;
    }
  }
  return null;
}

function checkWin(ships){ return ships.every(s=>s.sunk); }

// ── UI Updates ──
function updateFleetStatus(){
  renderFleet('player-fleet-status', playerShips);
  renderFleet('enemy-fleet-status',  enemyShips, gameMode!=='local');
}

function renderFleet(id, ships, hideHp=false){
  const el=document.getElementById(id);
  if(!el) return;
  el.innerHTML='';
  ships.forEach(ship=>{
    const alive=ship.size-ship.hits;
    const pct=Math.max(0,(alive/ship.size)*100);
    const cls=ship.sunk?'sunk':ship.hits>0?'hit':'alive';
    const row=document.createElement('div'); row.className='ship-row';
    row.innerHTML=`
      <div class="ship-name">${ship.name.substring(0,8)}</div>
      <div class="ship-bar-track">
        <div class="ship-bar-fill ${cls}" style="width:${pct}%"></div>
      </div>
      <div class="ship-hp">${ship.sunk?'[X]':(hideHp?'???':`${alive}/${ship.size}`)}</div>
    `;
    el.appendChild(row);
  });
}

function updateProgress(){
  const pAlive=playerShips.filter(s=>!s.sunk).length;
  const eAlive=enemyShips.filter(s=>!s.sunk).length;
  const total=SHIPS_DEF.length;
  document.getElementById('prog-player').style.width=`${(pAlive/total)*100}%`;
  document.getElementById('prog-enemy').style.width=`${(eAlive/total)*100}%`;
  document.getElementById('prog-player-text').textContent=`${pAlive}/${total} barcos`;
  document.getElementById('prog-enemy-text').textContent=`${eAlive}/${total} barcos`;
}

function updateModeLabels(){
  if(gameMode!=='local'){
    document.getElementById('player-board-title').textContent='TU FLOTA';
    document.getElementById('enemy-board-title').textContent='FLOTA ENEMIGA';
    document.getElementById('prog-player-label').textContent='▶ TU FLOTA';
    document.getElementById('prog-enemy-label').textContent='◀ FLOTA ENEMIGA';
    document.getElementById('panel-player-title').textContent='▸ TU FLOTA';
    document.getElementById('panel-enemy-title').textContent='▸ FLOTA ENEMIGA';
  } else {
    document.getElementById('player-board-title').textContent='FLOTA JUGADOR 1';
    document.getElementById('enemy-board-title').textContent='FLOTA JUGADOR 2';
    document.getElementById('prog-player-label').textContent='▶ FLOTA JUGADOR 1';
    document.getElementById('prog-enemy-label').textContent='◀ FLOTA JUGADOR 2';
    document.getElementById('panel-player-title').textContent='▸ FLOTA JUGADOR 1';
    document.getElementById('panel-enemy-title').textContent='▸ FLOTA JUGADOR 2';
  }
}

// ── Log ──
function addLog(msg, cls){
  const ul=document.getElementById('log-list');
  if(!ul) return;
  const li=document.createElement('li');
  li.textContent=msg;
  li.className='new '+(cls||'');
  ul.insertBefore(li,ul.firstChild);
  setTimeout(()=>li.classList.remove('new'),1000);
  while(ul.children.length>8) ul.removeChild(ul.lastChild);
}

// ── Status ──
function setStatus(msg, color){
  const el=document.getElementById('status-text');
  if(!el) return;
  el.textContent=msg;
  el.style.color=color==='red'?'var(--red)':color==='green'?'var(--green)':'var(--blue)';
}

// ── End Game ──
function endGame(result){
  gamePhase='over';
  const screen=document.getElementById('gameover-screen');
  if(gameMode==='local'){
    const winner = result===2 ? 2 : 1;
    const loser = winner===1 ? 2 : 1;
    document.getElementById('go-title').textContent=`GANA JUGADOR ${winner}`;
    document.getElementById('go-title').style.color='var(--green)';
    document.getElementById('go-subtitle').textContent=`¡FLOTA DEL JUGADOR ${loser} DESTRUIDA!`;
  } else {
    const playerWon = !!result;
    document.getElementById('go-title').textContent=playerWon?'VICTORIA':'DERROTA';
    document.getElementById('go-title').style.color=playerWon?'var(--green)':'var(--red)';
    document.getElementById('go-subtitle').textContent=playerWon?'¡HAS DESTRUIDO LA FLOTA ENEMIGA!':'¡TU FLOTA HA SIDO DESTRUIDA!';
  }
  const acc=hits+misses>0?Math.round((hits/(hits+misses))*100):0;
  document.getElementById('go-stats').innerHTML=`
    IMPACTOS: ${hits}<br>
    FALLOS: ${misses}<br>
    BARCOS HUNDIDOS: ${sunkCount}<br>
    PRECISIÓN: ${acc}%<br>
    TURNOS: ${turn}
  `;
  screen.classList.add('show');
}

// ── Reset ──
function resetGame(){
  document.getElementById('gameover-screen').classList.remove('show');
  document.getElementById('game').style.display='none';
  document.getElementById('menu-screen').style.display='none';
  document.getElementById('place-phase').style.display='block';
  document.getElementById('turn-announcement').style.display='none';
  initState();
  document.getElementById('controls-modal').classList.remove('show');
  const first=SHIPS_DEF[0];
  document.getElementById('placing-ship-name').textContent=`${first.name} (${first.size})`;
  document.getElementById('placing-hint').textContent='Haz clic para colocar · Mueve el mouse para previsualizar';
  buildGrid('place-grid-wrap', playerBoard, 'place');
  setStatus('Coloca tus barcos en el tablero');
  updateModeLabels();
  document.getElementById('turn-badge').textContent='TURNO 0';
  document.getElementById('s-hits').textContent='0';
  document.getElementById('s-miss').textContent='0';
  document.getElementById('s-sunk').textContent='0';
  document.getElementById('s-turns').textContent='0';
  document.getElementById('log-list').innerHTML='';
}

function startGameCpu(){
  gameMode = 'cpu';
  resetGame();
}

function startGameLocal(){
  gameMode = 'local';
  resetGame();
  placingPlayer = 1;
  const first = SHIPS_DEF[0];
  document.getElementById('placing-ship-name').textContent = `${first.name} (${first.size})`;
  document.getElementById('placing-hint').textContent = 'Jugador 1: coloca tu flota';
  setStatus('Jugador 1: coloca tus barcos');
}

function openControls(){
  document.getElementById('controls-modal').classList.add('show');
}

function closeControls(){
  document.getElementById('controls-modal').classList.remove('show');
}

function goToMenu(){
  document.getElementById('place-phase').style.display='none';
  document.getElementById('game').style.display='none';
  document.getElementById('gameover-screen').classList.remove('show');
  document.getElementById('controls-modal').classList.remove('show');
  document.getElementById('turn-announcement').style.display='none';
  document.getElementById('menu-screen').style.display='flex';
  initState();
}

function showTurnAnnouncement(player){
  const announcement = document.getElementById('turn-announcement');
  if(!announcement) return;
  document.getElementById('turn-player-display').textContent = `JUGADOR ${player}`;
  announcement.style.display='flex';
  // Focus on the announcement to listen for Enter key
  announcement.focus();
}

function closeTurnAnnouncement(){
  const announcement = document.getElementById('turn-announcement');
  if(!announcement) return;
  announcement.style.display='none';
}

// ── MENU CANVAS (from menu.html) ──
(function(){
  const cv = document.getElementById('ocean-canvas');
  if(!cv) return;
  const cx = cv.getContext('2d');
  let W, H, t = 0;

  const stars = Array.from({length:70}, ()=>({
    x: Math.random(), y: Math.random()*.52,
    s: Math.random()<.25 ? 3 : 2,
    phase: Math.random()*Math.PI*2
  }));

  const horizonShips = [
    {rx:.1,  w:72, h:24, mast:{ox:18, h:22}},
    {rx:.62, w:95, h:18, mast:{ox:32, h:20}},
    {rx:.84, w:52, h:15, mast:{ox:10, h:15}},
  ];

  function R(x,y,w,h,col){ cx.fillStyle=col; cx.fillRect(Math.round(x),Math.round(y),w,h); }

  function resize(){
    W = cv.width  = cv.offsetWidth  || window.innerWidth;
    H = cv.height = cv.offsetHeight || window.innerHeight;
  }

  function draw(){
    t += .0035;
    cx.clearRect(0,0,W,H);

    const bands=[[0,.12,'#020507'],[.12,.28,'#030810'],[.28,.44,'#050C18'],[.44,.57,'#070F20']];
    bands.forEach(([y1,y2,c])=>{ cx.fillStyle=c; cx.fillRect(0,y1*H,W,(y2-y1)*H+1); });

    stars.forEach(s=>{
      const b=.4+.6*Math.sin(t*1.4+s.phase);
      cx.globalAlpha=b*.7;
      R(s.x*W, s.y*H, s.s, s.s, s.phase>.5*Math.PI?'#E8F1FF':'#4A9EFF');
    });
    cx.globalAlpha=1;

    const mx=W*.84, my=H*.09;
    R(mx,my,22,22,'#E0D8A8'); R(mx+2,my-2,18,26,'#E0D8A8'); R(mx+4,my-4,14,30,'#E0D8A8');
    R(mx+5,my,12,22,'#030810');

    const refX=mx+9;
    for(let ry=H*.59;ry<H;ry+=7){
      const rw=3+8*Math.abs(Math.sin(t*1.8+ry*.045));
      cx.globalAlpha=.06+.05*Math.sin(t*2.5+ry*.06);
      R(refX-rw/2,ry,rw,3,'#7AB8FF');
    }
    cx.globalAlpha=1;

    const hy=H*.57;
    cx.fillStyle='#0C2E4A'; cx.fillRect(0,hy-1,W,3);

    horizonShips.forEach(sh=>{
      const sx=sh.rx*W, sy=hy-sh.h;
      cx.fillStyle='#050D1A';
      cx.fillRect(sx,sy+sh.h*.4,sh.w,sh.h*.6);
      cx.fillRect(sx+sh.w*.18,sy,sh.w*.5,sh.h*.5);
      cx.fillRect(sx+sh.mast.ox,sy-sh.mast.h,3,sh.mast.h);
    });

    cx.fillStyle='#030A14';
    cx.fillRect(0,hy+2,W,H-hy-2);

    const vPts=[0,.12,.26,.39,.5,.61,.74,.88,1];
    cx.globalAlpha=.35;
    vPts.forEach(p=>{
      cx.strokeStyle='#0A1C2E'; cx.lineWidth=1;
      cx.beginPath(); cx.moveTo(W*.5,hy+2); cx.lineTo(W*p,H); cx.stroke();
    });
    cx.globalAlpha=1;

    [.62,.67,.73,.79,.85,.91,.97].forEach((p,i)=>{
      const y=hy+(H-hy)*(p-.57)/.43;
      if(y>H) return;
      cx.globalAlpha=.22+i*.04;
      cx.fillStyle='#0C2540';
      cx.fillRect(0,y+Math.sin(t+i*.8)*2,W,1);
    });
    cx.globalAlpha=1;

    for(let i=0;i<10;i++){
      const wx=(W*((i/10)+.025*Math.sin(t+i*1.1)))%W;
      const wy=hy+(H-hy)*(.08+.88*((i*.137+t*.04)%1));
      cx.globalAlpha=.1+.2*Math.abs(Math.sin(t*2.2+i));
      R(wx,wy,2,2,'#4A9EFF');
    }
    cx.globalAlpha=1;
  }

  function loop(){ draw(); requestAnimationFrame(loop); }
  resize();
  window.addEventListener('resize',resize);
  loop();
})();

// ── PIXEL SHIP (from menu.html) ──
(function(){
  const cv=document.getElementById('ship-canvas');
  if(!cv) return;
  const cx=cv.getContext('2d');
  const P=3;
  function px(x,y,col){ cx.fillStyle=col; cx.fillRect(x*P,y*P,P,P); }
  [[4,0],[4,1],[4,2],[3,2],[5,2]].forEach(([x,y])=>px(x,y,'#185FA5'));
  [[6,2],[7,2],[6,3],[7,3]].forEach(([x,y])=>px(x,y,'#185FA5'));
  [[3,4],[4,4],[5,4],[6,4],[7,4],[8,4]].forEach(([x,y])=>px(x,y,'#378ADD'));
  [[3,4],[5,4],[7,4]].forEach(([x,y])=>px(x,y,'#B5D4F4'));
  [[1,5],[2,5],[3,5],[4,5],[5,5],[6,5],[7,5],[8,5],[9,5],[10,5],[11,5]].forEach(([x,y])=>px(x,y,'#4A9EFF'));
  [[0,6],[1,6],[2,6],[3,6],[4,6],[5,6],[6,6],[7,6],[8,6],[9,6],[10,6],[11,6],[12,6]].forEach(([x,y])=>px(x,y,'#185FA5'));
  [[0,7],[1,7],[2,7],[3,7],[4,7],[5,7],[6,7],[7,7],[8,7],[9,7],[10,7],[11,7],[12,7]].forEach(([x,y])=>px(x,y,'#0C447C'));
})();

// ── Boot ──
initState();
document.getElementById('place-phase').style.display='none';
document.getElementById('game').style.display='none';
document.getElementById('gameover-screen').classList.remove('show');
document.getElementById('turn-announcement').style.display='none';
document.getElementById('menu-screen').style.display='flex';
updateModeLabels();

document.addEventListener('click', (e)=>{
  const modal=document.getElementById('controls-modal');
  if(modal.classList.contains('show') && e.target===modal){
    closeControls();
  }
});

document.addEventListener('keydown', (e)=>{
  if(gamePhase!=='placing') return;
  if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='ArrowLeft'||e.key==='ArrowRight'){
    toggleOrientation();
    e.preventDefault();
  }
});

document.addEventListener('keydown', (e)=>{
  const announcement = document.getElementById('turn-announcement');
  if(!announcement) return;
  if(announcement.style.display==='flex' && e.key==='Enter'){
    closeTurnAnnouncement();
    e.preventDefault();
  }
});
