'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {Workbench, serve} = require('./cli.js');

const action = 'extract action items then remove duplicates then make a checklist';
const expected = '- [ ] Review draft\n- [ ] Check totals';
const newDesk = () => new Workbench();
function propose(desk, command=action) {
  const proposal = desk.line('preview ' + command);
  const match = /\bapprove (\d+-[0-9a-f]{8})\b/.exec(proposal);
  assert.ok(match, proposal);
  return match[0];
}
function accept(desk) {
  const response = desk.line(propose(desk));
  assert.match(response,/Approved/);
}

test('operator sees entire before, after, target, command, step count and stop before approval', () => {
  const d = newDesk(), original = d.source;
  const review = d.line('preview '+action);
  for (const required of ['desk/source', action, JSON.stringify(original), JSON.stringify(expected),
    '3 steps','stop','approve']) assert.ok(review.includes(required),required);
  assert.equal(d.source, original);
});
test('read-only guide gives fixture ID and marker without any publication', () => {
  const d = newDesk(), original = d.source;
  assert.match(d.line('Show me Review'),/review at \(80, 298\)/);
  assert.match(d.line('show me unknown'),/Held/);
  assert.equal(d.source,original);
});
test('move simulates translation and fresh guide coordinates', () => {
  const d = newDesk(); d.line('move');
  assert.match(d.line('Show me Review'),/review at \(320, 378\)/);
});
test('practice produces preview without token or ability to advance', () => {
  const d = newDesk(), original = d.source;
  const response = d.line('practice '+action);
  assert.ok(response.includes(JSON.stringify(expected)));
  assert.doesNotMatch(response,/\bapprove \d+-/);
  d.line('approve 1-abc12345'); d.line('next');
  assert.equal(d.source,original);
});
test('approve alone is not an edit, step manually then undo once', () => {
  const d = newDesk(), original = d.source;
  accept(d); assert.equal(d.source, original);
  assert.match(d.line('next'),/1\/3/); assert.equal(d.source,original);
  assert.match(d.line('move'),/Moved/);
  assert.match(d.line('next'),/2\/3/); assert.equal(d.source,original);
  assert.match(d.line('next'),/Verified/); assert.equal(d.source,expected);
  assert.match(d.line('undo'),/Restored/); assert.equal(d.source,original);
  assert.match(d.line('undo'),/Nothing/);
});
test('manual CSV edit verifies expected numbers, then unrelated navigation keeps undo', () => {
  const d = newDesk();
  d.line('sample tickets');
  const original = d.source;
  const auth = propose(d,'keep Stage = Open then sum Minutes by Team then sort by Sum Minutes desc');
  d.line(auth); d.line('next'); d.line('next'); d.line('next');
  assert.equal(d.source,'Team,Sum Minutes\nOps,30\nQA,20');
  d.line('Show me Document'); d.line('practice number lines'); d.line('move');
  assert.match(d.line('undo'),/Restored/);
  assert.equal(d.source, original);
});
test('wrong code destroys pending authority even if correct one is supplied afterwards', () => {
  const d = newDesk(), original = d.source;
  const token = propose(d);
  assert.match(d.line('approve 99-00000000'),/Held/);
  d.line(token); d.line('next'); d.line('next'); d.line('next');
  assert.equal(d.source, original);
});
test('new review cannot receive a stale code', () => {
  const d = newDesk(), original = d.source, first = propose(d), second = propose(d);
  assert.notEqual(first, second);
  assert.match(d.line(first),/Held/);
  d.line(second); d.line('next'); d.line('next'); d.line('next');
  assert.equal(d.source, original);
});
test('correct initially approved plan creates unapproved preview, not a commit', () => {
  const d = newDesk(), original = d.source;
  accept(d); d.line('next');
  const review = d.line('correct reverse lines');
  assert.ok(review.includes(JSON.stringify(original.split('\n').reverse().join('\n'))));
  assert.equal(d.source, original);
  const token = review.match(/approve \d+-[0-9a-f]{8}/)[0];
  d.line(token); assert.match(d.line('next'),/Verified/);
  assert.equal(d.source,original.split('\n').reverse().join('\n'));
});
for (const gesture of ['stop','takeover','blur','escape2','typo','undo','approve','correct unsupported']) {
  test('operator intervention disarms pending steps: '+gesture, () => {
    const d = newDesk(), original=d.source;
    accept(d); d.line('next'); d.line(gesture);
    d.line('next'); d.line('next'); d.line('next');
    assert.equal(d.source,original);
  });
}
test('verify fault after approval withholds whole result and does not retry', () => {
  const d = newDesk(), original = d.source;
  accept(d);
  d.line('next'); d.line('fault'); d.line('next');
  assert.match(d.line('next'),/Held.*readback/);
  d.line('next'); assert.equal(d.source,original);
  assert.match(d.line('receipt'),/preview > approved > step > step > held/);
});
test('receipts hold only operation names and no preview text or authority', () => {
  const d = newDesk(), token=propose(d);
  d.line(token); d.line('next'); d.line('stop');
  const receipt = d.line('receipt');
  assert.match(receipt,/preview > approved > step > stopped/);
  assert.doesNotMatch(receipt,/Review draft|Check totals|approve \d+-/);
});
test('switching sample cancels pending edit and discards previous undo', () => {
  const d = newDesk(); accept(d); d.line('next'); d.line('next'); d.line('next');
  const token = propose(d,'number lines');
  d.line('sample tickets'); const tickets = d.source;
  d.line(token); d.line('next');
  assert.match(d.line('undo'),/Nothing/);
  assert.equal(d.source,tickets);
});
test('unknown commands and control characters cannot print terminal instructions', () => {
  const d = newDesk(), old=d.source;
  for (const command of ['show me \x1b]2;xyz','preview reverse lines\u202e','preview '+'x'.repeat(500),
      'preview send the document','https://example.invalid','save notes']) {
    const message = d.line(command);
    assert.doesNotMatch(message,/[\x1b\u202e]/);
    assert.equal(d.source,old);
  }
});

const {PassThrough} = require('node:stream');
function shell() {
  let transcript = '';
  const input = new PassThrough(), output = new PassThrough();
  output.setEncoding('utf8');
  output.on('data', s => {transcript+=s;});
  const rl = serve(input,output);
  return {rl, input, transcript:() => transcript};
}
test('quit prevents queued lines in the same input chunk from creating another plan', () => {
  const {input, transcript} = shell();
  input.end('practice number lines\nquit\npreview reverse lines\nstatus\n');
  assert.match(transcript(),/Practice only/);
  assert.match(transcript(),/Closed\. No files saved\.\n$/);
  assert.doesNotMatch(transcript(),/To continue: approve/);
});
test('interrupt event ends an approved session; queued steps have no effect', () => {
  const {input,rl,transcript} = shell();
  input.write('preview reverse lines\r\n');
  const token = transcript().match(/approve \d+-[a-f0-9]{8}/)[0];
  input.write(token+'\r\n');
  rl.emit('SIGINT');
  input.end('next\r\n');
  assert.match(transcript(),/Approved/);
  assert.doesNotMatch(transcript(),/Verified/);
  assert.match(transcript(),/Closed\. No files saved\.\n$/);
});
test('interactive line protocol accepts CRLF and verifies only singular scoped step', () => {
  const {input,transcript} = shell();
  input.write('preview reverse lines\r\n');
  assert.match(transcript(),/\b1 step:/);
  const token = transcript().match(/approve \d+-[a-f0-9]{8}/)[0];
  input.end(token+'\r\nnext\r\nreceipt\r\nundo\r\nquit\r\n');
  assert.match(transcript(),/Verified in memory/);
  assert.match(transcript(),/preview > approved > verified/);
  assert.match(transcript(),/Restored/);
  assert.match(transcript(),/Closed\. No files saved\.\n$/);
});
