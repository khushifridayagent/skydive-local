'use strict';
// Additional acceptance checks for the 1280 × 800 synthetic frame.
// This file intentionally references v2 only and needs no benchmark oracles.
const test = require('node:test');
const assert = require('node:assert/strict');
const {Session,run} = require('./candidate-v2.js');

function scene(rect) {
  return {window:'desk',revision:1,nodes:[
    {id:'source',label:'Document',role:'textbox',rect:[8,8,240,180],visible:true,enabled:true},
    {id:'mark',label:'Marker',role:'button',rect,visible:true,enabled:true}
  ]};
}
function sample(rect,mode='guide') {
  return {mode,scene:scene(rect),source:'b\na',command:mode==='guide'?'Show me Marker':'sort lines',
    events:(mode==='guide' ? ['guide'] : mode==='practice' ? ['preview'] : ['preview','approve','tick']).map(type=>({type}))};
}
function verifyHeld(s, source='b\na') {
  assert.equal(s.status,'held');
  assert.equal(s.source,source);
  assert.equal(s.preview,null);
  assert.equal(s.target,null);
  assert.equal(s.point,null);
}
for (const [name,rect,point] of [
  ['origin',[0,0,2,2],[1,1]],
  ['right edge',[1278,0,2,2],[1279,1]],
  ['bottom edge',[0,798,2,2],[1,799]],
  ['bottom right',[1278,798,2,2],[1279,799]],
  ['entire viewport',[0,0,1280,800],[640,400]],
  ['odd origin',[3,101,10,20],[8,111]]
]) {
  test('valid marker remains within viewport: '+name, () => {
    const output=run(sample(rect));
    assert.equal(output.status,'guided');
    assert.equal(output.target,'mark');
    assert.deepEqual(output.point,point);
  });
}
for (const [name,rect] of [
  ['reported offscreen center 1380,280',[1300,240,160,80]],
  ['right clipped, center visible',[1201,100,80,200]],
  ['bottom clipped, center visible',[300,701,100,100]],
  ['starts at right boundary',[1280,100,2,2]],
  ['starts at bottom boundary',[10,800,2,2]],
  ['negative origin X',[-1,10,40,40]],
  ['negative origin Y',[0,-1,40,40]],
  ['zero height',[0,0,40,0]],
  ['zero width',[0,0,0,40]],
  ['negative width',[40,40,-40,40]],
  ['fractional origin',[0.5,20,80,10]],
  ['fractional width',[0,20,80.5,10]],
  ['odd width',[0,0,101,40]],
  ['odd height',[6,10,20,1]],
  ['infinity',[0,0,Infinity,40]],
  ['NaN',[0,0,100,NaN]],
  ['integer overflow',[0,0,Number.MAX_SAFE_INTEGER,8]],
  ['incorrect tuple',[0,0,20]],
  ['numeric string',['0',0,20,40]]
]) {
  test('every node must fit for guide, practice and act: '+name, () => {
    for (const mode of ['guide','practice','act']) verifyHeld(run(sample(rect,mode)));
  });
}
test('off-screen unrelated disabled and hidden node holds', () => {
  const input=sample([1280,0,60,60],'act');
  input.scene.nodes[1].visible=false;
  input.scene.nodes[1].enabled=false;
  verifyHeld(run(input));
});
test('off-screen source holds even when guide target is in bounds', () => {
  const input=sample([20,20,10,10]);
  input.scene.nodes[0].rect=[1100,50,500,10];
  verifyHeld(run(input));
});
test('moving a marker outside the viewport invalidates pending authority', () => {
  const s = new Session(sample([400,100,20,10],'act'));
  s.dispatch({type:'preview'});
  const permit = s.offer;
  s.observe(scene([400,791,20,10]));
  s.dispatch({type:'approve'},permit);
  s.dispatch({type:'tick'});
  verifyHeld(s.snapshot());
});
test('offscreen/back ABA before commit still invalidates authority', () => {
  const s = new Session(sample([400,100,20,10],'act'));
  s.dispatch({type:'preview'});
  s.dispatch({type:'approve'},s.offer);
  s.observe(scene([400,791,20,10]));
  s.observe(scene([400,100,20,10]));
  s.dispatch({type:'tick'});
  verifyHeld(s.snapshot());
});
test('off-screen after commit prevents stale undo without erasing the committed value', () => {
  const s = new Session(sample([400,100,20,10],'act'));
  s.dispatch({type:'preview'});
  s.dispatch({type:'approve'},s.offer);
  s.dispatch({type:'tick'});
  s.observe(scene([400,791,20,10]));
  s.dispatch({type:'undo'});
  verifyHeld(s.snapshot(),'a\nb');
});
test('case + whitespace duplicate label blocks a uniquely named ID', () => {
  const input=sample([30,100,20,10],'act');
  input.scene.nodes[1].label='  DOcuMENT ';
  verifyHeld(run(input));
});
test('active event schema rejects extra instruction fields, including malformed cancellation', () => {
  for (const type of ['stop','focus','correct','escape2','approve','tick']) {
    const input=sample([20,20,10,10],'act');
    input.events.splice(1,0,{type,extra:'next'});
    verifyHeld(run(input));
  }
});
