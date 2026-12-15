'use strict';
const {performance} = require('node:perf_hooks');
const assert = require('node:assert/strict');
const {Desk} = require('../core.js');
const group = Array.from({length:1000}, (_,i) => 'Team ' + i%5 + ',Open,0.1').join('\n');
const tasks = Array.from({length:1000}, (_,i) => 'Action: Check item ' + i % 25).join('\n');
const cases = [
  ['notes-1000', tasks, 'extract action items then remove duplicates then make a checklist',
    Array.from({length:25},(_,i)=>'- [ ] Check item ' + i).join('\n')],
  ['csv-1000', 'Team,Stage,Hours\n' + group, 'keep Stage = Open then sum Hours by Team then sort by Sum Hours desc',
    'Team,Sum Hours\nTeam 0,20\nTeam 1,20\nTeam 2,20\nTeam 3,20\nTeam 4,20'],
];
console.log('Synthetic Node interpreter only: ' + process.version + ' ' + process.platform + ' ' + process.arch);
for (const [name,source,command,expected] of cases) {
  const times = [];
  for (let i=0; i<110; ++i) {
    const start = performance.now();
    const desk = new Desk(source);
    const candidate = desk.preview(command);
    desk.begin(candidate);
    while (desk.running) desk.advance(candidate);
    const elapsed = performance.now() - start;
    assert.equal(desk.source, expected);
    if (i >= 10) times.push(elapsed);
  }
  times.sort((a,b) => a-b);
  console.log(name, '100 measured; 10 warmups; p50', times[49].toFixed(3), 'ms; p95', times[94].toFixed(3), 'ms');
}
