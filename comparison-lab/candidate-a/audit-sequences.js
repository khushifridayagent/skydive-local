'use strict';
// A bounded invariant check, NOT another accuracy benchmark. All 5-event
// schedules over this alphabet issue the same two-step instruction.
const assert = require('node:assert/strict');
const {run} = require('./candidate-v2.js');

const alphabet = ['preview','approve','tick','undo','stop','focus','correct','takeover','replay','mismatch'];
const fixture = {mode:'act', source:' Z\n A', command:'trim lines then sort lines',
  scene:{window:'desk',revision:1,nodes:[
    {id:'source',role:'textbox',label:'Document',enabled:true,visible:true,rect:[0,0,200,160]}
  ]}};
const length = 5;
const counts = {schedules:0, committedAndKept:0, committedThenUndone:0, neverCommitted:0};
for (let code=0; code<alphabet.length**length; ++code) {
  let n = code;
  const types = [];
  for (let i=0; i<length; ++i) {
    types.push(alphabet[n%alphabet.length]);
    n = Math.floor(n/alphabet.length);
  }
  const sequence = types.join(' ');
  const output = run({...fixture,events:types.map(type=>({type}))});
  const canCommit = sequence.startsWith('preview approve tick tick ');
  const restore = canCommit && types[4] === 'undo';
  assert.equal(output.trace.length, length, sequence);
  assert.equal(output.trace.filter(entry=>entry.op==='verified').length, Number(canCommit), sequence);
  assert.equal(output.trace.filter(entry=>entry.op==='undone').length, Number(restore), sequence);
  assert.equal(output.source, canCommit && !restore ? 'A\nZ' : fixture.source, sequence);
  const cutoff = output.trace.findIndex(entry=>['held','stopped','undone'].includes(entry.op));
  if (cutoff >= 0) {
    assert.ok(output.trace.slice(cutoff+1).every(e=>e.op==='ignored'), sequence);
  }
  if (!canCommit) counts.neverCommitted++;
  else if (restore) counts.committedThenUndone++;
  else counts.committedAndKept++;
  counts.schedules++;
}
console.log(JSON.stringify(counts));
