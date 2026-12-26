// Bot chơi bằng đúng pipeline input (sự kiện phím/chuột DOM). Tua nhanh = chạy nhiều advance(1/60) mỗi khung hình.
window.__bot=(opt)=>{ const g=__game, cv=g.engine.renderer.domElement, log=[], st={t:0,deaths:[],marks:[],shots:[],minHpBoss:1,boundary:-9,pen:-9};
 const kd=c=>window.dispatchEvent(new KeyboardEvent('keydown',{code:c,bubbles:true})), ku=c=>window.dispatchEvent(new KeyboardEvent('keyup',{code:c,bubbles:true}));
 const tap=c=>{kd(c);ku(c)}, click=()=>cv.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));
 const held={}; const hold=(c,on)=>{ if(!!held[c]===on)return; held[c]=on; on?kd(c):ku(c); };
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 let WP=null; import('/src/core/sites.ts').then((m)=>{WP=Object.fromEntries(Object.entries(m.HOME_SITE).map(([a,s])=>[a,m.SITES[s].main.map((n)=>[n.x,n.z])]));});
 // Giữ hướng vài tick rồi nhấn chiêu, như người chơi ra biến chiêu
 let mod=null, modT=0, airT=0; const combo=(k,dir)=>{ mod=dir||[null,'KeyS','KeyW','KeyA','KeyD'][Math.floor(Math.random()*5)]; if(mod){ hold('KeyW',mod==='KeyW'); hold(mod,true); modT=4; } else hold('KeyW',false); tap(k); };
 let decided=new WeakMap(), cd=0, wp=0, area='', stuck=0, last=[0,0], shopT=0, side=1;
 const look=yaw=>{ const d=wrap(yaw-g.cam.yaw); if(Math.abs(d)>.03) window.dispatchEvent(new MouseEvent('mousemove',{movementX:-Math.max(-300,Math.min(300,d/.0023*.35))})); };
 const moveTo=(x,z)=>{ const p=g.player.pos, yaw=Math.atan2(x-p.x,z-p.z); look(yaw); hold('KeyW',Math.abs(wrap(yaw-g.cam.yaw))<1); hold('KeyS',false); };
 const foesNear=()=>g.enemies.filter(e=>e.alive).length;
 const mark=(m)=>{ st.lastMark=st.t; st.marks.push([+(st.t).toFixed(1),m]); };
 g.events.on('phase2',()=>mark('phase2')); g.events.on('playerDied',()=>mark('died '+(g.encounters.boss?.kind||area)));
 g.events.on('danger',()=>{st.danger=(st.danger||0)+1}); g.events.on('enemyBroken',()=>{st.broken=(st.broken||0)+1});
 const used=st.skills={}; g.events.on('skill',s=>{used[s.name]=(used[s.name]||0)+1});
 let prevCleared=0;
 const shop=()=>{ const card=document.querySelector('.cult .card'); if(card){ card.click(); return; } const btns=[...document.querySelectorAll('.cult .btn:not(.carry):not(.put .btn):not(.hold)')].filter(b=>!b.disabled); if(!btns.length){ document.querySelector('.cult .close').click(); return; }
  const pr=[/Đột phá/,/Lĩnh ngộ/]; const b=btns.find(b=>pr[0].test(b.textContent))||btns.find(b=>pr[1].test(b.textContent))||btns[Math.floor(Math.random()*btns.length)]; b.click(); };
 let prevState=''; const tick=()=>{ st.t+=1/60; const p=g.player; if(g.state!==prevState){ if(g.state==='playing') for(const c in held) held[c]=false; prevState=g.state; }
  st.pos=[+p.pos.x.toFixed(1),+p.pos.z.toFixed(1),g.state,wp,g.encounters.boss?.hp|0,foesNear()]; if(g.state==='cultivate'){ if((shopT+=1/60)>.3){shopT=0;shop();} return; }
  if(g.state!=='playing')return; const a=g.world.area; if(a.id!==area){area=a.id;wp=0;mark('area '+area);}
  const C=a.collision; st.boundary=Math.max(st.boundary,C.boundaryDistance(p.pos.x,p.pos.z)+p.radius); {const u=C.heightAt(p.pos.x,p.pos.z)-p.pos.y; if(u>(st.under||.02)){st.under=+u.toFixed(3);st.underAt=[a.id,p.pos.x.toFixed(1),p.pos.z.toFixed(1),p.grounded,p.attack?.def.id,g.skills.dashing];}}
  if(g.progress.cleared.length!==prevCleared){prevCleared=g.progress.cleared.length;mark('cleared '+g.progress.cleared.at(-1)+' hp'+Math.round(p.hp)+' pot'+p.potions+' stones'+p.stones);}
  cd-=1/60; const foes=g.enemies.filter(e=>e.alive&&e.alerted&&e.distTo(p.pos)<30).sort((x,y)=>x.distTo(p.pos)-y.distTo(p.pos));
  if(foes.length){ const boss=g.encounters.boss, f=foes[0], d=f.distTo(p.pos); if(boss)st.minHpBoss=Math.min(1,boss.hp/boss.maxHp);
   // phản xạ với đòn sắp tới; tỉ lệ mắc lỗi = opt.miss
   for(const e of foes){ const k=e.attack; if(!k||k.phase!=='windup')continue; const left=k.windup-k.t, reach=e.distTo(p.pos)-(k.def.lunge+k.def.range+(k.def.aoe?.radius||0)); if(k.def.projectile||reach>1.5)continue;
     if(left<.1&&!decided.has(k)){ decided.set(k,1); if(Math.random()<opt.miss)continue; if(k.def.kind==='danger'){ side=-side; hold('KeyW',false); hold(side>0?'KeyD':'KeyA',true); setTimeout(()=>{hold('KeyD',false);hold('KeyA',false)},0); tap('ShiftLeft'); } else tap('KeyV'); return; } }
   for(const s of g.projectiles.shots){ if(s.active&&s.src.team==='enemy'&&!s.reflected&&!decided.has(s.spec)){ const q=Math.hypot(s.pos.x-p.pos.x,s.pos.z-p.pos.z); if(q<2.6){decided.set(s.spec,1); if(Math.random()>opt.miss)tap('KeyV');return;} } }
   if(p.hp<p.maxHp*.4&&p.potions>0&&(d>3.2||!foes.some(e=>e.attack))){ hold('KeyW',false); tap('Digit5'); return; }
   if(p.edge&&p.element!==p.edge)tap('KeyG');
   if(airT>0&&--airT===0)click();
   const yaw=Math.atan2(f.pos.x-p.pos.x,f.pos.z-p.pos.z); look(yaw); if(mod){ if(--modT<=0){ if(mod!=='KeyW')hold(mod,false); mod=null; } } else hold('KeyW',d>2.1);
   if(cd<=0){ cd=.12+Math.random()*.18; const art=p.carried.map((id,i)=>[id,'Digit'+(i+1),{talisman:16,thunder:26,array:38,dharma:45,palm:55,domain:65}[id]??40]).find(([id,,mp])=>id&&g.skills.cooldowns[id]<=0&&p.mp>=mp&&(boss||foes.length>1||id==='talisman')); if(art&&d<12&&Math.random()<.35)tap(art[1]); else if(p.skills.has('swords')&&p.mp>=50&&g.skills.cooldowns.swords<=0&&(boss||foes.length>2))tap('KeyR'); else if(p.skills.has('wave')&&p.mp>=(p.skills.has('swords')&&boss?66:16)&&g.skills.cooldowns.wave<=0)combo('KeyQ'); else if(p.skills.has('dash')&&d>5&&d<9&&p.mp>30&&g.skills.cooldowns.dash<=0)tap('KeyE'); else if(p.skills.has('dash')&&d<2.2&&p.mp>30&&Math.random()<.08)combo('KeyE','KeyS'); else if(d<2.9){ if(p.grounded&&!p.attack&&Math.random()<.07){tap('Space');airT=14;} else click(); } }
   return; }
  // ngoài trận: mua nâng cấp, đi tiếp
  if(!g.inCombat&&p.grounded&&p.stones>=26&&(st.lastShop??-99)<st.t-12&&!g.stones.items.some(s=>s.active)){ st.lastShop=st.t; tap('KeyC'); return; }
  if(g.enemies.some(e=>!e.alive)&&g.stones.items.some(s=>s.active)){ hold('KeyW',false); return; }
  if(p.hp<p.maxHp*.5&&p.potions>1){ hold('KeyW',false); tap('Digit5'); return; }
  if(!WP)return; const L=WP[a.id], w=L[Math.min(wp,L.length-1)]; if(Math.hypot(w[0]-p.pos.x,w[1]-p.pos.z)<1.4&&wp<L.length-1)wp++;
  moveTo(w[0],w[1]); if(a.portal?.active&&Math.hypot(a.portal.x-p.pos.x,a.portal.z-p.pos.z)<2.7)tap('KeyF');
  if((stuck+=1/60)>1){ if(Math.hypot(p.pos.x-last[0],p.pos.z-last[1])<.5){ side=-side; tap('Space'); hold(side>0?'KeyD':'KeyA',true); setTimeout(()=>{hold('KeyD',false);hold('KeyA',false)},120); st.stuck=(st.stuck||0)+1;} last=[p.pos.x,p.pos.z]; stuck=0; }
 };
 const E=g.engine, orig=E.tick.bind(E); E.setQuality('low');
 E.tick=function(now){ E.last=now; if(g.state==='playing'||g.state==='cultivate'||g.state==='dead'||g.state==='ending'){ for(let i=0;i<opt.speed;i++){ tick(); E.advance(1/60); if(g.state==='playing'){const l=g.input.takeLook(); g.cam.look(l.x,l.y); g.progress.playTime+=1/60*(i?1:0);} } if(g.timer>0)g.timer=Math.max(.001,g.timer-(opt.speed-1)/60); } else { prevState=g.state; } E.render(1/60);
  if(g.state==='spoils'){ const b=document.querySelector('.dead:not(.hidden) .btn'); if(b&&!st.boardAt){ st.boardAt=1; mark('board '+b.textContent); b.click(); } } else st.boardAt=0;
  if(g.state==='dead'){ const b=document.querySelector('.dead:not(.hidden) .btn'); if(b){ st.deaths.push(area+':'+(g.encounters.boss?.kind||'')); wp=0; b.click(); } } };
 return st; };
