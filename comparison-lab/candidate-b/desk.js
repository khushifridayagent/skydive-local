/* The only editable target is this page's synthetic Document. No host API. */
'use strict';
(() => {
  const byId=id=>document.getElementById(id);
  const source=byId('source'),request=byId('request'),preview=byId('preview');
  const go=byId('go'),approve=byId('approve'),undo=byId('undo'),sample=byId('sample'),stop=byId('stop');
  const marker=byId('marker'),progress=byId('progress');
  const mode=()=>document.querySelector('input[name=mode]:checked').value;
  const controls=[source,request,sample,stop,undo];
  const notebooks={
    notes:source.value,
    csv:'Team,Hours,Stage\nField,1.25,Open\nDesign,1.75,Open\nField,2.5,Open\nPlanning,1,Closed'
  };
  const examples={
    guide:[['Find document','Show me Document'],['Find request','Show me Request'],['Stop button','Show me Stop']],
    notes:[['Task list','Extract tasks then remove duplicates then make a checklist'],
      ['Sort A–Z','Trim lines then sort lines'],['Number lines','Number lines']],
    csv:[['Total hours','Keep Stage = Open then sum Hours by Team then sort by Sum Hours desc'],
      ['Group teams','Count by Team'],['Open only','Keep Stage = Open']]
  };
  const STEP_MS=850, EXPIRY_MS=60000;
  const hiddenText=/[\p{Cf}\p{Cs}\u2028\u2029]/u;
  const labels={source:'Document',request:'Request',stop:'Stop',undo:'Undo'};
  let sheet='notes',generation=1,active=null,previous=null,timeout=0,watch=0,escapeAt=null;

  function labelFor(el) {
    if(el===sample)return sheet==='notes'?'Load CSV':'Load notes';
    return labels[el.id];
  }
  function textIsVisible(el,label) {
    if(el instanceof HTMLTextAreaElement) return el.labels.length===1 && el.labels[0].textContent.trim()===label;
    return el.textContent.trim()===label;
  }

  // Dimensions here are CSS pixels relative to the current viewport, never
  // native Windows UI Automation coordinates. No element outside this list is used.
  function observe() {
    const which=mode();
    const nodes=[];
    const width=document.documentElement.clientWidth,height=document.documentElement.clientHeight;
    if (window.top!==window || (window.visualViewport && window.visualViewport.scale!==1))
      throw Error('A standalone, unzoomed viewport is required.');
    const namedDocuments=Array.from(document.querySelectorAll('textarea,input,button,[role="textbox"]')).filter(el=>{
      const name=el.getAttribute('aria-label') || el.labels?.[0]?.textContent || el.textContent;
      return name?.trim().toLowerCase()==='document' && !el.disabled && el.getClientRects().length;
    });
    if (namedDocuments.length!==1 || namedDocuments[0]!==source ||
        document.querySelectorAll('[id="source"]').length!==1) throw Error('Document is ambiguous.');
    for(const el of which==='guide'?controls:[source]) {
      const id=el.id,label=labelFor(el);
      if(!el.isConnected || byId(id)!==el || !textIsVisible(el,label))
        throw Error('The observed control changed identity.');
      const r=el.getBoundingClientRect(), css=getComputedStyle(el);
      if (r.width<12 || r.height<12 || r.left<0 || r.top<0 || r.right>width || r.bottom>height
        || css.display==='none' || css.visibility!=='visible' || css.opacity!=='1' ||
        (el.checkVisibility && !el.checkVisibility({opacityProperty:true,visibilityProperty:true}))) continue;
      // Verify the center and four inset points are actually exposed in the page.
      const hits=[[.5,.5],[.05,.1],[.95,.1],[.05,.9],[.95,.9]];
      if(!hits.every(([fx,fy])=>el.contains(document.elementFromPoint(r.left+r.width*fx,r.top+r.height*fy)))) continue;
      nodes.push({id,label,role:el instanceof HTMLTextAreaElement?'textbox':'button',visible:true,
        enabled:!el.disabled && !el.readOnly && !el.closest('[inert]') && el.getAttribute('aria-disabled')!=='true',
        rect:[r.left,r.top,r.width,r.height]});
    }
    return {mode:which,source:source.value,command:request.value,width,height,scale:window.devicePixelRatio,
      focused:document.hasFocus() && !document.hidden,epoch:generation,scene:{window:'desk',revision:1,nodes}};
  }

  function tell(phase,title,detail) {
    document.body.dataset.phase=phase;
    byId('state').textContent=title;
    byId('message').textContent=detail;
    byId('event').textContent=title;
  }
  function clearTimers() {
    clearInterval(watch);clearTimeout(timeout);escapeAt=null;
  }
  function unbind() {
    clearTimers();
    active=null;previous=null;marker.hidden=true;
    approve.disabled=undo.disabled=true;
    preview.textContent='';progress.textContent='No plan';
    generation++;
  }
  function interrupt(why,detail) {
    if(!active && !previous) return;
    if(active)active.trial.send({type:why});
    unbind();
    if(why==='stale') tell('held','View changed',detail||'No retry. Bring the document into view and start again.');
    else tell('stopped','Stopped',detail||'Nothing pending. Start again when you’re ready.');
  }
  function settings(useExample=true) {
    const which=mode();
    byId('helper').textContent=which==='guide'?'Point to a control. Nothing will be clicked.':
      which==='practice'?'Preview only. Your notes stay untouched.':'Preview first. Approve one edit to this page.';
    go.textContent=which==='guide'?'Show me':'Preview changes';
    const list=examples[which==='guide'?which:sheet];
    if(useExample)request.value=list[0][1];
    byId('suggestions').replaceChildren(...list.map(([name,command])=>{
      const b=document.createElement('button');
      b.type='button';b.textContent=name;
      b.addEventListener('click',()=>{unbind();request.value=command;request.focus();
        tell('idle','Example loaded','Review the request, then press '+go.textContent+'.');});
      return b;
    }));
  }

  function ring(trial) {
    const v=trial.view();
    const target=controls.find(el=>el.id===v.target);
    if(!target || !trial.fresh())return false;
    const r=target.getBoundingClientRect();
    if(v.point[0]!==r.left+r.width/2 || v.point[1]!==r.top+r.height/2)return false;
    for (const k of ['left','top','width','height']) marker.style[k]=r[k]+'px';
    marker.hidden=false;
    tell('guided','Pointing to '+labelFor(target),'The gold dot marks its center. Stop clears it.');
    return true;
  }
  function visiblePreview() {
    const r=preview.getBoundingClientRect(),style=getComputedStyle(preview);
    return r.width>0 && r.height>0 && r.top>=0 && r.left>=0 &&
      r.bottom<=document.documentElement.clientHeight && r.right<=document.documentElement.clientWidth &&
      style.visibility==='visible' && style.opacity==='1' &&
      (!preview.checkVisibility || preview.checkVisibility({opacityProperty:true,visibilityProperty:true})) &&
      document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===preview;
  }
  function exact(ticket) {
    return ticket===active && performance.now()<=ticket.expires && ticket.trial.fresh()
      && (ticket.kind==='guide' || (byId('preview')===preview &&
        preview.textContent===ticket.trial.view().preview && byId('approve')===approve &&
        (ticket.trial.progress().phase!=='running' || visiblePreview())));
  }
  function check(ticket) {
    if(active!==ticket)return false;
    if(!exact(ticket)) {
      interrupt('stale',performance.now()>ticket.expires?'Preview expired. Start again.':undefined);
      return false;
    }
    return true;
  }
  function review() {
    if(!active || active.kind!=='act' || active.trial.progress().phase!=='preview' || escapeAt!==null)return;
    if(!check(active))return;
    if (!visiblePreview()) {
      approve.disabled=true;
      tell('preview','Show the full result','Fit Document and Preview in the view, then preview again.');
      return;
    }
    const seenEnd=preview.scrollTop+preview.clientHeight>=preview.scrollHeight-1;
    approve.disabled=!seenEnd;
    tell('preview','Review the preview',seenEnd?'Approve once to edit. Move the mouse to take over.':
      'Scroll to the end of the proposed result before approving.');
  }
  function start() {
    if(active)active.trial.send({type:'correct'});
    unbind();
    const kind=mode();
    const input={mode:kind,command:request.value,source:source.value};
    if(hiddenText.test(input.command) || (kind!=='guide' && hiddenText.test(input.source))) {
      tell('held','Hidden characters','Remove invisible formatting first. Nothing changed.');return;
    }
    const trial=LocalGuide.create(input,observe);
    const op=trial.send({type:kind==='guide'?'guide':'preview'});
    if(op==='held') {
      tell('held','Cannot verify',kind==='guide'?'Use one exact, visible, enabled control. Check Commands & safety.':
        'Check the document is fully visible and the command matches your notes or table.');return;
    }
    const ticket=active={trial,kind,expires:performance.now()+EXPIRY_MS};
    if(kind==='guide') {
      if(!ring(trial)){interrupt('stale');return;}
    } else {
      const steps=trial.progress().steps;
      preview.textContent=trial.view().preview;preview.scrollTop=0;
      progress.textContent=steps.length+' step'+(steps.length===1?'':'s');
      if(kind==='practice')tell('preview','Practice only','Nothing applied. Switch to Edit for a new preview.');
      else review();
    }
    if(active===ticket)watch=setInterval(()=>check(ticket),100);
  }

  function readbackFailed() {
    unbind();
    tell('held','Readback uncertain','Inspect the document. There will be no automatic retry.');
  }
  function advance(ticket) {
    if(!check(ticket) || escapeAt!==null)return;
    const op=ticket.trial.send({type:'tick'});
    const {cursor,steps}=ticket.trial.progress();
    if(op==='step') {
      progress.textContent=cursor+' / '+steps.length;
      tell('running','Staging '+(cursor+1)+' of '+steps.length,'Move the mouse, type or press Stop to cancel.');
      timeout=setTimeout(()=>advance(ticket),STEP_MS);
      return;
    }
    const v=ticket.trial.view();
    // Synchronous assignment after the final in-engine observation and scratch
    // readback. Never dispatch a synthetic click, key, or generic UI command.
    if(op!=='verified'|| v.preview!==v.source || preview.textContent!==v.source ||
      active!==ticket || byId('source')!==source){interrupt('stale');return;}
    clearTimers();
    source.value=v.source;
    if(source.value!==v.source || !ticket.trial.fresh()){readbackFailed();return;}
    previous=ticket;active=null;undo.disabled=false;approve.disabled=true;
    progress.textContent=steps.length+' / '+steps.length;
    tell('done','Edit verified','Exact result read back from Document. Undo is available.');
  }
  approve.addEventListener('click',event=>{
    const ticket=active;
    if(!event.isTrusted || !ticket || ticket.kind!=='act' || approve.disabled ||
      escapeAt!==null || !check(ticket))return;
    review();
    if(approve.disabled || !check(ticket))return;
    approve.disabled=true;
    if(ticket.trial.send({type:'approve'})!=='approved'){interrupt('stale');return;}
    const size=ticket.trial.progress().steps.length;
    progress.textContent='0 / '+size;
    tell('running','Staging 1 of '+size,'Move the mouse, type or press Stop to cancel.');
    timeout=setTimeout(()=>advance(ticket),STEP_MS);
  });
  undo.addEventListener('click',event=>{
    if(!event.isTrusted || undo.disabled || !previous)return;
    const ticket=previous;
    if(!ticket.trial.fresh() || ticket.trial.send({type:'undo'})!=='undone') {
      interrupt('stale','The target or result changed. Undo was withheld.');return;
    }
    const expected=ticket.trial.view().source;
    source.value=expected;
    if(source.value!==expected){readbackFailed();return;}
    unbind();tell('undone','Undo verified','The original Document was read back exactly.');
  });
  byId('ask').addEventListener('submit',event=>{event.preventDefault();start();});
  stop.addEventListener('click',()=>interrupt('stop'));
  preview.addEventListener('scroll',review);
  request.addEventListener('input',()=>interrupt('correct','Request changed. No earlier plan can run.'));
  source.addEventListener('input',()=>interrupt('takeover','Document changed. The old plan is gone.'));
  sample.addEventListener('click',()=>{
    unbind();notebooks[sheet]=source.value;sheet=sheet==='notes'?'csv':'notes';
    source.value=notebooks[sheet];sample.textContent=labelFor(sample);
    byId('kind').textContent=sheet==='notes'?'Field notes':'CSV sample';
    settings();tell('idle','Document switched','Your other document stays in this session.');
  });
  for(const el of document.querySelectorAll('input[name=mode]')) el.addEventListener('change',()=>{
    unbind();settings();tell('idle','Ready','Use an example or enter a new request.');
  });

  // User control is terminal. The first Escape pauses instantly; either the
  // second Escape within one second or expiration cancels. Never auto-resume.
  document.addEventListener('keydown',event=>{
    if(!active)return;
    if(event.key==='Escape') {
      event.preventDefault();if(event.repeat)return;
      const now=performance.now();
      if(escapeAt!==null) {interrupt(now-escapeAt<=1000?'escape2':'stop');return;}
      escapeAt=now;approve.disabled=true;clearTimeout(timeout);
      tell('paused','Paused','Press Esc again to stop, or wait one second to cancel.');
      timeout=setTimeout(()=>interrupt('stop'),1000);
    } else if(active.trial.progress().phase==='running')interrupt('takeover');
  },true);
  for(const name of ['pointerdown','pointermove','wheel','touchstart','beforeinput']) {
    document.addEventListener(name,()=>{
      if(active?.trial.progress().phase==='running')interrupt('takeover');
    },{capture:true,passive:true});
  }
  for(const name of ['blur','pagehide'])window.addEventListener(name,()=>interrupt('focus'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt('focus');});
  window.addEventListener('resize',()=>interrupt('stale'));
  window.addEventListener('scroll',()=>{if(active)check(active);},{passive:true});
  settings();tell('idle','Ready','Try the request above or choose an example.');
})();
