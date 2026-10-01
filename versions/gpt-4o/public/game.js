const TILE_SIZE=24;
const WIDTH=19;
const HEIGHT=21;

const MAZE_STR=[
"###################",
"#........#........#",
"#O##.###.#.###.##O#",
"#.................#",
"#.##.#.#####.#.##.#",
"#....#...#...#....#",
"####.###.#.###.####",
"####.#.......#.####",
"####.#.##=##.#.####",
"........#...#......",
"####.#.#####.#.####",
"####.#.......#.####",
"####.#.#####.#.####",
"#........#........#",
"#.##.###.#.###.##.#",
"#O.#.....POO...#.O#",
"##.#.#.#####.#.#.##",
"#....#...#...#....#",
"#.######.#.######.#",
"#.................#",
"###################",
];
const MAZE=MAZE_STR.map(r=>r.split(''));
const RAW_GRID=MAZE.map(r=>r.slice());

function canMove(grid,x,y){const w=grid[0].length;const xWrap=((x%w)+w)%w;return grid[y][xWrap]!="#";}

function newGame(){const grid=RAW_GRID.map(r=>r.slice());let dots=0;let pacSpawn=null;let ghostSpawn=null;for(let y=0;y<HEIGHT;++y){for(let x=0;x<WIDTH;++x){const ch=grid[y][x];if(ch==="."||ch==="O"||ch==="="||ch==="P")dots++;if(ch==="P")pacSpawn={x,y};if(ch==="=")ghostSpawn={x,y};}}if(!pacSpawn)throw new Error("Pac spawn missing");if(!ghostSpawn)throw new Error("Ghost house missing");const state={grid,score:0,lives:3,dotsRemaining:dots,mode:"playing",frightenedTimer:0,soundOn:false,pacSpawnX:pacSpawn.x,pacSpawnY:pacSpawn.y,pac:{x:pacSpawn.x*TILE_SIZE,y:pacSpawn.y*TILE_SIZE,wanted:{dx:0,dy:0}},ghosts:[]};for(let i=0;i<4;++i){const g={spawnX:ghostSpawn.x*TILE_SIZE,spawnY:ghostSpawn.y*TILE_SIZE,x:ghostSpawn.x*TILE_SIZE,y:ghostSpawn.y*TILE_SIZE,state:"active",respawnTimer:0,dirX:0,dirY:0};state.ghosts.push(g);}return state;}

function tick(state,dtMs){if(state.mode!="playing")return state;if(state.frightenedTimer>0){state.frightenedTimer-=dtMs;if(state.frightenedTimer<0)state.frightenedTimer=0;}state.ghosts.forEach(g=>{if(g.state=="dead"){g.respawnTimer-=dtMs;if(g.respawnTimer<=0){g.state="active";g.respawnTimer=0;g.x=g.spawnX;g.y=g.spawnY;}}});const pac=state.pac;const wanted=pac.wanted;if((wanted.dx!==0||wanted.dy!==0)&&canMove(state.grid,pac.x/TILE_SIZE+wanted.dx,pac.y/TILE_SIZE+wanted.dy)){pac.x+=wanted.dx*TILE_SIZE;pac.y+=wanted.dy*TILE_SIZE;}pac.wanted={dx:0,dy:0};const px=pac.x/TILE_SIZE;const py=pac.y/TILE_SIZE;const cell=state.grid[py][px];if(cell!=" "){state.grid[py][px]=" ";if(cell=="."){state.score+=10;state.dotsRemaining--;}else if(cell=="O"){state.score+=50;state.dotsRemaining--;state.frightenedTimer=6000;}}state.ghosts.forEach(g=>{if(g.state!="active")return;if(Math.abs(pac.x-g.x)<TILE_SIZE&&Math.abs(pac.y-g.y)<TILE_SIZE){if(state.frightenedTimer>0){g.state="dead";g.respawnTimer=5000;state.score+=200;}else{state.lives--;const spawnX=state.pacSpawnX*TILE_SIZE;const spawnY=state.pacSpawnY*TILE_SIZE;state.pac.x=spawnX;state.pac.y=spawnY;state.pac.wanted={dx:0,dy:0};state.ghosts.forEach(h=>{if(h.state!="dead"){h.x=h.spawnX;h.y=h.spawnY;h.state="active";}});if(state.lives<=0)state.mode="gameover";}}});if(state.dotsRemaining<=0)state.mode="youwin";return state;}

function draw(state,ctx){ctx.fillStyle="black";ctx.fillRect(0,0,WIDTH*TILE_SIZE,HEIGHT*TILE_SIZE);for(let y=0; y<HEIGHT; ++y){for(let x=0; x<WIDTH; ++x){const ch=state.grid[y][x];const px=x*TILE_SIZE;const py=y*TILE_SIZE;if(ch==="#"){ctx.fillStyle="blue";ctx.fillRect(px,py,TILE_SIZE,TILE_SIZE);}else if(ch=="."){ctx.fillStyle="white";ctx.beginPath();ctx.arc(px+TILE_SIZE/2,py+TILE_SIZE/2,3,0,Math.PI*2);ctx.fill();}else if(ch=="O"){ctx.fillStyle="white";ctx.beginPath();ctx.arc(px+TILE_SIZE/2,py+TILE_SIZE/2,6,0,Math.PI*2);ctx.fill();}}}ctx.fillStyle="yellow";ctx.beginPath();ctx.arc(state.pac.x+TILE_SIZE/2,state.pac.y+TILE_SIZE/2,TILE_SIZE/2-2,0,Math.PI*2);ctx.fill();state.ghosts.forEach((g,i)=>{if(g.state=="active"){let col=["red","cyan","red","orange"][i]||"white";if(state.frightenedTimer>0)col="blue";ctx.fillStyle=col;ctx.beginPath();ctx.arc(g.x+TILE_SIZE/2,g.y+TILE_SIZE/2,TILE_SIZE/2-2,0,Math.PI*2);ctx.fill();}});ctx.fillStyle="white";ctx.font="14px monospace";ctx.fillText(`SCORE ${state.score}`,5,15);ctx.fillText(`LIVES ${state.lives}`,5,30);if(state.mode=="youwin"){ctx.fillStyle="green";ctx.font="bold 24px sans-serif";ctx.fillText("YOU WIN",WIDTH*TILE_SIZE/2-50,HEIGHT*TILE_SIZE/2);}if(state.mode=="gameover"){ctx.fillStyle="red";ctx.font="bold 24px sans-serif";ctx.fillText("GAME OVER",WIDTH*TILE_SIZE/2-70,HEIGHT*TILE_SIZE/2);}}

if(typeof document!=='undefined'){const canvas=document.getElementById("game");canvas.width=WIDTH*TILE_SIZE;canvas.height=HEIGHT*TILE_SIZE;const ctx=canvas.getContext("2d");const state=newGame();let lastTime=performance.now();function loop(time){const dt=time-lastTime;lastTime=time;tick(state,dt);draw(state,ctx);requestAnimationFrame(loop);}requestAnimationFrame(loop);document.addEventListener("keydown",e=>{const pac=state.pac;switch(e.key){case "ArrowUp":pac.wanted={dx:0,dy:-1};break;case "ArrowDown":pac.wanted={dx:0,dy:1};break;case "ArrowLeft":pac.wanted={dx:-1,dy:0};break;case "ArrowRight":pac.wanted={dx:1,dy:0};break;case "s":case "S":state.soundOn=!state.soundOn;break;}e.preventDefault();});}

module.exports={MAZE,tick,newGame,draw};