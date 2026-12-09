/* TERRA 2100 · Ask TERRA — a Claude-powered climate analyst
   Claude answers questions by calling tools that run the real TERRA model in this
   page and read the verified fact sheet. It is instructed never to state a number
   it did not get from a tool, and to label model output vs observed data.

   Bring-your-own-key: the key is kept in this browser's localStorage only and sent
   directly to the Anthropic API. For a public deployment, route requests through
   a small server-side proxy instead of exposing keys in the browser. */

import Anthropic from '@anthropic-ai/sdk';
import { LEVERS, PRESETS } from './model.js';
import { STRATEGIES } from './planner.js';

const MODEL = 'claude-opus-5-5';
const KEY_STORE = 'terra.anthropicKey';

const leverDocs = LEVERS.map((l) => `- ${l.id} (${l.min}–${l.max} ${l.unit}): ${l.name}. ${l.desc}`).join('\n');
const presetDocs = Object.entries(PRESETS).map(([k, p]) => `- ${k}: ${p.label} (${p.ref})`).join('\n');

const SYSTEM = `You are TERRA, the analyst built into TERRA 2100, an interactive climate simulator. You help people understand climate change and test policy pathways in plain language.

Accuracy is the product. Rules:
- There are two kinds of numbers. Observed facts come only from the get_facts tool; name the source when you use one (for example "Global Carbon Budget 2025"). Projections come only from get_state, run_scenario or plan_for_target; call them "TERRA model" results and give the likely range when one is returned.
- Never state a number you did not get from a tool in this conversation. If a question needs data you don't have (costs, jobs, a specific country or city, health outcomes), say plainly that TERRA does not model it, and stop there rather than estimating.
- TERRA is a simplified educational Earth-system model: global CO₂ emissions → carbon-cycle impulse response (Joos 2013) → forcing → two-layer ocean energy balance, run across IPCC AR6's likely climate-sensitivity range (2.5–4 °C). Non-CO₂ gases are simplified, and impacts are global means. It is not a forecast. Mention the limits when they matter to the answer.
- Lever effects are stylised assumptions (S-curve adoption, a carbon price that accelerates other levers), not empirical policy evaluations. Don't present them as predictions of what a real policy would achieve.

Levers (ambition from 2025 to 2100):
${leverDocs}

Reference presets:
${presetDocs}

Planner strategies: ${Object.entries(STRATEGIES).map(([k, s]) => `${k} (${s.label})`).join(', ')}.

How to work:
- For "what if" questions, use run_scenario. It does not change the user's screen.
- Call apply_levers only when the user asks you to change, set, apply or show something on their simulator.
- To find a pathway to a goal, use plan_for_target, then describe the moves. Apply them only if asked.
- Lead with the answer in one or two sentences, then at most a few short bullets. Explain jargon (ppm, Gt, carbon budget, net zero, overshoot) the first time you use it.`;

const TOOLS = [
  {
    name: 'get_state',
    description: "Read the user's current simulator settings (lever values) and the TERRA model's outcome summary for them: 2100 warming with likely range, peak warming, year 1.5 °C is crossed, net-zero year, CO₂ in 2100, sea level, Arctic ice, coral, people outside the climate niche, carbon budget use.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'run_scenario',
    description: "Run the TERRA model for a hypothetical lever configuration without changing the user's screen. Any lever not given keeps the user's current value. Use delay_years to model starting the same policies later. Returns an outcome summary plus warming and emissions at 2030, 2050 and 2100.",
    input_schema: {
      type: 'object',
      properties: {
        levers: { type: 'object', description: 'Partial lever values, e.g. {"methane": 80, "power": 60}', properties: Object.fromEntries(LEVERS.map((l) => [l.id, { type: 'number', minimum: l.min, maximum: l.max }])), additionalProperties: false },
        delay_years: { type: 'number', minimum: 0, maximum: 30, description: 'Shift every policy start this many years later (default 0)' },
        start_from: { type: 'string', enum: ['current_screen', ...Object.keys(PRESETS)], description: 'Baseline to start from (default current_screen)' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'apply_levers',
    description: "Change the user's simulator to these lever values (animated on screen). Only use when the user asks to change, apply or show something. Levers not given keep their current value.",
    input_schema: {
      type: 'object',
      properties: { levers: { type: 'object', properties: Object.fromEntries(LEVERS.map((l) => [l.id, { type: 'number', minimum: l.min, maximum: l.max }])), additionalProperties: false } },
      required: ['levers'],
      additionalProperties: false,
    },
  },
  {
    name: 'plan_for_target',
    description: "Run TERRA's goal-seeking planner: starting from the user's current levers, find the least-effort set of lever increases that brings 2100 warming to the target. Effort weights depend on the strategy and are value judgements. Returns the moves, whether the target is feasible, and the resulting outcome. Does not change the screen.",
    input_schema: {
      type: 'object',
      properties: {
        target_c: { type: 'number', minimum: 0.8, maximum: 3, description: 'Warming target for 2100 in °C above 1850–1900' },
        strategy: { type: 'string', enum: Object.keys(STRATEGIES) },
      },
      required: ['target_c'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_facts',
    description: 'Look up verified, sourced real-world facts (observations and published assessments). Topics: emissions, sectors, atmosphere, carbon cycle, temperature, budget, pathways, science, impacts, solutions, people. Leave topic empty to get everything.',
    input_schema: { type: 'object', properties: { topic: { type: 'string' } }, additionalProperties: false },
  },
].map((t) => ({ ...t, eager_input_streaming: true }));

/** Validate and clamp a partial lever object coming from the model. */
function cleanLevers(obj) {
  if (obj == null) return {};
  if (typeof obj !== 'object' || Array.isArray(obj)) throw new Error('levers must be an object');
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const lv = LEVERS.find((l) => l.id === k);
    if (!lv) throw new Error(`unknown lever "${k}"`);
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`lever "${k}" must be a number`);
    out[k] = Math.round(Math.max(lv.min, Math.min(lv.max, v)) / lv.step) * lv.step;
  }
  return out;
}

export function createAnalyst(host, { storage = globalThis.localStorage, clientOptions = {} } = {}) {
  let client = null;
  const messages = [];

  function getKey() { return storage.getItem(KEY_STORE) || ''; }
  function setKey(k) {
    if (k) storage.setItem(KEY_STORE, k.trim()); else storage.removeItem(KEY_STORE);
    client = null;
  }
  function ensureClient() {
    const apiKey = getKey();
    if (!apiKey) throw new Error('NO_KEY');
    client ??= new Anthropic({ apiKey, dangerouslyAllowBrowser: true, ...clientOptions });
    return client;
  }

  async function runTool(name, input) {
    switch (name) {
      case 'get_state': return host.getState();
      case 'run_scenario': {
        if (input.delay_years != null && (typeof input.delay_years !== 'number' || input.delay_years < 0 || input.delay_years > 30)) throw new Error('delay_years must be 0–30');
        return host.runScenario(cleanLevers(input.levers), input.delay_years ?? 0, input.start_from ?? 'current_screen');
      }
      case 'apply_levers': return host.applyLevers(cleanLevers(input.levers));
      case 'plan_for_target': {
        if (typeof input.target_c !== 'number') throw new Error('target_c must be a number');
        if (input.strategy != null && !STRATEGIES[input.strategy]) throw new Error('unknown strategy');
        return host.planTarget(Math.max(0.8, Math.min(3, input.target_c)), input.strategy ?? 'balanced');
      }
      case 'get_facts': return host.getFacts(typeof input.topic === 'string' ? input.topic : '');
      default: throw new Error(`unknown tool ${name}`);
    }
  }

  /** Send a user message; streams events to the UI callbacks until Claude finishes. */
  async function ask(text, ui) {
    const c = ensureClient();
    messages.push({ role: 'user', content: text });
    let retries = 0;
    for (let turn = 0; turn < 12; turn++) {
      const stream = c.beta.messages.stream({
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        system: SYSTEM,
        tools: TOOLS,
        messages,
      });
      stream.on('text', (d) => ui.onText?.(d));
      stream.on('thinking', (d) => ui.onThinking?.(d));

      let message;
      try {
        message = await stream.finalMessage();
        retries = 0;
      } catch (err) {
        if (err instanceof Anthropic.APIError || retries++ >= 2) throw err;
        ui.onRetry?.();
        continue; // unparseable tool input or dropped connection: re-issue the turn
      }

      if (message.stop_reason === 'refusal') { ui.onText?.('\n\n_I can’t help with that request._'); messages.push({ role: 'assistant', content: message.content }); return; }
      if (message.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: message.content }); continue; }
      const toolUses = message.content.filter((b) => b.type === 'tool_use');
      if (!toolUses.length) { messages.push({ role: 'assistant', content: message.content }); ui.onDone?.(); return; }
      if (message.stop_reason === 'max_tokens') throw new Error('The answer was cut off (max_tokens). Try a narrower question.');

      messages.push({ role: 'assistant', content: message.content });
      const results = [];
      for (const tu of toolUses) {
        ui.onTool?.(tu.name, tu.input);
        try {
          const out = await runTool(tu.name, tu.input ?? {});
          results.push({ type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify(out) });
        } catch (e) {
          results.push({ type: 'tool_result', tool_use_id: tu.id, is_error: true, content: String(e.message || e) });
        }
      }
      messages.push({ role: 'user', content: results });
      ui.onTurn?.();
    }
    ui.onDone?.();
  }

  function describeError(err) {
    if (err?.message === 'NO_KEY') return 'Add an Anthropic API key to talk to TERRA.';
    if (err instanceof Anthropic.AuthenticationError) return 'That API key was rejected. Check it in the key field.';
    if (err instanceof Anthropic.PermissionDeniedError) return 'This key does not have access to the model.';
    if (err instanceof Anthropic.RateLimitError) return 'Rate limited. Wait a moment and try again.';
    if (err instanceof Anthropic.APIConnectionError) return 'Could not reach the Anthropic API. Check your connection.';
    if (err instanceof Anthropic.APIError) return `API error ${err.status}: ${err.message}`;
    return String(err?.message || err);
  }

  function reset() { messages.length = 0; }
  return { ask, getKey, setKey, reset, describeError, hasKey: () => !!getKey(), _messages: messages };
}
