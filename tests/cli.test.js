'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const cli = path.resolve(__dirname, '..', 'cli.js');
function call(args, input = 'a\nb\na') {
  return spawnSync(process.execPath, [cli, ...args], {input, encoding:'utf8', timeout:5000});
}
test('default prints a preview, not an execution', () => {
  const r = call(['remove duplicates']);
  assert.equal(r.status,0);
  assert.deepEqual(JSON.parse(r.stdout), {status:'preview', steps:['Remove duplicates'], result:'a\nb'});
});
test('explicit print returns only the recomputed result', () => {
  const r = call(['--print','remove duplicates then make a checklist']);
  assert.equal(r.status,0);
  assert.equal(r.stdout, '- [ ] a\n- [ ] b');
});
test('handles decimals in CSV through entry point', () => {
  const r = call(['--print','sum amount by owner'], 'owner,amount\nLab,0.1\nLab,0.2');
  assert.equal(r.status,0);
  assert.equal(r.stdout, 'owner,Sum amount\nLab,0.3');
});
test('help works without input', () => assert.match(call(['--help'],'').stdout, /stdin/));
for (const [label, args, input] of [
  ['over-limit byte stream', ['trim lines'], 'a'.repeat(98305)],
  ['bad UTF-8', ['trim lines'], Buffer.from([0xfe,0x80])],
  ['unsupported action', ['run powershell'], 'PRIVATE-SENTINEL'],
  ['extra arguments', ['trim lines','send'], 'PRIVATE-SENTINEL'],
  ['unknown flag', ['--force','trim lines'], 'PRIVATE-SENTINEL'],
  ['escape characters in source', ['trim lines'], 'PRIVATE-SENTINEL\u001b[2J'],
  ['missing command', [], 'PRIVATE-SENTINEL'],
]) {
  test('rejects ' + label + ' without echoing raw input', () => {
    const r = call(args,input);
    assert.equal(r.status,2);
    assert.equal(r.stdout,'');
    assert.doesNotMatch(r.stderr,/PRIVATE-SENTINEL/);
  });
}
