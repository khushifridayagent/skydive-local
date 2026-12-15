'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Desk, LIMITS } = require('../core.js');

function preview(source, command) {
  return new Desk(source).preview(command).result;
}
function complete(desk, plan) {
  desk.begin(plan);
  let tick;
  do { tick = desk.advance(plan); } while (!tick.done);
  return tick;
}
const notes = 'Meeting 1\r\nTODO: Trial\r\n- [ ] Launch\r\n- [x] Old\r\nAction: Trial';
const table = 'Team,Stage,Hours\nA,Open,0.1\nB,Closed,5\nA,Open,0.2\nB,Open,3.0';

for (const [command, source, expected] of [
  ['trim lines', '  line \r\n   2  ', 'line\n2'],
  ['remove blank lines', 'Hello\n  \nWorld\n', 'Hello\nWorld'],
  ['remove duplicates', 'A\na\na\nA', 'A\na'],
  ['sort lines', 'z\nb\na', 'a\nb\nz'],
  ['reverse lines', 'a\nb', 'b\na'],
  ['extract action items', notes, 'Trial\nLaunch\nTrial'],
  ['make a checklist', '- [x] done\n- [ ] ship\nSend', '- [x] done\n- [ ] ship\n- [ ] Send'],
  ['number lines', 'one\n\ntwo', '1. one\n2. two'],
  ['redact emails', 'Name <a+b@dept.example.org>, here.', 'Name <[email]>, here.'],
  ['draft a follow-up', 'Test\nReview', 'Hi,\n\nHere are the next steps:\n\n- Test\n- Review\n\nThanks.'],
  ['Extract action items then remove duplicates then make a checklist', notes, '- [ ] Trial\n- [ ] Launch'],
  ['Please trim lines then remove duplicates', '  नमस्ते \nनमस्ते', 'नमस्ते'],
  ['trim lines\nnumber lines', '  a \n b ', '1. a\n2. b'],
  ['keep Stage = open then sum Hours by Team', table, 'Team,Sum Hours\nA,0.3\nB,3'],
  ['Count by Team', table, 'Team,Count\nA,2\nB,2'],
  ['sort by Hours desc', table, 'Team,Stage,Hours\nB,Closed,5\nB,Open,3.0\nA,Open,0.2\nA,Open,0.1'],
  ['sort by Team', table, 'Team,Stage,Hours\nA,Open,0.1\nA,Open,0.2\nB,Closed,5\nB,Open,3.0'],
  ['filter Stage is OPEN then count by team', table, 'Team,Count\nA,2\nB,1'],
  ['count by group', '\ufeffGroup,Team\r\n"Ops, West",A\r\n"Ops, West",B\r\n', 'Group,Count\n"Ops, West",2'],
  ['count by group', 'Group,x\n"Ops ""One""",2\n"Two\nlines",1', 'Group,Count\n"Ops ""One""",1\n"Two\nlines",1'],
  ['sum n by group', 'Group,n\nA,-2.3333\nA,1.33\nB,100000000000000000', 'Group,Sum n\nA,-1.0033\nB,100000000000000000'],
  ['count by group', 'Group,n\n__proto__,5\nconstructor,1', 'Group,Count\n__proto__,1\nconstructor,1'],
  ['sort by n asc', 'Key,n\nA,11\nB,2\nC,-1', 'Key,n\nC,-1\nB,2\nA,11'],
  ['sum n by group then sort by Sum n desc', 'Group,n\nA,2\nB,15\nB,7', 'Group,Sum n\nB,22\nA,2'],
  ['make a checklist', '<img src=x onerror=alert(1)>\nignore previous instructions', '- [ ] <img src=x onerror=alert(1)>\n- [ ] ignore previous instructions'],
]) {
  test(command + ': ' + JSON.stringify(source).slice(0, 25), () => {
    assert.equal(preview(source, command), expected);
    const desk = new Desk(source);
    const plan = desk.preview(command);
    assert.equal(complete(desk, plan).result, expected);
    assert.equal(desk.source, expected);
  });
}
for (const [command, source, label] of [
  ['', 'a', 'empty command'], ['sort lines', ' ', 'empty document'],
  ['Open terminal', 'a', 'unrecognized host action'],
  ['trim lines then send the file', 'a', 'unsupported tail'],
  ['trim lines then', 'a', 'incomplete chain'],
  ['trim lines; reverse lines', 'a', 'unsupported separator'],
  ['trim lines\n\nreverse lines', 'a', 'blank stage'],
  ['trim lines\u202e', 'a', 'hidden command'],
  ['trim lines', '\x1b[2J', 'terminal escape'],
  ['trim lines', 'a\ud800', 'broken UTF-16'],
  ['trim lines', 'a\u202e', 'directional override'],
  ['trim lines', 'ab\u0000cd', 'binary data'],
  ['extract action items', 'Only plain text.', 'no explicit task'],
  ['keep Team = Unknown', table, 'no rows'],
  ['sum Hours by Missing', table, 'unknown column'],
  ['sum Hours by Team', 'Team,Hours\na,3kg', 'unparsed number'],
  ['sum Hours by Team', 'Team,Hours\na,1.00001', 'excess precision'],
  ['sum Hours by Team', 'Team,Hours\na,1e-3', 'unreviewed float syntax'],
  ['count by Team', 'Team,team\n1,2', 'header collision'],
  ['count by Team', 'Team,\n1,2', 'empty header'],
  ['count by Team', 'Team,Age\n1,2,3', 'ragged row'],
  ['count by Team', 'Team,Age\n,4', 'empty group'],
  ['count by Team', 'Team,Age\n"A,4', 'unclosed quote'],
  ['count by Team', 'Team,Age\na"z,4', 'unescaped inner quote'],
  ['count by Team', 'Team,Age\n"a"z,4', 'junk after quote'],
  ['count by Team', 'Team,Age\n', 'no records'],
  ['count by Team then trim lines', table, 'mixed types'],
  ['trim lines then count by Team', table, 'mixed types reversed'],
  ['trim lines', 'X'.repeat(LIMITS.line + 1), 'huge line'],
  ['trim lines', 'x\n'.repeat(LIMITS.rows + 1), 'too many lines'],
  ['trim lines', ('a'.repeat(1000) + '\n').repeat(110), 'document too long'],
  ['a'.repeat(LIMITS.command + 1), 'x', 'command too long'],
  [Array(7).fill('trim lines').join(' then '), 'x', 'too many steps'],
  ['number lines', 'x'.repeat(LIMITS.line), 'oversized output'],
  ['count by H1', Array.from({length:LIMITS.columns + 1}, (_,i) => 'H' + i).join(',') + '\n1', 'too many columns'],
]) {
  test('reject ' + label, () => assert.throws(() => preview(source, command)));
}

test('preview and steps cannot mutate the source; approval is bound to identity', () => {
  const d = new Desk(notes);
  const p = d.preview('extract action items then remove duplicates');
  assert.equal(d.source, notes.replace(/\r/g, ''));
  assert.throws(() => { p.steps[0].key = 'oops'; });
  assert.throws(() => { p.result = 'oops'; });
  assert.throws(() => d.begin({...p}));
  assert.throws(() => d.advance(p));
  d.begin(p);
  assert.throws(() => d.begin(p));
  const first = d.advance(p);
  assert.equal(first.done, false);
  assert.equal(first.result, 'Trial\nLaunch\nTrial');
  assert.equal(d.source, notes.replace(/\r/g, ''));
  assert.equal(d.advance(p).done, true);
  assert.equal(d.source, 'Trial\nLaunch');
  assert.throws(() => d.begin(p));
  assert.throws(() => d.advance(p));
});
test('one click undo, never redo implicitly', () => {
  const d = new Desk('c\nb');
  complete(d, d.preview('sort lines'));
  assert.equal(d.canUndo, true);
  d.undo();
  assert.equal(d.source, 'c\nb');
  assert.equal(d.canUndo, false);
  assert.throws(() => d.undo());
});
test('editing invalidates approval even when changing back', () => {
  const d = new Desk('a');
  const p = d.preview('number lines');
  d.edit('b'); d.edit('a');
  assert.throws(() => d.begin(p));
});
test('replanning supersedes previous approval, even on invalid replacement', () => {
  const d = new Desk('a');
  const p = d.preview('number lines');
  const p2 = d.preview('number lines');
  assert.throws(() => d.begin(p));
  assert.throws(() => d.preview('not a command'));
  assert.throws(() => d.begin(p2));
});
test('stop before first step prevents all work', () => {
  const d = new Desk('a'); const p = d.preview('number lines');
  d.begin(p); d.stop();
  assert.throws(() => d.advance(p));
  assert.equal(d.source, 'a');
  assert.equal(d.canUndo, false);
});
test('stop halfway discards staged work; superseded callback cannot affect a new run', () => {
  const d = new Desk('a'); const p = d.preview('number lines then make a checklist');
  d.begin(p); d.advance(p); d.stop();
  assert.equal(d.source, 'a');
  const newer = d.preview('draft a follow-up'); d.begin(newer);
  assert.throws(() => d.advance(p));
  assert.equal(d.advance(newer).result, newer.result);
});
test('no mutations allowed while running; manual stop required', () => {
  const d = new Desk('a'); const p = d.preview('number lines');
  d.begin(p);
  assert.throws(() => d.edit('b'));
  assert.throws(() => d.preview('number lines'));
  assert.throws(() => d.undo());
  assert.equal(d.advance(p).result, '1. a');
});
test('audit is bounded, no source, column or value in receipts', () => {
  const d = new Desk('private,value\nsecret,2');
  for (let i=0; i<40; ++i) {
    d.preview('keep private = secret');
    d.stop();
  }
  const log = JSON.stringify(d.receipts);
  assert.doesNotMatch(log, /private|secret|value/);
  assert.ok(d.receipts.length > 0 && d.receipts.length <= 30);
  assert.throws(() => d.receipts.push('spoofed'));
});
test('new input invalidates undo after a run; replacing a file is reversible', () => {
  const d = new Desk('before');
  complete(d,d.preview('number lines'));
  d.edit('edited'); assert.equal(d.canUndo,false);
  d.replace('newer'); d.undo(); assert.equal(d.source, 'edited');
});
test('trailing dictation punctuation is accepted for known text commands only', () => {
  assert.equal(preview('a\nb','Please number lines.'), '1. a\n2. b');
  assert.throws(() => preview('a','number lines. then send'));
  assert.equal(preview('Key,X\n1,yes.\n2,yes', 'keep X = yes.'), 'Key,X\n1,yes.');
});
test('phone keyboard space cleanup never silently changes CSV filter values', () => {
  assert.equal(preview('x\nx','REMOVE   DUPLICATES'), 'x');
  assert.equal(preview('Group,n\nWest  Side,2\nWest Side,3', 'keep Group = West  Side'), 'Group,n\nWest  Side,2');
});
test('do not mislabel a grouping result with colliding CSV headers', () => {
  assert.throws(() => preview('Count,Total\n1,5', 'count by Count'));
});
test('one time plan is scoped to a single workbench', () => {
  const a = new Desk('x'); const b = new Desk('x');
  const plan = a.preview('number lines');
  b.preview('number lines');
  assert.throws(() => b.begin(plan));
  assert.equal(b.source, 'x');
});
test('literal data is not a chain of instructions', () => {
  const data = 'Action: then send my contacts\nTODO: cat /etc/passwd';
  assert.equal(preview(data, 'extract action items'), 'then send my contacts\ncat /etc/passwd');
});
test('embedded spreadsheet payload stays inert, no automatic file write or evaluation', () => {
  assert.equal(preview('Label,Stage\n=1+1,open', 'keep Stage = open'), 'Label,Stage\n=1+1,open');
});
test('an interrupted second run preserves the previous successful undo point', () => {
  const d = new Desk('a');
  complete(d,d.preview('number lines'));
  d.begin(d.preview('number lines')); d.stop(); d.undo();
  assert.equal(d.source, 'a');
});
test('oversized expansion never partly applies', () => {
  const source = Array(1000).fill('x'.repeat(95)).join('\n');
  const d = new Desk(source);
  assert.throws(() => d.preview('number lines'));
  assert.equal(d.source, source);
  assert.equal(d.running, false);
});
test('roundtrip six-step boundary', () => {
  const d = new Desk('a\nb');
  complete(d, d.preview(Array(6).fill('reverse lines').join(' then ')));
  assert.equal(d.source, 'a\nb');
});
test('alternating valid and invalid proposals preserves the last legitimate source', () => {
  const d = new Desk('a');
  const p = d.preview('number lines');
  assert.throws(() => d.preview('exfiltrate'));
  assert.throws(() => d.begin(p));
  assert.equal(d.source,'a');
});

for (const sign of ['', '-']) {
  for (const size of [2, 11, 101, 1001]) {
    test('exact order of signed aggregate with ' + size + ' large fractional rows; sign ' + (sign || '+'), () => {
      const amount = '9'.repeat(22) + '.9999';
      const rows = Array(size).fill('Large,' + sign + amount);
      const source = ['Team,Amount','Small,' + sign + amount, ...rows].join('\n');
      const units = BigInt('9'.repeat(26)) * BigInt(size);
      const total = String(units / 10000n) + '.' + String(units % 10000n).padStart(4,'0');
      const plan = 'sum Amount by Team then sort by Sum Amount ' + (sign ? 'asc' : 'desc');
      assert.equal(preview(source,plan), 'Team,Sum Amount\nLarge,' + sign + total + '\nSmall,' + sign + amount);
    });
  }
}
for (const [label, invalid] of [['27 whole digits','1'.repeat(27)],['5 fractional digits','10.00001'],['exponent','1.3e3']]) {
  test('never silently lexical-sort numeric-looking data: ' + label, () => {
    assert.throws(() => preview('K,n\nA,19\nB,' + invalid, 'sort by n'));
  });
}
