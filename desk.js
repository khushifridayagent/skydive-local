/* UI adapter. No markup is ever built from document or command content. */
'use strict';
(() => {
  const {Desk, LIMITS} = SkydiveCore;
  const $ = id => document.getElementById(id);
  const notes = [
    'Pilot review · Tuesday', 'The shared kiosk is ready for a dry run.', '',
    'TODO: Check the import with a missing column',
    'Action: Record the fallback on a slow device',
    '- [x] Prepare the demo file',
    'TODO: Check the import with a missing column',
    '- [ ] Confirm the handoff with support',
  ].join('\n');
  const csv = [
    'Team,Stage,Minutes','Onboarding,Open,12','Analytics,Closed,19',
    'Support,Open,25','Onboarding,Open,18','Analytics,Open,14','Support,Open,7',
  ].join('\n');
  const notesTask = 'Extract action items then remove duplicates then make a checklist';
  const csvTask = 'Keep Stage = Open then sum Minutes by Team then sort by Sum Minutes desc';
  const desk = new Desk(notes);
  const source = $('source'), command = $('command');
  const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const localVoice = Boolean(window.isSecureContext && speech && speech.prototype &&
    'processLocally' in speech.prototype && typeof speech.available === 'function');
  let pending = null;
  const paceControl = $('speed');
  let swiftFor = null;
  const showPace = () => { $('swiftInfo').hidden = paceControl.value !== 'swift'; };
  const consumeSwift = () => {
    swiftFor = null;
    if (!['400','850','1500'].includes(paceControl.value)) paceControl.value = '850';
    showPace();
  };
  paceControl.addEventListener('change', () => {
    swiftFor = null;
    if (paceControl.value === 'swift') {
      if (!pending || $('swiftOption').disabled || pending.plan.steps.length < 3 || desk.running)
        return consumeSwift();
      swiftFor = pending;
    }
    showPace();
  });
  window.addEventListener('pageshow', consumeSwift);
  consumeSwift();
  let generation = 0, timer = null, recording = null, importing = false;
  let sourceLabel = 'Sample notes', previousLabel = '';
  const voiceDefault = localVoice
    ? 'Optional English dictation uses an installed on-device language pack.'
    : 'Local voice unavailable. Type your instruction instead.';
  $('voiceHint').textContent = voiceDefault;

  function message(text, level = '') {
    $('outcome').textContent = text;
    $('outcome').dataset.level = level;
  }
  function receiptView() {
    const receipts = desk.receipts;
    $('eventCount').textContent = receipts.length + (receipts.length === 1 ? ' event' : ' events');
    $('receipts').replaceChildren(...receipts.slice().reverse().map(record => {
      const li = document.createElement('li');
      const clock = new Date(record.at).toLocaleTimeString();
      li.textContent = [clock, record.event, record.actions.join(' → ')].filter(Boolean).join('   ·   ');
      return li;
    }));
  }
  function count(value) {
    const n = value.length ? value.split('\n').length : 0;
    return n + (n === 1 ? ' line' : ' lines');
  }
  function display() {
    const valid = source.value === desk.source;
    $('counter').textContent = count(source.value);
    $('sourceInfo').textContent = valid ? sourceLabel : 'Invalid input';
    $('undo').disabled = !desk.canUndo || !valid;
    $('save').disabled = !valid || !desk.source || desk.running;
    $('preview').disabled = !valid || desk.running || importing || Boolean(recording);
    $('approve').disabled = !pending || !valid || desk.running;
    $('swiftOption').disabled = !pending || pending.plan.steps.length < 3 || !valid || desk.running;
    $('approve').textContent = pending ? 'Apply ' + pending.plan.steps.length +
      (pending.plan.steps.length === 1 ? ' step' : ' steps') : 'Apply plan';
    $('voice').disabled = !localVoice || desk.running || importing;
    $('voiceText').textContent = recording ? 'Cancel' : 'Voice';
    $('steps').replaceChildren(...(pending?.plan.steps || []).map(step => {
      const li = document.createElement('li');
      li.textContent = step.label;
      return li;
    }));
    $('interlock').hidden = !desk.running;
    $('workspace').inert = desk.running;
    receiptView();
  }
  function output(text, label, phase, info) {
    $('placeholder').hidden = Boolean(text);
    $('result').hidden = !text;
    $('result').textContent = text;
    $('result').scrollTop = 0;
    $('resultLabel').textContent = label;
    $('phase').textContent = phase;
    $('resultInfo').textContent = info;
    $('resultCount').textContent = text ? count(text) : '';
  }
  function blank() {
    output('', 'Preview', 'Not applied', 'No changes yet');
  }
  function stopVoice() {
    const session = recording;
    recording = null;
    clearTimeout(session?.timer);
    $('voiceHint').textContent = voiceDefault;
    if (session?.engine) {
      try { session.engine.abort(); } catch { /* already ended */ }
    }
  }
  function disarm() {
    consumeSwift();
    generation++;
    clearTimeout(timer);
    timer = null;
    importing = false;
    stopVoice();
    pending = null;
    desk.stop();
    blank();
    display();
  }
  function interrupt(reason) {
    if (!(desk.running || recording || importing || pending)) return;
    disarm();
    $('voiceHint').textContent = voiceDefault;
    message(reason || 'Stopped. No staged changes were applied.');
  }
  function install(value, label, instruction = '') {
    disarm();
    desk.replace(value);
    previousLabel = sourceLabel;
    sourceLabel = label;
    source.value = desk.source;
    command.value = instruction;
    message('Loaded. Review a command, or undo to return to your previous document.');
    display();
  }
  function editSource() {
    disarm();
    previousLabel = '';
    sourceLabel = 'Edited locally';
    try {
      desk.edit(source.value);
      source.value = desk.source;
      message('Document changed. Review the plan again.');
    } catch (error) {
      message(error.message, 'error');
    }
    display();
  }
  function editCommand() {
    disarm();
    message('Instruction changed. Review the plan again.');
    $('voiceHint').textContent = voiceDefault;
  }
  function preview() {
    if (desk.running || source.value !== desk.source) return;
    disarm();
    try {
      const phrase = command.value;
      const plan = desk.preview(phrase);
      pending = {plan, phrase, generation, until:performance.now() + 60000, shown:plan.result};
      output(plan.result, 'Preview', 'Not applied', 'Proposed document');
      message('Check the preview. Apply updates this document only.');
      if (window.innerWidth <= 740) $('resultLabel').scrollIntoView({block:'start'});
    } catch (error) {
      message(error.message, 'error');
    }
    display();
  }
  function sameRequest(request) {
    return request && pending === request && request.generation === generation &&
      source.value === desk.source && command.value === request.phrase &&
      !$('result').hidden && $('result').textContent === request.shown &&
      Array.from($('steps').children).length === request.plan.steps.length &&
      request.plan.steps.every((step,i) => $('steps').children[i].textContent === step.label);
  }
  function begin() {
    const request = pending;
    if (desk.running) return;
    const choice = paceControl.value;
    const acceptedPace = choice !== 'swift' ||
      (swiftFor === request && request && request.plan.steps.length >= 3 && !$('swiftOption').disabled);
    consumeSwift(); // Never reuse a Swift approval, even after a refusal or interruption.
    if (!acceptedPace || !sameRequest(request) || document.hidden || !document.hasFocus() ||
        performance.now() >= request.until || $('guideDialog').open)
      return interrupt('Review expired, lost focus or changed. Preview again.');
    if (!['400','850','1500','swift'].includes(choice)) return interrupt('Unknown pace. Preview again.');
    const before = desk.source;
    const {plan} = request;
    const total = plan.steps.length;
    // No skipping operations or substituting preview for a verified execute.
    // In Swift only, three–six steps share 460 ms of pre-final staging.
    // Reserve a further 410 ms from final intermediate result before commit.
    function waitBefore(ordinal) {
      if (choice !== 'swift') return Number(choice);
      return ordinal === total ? 410 : Math.ceil(460 / (total - 1));
    }
    desk.begin(plan);
    display();
    $('progress').textContent = '0 / ' + total + ' · Running';
    $('stop').focus({preventScroll:true});
    message('Running in a temporary copy. You can stop before the last step.');

    function next() {
      // Old timers must not interrupt or advance a more recent run.
      if (pending !== request || !desk.running) return;
      if (document.hidden || !document.hasFocus() || !sameRequest(request)) return interrupt('Stopped. Request changed.');
      try {
        const tick = desk.advance(plan);
        const label = plan.steps[tick.index - 1].label;
        if (!tick.done) {
          $('progress').textContent = tick.index + ' / ' + total + ' · ' + label;
          Array.from($('steps').children).forEach((li,i) => li.classList.toggle('current',i === tick.index - 1));
          output(tick.result, 'Staged result', 'Not applied', label);
          request.shown = tick.result;
          timer = setTimeout(next, waitBefore(tick.index + 1));
          return;
        }
        pending = null;
        previousLabel = sourceLabel;
        sourceLabel = 'Applied locally';
        source.value = desk.source;
        output(before, 'Before', 'Original', 'Undo restores this version');
        message('Verified against preview. ' + total + (total === 1 ? ' step applied.' : ' steps applied.'), 'ok');
        display();
        $('undo').focus({preventScroll:true});
        if (window.innerWidth <= 740) source.scrollIntoView({block:'center'});
      } catch (error) {
        disarm();
        message(error.message, 'error');
      }
    }
    timer = setTimeout(next, waitBefore(1));
  }

  async function readFile(file) {
    if (!file || desk.running) return;
    disarm();
    const ticket = generation;
    try {
      if (file.size > LIMITS.document || !/\.(txt|md|csv)$/i.test(file.name))
        throw new Error('Use a .txt, .md or .csv file up to 96 KiB.');
      importing = true;
      display();
      message('Reading the selected file locally.');
      const bytes = await file.arrayBuffer();
      if (ticket !== generation) return;
      const value = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
      if (!value.trim()) throw new Error('Empty document.');
      const validated = new Desk(value).source;
      install(validated, 'Opened locally');
    } catch (error) {
      if (ticket !== generation) return;
      importing = false;
      message('Import blocked. Use valid UTF-8 plain text within the limits in the guide.', 'error');
      display();
    }
  }
  function save() {
    if (desk.running || source.value !== desk.source || !desk.source) return;
    const url = URL.createObjectURL(new Blob([desk.source],{type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'skydive-document.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    message('Download requested for the current document. Check your browser’s downloads.');
  }

  async function voice() {
    if (!localVoice || desk.running) return;
    if (recording) return interrupt('Dictation cancelled.');
    disarm();
    const session = {};
    recording = session;
    display();
    const active = () => recording === session;
    function done(note) {
      if (!active()) return;
      recording = null;
      clearTimeout(session.timer);
      if (session.engine) {
        try { session.engine.abort(); } catch { /* recognition already closed */ }
      }
      $('voiceHint').textContent = note;
      display();
    }
    const unavailable = 'On-device voice unavailable. No cloud fallback.';
    session.timer = setTimeout(() => done('Dictation timed out. Try again or type.'), 15000);
    try {
      $('voiceHint').textContent = 'Checking on-device English recognition…';
      const status = await speech.available({langs:['en-US'], processLocally:true});
      if (!active()) return;
      if (status !== 'available' || document.hidden) return done(unavailable);
      const engine = new speech();
      session.engine = engine;
      engine.processLocally = true;
      if (engine.processLocally !== true) return done(unavailable);
      engine.lang = 'en-US';
      engine.continuous = false;
      engine.interimResults = false;
      engine.onresult = event => {
        if (!active()) return;
        const heard = event.results?.[0]?.[0]?.transcript;
        if (!heard || heard.length > LIMITS.command) return done('Try a shorter instruction.');
        command.value = heard.trim();
        done('Check the transcript before previewing. Nothing ran.');
        message('Dictated instruction ready for review.');
      };
      engine.onerror = () => done('Dictation did not finish. Type instead.');
      engine.onend = () => done('No transcript. Type or try again.');
      engine.start();
      if (active()) $('voiceHint').textContent = 'Listening locally… Press Esc to cancel.';
    } catch {
      done(unavailable);
    }
  }

  source.value = notes;
  command.value = notesTask;
  source.addEventListener('input', editSource);
  command.addEventListener('input', editCommand);
  $('notesExample').onclick = () => install(notes, 'Sample notes', notesTask);
  $('csvExample').onclick = () => install(csv, 'Sample CSV', csvTask);
  $('openFile').onclick = () => {
    disarm();
    message('Choose a file or enter a new command.');
    $('file').click();
  };
  $('file').onchange = e => {
    const file = e.target.files[0];
    e.target.value = '';
    readFile(file);
  };
  $('undo').onclick = () => {
    if (!desk.canUndo) return;
    disarm();
    desk.undo();
    sourceLabel = previousLabel || 'Restored';
    previousLabel = '';
    source.value = desk.source;
    message('Restored the previous document.', 'ok');
    display();
  };
  $('save').onclick = save;
  $('preview').onclick = preview;
  $('approve').onclick = begin;
  $('voice').onclick = voice;
  $('stop').onclick = () => interrupt();
  $('guide').onclick = () => {
    if (desk.running) return;
    if (recording) interrupt('Dictation cancelled.');
    $('guideDialog').showModal();
  };
  $('closeGuide').onclick = () => $('guideDialog').close();
  document.querySelectorAll('button[data-step]').forEach(button => {
    button.onclick = () => {
      command.value = button.dataset.step;
      editCommand();
      $('guideDialog').close();
      command.focus();
    };
  });
  window.addEventListener('keydown', event => {
    if ($('guideDialog').open) return;
    if (desk.running) {
      event.preventDefault();
      interrupt();
    } else if (event.key === 'Escape') {
      interrupt('Stopped. Nothing was applied.');
    } else if (!event.isComposing && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      preview();
    }
  }, true);
  window.addEventListener('pointermove', event => {
    if (desk.running && (event.movementX || event.movementY)) interrupt();
  }, true);
  $('interlock').addEventListener('pointerdown', event => {
    if (!event.target.closest('#stop')) {
      event.preventDefault();
      interrupt();
    }
  });
  window.addEventListener('wheel', () => { if (desk.running) interrupt(); }, {capture:true, passive:true});
  window.addEventListener('blur', () => {
    if (desk.running || pending || recording?.engine) interrupt();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (desk.running || pending || recording || importing)) interrupt();
  });
  window.addEventListener('pagehide', () => interrupt());
  display();
})();
