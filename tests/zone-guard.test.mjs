import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import registerGuard, { evaluateToolCall } from '../.pi/extensions/zone-guard.ts';

const root = path.resolve('fixture workspace');
const custom = { allowedWriteDirs: ['./docs/api/', 'docs/api'], blockedDirs: ['private/'] };
for (const [zone, tool, input, rules, hint] of [
  ['lead', 'write', {path:'src/app.js'}, undefined, 'allowed=docs/'],
  ['pm', 'bash', {command:'touch src/a'}, custom, 'allowed=docs/api'],
  ['code', 'read', {path:'content/chapter'}, undefined, 'content'],
  ['blue', 'powershell', {command:'Get-Content content/a'}, undefined, 'content'],
  ['red', 'edit', {path:'../outside'}, undefined, 'allowed=[]'],
  ['content', 'bash', {command:'touch scripts/a'}, {securityMode:'confidential'}, 'allowed=content'],
  ['open', 'ls', {path:'private'}, custom, 'blocked=private'],
  ['open', 'write', {}, custom, 'allowed=docs/api'],
  ['open', 'bash', {command:'echo x > docs/api2/a'}, custom, 'allowed=docs/api'],
]) test(`${zone} ${tool}: denied with effective boundaries`, () => {
  const result = evaluateToolCall(zone, root, tool, input, rules);
  assert.equal(result.block, true);
  assert.match(result.reason, /^\[ScopeGuard\]/);
  assert.ok(result.reason.includes(`workspaceRoot=${root} | zone=${zone}`));
  assert.ok(result.reason.split(' | ').some(s => /^(allowed|blocked)=/.test(s) && s.includes(hint)));
});
test('legacy four arguments and custom allow-list retain successful decisions', () => {
  assert.deepEqual(evaluateToolCall('lead', root, 'write', {path:'docs/a'}), {block:false});
  assert.deepEqual(evaluateToolCall('pm', root, 'edit', {path:'docs/api/a'}, custom), {block:false});
});

const assets = path.resolve(root, '..', 'shared assets');
const secret = path.join(assets, 'private');
const outside = path.resolve(root, '..', 'secret');
const external = { allowedWriteDirs: [assets], blockedDirs: [secret, 'private'] };
const tools = ['read', 'write', 'edit', 'find', 'grep', 'ls'];
const zones = ['pm', 'lead', 'red', 'content', 'open', 'code', 'blue'];
const check = (zone, tool, target, rules = external) => evaluateToolCall(zone, root, tool,
  ['bash', 'powershell'].includes(tool) ? {command:target} : {path:target}, rules);

test('external absolute grant covers the directory and its descendants across zones', () => {
  for (const zone of zones) for (const tool of tools) for (const file of [assets, path.join(assets, 'src', 'content', 'a')]) {
    assert.deepEqual(check(zone, tool, file), {block:false});
  }
});
test('same-prefix siblings are not descendants', () => {
  for (const tool of tools) assert.equal(check('open', tool, assets + '2/file').block, true);
});
test('unresolved parent components cannot escape the external grant', () => {
  for (const tool of tools) assert.equal(check('red', tool, assets + '/../secret/file').block, true);
  assert.equal(check('open', 'write', outside, {allowedWriteDirs:['../secret']}).block, true);
});
test('external block overrides grant for every path tool and shell', () => {
  for (const tool of tools) assert.match(check('open', tool, secret).reason, /blocked directory/);
  assert.equal(check('pm', 'bash', `cat "${assets}/a/../private/file"`).block, true);
  assert.equal(check('red', 'powershell', `Set-Content "${secret}/file" data`).block, true);
  assert.equal(check('red', 'bash', 'cat a/../private/file').block, true);
});
test('external access denied by default, even open; reason includes scope and grants', () => {
  for (const zone of zones) for (const rules of [external, {}]) {
    const r = check(zone, 'read', outside, rules);
    assert.ok(r.block && r.reason.includes(`workspaceRoot=${root}`) && r.reason.includes(`allowed=${rules === external ? assets : '[]'}`));
  }
});
test('shell validates quoted paths, redirects, multiple targets and segments', () => {
  for (const zone of zones) {
    for (const command of [`echo x>"${assets}/src/a"`, `touch "${assets}/a"`, `cat "${assets}/a"`, `Set-Content -Path "${assets}/a" -Value data`]) {
      assert.deepEqual(check(zone, 'powershell', command), {block:false});
    }
    for (const command of [`cat "${assets}2/a"`, `echo x>"${assets}/../secret/file"`, `touch "${assets}/a" "${outside}"`, `cat "${assets}"; cat "${outside}"`, `ls "${outside}"`]) {
      assert.equal(check(zone, 'bash', command).block, true, command);
    }
  }
  assert.equal(check('pm', 'bash', `touch "${assets}/a" src/a`).block, true);
});
test('external-only grants leave zone defaults intact; mixed lists still narrow internal writes', () => {
  const mixed = {...external, allowedWriteDirs:[assets, 'docs/api']};
  for (const [zone, target, expected] of [['pm','docs/a',false],['lead','other/a',true],['content','content/a',false],['red','src/a',false],['open','other/a',false]]) {
    assert.equal(check(zone, 'write', target).block, expected);
    assert.equal(check(zone, 'bash', `touch ${target}`).block, expected);
  }
  for (const target of ['docs/api/a', assets]) assert.equal(check('pm','edit',target,mixed).block, false);
  assert.equal(check('pm','edit','docs/a',mixed).block, true);
  assert.equal(check('open','bash','touch docs/a',mixed).block, true);
});
test('env supports commas, semicolons and newlines without splitting drive letters', t => {
  const original = {...process.env};
  t.after(() => { for (const k of ['PI_ALLOWED_WRITE_DIRS','PI_BLOCKED_DIRS','PI_ZONE','PI_WORKSPACE_ROOT']) {
    if (original[k] === undefined) delete process.env[k]; else process.env[k] = original[k];
  }});
  Object.assign(process.env, {PI_ALLOWED_WRITE_DIRS:`docs;${assets}\ncontent,designs`, PI_BLOCKED_DIRS:`private;${secret}\nother`, PI_ZONE:'open', PI_WORKSPACE_ROOT:root});
  for (const file of [assets,'docs/a','designs/a','content/a']) assert.equal(evaluateToolCall('open',root,'edit',{path:file}).block,false);
  assert.equal(evaluateToolCall('open',root,'read',{path:secret}).block,true);
  process.env.PI_ALLOWED_WRITE_DIRS = process.env.PI_BLOCKED_DIRS = '';
  let hook;
  registerGuard({on: (_,fn) => {hook = fn;}});
  return hook({toolName:'read',input:{path:outside}}).then(d => assert.equal(d.block,true));
});
const locked = { securityMode:'confidential', sensitiveDirs:['vault','notes/private'] };
test('standard red aliases can develop, run scripts and deploy within their own rules', () => {
  for (const zone of ['red','content']) {
    for (const file of ['src/a','scripts/a','.pi/a','gui/a','content/a']) {
      assert.equal(check(zone,'write',file,{}).block,false);
      assert.equal(check(zone,'bash',`touch ${file}`,{}).block,false);
    }
    for (const cmd of ['node -e "console.log(1)"','python -c "print(1)"','node scripts/deploy.js','echo ok > gui/out']) {
      assert.equal(check(zone,'bash',cmd,{securityMode:'standard'}).block,false);
    }
    assert.equal(check(zone,'edit','src/a',{allowedWriteDirs:['content']}).block,true);
    assert.equal(check(zone,'bash','touch src/a',{allowedWriteDirs:['content']}).block,true);
    assert.equal(check(zone,'read','vault/a',{blockedDirs:['vault']}).block,true);
  }
});
test('both blue aliases are blind to all custom sensitive directories in both modes', () => {
  for (const zone of ['blue','code']) for (const securityMode of ['standard','confidential']) {
    const rules = {...locked, securityMode, allowedWriteDirs:['vault','content']};
    for (const tool of tools) for (const target of ['vault','notes/private/a','src/../vault/b']) {
      assert.equal(check(zone,tool,target,rules).block,true);
    }
    for (const cmd of ['cat vault/a','Get-Content notes/private/a','touch vault/b','echo x > vault/out','rg needle','bash -c "cat vault/a"']) {
      assert.equal(check(zone,'powershell',cmd,rules).block,true);
    }
    assert.equal(check(zone,'read','vault2/a',rules).block,false);
    assert.equal(check(zone,'write','content/a',rules).block,false);
    assert.equal(check(zone,'grep','notes',rules).block,true);
    assert.equal(check(zone,'find','src',rules).block,false);
    assert.equal(check(zone,'read',assets,{...rules,allowedWriteDirs:[assets],sensitiveDirs:[assets]}).block,true);
  }
});
test('confidential red can read both areas but only write to sensitive paths or explicit external grants', () => {
  for (const zone of ['red','content']) {
    for (const target of ['vault/a','notes/private/b','src/a','content/a','docs/a']) {
      assert.equal(check(zone,'read',target,locked).block,false);
      assert.equal(check(zone,'edit',target,locked).block,!/^(vault|notes)/.test(target));
    }
    assert.equal(check(zone,'write','src/a',{...locked,allowedWriteDirs:['src']}).block,true);
    assert.equal(check(zone,'write','vault/a',{...locked,blockedDirs:['vault']}).block,true);
    assert.equal(check(zone,'write',assets,{...locked,...external}).block,false);
    assert.equal(check(zone,'write',secret,{...locked,...external}).block,true);
    assert.equal(check(zone,'write','vault/../public/a',locked).block,true);
  }
});
test('confidential shell rejects inline execution, public destinations and unverifiable writes', () => {
  for (const command of ['node -e "console.log(1)"','python -c "print(1)"','echo x > src/a','cp vault/a docs/a','Set-Content -Path gui/out -Value data','node scripts/deploy.js','touch vault/a public/b','cp -t public vault/a','Copy-Item -Destination public/file -Path vault/a']) {
    assert.equal(check('red','powershell',command,locked).block,true,command);
  }
  for (const command of ['cat src/a','cat vault/a','cp src/a vault/a','echo x > notes/private/b',`touch "${assets}/a"`]) {
    assert.equal(check('content','bash',command,{...locked,...external}).block,false,command);
  }
});
test('mode and sensitive directory environment defaults respect explicit per-call overrides', t => {
  const vars = {PI_SECURITY_MODE:'confidential',PI_SENSITIVE_DIRS:'secure;vault\nnotes/private'};
  for (const [k,v] of Object.entries(vars)) {
    const saved = process.env[k]; t.after(()=>{ if (saved === undefined) delete process.env[k]; else process.env[k] = saved; });
    process.env[k] = v;
  }
  assert.equal(evaluateToolCall('red',root,'write',{path:'src/a'}).block,true);
  assert.equal(evaluateToolCall('red',root,'write',{path:'src/a'},{securityMode:'standard'}).block,false);
  for (const target of ['secure/a','vault/b','notes/private/c']) assert.equal(evaluateToolCall('blue',root,'read',{path:target}).block,true);
  assert.equal(check('blue','read','secure/a',locked).block,false);
});
test('junctions cannot expose sensitive files or redirect confidential writes', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'guard-links-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for (const sub of ['vault','public']) fs.mkdirSync(path.join(dir,sub));
  fs.symlinkSync(path.join(dir,'vault'),path.join(dir,'alias'),'junction');
  fs.symlinkSync(path.join(dir,'public'),path.join(dir,'vault/out'),'junction');
  assert.equal(evaluateToolCall('code',dir,'read',{path:'alias/file'},locked).block,true);
  assert.equal(evaluateToolCall('red',dir,'write',{path:'vault/out/new'},locked).block,true);
});
test('audit role can inspect scoped logs and safe diffs but cannot write or run arbitrary scripts', () => {
  const rules = {...locked, readOnly:true, auditReadPaths:[path.join(assets,'audit.jsonl'), path.join(assets,'sessions','team')]};
  for (const file of ['audit.jsonl','sessions/team/task.jsonl']) assert.equal(check('red','read',path.join(assets,file),rules).block,false);
  assert.equal(check('red','read',path.join(assets,'sessions/another/task.jsonl'),rules).block,true);
  for (const command of ['Get-Content src/main.js','git diff --no-ext-diff --no-textconv --cached']) assert.equal(check('red','powershell',command,rules).block,false);
  for (const command of ['Set-Content vault/file data','Get-Content src/file > vault/log','git diff --output=vault/log','Get-Content src/file; touch vault/file']) {
    assert.equal(check('red','powershell',command,rules).block,true);
  }
  for (const tool of ['write','edit','bash','subagent']) assert.equal(check('red',tool,'vault/file',rules).block,true);
});
test('Windows paths are case insensitive and drives remain isolated', {skip:process.platform !== 'win32'}, () => {
  const rules = {allowedWriteDirs:['E:/ASSETS']};
  assert.equal(evaluateToolCall('pm','C:/project','write',{path:'e:/assets/a'},rules).block,false);
  for (const file of ['E:/assets2/a','E:/assets/../secret','D:/assets/a']) assert.equal(evaluateToolCall('open','C:/project','read',{path:file},rules).block,true);
});
