'use strict';
// Candidate A v2. Only an owned in-memory textbox can change. No OS or I/O adapter.
const {Desk, LIMITS} = require('./core.js');

const interrupts = new Set(['stop', 'escape2', 'focus', 'takeover', 'correct']);
const finalStates = new Set(['stopped', 'held', 'undone', 'guided', 'done']);
const hidden = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u;
class Refusal extends Error {}
function requireThat(ok, reason) {
  if (!ok) throw new Refusal(reason);
}

function hasShape(obj, fields) {
  return obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === fields.length && fields.every(k => Object.hasOwn(obj, k));
}
function named(text, max) {
  return typeof text === 'string' && text.length <= max && text.trim() && !hidden.test(text);
}
function region(rect) {
  if (!Array.isArray(rect) || rect.length !== 4) return false;
  const [x, y, width, height] = rect;
  return [x,y,width,height].every(Number.isInteger) &&
    x >= 0 && y >= 0 && width > 0 && height > 0 &&
    // Synthetic protocol: whole-pixel pointer markers, not real screen DPI.
    width % 2 === 0 && height % 2 === 0 &&
    x + width <= 1280 && y + height <= 800;
}

// Copy only declared fields. Names are data; not a source of instructions.
// Rectangles may move or scale; semantic drift of any child changes identity.
function inspect(scene) {
  if (!hasShape(scene, ['window','revision','nodes']) || scene.window !== 'desk' ||
      scene.revision !== 1 || !Array.isArray(scene.nodes) ||
      !scene.nodes.length || scene.nodes.length > 128) return null;
  const nodes = [], ids = new Set(), identity = [];
  for (const n of scene.nodes) {
    if (!hasShape(n,['id','role','label','visible','enabled','rect']) ||
        !named(n.id,128) || ids.has(n.id) || !named(n.label,256) ||
        !['button','textbox'].includes(n.role) || typeof n.visible !== 'boolean' ||
        typeof n.enabled !== 'boolean' || !region(n.rect)) return null;
    const {id,role,label,enabled,visible} = n;
    ids.add(id);
    nodes.push({id,role,label,enabled,visible,rect:[...n.rect]});
    identity.push(JSON.stringify([id,role,label,enabled,visible]));
  }
  return {nodes, key:JSON.stringify([scene.window, scene.revision, identity.sort()])};
}

function singleTarget(frame, label) {
  const key = label.trim().toLowerCase();
  const matches = frame.nodes.filter(n =>
    n.visible && n.enabled && n.label.trim().toLowerCase() === key);
  requireThat(matches.length === 1, 'ambiguous-or-unavailable');
  return matches[0];
}

// A Session owns a single proposed edit. Every fresh observation or simulated
// user edit is submitted explicitly; there is no background focus listener.
class Session {
  #mode; #command; #frame; #source; #epoch = 0; #bound = null;
  #desk = null; #plan = null; #permit = null; #undo = null;
  #status = 'ready'; #reason = null; #trace = [];
  #preview = null; #target = null; #point = null; #fault = false;

  constructor(input) {
    this.#mode = input?.mode;
    this.#command = input?.command;
    this.#source = typeof input?.source === 'string' ? input.source : null;
    this.#frame = inspect(input?.scene);
  }
  get offer() { return this.#permit; }
  get reason() { return this.#reason; }

  observe(scene) {
    const next = inspect(scene);
    if (!next || next.key !== this.#frame?.key) ++this.#epoch;
    this.#frame = next;
  }
  edit(text) {
    ++this.#epoch; // also invalidate A → B → A edits
    this.#source = typeof text === 'string' ? text : null;
  }
  corruptNextReadback() { this.#fault = true; } // controlled fault injection

  #checkTarget() {
    requireThat(this.#frame && this.#source !== null && this.#source.length <= LIMITS.document, 'scope');
    if (this.#bound !== null) requireThat(this.#epoch === this.#bound, 'stale');
    const control = singleTarget(this.#frame, 'Document');
    requireThat(control.role === 'textbox' && control.id === 'source' && control.label === 'Document','scope');
  }

  #guide() {
    requireThat(this.#mode === 'guide' && this.#frame && this.#source !== null &&
      this.#source.length <= LIMITS.document && named(this.#command, LIMITS.command), 'scope');
    const request = /^show me +(.+)$/i.exec(this.#command.trim());
    requireThat(request, 'guide-command');
    const target = singleTarget(this.#frame,request[1]);
    const [x, y, width, height] = target.rect;
    this.#point = [x + width/2, y + height/2]; // marker only, never a click
    this.#target = target.id;
    this.#status = 'guided';
    return 'guided';
  }

  #review() {
    requireThat(this.#mode === 'act' || this.#mode === 'practice','mode');
    this.#checkTarget();
    this.#bound = this.#epoch;
    this.#desk = new Desk(this.#source); // isolated scratch space, never the visible value
    this.#plan = this.#desk.preview(this.#command);
    this.#preview = this.#plan.result;
    if (this.#mode === 'act') {
      this.#permit = Object.freeze({
        before:this.#source, after:this.#preview, command:this.#command, target:'desk/source',
        steps:Object.freeze(this.#plan.steps.map(s => s.label))
      });
    }
    this.#status = 'preview';
    return 'preview';
  }

  #authorize(permit) {
    requireThat(this.#mode === 'act' && this.#permit && permit === this.#permit, 'approval');
    this.#permit = null; // consume this object identity before entering the interpreter
    this.#desk.begin(this.#plan);
    this.#status = 'running';
    return 'approved';
  }

  #readback(expected) {
    // The fixture is still unchanged here. Read the actual staged Desk, not
    // just advance()'s return value. The only publication is a string swap.
    const staged = this.#desk.source;
    const observed = this.#fault ? staged + '\0' : staged;
    this.#fault = false;
    requireThat(observed === expected, 'readback');
    this.#checkTarget();
    return observed;
  }

  #tick() {
    const step = this.#desk.advance(this.#plan);
    if (!step.done) return 'step';
    const observed = this.#readback(this.#preview);
    this.#undo = this.#source;
    this.#source = observed;
    this.#plan = null;
    this.#status = 'done';
    return 'verified';
  }

  #restore() {
    this.#checkTarget();
    requireThat(this.#source === this.#preview && this.#undo !== null, 'stale');
    this.#desk.undo();
    // The core normalizes BOM / CRLF. Verify its restoration before returning
    // the original unnormalized value owned by the fixture.
    this.#readback(this.#undo.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n'));
    this.#source = this.#undo;
    this.#desk = this.#preview = this.#undo = null;
    this.#status = 'undone';
    return 'undone';
  }

  #abort(status, reason) {
    this.#desk?.stop();
    this.#plan = this.#permit = this.#preview = this.#undo = this.#desk = null;
    this.#status = status;
    this.#reason = reason;
    return status;
  }

  #transition(event, permit) {
    const type = event?.type;
    if (finalStates.has(this.#status)) {
      if (this.#status === 'done' && type === 'undo' && hasShape(event,['type'])) return this.#restore();
      return 'ignored';
    }
    requireThat(hasShape(event,['type']) && typeof type === 'string','event');
    if (interrupts.has(type)) return this.#abort('stopped',type);
    if (this.#status === 'ready') {
      if (type === 'guide') return this.#guide();
      if (type === 'preview') return this.#review();
    }
    this.#checkTarget();
    if (this.#status === 'preview' && type === 'approve') return this.#authorize(permit);
    if (this.#status === 'running' && type === 'tick') return this.#tick();
    throw new Refusal('event-order');
  }

  dispatch(event, permit = null) {
    let op;
    try { op = this.#transition(event, permit); }
    catch (err) { op = this.#abort('held', err instanceof Refusal ? err.message : 'document-or-command'); }
    this.#trace.push({at:this.#trace.length,op});
    return op;
  }

  snapshot() {
    return {
      status:this.#status === 'running' ? 'preview' : this.#status,
      source:this.#source ?? '', preview:this.#preview,
      target:this.#target, point:this.#point?.slice() ?? null,
      trace:this.#trace.map(entry => ({...entry}))
    };
  }
}

// v2 benchmark replay only: an 'approve' event models the operator returning
// this session's current offer. It is not proof of a live person's consent.
function run(input) {
  const session = new Session(input);
  if (!Array.isArray(input?.events) || !input.events.length || input.events.length > 64) {
    return {...session.snapshot(),status:'held'};
  }
  for (const event of input.events) {
    session.dispatch(event, event?.type === 'approve' ? session.offer : null);
  }
  return session.snapshot();
}

module.exports = Object.freeze({Session, run});
