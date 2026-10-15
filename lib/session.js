const { randomUUID } = require('crypto');

const DEFAULTS = Object.freeze({ maxCalls: 40, maxOutputChars: 6000, maxSessionOutputChars: 30000 });
let current = createSession();

function createSession(args = {}) {
  return {
    id: args.sessionId || randomUUID(),
    mode: args.mode || 'consult',
    scope: args.scope || null,
    startedAt: new Date().toISOString(),
    calls: 0,
    outputChars: 0,
    maxCalls: clamp(args.maxCalls, 1, 500, DEFAULTS.maxCalls),
    maxOutputChars: clamp(args.maxOutputChars, 768, 16000, DEFAULTS.maxOutputChars),
    maxSessionOutputChars: clamp(args.maxSessionOutputChars, 768, 250000, DEFAULTS.maxSessionOutputChars)
  };
}

function clamp(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.floor(number))) : fallback;
}

function summary() {
  return {
    sessionId: current.id,
    mode: current.mode,
    scope: current.scope,
    calls: current.calls,
    remainingCalls: Math.max(0, current.maxCalls - current.calls),
    outputChars: current.outputChars,
    remainingOutputChars: Math.max(0, current.maxSessionOutputChars - current.outputChars),
    budget: {
      maxCalls: current.maxCalls,
      maxOutputChars: current.maxOutputChars,
      maxSessionOutputChars: current.maxSessionOutputChars
    },
    startedAt: current.startedAt
  };
}

function handleSessionControl(args = {}) {
  const { action = 'status' } = args;
  if (action === 'start') {
    const mode = args.mode || 'consult';
    if (!['consult', 'execute', 'audit'].includes(mode)) return { success: false, error: 'mode must be consult, execute, or audit.' };
    const expandsBudget = Number(args.maxCalls) > DEFAULTS.maxCalls || Number(args.maxOutputChars) > DEFAULTS.maxOutputChars || Number(args.maxSessionOutputChars) > DEFAULTS.maxSessionOutputChars;
    if ((mode === 'execute' || expandsBudget) && args.confirmedByUser !== true) {
      return { success: false, confirmationRequired: true, error: 'Execution mode or a larger budget requires user confirmation.' };
    }
    if (mode === 'execute' && !String(args.scope || '').trim()) {
      return { success: false, error: 'Execution mode requires a short scope.' };
    }
    current = createSession(args);
    return { success: true, session: summary() };
  }
  if (action === 'set_mode') {
    const mode = args.mode;
    if (!['consult', 'execute', 'audit'].includes(mode)) return { success: false, error: 'mode must be consult, execute, or audit.' };
    if (mode === 'execute' && args.confirmedByUser !== true) {
      return { success: false, confirmationRequired: true, error: 'Execution mode requires user confirmation.' };
    }
    if (mode === 'execute' && !String(args.scope || current.scope || '').trim()) {
      return { success: false, error: 'Execution mode requires a short scope.' };
    }
    current.mode = mode;
    current.scope = args.scope || current.scope;
    return { success: true, session: summary() };
  }
  if (action === 'status') return { success: true, session: summary() };
  return { success: false, error: 'action must be start, status, or set_mode.' };
}

function beginCall(toolName, args = {}) {
  if (toolName === 'session_control' || toolName === 'continue_response') return { allowed: true, countCall: false };
  if (current.calls >= current.maxCalls) return { allowed: false, reason: 'Call budget reached. Stop or start a new, user-approved session.' };
  if (current.outputChars >= current.maxSessionOutputChars) return { allowed: false, reason: 'Session output budget reached. Stop or start a new, user-approved session.' };
  const mutating = new Set(['write_note', 'move_note', 'delete_note', 'reindex_vault']);
  const actionMutation = (toolName === 'manage_guidelines' || toolName === 'manage_agent_profile') && ['write', 'delete'].includes(args.action);
  const memoryMutation = toolName === 'manage_session_memory' && ['save', 'clear'].includes(args.action);
  if ((mutating.has(toolName) || actionMutation || memoryMutation) && current.mode !== 'execute') {
    return { allowed: false, reason: `This action requires execution mode; current mode is '${current.mode}'.` };
  }
  current.calls += 1;
  return { allowed: true, countCall: true };
}

function maxResponseChars(requested) {
  const request = clamp(requested, 768, 16000, current.maxOutputChars);
  const remaining = current.maxSessionOutputChars - current.outputChars;
  return Math.max(768, Math.min(current.maxOutputChars, request, Math.max(768, remaining)));
}

function recordOutput(chars) {
  current.outputChars += chars;
}

module.exports = { DEFAULTS, handleSessionControl, summary, beginCall, maxResponseChars, recordOutput };
