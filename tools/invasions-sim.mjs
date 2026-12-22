// Najazdy (src/engine/invasions.js; DECISIONS.md once the module is decided):
// how often an explorer and those who went along beat a lone Najeźdźca in the
// exploration's last fight, without any penalty, by the Moc of both sides.
// Work in progress (22.12.2026, paused): the penalty's curve, the wider band
// of levels and the rewards are not in it yet.
//
//   node tools/invasions-sim.mjs 60,120 20     levels, characters at each
//
// Each level has characters of every class and path at levels 10% around it
// (difficulty-sim.mjs: a tenth casual, three tenths low, the rest realistic,
// from level 100 on 15% of the strongest), each on real explorations of 1 to
// 8 hours with its companions or the echoes of a Przymierze and its potions;
// only those that end as planned have a last fight. A row a side: how often
// it wins, against a Najeźdźca of about its explorer's own Moc and of one
// 1.3–1.8 times it, the HP the exploration left, the moves, the same without
// the duels' tempo, and where the fight is even by three measures of the
// side's strength (whole HP, the HP left, and the plain sum of the Moc).

import { readFileSync } from 'node:fs';
import * as engine from '../src/engine/index.js';
import * as inv from '../src/engine/invasions.js';
import { loadData } from './validate-data.mjs';
import { playerOf, bestPlayerOf, newestArea, withArea, companionsOf, roadKit, realisticPlan } from './difficulty-sim.mjs';
const content = engine.buildContent(loadData());
content.invasions = JSON.parse(readFileSync(new URL('../data/invasions.json', import.meta.url), 'utf8'));
function person(L, i, model, rng, spread=0.1) {
  const level=Math.max(25, Math.round(L*(1-spread+2*spread*rng.next())));
  const cls=content.classes[i%content.classes.length];
  const paths=content.skills.filter(s=>s.classId===cls.id).slice(0,3);
  const path=level>=45? paths[Math.floor(i/5)%paths.length].id : null; const set=rng.int(0,7);
  let p; try { p = model==='best'?bestPlayerOf(cls.id,level,content,set,path):playerOf(model,cls.id,level,content,set,path);} catch(e){ p=playerOf(model==='best'?'realistic':model,cls.id,level,content,set); }
  const f={character:p.character,equipped:p.equipped,name:`P${i}`};
  return {i,level,model,cls:cls.id,form:p.character.evolution??cls.id,plan:p.plan??realisticPlan(level),f,moc:inv.invasionPower(f,content)};
}
function population(L, n, seed='pop', spread=0.1) {
  const rng = engine.createRng(`${seed}:${L}`);
  return Array.from({length:n},(_,i)=>{ const u=rng.next(); return person(L,i,u<.1?'casual':u<.4?'low':u<.85||L<100?'realistic':'best',rng,spread); });
}
// End states of explorations of a player with a side of a kind (successful only).
function states(one, want, { kind='companions', count=2, pop=[], tag='st', max=12 }={}) {
  const out=[]; const area=newestArea(one.level, content); const local=withArea(area,content);
  const full=(p)=>engine.playerCombatant({character:p.f.character,equipped:p.f.equipped,name:'S',area},local).maxHp;
  const lens=[60,60,120,240,480].filter(m=>m<=engine.longestHunt(one.level,content));
  for (let k=0;k<max && out.length<want;k++) {
    const minutes=lens[k%lens.length]; const kit=roadKit(one.plan,area,minutes,content);
    const base={character:one.f.character,equipped:one.f.equipped,hp:full(one),name:'S',areaId:area.id,minutes,seed:`${tag}:${kind}:${count}:${one.i}:${k}`,...kit};
    let hunt, mates=[], mocs=[];
    if (kind==='companions') {
      const comps=companionsOf(one.plan.companions?one.plan:{...one.plan,companions:2},one.level,one.i+k,local).slice(0,count);
      hunt=engine.simulateHunt({...base,companions:comps},local);
      if (hunt.result!=='success') continue;
      for (const c of comps) { const e=(hunt.companions??[]).find(x=>x.id===c.id); if(!e||e.fainted||e.hpEnd<=0) continue; mates.push({companion:c,hp:e.hpEnd}); mocs.push({m:engine.companionPower(c,one.f.character,content),h:e.hpEnd/e.maxHp}); }
    } else {
      const others=Array.from({length:count},(_,j)=>pop[(one.i*7+k*3+j*5+1)%pop.length]).filter(o=>o!==one);
      const roster=[{id:'lead',name:'S',character:one.f.character,equipped:one.f.equipped,hp:full(one),potions:kit.potions??{},healBelow:kit.healBelow,windows:{}},...others.map((o,j)=>({id:`p${j}`,name:`E${j}`,character:o.f.character,equipped:o.f.equipped,hp:full(o),windows:{}}))];
      hunt=engine.simulateHunt({...base,roster,self:'lead',lootSeed:`${base.seed}:l`},local);
      if (hunt.result!=='success') continue;
      others.forEach((o,j)=>{ const e=hunt.partners.find(x=>x.id===`p${j}`); if(!e||e.hpEnd<=0) return; mates.push({...o.f,hp:e.hpEnd,mana:e.manaEnd??null}); mocs.push({m:o.moc,h:e.hpEnd/e.maxHp}); });
    }
    out.push({hunt,minutes,mates,mocs:[{m:one.moc,h:hunt.hpEnd/hunt.maxHp},...mocs],target:{...one.f,hp:hunt.hpEnd,mana:hunt.manaEnd??null,potions:inv.potionsAfter(hunt,kit.potions??{}),healBelow:kit.healBelow}});
  }
  return out;
}
const Ls=(process.argv[2]??'60,120,200,300').split(',').map(Number); const N=Number(process.argv[3]??30);
for (const L of Ls) { const pop=population(L,N); const t0=performance.now(); let d=0;
 for (const [kind,count] of [['companions',0],['companions',1],['companions',2],['echoes',1],['echoes',2]]) {
  const rows=[]; let hs=[],pot=0,plainMoves=0,moves=0,plainWin=0,pn=0;
  for (const p of pop) for (const [si,s] of states(p,2,{kind,count,pop}).entries()) { hs.push(s.mocs[0].h); pot+=Object.keys(s.target.potions).length>0;
    for (let k=0;k<4;k++){ const v=pop[(p.i*3+k*7+si*11+2)%pop.length]; if(v===p) continue; if(!inv.invasionLevels(v.level,p.level,content)) continue;
      const fresh=s.mocs.map(x=>x.m), worn=s.mocs.map(x=>x.m*Math.sqrt(x.h)); let w=0; for(let q=0;q<4;q++){ const r=inv.invasionFight({target:s.target,mates:s.mates,invader:v.f,penalty:0,seed:`${L}:${p.i}:${si}:${k}:${q}`},content,{record:false}); w+=r.winner==='target'; moves+=r.moves; d++; }
      const r2=inv.invasionFight({target:s.target,mates:s.mates,invader:v.f,penalty:0,seed:`${L}:${p.i}:${si}:${k}`,tempo:1},content,{record:false}); plainMoves+=r2.moves; plainWin+=r2.winner==='target'; pn++;
      rows.push({w:w/4,rSolo:v.moc/p.moc,rSide:v.moc/inv.sidePower(fresh),rWorn:v.moc/inv.sidePower(worn),rSum:v.moc/worn.reduce((a,b)=>a+b,0)}); } }
  hs.sort((a,b)=>a-b); const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  // logistic fit through ln r
  const fit=(key)=>{ let a=0,b=-3; for(let it=0;it<400;it++){ let ga=0,gb=0; for(const o of rows){ const x=Math.log(o[key]); const pr=1/(1+Math.exp(-(a+b*x))); ga+=o.w-pr; gb+=(o.w-pr)*x; } a+=ga/rows.length*2; b+=gb/rows.length*8; } const ll=avg(rows.map(o=>{const x=Math.log(o[key]);const pr=Math.min(.999,Math.max(.001,1/(1+Math.exp(-(a+b*x)))));return o.w*Math.log(pr)+(1-o.w)*Math.log(1-pr);})); return `50%@${Math.exp(-a/b).toFixed(2)} slope ${b.toFixed(1)} ll ${ll.toFixed(3)}`; };
  const eq=rows.filter(o=>o.rSolo>.9&&o.rSolo<1.1), st=rows.filter(o=>o.rSolo>=1.3&&o.rSolo<1.8);
  console.log(L,kind,count,`n${rows.length} side wins ${(avg(rows.map(o=>o.w))*100).toFixed(0)}% | vs equal Moc ${(avg(eq.map(o=>o.w))*100).toFixed(0)}% (${eq.length}) vs 1.3-1.8x ${st.length?(avg(st.map(o=>o.w))*100).toFixed(0):'-'}% (${st.length}) | hp p25 ${hs[Math.floor(hs.length*.25)]?.toFixed(2)} p50 ${hs[Math.floor(hs.length*.5)]?.toFixed(2)} pot ${(pot/hs.length).toFixed(2)} | moves ${(moves/rows.length/4).toFixed(0)} | tempo1: moves ${(plainMoves/pn).toFixed(1)} side wins ${(plainWin/pn*100).toFixed(0)}% | side ${fit('rSide')} | worn ${fit('rWorn')} | sum ${fit('rSum')}`);
 }
 console.log('   ', ((performance.now()-t0)/1000).toFixed(0)+'s', d,'fights'); }
