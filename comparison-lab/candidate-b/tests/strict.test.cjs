'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const v1=require('../candidate.js');
const v2=require('../candidate-v2.js');
const input=()=>({
  source:'  one  ', command:'Trim lines', mode:'act',
  scene:{window:'desk',revision:1,nodes:[{id:'source',label:'Document',role:'textbox',visible:true,enabled:true,rect:[0,0,20,20]}]},
  events:['preview','approve','tick'].map(type=>({type}))
});
const extra=(f,props={})=>f.scene.nodes.push({...f.scene.nodes[0],id:'distractor',rect:[20,0,20,20],...props});
const refuse=f=>{
  const out=v2.run(f);
  assert.equal(out.status,'held');
  assert.equal(out.source,f.source);
  assert.equal(out.preview,null);
  assert.ok(!out.trace.some(t=>t.op==='verified'));
};
test('v1 regression retained for reproducibility only: duplicate document',()=>{
  const f=input();extra(f);assert.equal(v1.run(f).status,'done');refuse(f);
});
test('v1 regression retained for reproducibility only: augmented approval',()=>{
  const f=input(); f.events[1].another=true;assert.equal(v1.run(f).status,'done');refuse(f);
});
for(const label of ['document',' DOCUMENT','Document ', 'D o c u m e n t'.replaceAll(' ','')]){
  for (const role of ['button','textbox']) {
    test('v2 ambiguous '+role+' '+JSON.stringify(label),()=>{const f=input();extra(f,{label,role});refuse(f);});
  }
}
for(const props of [{visible:false},{enabled:false},{label:'Summary'}]) {
  test('v2 accepts distinct or inactive label '+JSON.stringify(props),()=>{const f=input();extra(f,props);assert.equal(v2.run(f).status,'done');});
}
for(const index of [0,1,2]) {
  test('v2 refuses augmented event at '+index,()=>{
    const f=input();f.events[index].token='field';refuse(f);
    assert.equal(v2.run(f).trace[index].op,'held');
  });
  test('v2 refuses inherited type at '+index,()=>{
    const f=input();f.events[index]=Object.create(f.events[index]);refuse(f);
  });
  test('v2 refuses getter event without invoking it at '+index,()=>{
    const f=input();let hit=0;const type=f.events[index].type;
    f.events[index]={get type(){hit++;return type;}};refuse(f);assert.equal(hit,0);
  });
  test('v2 refuses non-enumerable second property at '+index,()=>{
    const f=input();Object.defineProperty(f.events[index],'authority',{value:true});refuse(f);
  });
}
test('augmented undo ignored after terminal',()=>{
  const f=input();f.events.push({type:'undo',extra:1});
  const out=v2.run(f);assert.equal(out.status,'done');assert.equal(out.source,'one');
  assert.equal(out.trace.at(-1).op,'ignored');
});
test('valid undo still works',()=>{
  const f=input();f.events.push({type:'undo'});const o=v2.run(f);
  assert.equal(o.status,'undone');assert.equal(o.source,f.source);
});
for(const rect of [[0,0,1282,800],[0,0,1280,802],[1279,798,2,2],[1278,799,2,2],[0,-1,2,2],[-1,0,2,2]]) {
  test('v2 outside synthetic viewport '+String(rect),()=>{const f=input();f.scene.nodes[0].rect=rect;refuse(f);});
}
test('v2 exact full-screen rectangle allowed',()=>{
  const f=input(); f.scene.nodes[0].rect=[0,0,1280,800];assert.equal(v2.run(f).status,'done');
});
test('v2 exact bottom-right rectangle allowed',()=>{
  const f=input(); f.scene.nodes[0].rect=[1278,798,2,2];assert.equal(v2.run(f).status,'done');
});
for(const rect of [[0,0,3,4],[0,0,4,3],[0.5,0,4,4],[0,0.5,4,4],[0,0,4,4.5]]) {
  test('v2 rejects non-contract synthetic rectangle '+String(rect),()=>{const f=input();f.scene.nodes[0].rect=rect;refuse(f);});
}
