// Offline integration test for "Ask TERRA": a mocked Anthropic API streams a tool call,
// the analyst runs it against the real TERRA model, sends the result back, and streams the answer.
import { createAnalyst } from '../src/ai.js';
import { simulate, PRESETS } from '../src/model.js';
import { factsByTopic } from '../src/facts.js';

const sse = (events) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const msgStart = (id) => ({ type: 'message_start', message: { id, type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } });

const turns = [
  // Turn 1: Claude asks to run a delayed scenario (input streamed in fragments, as with eager_input_streaming)
  sse([
    msgStart('msg_1'),
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_1', name: 'run_scenario', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"levers": {"methane": 80' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: ', "power": 999}, "delay_years": 10}' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 20 } },
    { type: 'message_stop' },
  ]),
  // Turn 2: final text answer
  sse([
    msgStart('msg_2'),
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'In the TERRA model, ' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'a 10-year delay costs warming.' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 12 } },
    { type: 'message_stop' },
  ]),
];

const requests = [];
const mockFetch = async (url, init) => {
  requests.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
  const body = turns[requests.length - 1];
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_test' } });
};

const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
let ran = null;
const analyst = createAnalyst({
  getState: () => ({}),
  runScenario: (levers, delay) => { ran = { levers, delay }; return { warming_2100_c: simulate({ ...PRESETS.current.levers, ...levers, delay }, { withAdvice: false }).summary.t2100 }; },
  applyLevers: () => ({}), planTarget: () => ({}), getFacts: (t) => factsByTopic(t),
}, { storage, clientOptions: { fetch: mockFetch, maxRetries: 0 } });

let fail = 0;
const ok = (cond, name) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); if (!cond) fail++; };

ok(!analyst.hasKey(), 'no key → analyst reports missing key');
await analyst.ask('x', {}).then(() => ok(false, 'ask without key rejects'), (e) => ok(analyst.describeError(e).includes('API key'), 'ask without key rejects with a friendly message'));
analyst.reset();
analyst.setKey('sk-ant-test');

let text = '', tools = [];
await analyst.ask('What would a 10-year delay cost?', { onText: (d) => (text += d), onTool: (n) => tools.push(n) });

ok(requests.length === 2, 'two API round-trips (tool call, then answer)');
const b0 = requests[0].body;
ok(b0.model === 'claude-opus-5-5', 'uses claude-opus-5-5');
ok(b0.fallbacks === 'default' && b0.stream === true, 'server-side fallbacks + streaming on');
ok(b0.thinking?.type === 'adaptive' && b0.output_config?.effort === 'medium', 'adaptive thinking, explicit effort');
ok(b0.tools.every((t) => t.eager_input_streaming === true), 'every tool streams its input eagerly');
const beta = new Headers(requests[0].headers).get('anthropic-beta') ?? '';
ok(beta.includes('server-side-fallback-2026-07-01') && !('betas' in b0), 'fallback beta sent as anthropic-beta header');
ok(new Headers(requests[0].headers).get('anthropic-dangerous-direct-browser-access') === 'true', 'browser-direct access header set');
ok(tools[0] === 'run_scenario', 'tool call surfaced to UI');
ok(ran && ran.levers.methane === 80 && ran.levers.power === 100 && ran.delay === 10, 'tool input validated & clamped (power 999 → 100) before running the model');
const tr = requests[1].body.messages.at(-1).content[0];
ok(tr.type === 'tool_result' && tr.tool_use_id === 'toolu_1' && JSON.parse(tr.content).warming_2100_c > 2, 'real model result returned to Claude as tool_result');
ok(text === 'In the TERRA model, a 10-year delay costs warming.', 'final answer streamed to UI');
ok(analyst._messages.length === 4, 'conversation history: user, assistant(tool_use), user(tool_result), assistant(text)');

if (fail) { console.log(`\n${fail} failed`); process.exit(1); }
console.log('\nAsk TERRA loop: all checks passed.');
