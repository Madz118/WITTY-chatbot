import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWittySystemInstruction,
  classifyGeminiError,
  formatHistoryForGemini,
  validateChatRequest,
  validateSummarizeRequest,
} from './wittyPrompt.ts';
import { EXAMPLE_STARTERS, getModeConfig, isValidModeId, WITTY_MODES } from './modes.ts';

test('all 8 requested interaction modes are defined with valid configs', () => {
  const expectedIds = [
    'random-chaos',
    'roast-me',
    'reply-generator',
    'reality-check',
    'daily-dose',
    'make-it-funny',
    'what-if',
    'friend-mode',
  ];
  assert.equal(WITTY_MODES.length, 8);
  for (const id of expectedIds) {
    assert.equal(isValidModeId(id), true, `Expected ${id} to be a valid mode`);
    const cfg = getModeConfig(id);
    assert.equal(cfg.id, id);
    assert.ok(cfg.name.length > 0);
    assert.ok(cfg.placeholder.length > 0);
  }
  assert.equal(EXAMPLE_STARTERS.length, 5);
});

test('system instruction enforces personality, anti-cliche rules, empathy, mode shift, and carriedContext', () => {
  const roastPrompt = buildWittySystemInstruction('roast-me', 'Extra Spicy');
  assert.match(roastPrompt, /ROAST ME/);
  assert.match(roastPrompt, /Extra Spicy/);
  assert.match(roastPrompt, /Certainly!/);
  assert.match(roastPrompt, /empathy/i);

  const replyPrompt = buildWittySystemInstruction('reply-generator', 'Petty');
  assert.match(replyPrompt, /REPLY GENERATOR/);
  assert.match(replyPrompt, /Petty/);

  const continuedPrompt = buildWittySystemInstruction(
    'friend-mode',
    undefined,
    'User name is Alex, prefers iced matcha, prepping for Tuesday pitch.'
  );
  assert.match(continuedPrompt, /RESTORED CONVERSATION CONTEXT/);
  assert.match(continuedPrompt, /iced matcha/);
  assert.match(continuedPrompt, /without asking the user to repeat/i);
});

test('formatHistoryForGemini merges consecutive same-role messages and strips leading model turns', () => {
  const formatted = formatHistoryForGemini([
    { role: 'assistant', content: 'Stale intro' },
    { role: 'user', content: 'Hey' },
    { role: 'user', content: 'You there?' },
    { role: 'assistant', content: 'Always.' },
    { role: 'user', content: '   ' },
  ]);

  assert.equal(formatted.length, 2);
  assert.equal(formatted[0].role, 'user');
  assert.equal(formatted[0].parts[0].text, 'Hey\n\nYou there?');
  assert.equal(formatted[1].role, 'model');
  assert.equal(formatted[1].parts[0].text, 'Always.');
});

test('validateChatRequest rejects empty or invalid payloads and accepts valid requests with carriedContext', () => {
  const emptyRes = validateChatRequest({ mode: 'friend-mode', messages: [] });
  assert.equal(emptyRes.ok, false);

  const whitespaceOnly = validateChatRequest({
    mode: 'roast-me',
    messages: [{ role: 'user', content: '   ' }],
  });
  assert.equal(whitespaceOnly.ok, false);

  const validRes = validateChatRequest({
    mode: 'reality-check',
    messages: [{ role: 'user', content: 'Should I text my ex?' }],
    vibe: 'Brutally Honest',
    carriedContext: 'User already decided not to double-text.',
  });
  assert.equal(validRes.ok, true);
  if (validRes.ok) {
    assert.equal(validRes.data.mode, 'reality-check');
    assert.equal(validRes.data.vibe, 'Brutally Honest');
    assert.equal(validRes.data.carriedContext, 'User already decided not to double-text.');
    assert.equal(validRes.data.messages.length, 1);
  }
});

test('validateSummarizeRequest validates message arrays and optional previousSummary', () => {
  assert.equal(validateSummarizeRequest({ messages: [] }).ok, false);

  const okRes = validateSummarizeRequest({
    mode: 'friend-mode',
    messages: [
      { role: 'user', content: 'I live in Austin.' },
      { role: 'assistant', content: 'Austin tacos > sleep.' },
    ],
    previousSummary: 'Earlier user mentioned hating Mondays.',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.data.messages.length, 2);
    assert.equal(okRes.data.previousSummary, 'Earlier user mentioned hating Mondays.');
  }
});

test('classifyGeminiError categorizes rate limits, daily quota exhaustion, API key issues, and upstream errors cleanly', () => {
  const rateLimit = classifyGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(rateLimit.status, 429);
  assert.equal(rateLimit.code, 'RATE_LIMITED');
  assert.equal(rateLimit.retryable, true);

  const dailyQuota = classifyGeminiError({
    status: 429,
    message: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier exceeded. Check your plan and billing details.',
  });
  assert.equal(dailyQuota.status, 429);
  assert.equal(dailyQuota.code, 'QUOTA_EXCEEDED');
  assert.match(dailyQuota.message, /Settings > Secrets/);

  const authErr = classifyGeminiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.equal(authErr.status, 403);
  assert.equal(authErr.retryable, false);

  const serverErr = classifyGeminiError({ status: 503, message: 'Service Unavailable' });
  assert.equal(serverErr.status, 503);
  assert.equal(serverErr.retryable, true);
});
