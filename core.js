/* Shared, deterministic planner and interpreter. No I/O or dynamic code. */
'use strict';

const SkydiveCore = (() => {
  const LIMITS = Object.freeze({
    document: 96 * 1024, command: 320, steps: 6, rows: 2000, line: 2048, columns: 32,
  });
  const controls = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff]/u;
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  function clean(value, max = LIMITS.document) {
    check(typeof value === 'string', 'Expected plain text.');
    check(value.length <= max, 'Text exceeds the ' + max + ' character limit.');
    check(!controls.test(value), 'Remove hidden controls or invalid Unicode.');
    return value.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  }
  function documentText(text) {
    const value = clean(text);
    const lines = value.split('\n');
    check(lines.length <= LIMITS.rows, 'Keep the document to 2,000 lines.');
    check(lines.every(line => line.length <= LIMITS.line), 'A line exceeds 2,048 characters.');
    return value;
  }

  const actions = new Map();
  function register(key, label, apply, phrases = []) {
    const action = Object.freeze({ key, label, apply });
    for (const phrase of [label.toLowerCase(), ...phrases]) actions.set(phrase, action);
  }
  const nonblank = lines => lines.filter(line => line.trim().length > 0);
  register('trim', 'Trim lines', lines => lines.map(line => line.trim()), ['trim each line']);
  register('blank', 'Remove blank lines', nonblank, ['remove empty lines']);
  register('unique', 'Remove duplicates', lines => [...new Set(lines)], ['deduplicate lines', 'remove duplicate lines']);
  register('sort', 'Sort lines', lines => lines.sort(), ['sort lines alphabetically']);
  register('reverse', 'Reverse lines', lines => lines.reverse());
  register('tasks', 'Extract action items', lines => {
    const marks = /^(?:(?:todo|action(?: item)?)\s*[:\-]|(?:[-*]\s*)?\[ \]|☐)\s*(.+)$/i;
    const items = lines.map(line => line.trim().match(marks)?.[1]?.trim()).filter(Boolean);
    check(items.length, 'No open tasks. Mark them with TODO:, Action: or - [ ].');
    return items;
  }, ['extract tasks', 'find action items']);
  register('checklist', 'Make a checklist', lines => nonblank(lines).map(line => {
    const item = line.trim().replace(/^[-*]\s+/, '');
    return /^(\[[ xX]\])(?:\s|$)/.test(item) ? '- ' + item : '- [ ] ' + item;
  }), ['make checklist', 'create a checklist', 'turn into a checklist']);
  register('number', 'Number lines', lines => nonblank(lines).map((line, i) => (i + 1) + '. ' + line));
  register('mask', 'Redact emails', lines => lines.map(line =>
    line.replace(/[\w.+%-]{1,64}@[\w.-]{1,253}\.[a-z]{2,63}\b/gi, '[email]')
  ), ['mask emails']);
  register('draft', 'Draft a follow-up', lines =>
    ['Hi,', '', 'Here are the next steps:', '', ...nonblank(lines).map(line => '- ' + line), '', 'Thanks.'],
  ['draft a follow up', 'draft a followup']);

  // This is deliberately a closed language. No remainder is sent to a shell,
  // network, agent, clipboard, expression evaluator or OS input device.
  const column = '([a-z][a-z0-9 _-]{0,39}?)';
  const keep = new RegExp('^(?:keep|filter) ' + column + '(?: *= *| is )([a-z0-9_ .-]{1,64})$', 'i');
  const sort = new RegExp('^sort by ' + column + '(?: (asc|desc))?$', 'i');
  const count = new RegExp('^count by ' + column + '$', 'i');
  const sum = new RegExp('^sum ' + column + ' by ' + column + '$', 'i');

  function parseStep(phrase) {
    const p = phrase.trim();
    const text = actions.get(p.toLowerCase().replace(/ +/g, ' ').replace(/\.$/, ''));
    if (text) return Object.freeze({kind:'text', key:text.key, label:text.label});
    let m;
    if ((m = p.match(keep))) {
      const field = m[1].trim(), value = m[2].trim();
      check(value.length, 'Supply a value to filter on.');
      return Object.freeze({kind:'table', key:'keep', field, value, label:'Keep ' + field + ' = ' + value});
    }
    if ((m = p.match(sort))) {
      const field = m[1].trim(), direction = (m[2] || 'asc').toLowerCase();
      return Object.freeze({kind:'table', key:'order', field, direction, label:'Sort by ' + field + ' ' + direction});
    }
    if ((m = p.match(count))) {
      const field = m[1].trim();
      return Object.freeze({kind:'table', key:'count', field, label:'Count by ' + field});
    }
    if ((m = p.match(sum))) {
      const amount = m[1].trim(), field = m[2].trim();
      return Object.freeze({kind:'table', key:'sum', field, amount, label:'Sum ' + amount + ' by ' + field});
    }
    throw new Error('Unsupported step. Choose a command from the guide. Nothing ran.');
  }
  function parse(command) {
    const raw = clean(command, LIMITS.command).trim().replace(/^please +/i, '');
    check(raw, 'Enter a command.');
    const phrases = raw.split(/ +then +|\n/i);
    check(phrases.length <= LIMITS.steps, 'Use six steps or fewer.');
    const steps = phrases.map(parseStep);
    check(steps.every(step => step.kind === steps[0].kind), 'Use text or CSV steps, not both in a single plan.');
    return Object.freeze(steps);
  }

  // CSV: comma delimiter, escaped double quotes and quoted newlines. Reject
  // malformed quoting, duplicate headers, ragged rows and ambiguous empties.
  function parseCsv(value) {
    let row = [], cell = '', mode = 'start';
    const all = [];
    function finishCell() {
      check(row.length < LIMITS.columns, 'Use at most 32 CSV columns.');
      row.push(cell);
      cell = '';
      mode = 'start';
    }
    function finishRow() {
      finishCell();
      check(row.length === (all[0]?.length || row.length), 'Inconsistent CSV row width.');
      check(row.some(v => v.trim()), 'Remove empty CSV records.');
      all.push(row);
      row = [];
    }
    for (let i = 0; i < value.length; ++i) {
      const c = value[i];
      if (mode === 'quoted') {
        if (c !== '"') cell += c;
        else if (value[i + 1] === '"') { cell += '"'; ++i; }
        else mode = 'closed';
      } else if (c === '\n') finishRow();
      else if (c === ',') finishCell();
      else if (c === '"' && mode === 'start') mode = 'quoted';
      else {
        check(mode !== 'closed' && c !== '"', 'Malformed CSV quoting.');
        cell += c;
        mode = 'plain';
      }
    }
    check(mode !== 'quoted', 'Unclosed quoted CSV cell.');
    if (!value.endsWith('\n')) finishRow();
    check(all.length > 1, 'Paste a CSV header and at least one data row.');
    const headers = all[0].map(h => h.trim());
    check(headers.every(h => h && !/[\n\t]/.test(h)), 'Use nonempty single-line CSV headers.');
    check(new Set(headers.map(h => h.toLowerCase())).size === headers.length, 'Duplicate column names.');
    return { headers, rows: all.slice(1) };
  }
  function writeCsv(headers, rows) {
    function quote(value) {
      return /[,"\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
    }
    return [headers, ...rows].map(row => row.map(quote).join(',')).join('\n');
  }
  // Four fractional digits, exact integer arithmetic. No float/locale guesses.
  function fixed(value, maxWhole = 22) {
    const parts = /^([+-]?)([0-9]{1,26})(?:\.([0-9]{1,4}))?$/.exec(value.trim());
    if (!parts || parts[2].length > maxWhole) return null;
    return (parts[1] === '-' ? -1n : 1n) * BigInt(parts[2] + (parts[3] || '').padEnd(4, '0'));
  }
  function formatFixed(value) {
    const positive = value < 0n ? -value : value;
    const digits = String(positive % 10000n).padStart(4, '0').replace(/0+$/, '');
    return (value < 0n ? '-' : '') + String(positive / 10000n) + (digits ? '.' + digits : '');
  }
  function tableStep(value, step) {
    const {headers, rows} = parseCsv(value);
    function position(name) {
      const index = headers.findIndex(h => h.toLowerCase() === name.toLowerCase());
      check(index >= 0, 'Column not found. Use the exact CSV header.');
      return index;
    }
    const i = position(step.field);
    switch (step.key) {
      case 'keep': {
        const filtered = rows.filter(row => row[i].trim().toLowerCase() === step.value.toLowerCase());
        check(filtered.length > 0, 'This filter has no matches. Nothing changed.');
        return writeCsv(headers, filtered);
      }
      case 'order': {
        // A sum of up to 2,000 accepted 22-digit values may need 26 digits.
        // Sorting must stay exact even for totals outside the input domain.
        const keys = rows.map(row => fixed(row[i], 26));
        const numeric = keys.every(key => key !== null);
        if (!numeric) {
          const looksNumeric = rows.every(row =>
            /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(row[i].trim()));
          check(!looksNumeric, 'Sort requires plain decimals up to 26 whole and 4 fractional digits.');
        }
        const keyed = rows.map((row, idx) => ({row, key:numeric ? keys[idx] : row[i]}));
        const direction = step.direction === 'desc' ? -1 : 1;
        keyed.sort((a,b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) * direction);
        return writeCsv(headers, keyed.map(item => item.row));
      }
      case 'count':
      case 'sum': {
        const total = step.key === 'sum';
        const amount = total ? position(step.amount) : -1;
        const label = total ? 'Sum ' + headers[amount] : 'Count';
        check(headers[i].toLowerCase() !== label.toLowerCase(), 'Choose a grouping column with a different name.');
        const groups = new Map();
        for (const row of rows) {
          const key = row[i];
          check(key.trim(), 'Group values cannot be blank.');
          const n = total ? fixed(row[amount]) : 10000n;
          check(n !== null, 'Use plain decimals with up to 22 whole and 4 fractional digits.');
          groups.set(key, (groups.get(key) || 0n) + n);
        }
        return writeCsv([headers[i],label], Array.from(groups, ([k,n]) => [k,formatFixed(n)]));
      }
      default: throw new Error('Unknown table action.');
    }
  }
  function apply(value, step) {
    check(value.trim(), 'Paste notes or CSV before planning.');
    const next = step.kind === 'table'
      ? tableStep(value, step)
      : actions.get(step.label.toLowerCase()).apply(value.split('\n')).join('\n');
    check(next.trim(), 'Empty output. Nothing changed.');
    return documentText(next);
  }

  // The only in-session permission is the exact frozen object returned by
  // preview(). Any edit, cancellation or replacement invalidates that identity.
  class Desk {
    #source;
    #previous = null;
    #plan = null;
    #stage = null;
    #receipts = [];
    constructor(source = '') { this.#source = documentText(source); }
    get source() { return this.#source; }
    get running() { return this.#stage !== null; }
    get canUndo() { return this.#previous !== null && !this.running; }
    get receipts() { return Object.freeze(this.#receipts.slice()); }
    #log(event) {
      const actions = Object.freeze(this.#plan?.steps.map(s => s.key) || []);
      this.#receipts.push(Object.freeze({event, at:new Date().toISOString(), actions}));
      if (this.#receipts.length > 30) this.#receipts.shift();
    }
    #idle() { check(!this.running, 'Stop the active plan first.'); }
    edit(value) {
      this.#idle();
      this.stop();
      this.#source = documentText(value);
      this.#previous = null;
    }
    replace(value) {
      this.#idle();
      this.stop();
      const next = documentText(value);
      this.#previous = this.#source;
      this.#source = next;
      this.#log('replaced');
    }
    undo() {
      this.#idle();
      check(this.canUndo, 'Nothing to undo.');
      this.stop();
      this.#source = this.#previous;
      this.#previous = null;
      this.#log('undone');
    }
    preview(command) {
      this.#idle();
      this.stop();
      try {
        const steps = parse(command);
        const result = steps.reduce(apply, this.#source);
        this.#plan = Object.freeze({steps, result});
        this.#log('previewed');
        return this.#plan;
      } catch (error) {
        this.#log('refused');
        throw error;
      }
    }
    begin(plan) {
      this.#idle();
      check(plan && plan === this.#plan, 'Stale plan. Preview again.');
      this.#stage = {value:this.#source, cursor:0};
      this.#log('approved');
    }
    advance(plan) {
      check(this.running && plan === this.#plan, 'That run is no longer active.');
      try {
        const stage = this.#stage;
        const result = apply(stage.value, plan.steps[stage.cursor]);
        stage.value = result;
        const index = ++stage.cursor;
        const done = index === plan.steps.length;
        if (done) {
          check(result === plan.result, 'Preview changed. Nothing applied.');
          this.#previous = this.#source;
          this.#source = result;
          this.#log('verified');
          this.#plan = this.#stage = null;
        }
        return Object.freeze({result, index, done});
      } catch (error) {
        this.stop();
        throw error;
      }
    }
    stop() {
      if (this.#plan) this.#log(this.running ? 'stopped' : 'cancelled');
      this.#plan = this.#stage = null;
    }
  }
  return Object.freeze({Desk, LIMITS});
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SkydiveCore;
