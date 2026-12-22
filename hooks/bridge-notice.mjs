import { bridgeNoticeHint, bridgeSessionHint, readBridgeHookInput } from './agent-bridge-notices.mjs';
import { bridgeAutomaticSessionHint, bridgeStartupEnabled } from './agent-bridge-startup.mjs';
const input = readBridgeHookInput();
const session = input.session_id || input.sessionId;
const event = input.hook_event_name;
let hint = '';
if (event === 'SessionStart') {
  const parts = [];
  if (bridgeStartupEnabled(process.env)) {
    const sessionHint = bridgeSessionHint('zcode', session);
    if (sessionHint) parts.push(sessionHint);
  }
  const autoHint = bridgeAutomaticSessionHint('zcode', session, process.env);
  if (autoHint) parts.push(autoHint);
  hint = parts.join('\n\n');
}
if (event === 'UserPromptSubmit') hint = bridgeNoticeHint('zcode', session);
process.stdout.write(JSON.stringify(hint ? {hookSpecificOutput: {hookEventName: event, additionalContext: hint}} : {}));
