import { bridgeNoticeHint, bridgeSessionHint, readBridgeHookInput } from './agent-bridge-notices.mjs';
import { bridgeStartupEnabled } from './agent-bridge-startup.mjs';
const input = readBridgeHookInput();
const session = input.session_id || input.sessionId;
const event = input.hook_event_name;
let hint = '';
if (event === 'SessionStart' && bridgeStartupEnabled(process.env)) hint = bridgeSessionHint('zcode', session);
if (event === 'UserPromptSubmit') hint = bridgeNoticeHint('zcode', session);
process.stdout.write(JSON.stringify(hint ? {hookSpecificOutput: {hookEventName: event, additionalContext: hint}} : {}));
