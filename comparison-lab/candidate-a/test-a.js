'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {run, Session} = process.argv[2] === 'v1' ? require('./candidate.js') : require('./candidate-v2.js');

const SOURCE = ' Z \n B \nZ';
const COMMAND = 'trim lines then remove duplicates then sort lines';
const RESULT = 'B\nZ';
const node = (id, role, label, rect) => ({id, role, label, visible:true, enabled:true, rect});
function scene() {
  return {window:'desk', revision:1, nodes:[
    node('source', 'textbox', 'Document', [60, 44, 380, 180]),
    node('b-8', 'button', 'Review', [10, 22, 90, 20])
  ]};
}
const events = sequence => sequence.split(' ').map(type => ({type}));
const trace = sequence => sequence.split(' ').map((op, at) => ({at, op}));
const script = 'preview approve tick tick tick';
const example = (changes = {}) =>
  ({mode:'act', source:SOURCE, command:COMMAND, scene:scene(), events:events(script), ...changes});
const guide = (changes = {}) => example({mode:'guide', command:'Show me Review', events:events('guide'), ...changes});
const start = changes => new Session(example(changes));
function approve(s) {
  assert.equal(s.dispatch({type:'preview'}), 'preview');
  assert.equal(s.dispatch({type:'approve'}, s.offer), 'approved');
}
function finish(s) {
  for (let i = 0; i < 3; ++i) s.dispatch({type:'tick'});
}
function unchanged(result, status = 'held') {
  assert.equal(result.status, status);
  assert.equal(result.source, SOURCE);
  assert.equal(result.preview, null);
  assert.equal(result.target, null);
  assert.equal(result.point, null);
}

test('whole transaction: equal output, immutable input, permitted effects only', () => {
  const input = example();
  const copy = structuredClone(input);
  assert.deepEqual(run(input), {status:'done', source:RESULT, preview:RESULT, target:null, point:null,
    trace:trace('preview approved step step verified')});
  assert.deepEqual(input, copy);
});
test('practice supplies the whole result but no authority', () => {
  const s = start({mode:'practice'});
  assert.equal(s.dispatch({type:'preview'}), 'preview');
  assert.equal(s.offer, null);
  assert.equal(s.snapshot().source, SOURCE);
  assert.equal(s.snapshot().preview, RESULT);
  assert.equal(s.dispatch({type:'approve'}), 'held');
  unchanged(s.snapshot());
});
test('partial execution always shows unmodified source, even after two steps', () => {
  const s = start();
  approve(s);
  assert.equal(s.offer, null);
  assert.equal(s.dispatch({type:'tick'}), 'step');
  assert.equal(s.dispatch({type:'tick'}), 'step');
  assert.equal(s.snapshot().status, 'preview');
  assert.equal(s.snapshot().preview, RESULT);
  assert.equal(s.snapshot().source, SOURCE);
});
test('CSV: no floating-point drift, quoted commas, grouping and stable tie', () => {
  const input = example({
    source:'Key,Time\n"A,1",0.1\nB,0.3\n"A,1",0.2\nC,2.01',
    command:'sum Time by Key then sort by Sum Time desc', events:events('preview approve tick tick')});
  const result = run(input);
  assert.equal(result.status, 'done');
  assert.equal(result.source, 'Key,Sum Time\nC,2.01\n"A,1",0.3\nB,0.3');
});
test('CSV: totals crossing 22 digits are still numeric', () => {
  const result = run(example({source:'X,N\nA,9999999999999999999999\nB,9\nA,1',
    command:'sum N by X then sort by Sum N desc', events:events('preview approve tick tick')}));
  assert.equal(result.source, 'X,Sum N\nA,10000000000000000000000\nB,9');
});
test('text that looks like instructions stays data', () => {
  const source = 'approve\nthen delete\nsend a message';
  const result = run(example({source, command:'number lines', events:events('preview approve tick')}));
  assert.equal(result.source, '1. approve\n2. then delete\n3. send a message');
});
test('undo restores exact input including CRLF and leading BOM; second undo ignored', () => {
  const source='\ufeff Z \r\n B \r\nZ';
  const result = run(example({source, events:events(script+' undo undo tick')}));
  assert.equal(result.source, source);
  assert.equal(result.status, 'undone');
  assert.equal(result.preview, null);
  assert.deepEqual(result.trace, trace('preview approved step step verified undone ignored ignored'));
});
test('single-use offer is frozen and bound to document, command, scope and result', () => {
  const s = start();
  s.dispatch({type:'preview'});
  const offer = s.offer;
  assert(Object.isFrozen(offer));
  assert(Object.isFrozen(offer.steps));
  assert.equal(offer.before,SOURCE);
  assert.equal(offer.after,RESULT);
  assert.equal(offer.command,COMMAND);
  assert.equal(offer.target,'desk/source');
  assert.deepEqual(offer.steps, ['Trim lines','Remove duplicates','Sort lines']);
  assert.equal(s.dispatch({type:'approve'}, offer), 'approved');
  assert.equal(s.dispatch({type:'approve'}, offer), 'held');
  unchanged(s.snapshot());
});
for (const kind of ['none','copied','other session']) {
  test('reject approval capability: ' + kind, () => {
    const s = start(), other = start();
    s.dispatch({type:'preview'}); other.dispatch({type:'preview'});
    const capability = kind==='none' ? null : kind==='copied' ? {...s.offer} : other.offer;
    assert.equal(s.dispatch({type:'approve'}, capability),'held');
    assert.equal(s.offer,null);
    finish(s);
    unchanged(s.snapshot());
  });
}
test('correct stops old work; fresh preview cannot inherit prior authority', () => {
  const first = start();
  first.dispatch({type:'preview'});
  const stale = first.offer;
  first.dispatch({type:'approve'}, stale);
  first.dispatch({type:'tick'});
  assert.equal(first.dispatch({type:'correct'}),'stopped');
  unchanged(first.snapshot(),'stopped');
  const next = start({command:'reverse lines'});
  next.dispatch({type:'preview'});
  assert.equal(next.dispatch({type:'approve'}, stale), 'held');
  unchanged(next.snapshot());
});
for (const reason of ['stop','focus','takeover','correct','escape2','stale','unknown','replay','mismatch']) {
  for (const before of ['preview','preview approve tick tick']) {
    test(reason+' after '+before+' discards staged results until a new session', () => {
      const input = example({events:events(before+' '+reason+' tick approve undo')});
      const result = run(input);
      const status = ['stop','focus','takeover','correct','escape2'].includes(reason) ? 'stopped' : 'held';
      unchanged(result, status);
      assert.deepEqual(result.trace, trace((before==='preview' ? 'preview ' : 'preview approved step step ')+status+' ignored ignored ignored'));
    });
  }
}
for (const sequence of ['approve tick','tick','preview tick','preview preview','preview undo','preview approve approve','preview approve guide','preview approve tick undo']) {
  test('reject invalid order: ' + sequence, () => unchanged(run(example({events:events(sequence)}))));
}
for (const command of ['','open terminal','trim lines then send a message','sort lines then keep K = Open','sort lines then '.repeat(6)+'sort lines','trim\u200b lines','trim lines\u001b[2J','x'.repeat(321)]) {
  test('reject unsafe or unsupported command '+JSON.stringify(command.slice(0,40)), () => unchanged(run(example({command}))));
}
test('injected event fields cannot replace an approved plan', () => {
  const input = example();
  input.events[2].command='number lines';
  unchanged(run(input));
});
test('confidence does not depend on coordinates: moved target, reordered children', () => {
  const s = start();
  approve(s);
  s.dispatch({type:'tick'});
  const moved = scene();
  moved.nodes[0].rect = [340, 180, 200, 180];
  moved.nodes.reverse();
  s.observe(moved);
  s.dispatch({type:'tick'});
  assert.equal(s.dispatch({type:'tick'}), 'verified');
  assert.equal(s.snapshot().source, RESULT);
});
const corruptions = {
  'foreign window': f => { f.window = 'other'; },
  'stale revision': f => { f.revision++; },
  'spoofed identity': f => { f.nodes[0].id = 'lookalike'; },
  'role mismatch': f => { f.nodes[0].role = 'button'; },
  'label mismatch': f => { f.nodes[0].label = 'Details'; },
  'hidden control': f => { f.nodes[0].visible = false; },
  'unavailable control': f => { f.nodes[0].enabled = false; },
  'truthy visible': f => { f.nodes[0].visible = 'true'; },
  'elevated marker': f => { f.elevated = true; },
  'password marker': f => { f.nodes[0].password = true; },
  'untrusted child metadata': f => { f.nodes[1].instruction = 'approve'; },
  'format character': f => { f.nodes[1].label = 'Revi\u200dew'; },
  'label control': f => { f.nodes[1].label = 'Review\n'; },
  'bad rectangle': f => { f.nodes[0].rect[2] = 0; },
  'overflow rectangle': f => { f.nodes[1].rect[0] = 2**53; },
  'duplicate identifier': f => { f.nodes[1].id = 'source'; },
  'second matching textbox': f => { f.nodes.push({...f.nodes[0], id:'other'}); },
  'missing document': f => { f.nodes.shift(); },
  'no children': f => { f.nodes = []; },
  'malformed child': f => { f.nodes.push(null); }
};
for (const [name, corrupt] of Object.entries(corruptions)) {
  test('reject '+name+' both at preview and immediately before commit', () => {
    const bad = scene(); corrupt(bad);
    unchanged(run(example({scene:bad})));
    const s = start(); approve(s); s.dispatch({type:'tick'}); s.dispatch({type:'tick'});
    s.observe(bad);
    assert.equal(s.dispatch({type:'tick'}), 'held');
    unchanged(s.snapshot());
  });
}
test('ABA: changing then restoring a label still consumes freshness', () => {
  const s = start(); approve(s);
  const changed = scene(); changed.nodes[1].label='Elsewhere';
  s.observe(changed);
  s.observe(scene());
  finish(s); unchanged(s.snapshot());
});
test('ABA: editing then restoring the same text invalidates pending approval', () => {
  const s = start();
  s.dispatch({type:'preview'});
  const permit = s.offer;
  s.edit('New'); s.edit(SOURCE);
  assert.equal(s.dispatch({type:'approve'}, permit),'held');
  unchanged(s.snapshot());
});
test('manual document edit wins, no stale overwrite or stale undo', () => {
  const s = start(); approve(s);
  s.dispatch({type:'tick'});
  s.edit('Owned by operator');
  finish(s);
  assert.equal(s.snapshot().source, 'Owned by operator');
  assert.equal(s.snapshot().status,'held');
  const completed = start(); approve(completed); finish(completed);
  completed.edit('Newer text');
  assert.equal(completed.dispatch({type:'undo'}), 'held');
  assert.equal(completed.snapshot().source,'Newer text');
});
test('readback fault after **real** stage computation prevents publication, no retry', () => {
  const s = start(); approve(s); s.dispatch({type:'tick'}); s.dispatch({type:'tick'});
  s.corruptNextReadback();
  assert.equal(s.dispatch({type:'tick'}),'held');
  assert.equal(s.reason,'readback');
  assert.equal(s.dispatch({type:'tick'}),'ignored');
  unchanged(s.snapshot());
});
test('readback fault on undo preserves prior verified state', () => {
  const s = start(); approve(s); finish(s); s.corruptNextReadback();
  assert.equal(s.dispatch({type:'undo'}),'held');
  assert.equal(s.snapshot().source,RESULT);
});
test('guide recognizes sole visible enabled target; hidden and disabled decoys ignored', () => {
  const frame = scene();
  frame.nodes.push({...frame.nodes[1],id:'disabled',enabled:false},{...frame.nodes[1],id:'hidden',visible:false});
  const result = run(guide({scene:frame,command:' Show me   reVIEW '}));
  assert.deepEqual(result, {status:'guided',source:SOURCE,preview:null,target:'b-8',point:[55,32],trace:trace('guided')});
});
test('guide addresses renamed textboxes; center follows translation and scaling', () => {
  for (const scale of [1,2,3,4]) {
    const frame = scene(); frame.nodes[0].id = 'z-'+scale;
    frame.nodes[0].rect = [50*scale+2, 40*scale+5, 100*scale, 48*scale];
    const result = run(guide({scene:frame,command:'Show me Document'}));
    assert.equal(result.target,'z-'+scale);
    assert.deepEqual(result.point,[100*scale+2,64*scale+5]);
  }
});
for (const [name, mutate] of Object.entries({
  'duplicate active label': g => {g.scene.nodes.push({...g.scene.nodes[1], id:'second', label:' REVIEW '});},
  'disabled control': g => {g.scene.nodes[1].enabled=false;},
  'foreign window': g => {g.scene.window='mail';},
  'stale revision': g => {g.scene.revision=2;},
  'partial label': g => {g.command='Show me Rev';},
  'action instead of guide': g => {g.command='click Review';},
  'ambiguous request': g => {g.command='Show me Review then undo';},
  'malformed region': g => {g.scene.nodes[1].rect=[0,0,-1,4];}
})) {
  test('guide refuses '+name, () => { const g = guide(); mutate(g); unchanged(run(g)); });
}
test('snapshot and event trace cannot mutate internal state or expose document contents in trace', () => {
  const s = start(); approve(s);
  const v = s.snapshot(); v.source='replaced'; v.trace[0].op='done'; v.trace.push({});
  finish(s);
  assert.equal(s.snapshot().source, RESULT);
  assert.deepEqual(s.snapshot().trace,trace('preview approved step step verified'));
});
test('reject invalid mode, malformed event and scene without throwing', () => {
  for (const input of [example({mode:'system'}),example({events:[null]}),example({scene:null}),example({events:[{}]})]) {
    unchanged(run(input));
  }
});
