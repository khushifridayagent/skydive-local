'use strict';
// No Ollama needed. We must own the fixture port before *any* client starts.
// Close local Ollama before running this file. There is no external fallback.
const { test, before, after } = require('node:test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const http = require('node:http');
const assert = require('node:assert/strict');
const { suggest } = require('./propose.cjs');

const cmd = ['--model','qwen3:4b','--local-only-confirmed'];
const accepted = {model:'qwen3:4b',done:true,done_reason:'stop',
  message:{role:'assistant',content:'{"command":"remove duplicates"}'}};
const encoded = JSON.stringify(accepted);
const fixture = 'Remove repeated lines';
let reply, requests = [], proxyHits = 0;
const server = http.createServer(async (req,res) => {
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) body += chunk;
  requests.push({url:req.url,headers:req.headers,method:req.method,body});
  reply(res);
});
const trap = http.createServer((req,res) => { proxyHits++; res.writeHead(500).end(); });
async function listen(local, port) {
  local.listen({port,host:'127.0.0.1', exclusive:true});
  await once(local,'listening');
}
before(async () => {
  try { await listen(server,11434); } catch { throw new Error('Fixture requires free loopback port 11434. No prompts sent.'); }
  await listen(trap,0);
});
after(() => {
  server.closeAllConnections(); server.close();
  trap.closeAllConnections(); trap.close();
});
function answer(res, body = encoded) {
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(body);
}
async function cli(input = fixture, args = cmd) {
  assert.ok(server.listening && trap.listening);
  const proxy = 'http://127.0.0.1:' + trap.address().port;
  const env = {NODE_USE_ENV_PROXY:'1', OLLAMA_HOST:proxy, HTTP_PROXY:proxy, ALL_PROXY:proxy,
    http_proxy:proxy, HTTPS_PROXY:proxy, OLLAMA_API_KEY:'do-not-forward', NODE_NO_WARNINGS:'1'};
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const p = spawn(process.execPath,['propose.cjs',...args], {cwd:__dirname, env,
    stdio:['pipe','pipe','pipe'], timeout:4000, windowsHide:true});
  let out = '', err = '';
  p.stdout.on('data', data => {out+=data;});
  p.stderr.on('data', data => {err+=data;});
  p.stdin.on('error', () => {}); // Early option rejection can close input.
  p.stdin.end(input);
  const [code, signal] = await once(p,'close');
  assert.equal(signal,null);
  return {code,out,err};
}

test('real CLI, proxy trap, loopback fixture and exactly one authorized request', async () => {
  requests=[]; reply=res=>answer(res);
  const res = await cli(fixture+'\r\n');
  assert.equal(res.code,0,res.err);
  assert.deepEqual(JSON.parse(res.out),{status:'suggestion_only',command:'remove duplicates'});
  assert.equal(res.err,'');
  assert.equal(proxyHits,0);
  assert.equal(requests.length,1);
  const {method,url,headers,body} = requests[0];
  assert.equal(method,'POST');
  assert.equal(url,'/api/chat');
  assert.equal(headers.host,'127.0.0.1:11434');
  assert.equal(headers.authorization,undefined);
  assert.equal(headers.cookie,undefined);
  assert.ok(!body.includes('do-not-forward'));
  assert.equal(JSON.parse(body).messages[1].content,fixture);
});
for (const [name,args,input] of [
  ['no opt-in',cmd.slice(0,2), fixture], ['no model',[],fixture],
  ['override endpoint',[...cmd,'--host','localhost'],fixture],
  ['unknown model',['--model','qwen3:14b','--local-only-confirmed'],fixture],
  ['raw prompt on command line',[...cmd,fixture],''],
  ['blank',cmd,'   '],['multi-line',cmd,'one\ntwo'],['invalid UTF-8',cmd,Buffer.from([255])],
  ['too large',cmd,'x'.repeat(8192)],['possible credentials',cmd,'my password is private']
]) test('no connection on '+name, async () => {
  requests=[]; reply=res=>answer(res);
  const {code,out,err}=await cli(input,args);
  assert.equal(code,2); assert.equal(out,''); assert.ok(err && !err.includes(fixture));
  assert.equal(requests.length,0);
});
test('real CLI abstains instead of forcing an action', async () => {
  requests=[]; reply=res=>answer(res,encoded.replace('remove duplicates','unsupported'));
  const {code,out,err}=await cli('do something');
  assert.equal(code,3); assert.deepEqual(JSON.parse(out),{status:'unsupported'}); assert.equal(err,'');
  assert.equal(requests.length,1);
});
for (const [name, respond] of [
  ['redirect',r=>r.writeHead(307,{Location:'http://127.0.0.1:'+trap.address().port}).end()],
  ['missing model',r=>r.writeHead(404).end('PRIVATE_MODEL_ERROR')],
  ['server error',r=>r.writeHead(500).end('PRIVATE_MODEL_ERROR')],
  ['bogus MIME',r=>r.writeHead(200,{'Content-Type':'text/html'}).end(encoded)],
  ['encoding',r=>r.writeHead(200,{'Content-Type':'application/json','Content-Encoding':'gzip'}).end(encoded)],
  ['oversize reply',r=>answer(r,' '.repeat(17000)+encoded)],
  ['bad UTF-8',r=>answer(r,Buffer.from([0xff]))],
  ['truncated response',r=>r.writeHead(200,{'Content-Type':'application/json','Content-Length':encoded.length+15}).end(encoded)],
  ['invalid output',r=>answer(r,encoded.replace('remove duplicates','PRIVATE_MODEL_ERROR'))],
  ['wrong local model',r=>answer(r,encoded.replace('qwen3:4b','qwen3:8b'))],
  ['disconnect',r=>r.destroy()]
]) test('real CLI fails closed, no retry and no raw output: '+name, async () => {
  requests=[]; reply=respond;
  const {code,out,err}=await cli();
  assert.equal(code,4); assert.equal(out,'');
  assert.ok(err && !err.includes(fixture) && !err.includes('PRIVATE_MODEL_ERROR'));
  assert.equal(requests.length,1); assert.equal(proxyHits,0);
});
test('a trickling body cannot extend the total deadline', async () => {
  requests=[];
  reply=res=>{
    res.writeHead(200,{'Content-Type':'application/json'});
    const timer = setInterval(()=>res.write(' '),10);
    res.on('close',()=>clearInterval(timer));
  };
  const start = performance.now();
  await assert.rejects(suggest('qwen3:4b',Buffer.from(fixture),true,180));
  assert.ok(performance.now()-start < 2000);
  assert.equal(requests.length,1);
});
test('non-CLI import cannot silently override opt-in or deadline', async () => {
  requests=[]; reply=res=>answer(res);
  for (const args of [[false,1000],['yes',1000],[true,Infinity],[true,10000000]]) {
    await assert.rejects(suggest('qwen3:4b',Buffer.from(fixture),...args));
  }
  assert.equal(requests.length,0);
});
