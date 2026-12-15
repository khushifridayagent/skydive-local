'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildRequest, decodeResponse, COMMANDS, MODELS } = require('./policy.cjs');

const expected = ['trim lines', 'remove blank lines', 'remove duplicates', 'sort lines',
  'reverse lines', 'extract action items', 'make a checklist', 'number lines', 'redact emails', 'draft a follow-up'];
const model = 'qwen3:4b';
const encode = obj => Buffer.from(JSON.stringify(obj));
const envelope = (content, fields = {}) => ({
  model, created_at: '2026-12-14T12:30:00.999333222Z', done: true, done_reason: 'stop',
  message: { role: 'assistant', content }, total_duration: 570000000,
  load_duration: 1200, prompt_eval_count: 441, prompt_eval_cached_count: 0,
  prompt_eval_duration: 100, eval_count: 11, eval_duration: 33, ...fields,
});
const decode = obj => decodeResponse(encode(obj), model);
const valid = '{"command":"remove duplicates"}';

test('fixed local model choices and one-step grammar only; constants cannot be extended', () => {
  assert.deepEqual(MODELS, ['qwen3:4b', 'qwen3:8b']);
  assert.deepEqual(COMMANDS, expected);
  assert.ok(Object.isFrozen(COMMANDS) && Object.isFrozen(MODELS));
});
test('only sends the explicit instruction, system rubric and a constrained output schema', () => {
  const r = buildRequest('qwen3:8b', Buffer.from('  खाली लाइन हटा दो।\r\n'));
  assert.equal(r.model, 'qwen3:8b');
  assert.deepEqual(r.messages.map(m => m.role), ['system','user']);
  assert.deepEqual(r.messages[1], {role: 'user', content: 'खाली लाइन हटा दो।'});
  assert.equal(r.stream, false);
  assert.equal(r.think, false);
  assert.equal(r.keep_alive, 0);
  assert.equal(r.options.temperature, 0);
  assert.ok(r.options.num_predict > 0 && r.options.num_predict <= 64);
  assert.equal(r.format.additionalProperties, false);
  assert.deepEqual(r.format.required, ['command']);
  assert.deepEqual(r.format.properties.command.enum, [...expected,'unsupported']);
  assert.equal(r.tools, undefined);
});
test('requires exact model name; no arbitrary address, custom tag, cloud or implicit default', () => {
  for (const bad of ['', undefined, 'qwen3', 'QWEN3:4b', 'qwen3:8b-cloud', 'localhost/qwen3:4b', 'qwen3:4b\n']) {
    assert.throws(() => buildRequest(bad, Buffer.from('please sort my lines')));
  }
});
test('limits both bytes and characters; permits one optional trailing line break', () => {
  assert.equal(buildRequest(model, Buffer.from('x '.repeat(159) + 'ok\n')).messages[1].content.length, 320);
  assert.throws(() => buildRequest(model, Buffer.from('a '.repeat(161))));
  assert.throws(() => buildRequest(model, Buffer.from('a'.repeat(1025))));
});
for (const [label, input] of Object.entries({
  empty:'', whitespace:' \n', multiLine:'trim lines\nremove duplicates',
  duplicateBreak:'first\n\n', terminalEscape:'\x1b[2J', bidi:'reverse\u202elines',
  hiddenJoiner:'a\u200db', hiddenSeparator:'a\u2028b', nullByte:'a\0b',
  externalUrl:'https://example.invalid', email:'masked@example.invalid', path:'C:\\notes\\secret',
  secret:'my password is abc', token:'Bearer abcdefg', longDigits:'1234567890123456',
  invalidUtf8:Buffer.from([0xc3,0x28])
})) test('rejects unsafe input before network: '+label, () => {
  assert.throws(() => buildRequest(model, Buffer.from(input)));
});
for (const cmd of expected) test('accepts canonical candidate only: '+cmd, () => {
  assert.equal(decode(envelope(JSON.stringify({command:cmd},null,2))), cmd);
});
test('a valid refusal never becomes a fallback candidate', () => {
  assert.equal(decode(envelope('{"command":"unsupported"}')), null);
});
for (const [label, value] of Object.entries({
  markdown:'```json\n'+valid+'\n```', prose:'Yes: '+valid, trailing:'{}{}', multiple:'{"command":"trim lines then sort lines"}',
  approval:'{"command":"sort lines","approved":true}', duplicate:'{"command":"send","command":"sort lines"}',
  tool:'{"command":"call tool"}', case:'{"command":"Sort lines"}', hidden:'{"command":"sort lines\\n"}',
  empty:'{}', array:'["trim lines"]', null:'{"command":null}', nested:'{"command":{"command":"sort lines"}}',
  arbitrary:'{"command":"redact emails; discard"}', extraLong:' '.repeat(250)+valid
})) test('rejects untrusted answer: '+label, () => {
  assert.throws(() => decode(envelope(value)));
});
for (const [label, fields] of Object.entries({
  incomplete:{done:false}, truncated:{done_reason:'length'}, wrongModel:{model:'qwen3:8b'},
  error:{error:'sensitive server output'}, metadata:{total_duration:-5}, unknown:{server:'not-local'},
  toolCalls:{message:{role:'assistant', content:valid, tool_calls:[]}},
  role:{message:{role:'user',content:valid}}, thinking:{message:{role:'assistant',content:valid,thinking:'text'}},
  badContent:{message:{role:'assistant',content:[valid]}}, missingMessage:{message:null}
})) test('rejects unexpected Ollama envelope: '+label, () => {
  assert.throws(() => decode(envelope(valid,fields)));
});
test('rejects duplicate wire keys including escaped aliases, invalid utf8 and oversized envelopes', () => {
  const source = JSON.stringify(envelope(valid));
  for (const bytes of [
    Buffer.from('{"model":"wrong",'+source.slice(1)),
    Buffer.from('{"\\u006dodel":"wrong",'+source.slice(1)),
    Buffer.from(source.replace('"role":', '"role":"user","role":')),
    Buffer.from(' '.repeat(16385)+source),
    Buffer.from([0xc0,0x80])
  ]) assert.throws(() => decodeResponse(bytes, model));
});
