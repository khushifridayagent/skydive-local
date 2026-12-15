'use strict';

const http = require('node:http');
const { MODELS, MAX_INPUT, MAX_REPLY, buildRequest, decodeResponse } = require('./policy.cjs');
const DEADLINE = 45000;

class InvalidInput extends Error {}
function usage() {
  return 'Usage: node propose.cjs --model qwen3:4b --local-only-confirmed\n' +
    'Choose qwen3:4b or qwen3:8b. Verify the local-only Ollama server before confirming.\n' +
    'Read one short instruction from UTF-8 stdin. Never include source text or secrets.\n';
}

// No configurable endpoint, no fetch redirect handling and no environment proxy.
// The local service itself is outside the sidecar's trust boundary.
function post(body, deadline) {
  return new Promise((resolve,reject) => {
    const req = http.request({
      hostname:'127.0.0.1', family:4, port:11434, path:'/api/chat', method:'POST',
      agent:false, maxHeaderSize:8192,
      headers:{'Content-Type':'application/json','Content-Length':body.length,
        Accept:'application/json','Accept-Encoding':'identity',Connection:'close'}
    });
    const timer = setTimeout(fail,deadline);
    function fail() {
      clearTimeout(timer);
      req.destroy();
      reject(new Error('Local model request failed.'));
    }
    req.on('error',fail);
    req.on('upgrade',(_response,socket)=>{socket.destroy();fail();});
    req.on('information',fail);
    req.once('response',res=>{
      res.on('error',fail);
      const mime = res.headersDistinct['content-type'] || [];
      if (res.statusCode !== 200 || mime.length !== 1 ||
          !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(mime[0]) ||
          res.headers.location !== undefined || res.headers['content-encoding'] !== undefined ||
          Number(res.headers['content-length']) > MAX_REPLY) return fail();
      const parts = [];
      let size = 0;
      res.on('data',part=>{
        size += part.length;
        if (size > MAX_REPLY) return fail();
        parts.push(part);
      });
      res.once('end',()=>{
        if (!res.complete || size > MAX_REPLY) return fail();
        clearTimeout(timer);
        resolve(Buffer.concat(parts));
      });
      res.once('close',()=>{if (!res.complete) fail();});
    });
    req.end(body);
  });
}

async function suggest(model,bytes,confirmed,deadline=DEADLINE) {
  if (confirmed !== true || !Number.isSafeInteger(deadline) || deadline < 1 || deadline > DEADLINE)
    throw new InvalidInput();
  let payload;
  try { payload = buildRequest(model,bytes); } catch { throw new InvalidInput(); }
  return decodeResponse(await post(Buffer.from(JSON.stringify(payload)),deadline),model);
}

async function readInstruction() {
  const input=process.stdin;
  if (input.isTTY) process.stderr.write('One instruction only (no notes, private data or credentials): ');
  const timer = setTimeout(()=>input.destroy(new InvalidInput()),60000);
  const chunks=[];
  let size=0;
  try {
    for await (const chunk of input) {
      size+=chunk.length;
      if (size>MAX_INPUT) throw new InvalidInput();
      chunks.push(chunk);
      if (input.isTTY && chunk.includes(10)) break;
    }
    return Buffer.concat(chunks);
  } catch { throw new InvalidInput(); }
  finally { clearTimeout(timer); }
}

async function main(args) {
  if (args.length===1 && args[0]==='--help') return process.stdout.write(usage());
  if (args.length!==3 || args[0]!=='--model' || !MODELS.includes(args[1])
      || args[2]!=='--local-only-confirmed') throw new InvalidInput();
  const answer = await suggest(args[1],await readInstruction(),true);
  if (answer === null) {
    process.exitCode=3;
    process.stdout.write('{"status":"unsupported"}\n');
  } else {
    process.stdout.write(JSON.stringify({status:'suggestion_only',command:answer})+'\n');
  }
}
if (require.main === module) {
  main(process.argv.slice(2)).catch(err=>{
    const invalid = err instanceof InvalidInput;
    process.exitCode = invalid ? 2 : 4;
    process.stderr.write(invalid ? 'Invalid options or instruction. No request sent.\n'+usage()
      : 'No suggestion. Check local Ollama, model and output format, or type a command in the workbench.\n');
  });
}
module.exports = {suggest};
