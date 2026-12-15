'use strict';
// CLI wrapper for the two fictional samples. No user files or system control.
const {randomBytes} = require('node:crypto');
const {Session} = require('./candidate-v2.js');

const samples = new Map([
  ['notes', 'Team notes\nTODO: Review draft\nAction: Check totals\n- [ ] Review draft'],
  ['tickets', 'Team,Stage,Minutes\nOps,Open,10\nQA,Open,20\nQA,Done,70\nOps,Open,20']
]);

const help = [
  'SKYDIVE LOCAL    /    A v2    /    Memory-only simulation',
  'Type stop + Enter between steps. Ctrl+C exits. No actual desktop actions.',
  '',
  '  show me Review                 Locate a marker in the simulated desk',
  '  practice number lines          See a result with no approval path',
  '  preview extract action items then remove duplicates then make a checklist',
  '  approve <code>                 Return the code from that exact preview',
  '  next                           Run just one step; nothing auto-advances',
  '  correct reverse lines          Cancel and review a different instruction',
  '  stop | undo                    Cancel pending work or undo the last commit',
  '  sample notes | sample tickets  Reset the document and clear undo',
  '  status | receipt | help | quit',
  '',
  '  Simulation only: move | blur | takeover | escape2 | fault',
  '  Unknown inputs cancel pending work. Do not paste personal data.'
].join('\n');

function frame(moved) {
  function control(id, role, label, x, y, w, h) {
    return {id,role,label,enabled:true,visible:true,
      rect:[x + (moved ? 240 : 0),y + (moved ? 80 : 0),w,h]};
  }
  return {window:'desk',revision:1,nodes:[
    control('source','textbox','Document',20,40,480,200),
    control('review','button','Review',20,280,120,36)
  ]};
}

class Workbench {
  #source = samples.get('notes');
  #active = null; #undo = null; #moved = false;
  #code = null; #serial = 0; #position = 0; #steps = [];
  #receipt = 'No events yet.';

  get source() { return this.#source; }

  #record(s) {
    const snapshot = s.snapshot();
    this.#receipt = snapshot.trace.map(e => e.op).join(' > ');
    return snapshot;
  }

  #clear() {
    this.#active = this.#code = null;
    this.#steps = [];
    this.#position = 0;
  }

  #cancel(reason) {
    if (!this.#active) return 'No pending run. Use undo for a committed change.';
    this.#active.dispatch({type:reason});
    this.#record(this.#active);
    this.#clear();
    return 'Stopped. No pending edit was committed.';
  }

  #request(mode, command) {
    const prefix = this.#active ? this.#cancel('correct')+'\n' : '';
    const s = new Session({mode,command,source:this.#source,scene:frame(this.#moved)});
    const op = s.dispatch({type:mode === 'guide' ? 'guide' : 'preview'});
    const state = this.#record(s);
    if (op === 'held') return prefix+'Held: '+s.reason+'. No change.';
    if (op === 'guided') return prefix+'Marker only: '+state.target+' at ('+state.point.join(', ')+').';
    const proposal = [
      'desk/source  |  '+command,
      'Before  '+JSON.stringify(state.source),
      'After   '+JSON.stringify(state.preview)
    ];
    if (mode === 'practice') return prefix+proposal.concat('Practice only. No change.').join('\n');
    this.#active = s;
    this.#steps = s.offer.steps;
    this.#code = (++this.#serial)+'-'+randomBytes(4).toString('hex');
    proposal.push(this.#steps.length+(this.#steps.length === 1 ? ' step: ' : ' steps: ')+this.#steps.join(' > '),
      'To continue: approve '+this.#code+'   |   To discard: stop');
    return prefix+proposal.join('\n');
  }

  #step(type, line) {
    const s = this.#active;
    if (!s) return 'No pending run. Start with preview.';
    const permit = type === 'approve' && this.#code && line === 'approve '+this.#code ? s.offer : null;
    if (type === 'approve') this.#code = null;
    const op = s.dispatch({type},permit);
    const result = this.#record(s);
    if (op === 'approved') return 'Approved. First: '+this.#steps[0]+'. Type next or stop.';
    if (op === 'step') {
      ++this.#position;
      return 'Staged '+this.#position+'/'+this.#steps.length+'. Visible text unchanged. Next: '+
        this.#steps[this.#position]+'. Type next or stop.';
    }
    this.#clear();
    if (op !== 'verified') return 'Held: '+s.reason+'. No change. Review a new plan.';
    this.#source = result.source;
    this.#undo = s;
    return 'Verified in memory. Use undo to restore.\n'+JSON.stringify(this.#source);
  }

  #restore() {
    if (this.#active) return this.#cancel('stop');
    if (!this.#undo) return 'Nothing to undo.';
    const s = this.#undo;
    this.#undo = null;
    const op = s.dispatch({type:'undo'});
    const result = this.#record(s);
    if (op !== 'undone') return 'Held: '+s.reason+'. No change.';
    this.#source = result.source;
    return 'Restored.\n'+JSON.stringify(this.#source);
  }

  line(input) {
    if (typeof input !== 'string' || input.length > 340 || /[\p{Cf}\p{Cc}\p{Zl}\p{Zp}\p{Cs}]/u.test(input)) {
      this.#cancel('stop');
      return 'Held: unsupported input. Pending work canceled.';
    }
    const line = input.trim();
    if (line === 'help') return help;
    if (line === 'receipt') return this.#receipt;
    if (line === 'status') return 'Document  '+JSON.stringify(this.#source)+'\n'+
      (this.#active ? (this.#code ? 'Pending approval.' : 'Type next or stop.') :
        (this.#undo ? 'Undo available.' : 'No pending run.'));
    if (line === 'move') {
      this.#moved = !this.#moved;
      this.#active?.observe(frame(this.#moved));
      this.#undo?.observe(frame(this.#moved));
      return 'Moved the fixture. No click or document change.';
    }
    if (line === 'stop' || line === 'takeover' || line === 'escape2' || line === 'blur') {
      return this.#cancel(line === 'blur' ? 'focus' : line);
    }
    if (line === 'fault' && this.#active && !this.#code) {
      this.#active.corruptNextReadback();
      return 'Simulated readback fault armed. Type next or stop.';
    }
    if (line === 'undo') return this.#restore();
    if (line === 'next') return this.#step('tick',line);
    if (/^approve(?: |$)/.test(line)) return this.#step('approve',line);
    if (/^show me /i.test(line)) return this.#request('guide',line);
    const [verb,...words] = line.split(' ');
    const command = words.join(' ').trim();
    if (verb === 'sample' && samples.has(command)) {
      this.#cancel('stop');
      this.#undo = null;
      this.#source = samples.get(command);
      return 'Sample reset. Undo cleared.\n'+this.line('status');
    }
    if (verb === 'preview' || verb === 'correct') return this.#request('act',command);
    if (verb === 'practice') return this.#request('practice',command);
    this.#cancel('stop');
    return 'Unknown instruction. Any pending work was canceled. Type help.';
  }
}

function serve(input, output) {
  const desk = new Workbench();
  const terminal = require('node:readline').createInterface({
    input,output,historySize:0,crlfDelay:Infinity,prompt:'a> '
  });
  const prompt = () => { if (input.isTTY) terminal.prompt(); };
  output.write('\n'+desk.line('status')+'\n');
  prompt();
  let closed = false;
  terminal.on('line',line => {
    // readline can still deliver lines already queued in the same input chunk.
    if (closed) return;
    if (line.trim() === 'quit') return terminal.close();
    output.write(desk.line(line)+'\n');
    prompt();
  });
  terminal.on('SIGINT', () => terminal.close());
  terminal.on('close', () => {
    closed = true;
    desk.line('stop');
    output.write('Closed. No files saved.\n');
  });
  return terminal;
}

if (require.main === module) {
  console.log(help);
  if (process.argv.length === 2) serve(process.stdin,process.stdout);
  else if (process.argv.length !== 3 || process.argv[2] !== '--help') process.exitCode = 2;
}
module.exports = {Workbench, serve};
