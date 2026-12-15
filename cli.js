'use strict';
const {Desk, LIMITS} = require('./core.js');

const usage = [
  'Read UTF-8 text from stdin (maximum 96 KiB). No files are opened or written.',
  'node cli.js "extract action items then make a checklist" < examples/handoff.txt',
  'node cli.js --print "keep Stage = Open then sum Minutes by Team" < examples/tickets.csv',
  'Default: preview JSON. --print: approve that transformation for stdout only.',
].join('\n');

async function main(args) {
  if (args.length === 1 && args[0] === '--help') return console.log(usage);
  const print = args[0] === '--print';
  if (print) args = args.slice(1);
  if (args.length !== 1 || args[0].startsWith('--')) throw new Error(usage);
  const chunks = [];
  let bytes = 0;
  for await (const part of process.stdin) {
    bytes += part.length;
    if (bytes > LIMITS.document) throw new Error('Input exceeds 96 KiB.');
    chunks.push(part);
  }
  const raw = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks));
  const desk = new Desk(raw);
  const plan = desk.preview(args[0]);
  if (!print) {
    console.log(JSON.stringify({status:'preview', steps:plan.steps.map(s=>s.label), result:plan.result}, null, 2));
    return;
  }
  desk.begin(plan);
  while (desk.running) desk.advance(plan);
  process.stdout.write(desk.source);
}
main(process.argv.slice(2)).catch(error => {
  console.error('Stopped: ' + error.message);
  process.exitCode = 2;
});
