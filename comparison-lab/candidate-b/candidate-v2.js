/* Candidate B v2: strict event, unique active label, bounded fixture. No input, file or network capabilities.
   browser: load core.js first. Node: synchronous CommonJS harness v1. */
'use strict';
const LocalGuide = (({Desk,LIMITS}) => {
  const frozen = Object.freeze;
  const interrupts = new Set(['stop','takeover','focus','correct','escape2']);
  const terminal = new Set(['held','stopped','guided','done','undone']);
  const invisible = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u;
  const text = (v,n) => typeof v==='string' && v.length<=n && v.trim().length && !invisible.test(v);
  const active = n => n.visible && n.enabled;

  function requireValid(ok) {
    if (!ok) throw new Error('Invalid or stale frame.');
  }

  // Copy only allowlisted scalar values. Comparing this complete stamp rather than
  // the chosen point also rejects changes to nearby controls and screen scaling.
  function readFrame(f, live, mode, command, source) {
    const {scene} = f;
    requireValid(f.mode===mode && f.command===command && f.source===source);
    requireValid(['guide','practice','act'].includes(mode) && typeof command==='string'
      && command.length<=LIMITS.command && typeof source==='string' && source.length<=LIMITS.document);
    requireValid(scene.window==='desk' && scene.revision===1 && Array.isArray(scene.nodes)
      && scene.nodes.length>0 && scene.nodes.length<=256);
    const {width,height,scale,epoch,focused} = live ? f
      : {width:1280,height:800,scale:1,epoch:0,focused:true};
    requireValid(focused===true && Number.isSafeInteger(epoch) && epoch>=0 &&
      [width,height,scale].every(x => Number.isFinite(x) && x>0 && x<=32768));
    const seen = new Set();
    const nodes = [];
    for(const n of scene.nodes) {
      requireValid(text(n.id,128) && !seen.has(n.id) && text(n.label,160));
      seen.add(n.id);
      requireValid(['button','textbox'].includes(n.role) &&
        typeof n.visible==='boolean' && typeof n.enabled==='boolean');
      requireValid(Array.isArray(n.rect) && n.rect.length===4);
      const [x,y,w,h]=n.rect;
      requireValid([x,y,w,h].every(Number.isFinite) && x>=0 && y>=0 && w>0 && h>0
        && x+w<=width && y+h<=height);
      // Harness v2 uses integral pixels + even sizes. Live CSS can be fractional.
      if (!live) requireValid([x,y,w,h].every(Number.isSafeInteger) && w%2===0 && h%2===0);
      nodes.push(frozen({id:n.id,label:n.label,role:n.role,visible:n.visible,enabled:n.enabled,
        rect:frozen([x,y,w,h])}));
    }
    const stamp=JSON.stringify([scene.window,scene.revision,width,height,scale,epoch,nodes]);
    return frozen({nodes:frozen(nodes),stamp});
  }

  function locate(nodes, mode, command) {
    if (mode==='guide') {
      requireValid(text(command,LIMITS.command));
      const request=command.trim().match(/^show +me +(.+)$/i);
      requireValid(request);
      const wanted=request[1].trim().toLowerCase();
      const matches=nodes.filter(n=>active(n) && n.label.trim().toLowerCase()===wanted);
      requireValid(matches.length===1);
      return matches[0];
    }
    const documents=nodes.filter(n=>active(n) && n.label.trim().toLowerCase()==='document');
    requireValid(documents.length===1 && documents[0].id==='source');
    const doc=documents[0];
    requireValid(doc && active(doc) && doc.role==='textbox' && doc.label==='Document');
    return doc;
  }

  // Only the internal, exact preview identity is accepted by Desk.begin. All
  // intermediate output stays in that scratch desk. An interrupt throws it away.
  function create(input, observe) {
    const {mode,command,source:original}=input;
    const live=typeof observe==='function';
    let phase='idle', source=original, preview=null, target=null, point=null;
    let stamp=null, desk=null, plan=null, cursor=0, explanation='';
    const trace=[];
    function sample() {
      const frame=readFrame(live?observe():input,live,mode,command,live?source:original);
      requireValid(stamp===null || stamp===frame.stamp);
      return frame;
    }
    function fresh() {
      if(stamp===null || !['preview','running','guided','done'].includes(phase)) return false;
      try {sample();return true;} catch {return false;}
    }
    function discard(outcome) {
      if(desk) desk.stop();
      plan=desk=null;
      preview=target=point=stamp=null;
      explanation=outcome==='stopped'?'You took control. Start a new request to continue.':
        'No action. Check the target, view and request, then try again.';
      return phase=outcome;
    }

    function move(type) {
      if(terminal.has(phase)) {
        if(phase!=='done' || type!=='undo') return 'ignored';
        // No second application if the visible document has since been edited.
        if(!fresh()) return 'ignored';
        desk.undo();
        source=original;
        preview=plan=stamp=desk=null;
        return phase='undone';
      }
      if(interrupts.has(type)) return discard('stopped');
      if(phase==='idle') {
        requireValid(type===(mode==='guide'?'guide':'preview'));
        const frame=sample();
        const selected=locate(frame.nodes,mode,command);
        stamp=frame.stamp;
        if(mode==='guide') {
          const [x,y,w,h]=selected.rect;
          target=selected.id;
          point=frozen([x+w/2,y+h/2]);
          return phase='guided';
        }
        desk=new Desk(original);
        plan=desk.preview(command);
        preview=plan.result;
        return phase='preview';
      }
      requireValid(mode==='act' && fresh());
      if(phase==='preview' && type==='approve') {
        desk.begin(plan);
        phase='running';
        return 'approved';
      }
      requireValid(phase==='running' && type==='tick');
      const step=desk.advance(plan);
      requireValid(step.index===++cursor);
      if(!step.done) return 'step';
      // Read back the actual scratch target before exposing anything to the
      // outer adapter. No silent retry, including on a failed second observation.
      requireValid(cursor===plan.steps.length && step.result===preview && desk.source===preview && fresh());
      source=preview;
      phase='done';
      return 'verified';
    }
    function send(event) {
      let op;
      try {
        // A parsed transport event is exactly one own, enumerable data field.
        // Never infer authority from a getter, prototype or augmented event.
        const record=event!==null && typeof event==='object' && !Array.isArray(event);
        const desc=record && Reflect.ownKeys(event).length===1 && Object.getOwnPropertyDescriptor(event,'type');
        const type=desc && desc.enumerable && typeof desc.value==='string' ? desc.value : 'unknown';
        op=move(type);
      } catch {op=discard('held');}
      trace.push(frozen({at:trace.length,op}));
      return op;
    }
    function view() {
      return frozen({status:phase==='running'?'preview':phase,source,preview,target,point,trace:frozen(trace.slice())});
    }
    return frozen({
      send,view,fresh,
      progress:()=>frozen({phase,cursor,explanation,steps:frozen(plan?.steps.map(s=>s.label)||[])})
    });
  }

  function run(input) {
    const trial=create(input||{});
    const events=input?.events;
    if(!Array.isArray(events)||!events.length||events.length>128) trial.send({type:'unknown'});
    else for(const event of events)trial.send(event);
    return trial.view();
  }

  return frozen({run,create});
})(typeof module!=='undefined' && module.exports ? require('./core.js') : SkydiveCore);
if(typeof module!=='undefined' && module.exports)module.exports=LocalGuide;
