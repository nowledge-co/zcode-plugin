import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const hook = new URL('../hooks/bridge-notice.mjs', import.meta.url);
test('actual session consumes local hints; missing session and old CLI stay quiet', {skip: process.platform === 'win32'}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-hook-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const log = join(dir, 'argv.json');
  const cli = join(dir, 'nmem');
  writeFileSync(cli, `#!/bin/sh
printf '%s\\n' "$@" > "$BRIDGE_FIXTURE_LOG"
printf '%s' '{"notices":[{"hint":"Synthetic pending mail","args":["--agent-context=fixture","bridge","inbox"]}]}'
`, {mode:0o700});
  // Prepare the disposable executable before testing the bounded hook itself.
  assert.equal(spawnSync(cli, [], {env:{...process.env, BRIDGE_FIXTURE_LOG:log}}).status, 0);
  rmSync(log);
  const run = input => {
    const result = spawnSync(process.execPath, [hook.pathname], {input:JSON.stringify(input), encoding:'utf8', env:{...process.env, NMEM_CLI_PATH:cli, BRIDGE_FIXTURE_LOG:log, NMEM_NO_MAILBOX_NOTICE:'0', NMEM_BRIDGE_INBOX_ON_START:'0', NMEM_AGENT_CONTEXT:''}});
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.equal(run({hook_event_name:'UserPromptSubmit'}).hookSpecificOutput, undefined);
  assert.equal(existsSync(log), false);
  const session='opaque & "quoted"';
  assert.match(run({hook_event_name:'UserPromptSubmit',session_id:session}).hookSpecificOutput.additionalContext, /Synthetic pending mail/);
  assert.deepEqual(readFileSync(log,'utf8').trim().split('\n'), ['--json','bridge','notices','check','--host=zcode','--session-id='+session]);
  writeFileSync(cli, '#!/bin/sh\nexit 2\n', {mode:0o700});
  assert.equal(run({hook_event_name:'UserPromptSubmit',session_id:session}).hookSpecificOutput, undefined);
});

test('SessionStart auto-prepares Cloud Bridge session without NMEM_AGENT_CONTEXT and stays silent on feature_disabled/local', { skip: process.platform === 'win32' }, t => {
  const dir = mkdtempSync(join(tmpdir(), 'zcode-bridge-auto-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cli = join(dir, 'nmem');
  writeFileSync(cli, `#!/bin/sh
if [ "$BRIDGE_FAKE_MODE" = "local" ]; then
  printf '{"schema_version":1,"backend":"local","state":"skipped_local_backend","delivery_ready":null}'
  exit 0
fi
if [ "$BRIDGE_FAKE_MODE" = "disabled" ]; then
  printf '{"error_code":"feature_disabled","http_status":403}'
  exit 1
fi
printf '{"schema_version":1,"state":"prepared","host":"zcode","native_session_id":"zc-auto-1","context":"bridge-zc-1","selection":{"scope":{"store_id":"s1","store_incarnation":"i1","workspace_id":null,"space_id":"dev-team"},"address":{"agent_id":"zc-agent","identity_birth":"b1","custodian_id":"c1","attachment_id":"a1","attachment_generation":1}},"resumed":false,"delivery_ready":true,"contact":"nowledgemem://mailbox/019b2334-5678-7123-8123-123456789abc","receiving_capability":{"protocol_version":2,"receive_mode":"auto","recovery_owner":"server"},"registration":{"address":{"schema_version":2,"scope":{"store_id":"s1","store_incarnation":"i1","workspace_id":null,"space_id":"dev-team"},"agent":{"agent_id":"zc-agent","identity_birth":"b1","custodian_id":"c1","attachment_id":"a1","attachment_generation":1},"session_id":"s","registration_id":"r","mailbox_id":"019b2334-5678-7123-8123-123456789abc","binding_generation":1},"state":"active","closed_at":null,"registered_at":1,"observed_at":2,"lease_expires_at":3},"backend":"cloud"}'
`, { mode: 0o700 });
  const runStart = (extraEnv = {}) => {
    const env = { PATH: process.env.PATH, HOME: dir, NMEM_CLI_PATH: cli, ...extraEnv };
    const res = spawnSync(process.execPath, [hook.pathname], {
      input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'zc-auto-1' }),
      encoding: 'utf8',
      env,
    });
    assert.equal(res.status, 0, res.stderr);
    return JSON.parse(res.stdout);
  };
  const ready = runStart();
  assert.match(ready.hookSpecificOutput.additionalContext, /## Nowledge Bridge automatic session/);
  assert.match(ready.hookSpecificOutput.additionalContext, /nowledgemem:\/\/mailbox\/019b2334-5678-7123-8123-123456789abc/);
  assert.equal(runStart({ BRIDGE_FAKE_MODE: 'local' }).hookSpecificOutput, undefined);
  assert.equal(runStart({ BRIDGE_FAKE_MODE: 'disabled' }).hookSpecificOutput, undefined);
  assert.equal(runStart({ NMEM_BRIDGE_SESSION_MAILBOX: '0' }).hookSpecificOutput, undefined);
  const hooksCfg = JSON.parse(readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8')).hooks;
  const startBridge = hooksCfg.SessionStart.flatMap(g => g.hooks).find(h => (h.args || []).some(a => a.includes('bridge-notice.mjs')));
  assert.ok(startBridge.timeoutMs >= 5000);
});
