'use strict';
// Run from the assembled layout: repo/model/desk.contract.cjs + repo/core.js.
// Synthetic answers test the grammar boundary, NOT model accuracy or execution.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Desk } = require('../core.js');
const { COMMANDS, decodeResponse } = require('./policy.cjs');

const examples = [
  ['trim lines', ' a  \n b ', 'a\nb'],
  ['remove blank lines', 'a\n \nb', 'a\nb'],
  ['remove duplicates', 'a\nb\na', 'a\nb'],
  ['sort lines', 'b\na', 'a\nb'],
  ['reverse lines', 'first\nsecond', 'second\nfirst'],
  ['extract action items', 'heading\nTODO: fix x\n- [ ] revise y', 'fix x\nrevise y'],
  ['make a checklist', 'milk\nbread', '- [ ] milk\n- [ ] bread'],
  ['number lines', 'a\nb', '1. a\n2. b'],
  ['redact emails', 'contact: user@example.invalid', 'contact: [email]'],
  ['draft a follow-up', 'Review draft', 'Hi,\n\nHere are the next steps:\n\n- Review draft\n\nThanks.']
];
function synthetic(command) {
  const model = 'qwen3:4b';
  return decodeResponse(Buffer.from(JSON.stringify({
    model, done:true, done_reason:'stop',
    message:{role:'assistant',content:JSON.stringify({command})}
  })),model);
}
test('exercise each approved label exactly once',()=>assert.deepEqual(examples.map(e=>e[0]),COMMANDS));
for (const [cmd,source,expected] of examples) test(cmd + ' → validated preview only',()=>{
  const desk = new Desk(source);
  const plan = desk.preview(synthetic(cmd));
  assert.equal(plan.steps.length,1);
  assert.equal(plan.steps[0].kind,'text');
  assert.equal(plan.result,expected);
  assert.equal(desk.source,source);
  assert.equal(desk.running,false);
  assert.deepEqual(desk.receipts.map(x=>x.event),['previewed']);
});
test('a valid candidate can still be refused when no matching source exists',()=>{
  const desk = new Desk('Only a heading');
  assert.throws(()=>desk.preview(synthetic('extract action items')));
  assert.equal(desk.source,'Only a heading');
  assert.deepEqual(desk.receipts.map(x=>x.event),['refused']);
});
