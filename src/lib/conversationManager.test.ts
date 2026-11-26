import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackSummary,
  buildSummarizePrompt,
  CONVERSATION_PREPARE_THRESHOLD,
  CONVERSATION_ROLLOVER_THRESHOLD,
  countConversationChars,
  createContinuedConversation,
  deriveContinuedTitle,
  MAX_CARRIED_CONTEXT_CHARS,
  shouldPrepareSummary,
  shouldRolloverOnSend,
} from './conversationManager.ts';
import type { Conversation } from '../types/chat.ts';

function makeConv(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 'conv-1',
    title: 'Weekend chaos',
    mode: 'friend-mode',
    messages: [],
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

test('countConversationChars sums both user and assistant messages', () => {
  const total = countConversationChars([
    { content: '  hello  ' },
    { content: 'world!' },
  ]);
  assert.equal(total, 11);
});

test('shouldPrepareSummary triggers near 4,000 chars and avoids duplicate summarization', () => {
  const shortConv = makeConv({
    messages: [
      { id: '1', role: 'user', content: 'hey', createdAt: 1, mode: 'friend-mode' },
      { id: '2', role: 'assistant', content: 'yo', createdAt: 2, mode: 'friend-mode' },
    ],
  });
  assert.equal(shouldPrepareSummary(shortConv), false);

  const longText = 'a'.repeat(CONVERSATION_PREPARE_THRESHOLD);
  const longConv = makeConv({
    messages: [
      { id: '1', role: 'user', content: longText, createdAt: 1, mode: 'friend-mode' },
      { id: '2', role: 'assistant', content: 'got it', createdAt: 2, mode: 'friend-mode' },
    ],
  });
  assert.equal(shouldPrepareSummary(longConv), true);

  // Already prepared for the exact same messageCount -> must not repeatedly summarize
  const alreadyPrepared = makeConv({
    ...longConv,
    preparedSummary: {
      text: 'Summary',
      messageCount: 2,
      charCount: longText.length + 6,
      source: 'ai',
      createdAt: 3,
    },
  });
  assert.equal(shouldPrepareSummary(alreadyPrepared), false);

  // Already rolled over -> must never re-summarize
  const alreadyRolledOver = makeConv({
    ...longConv,
    continuedToId: 'conv-2',
  });
  assert.equal(shouldPrepareSummary(alreadyRolledOver), false);
});

test('shouldRolloverOnSend triggers when approaching or exceeding rollover threshold', () => {
  const belowConv = makeConv({
    messages: [
      { id: '1', role: 'user', content: 'a'.repeat(1000), createdAt: 1, mode: 'friend-mode' },
      { id: '2', role: 'assistant', content: 'b'.repeat(1000), createdAt: 2, mode: 'friend-mode' },
    ],
  });
  assert.equal(shouldRolloverOnSend(belowConv, 'short follow-up'), false);

  const approachingConv = makeConv({
    messages: [
      {
        id: '1',
        role: 'user',
        content: 'a'.repeat(CONVERSATION_ROLLOVER_THRESHOLD - 20),
        createdAt: 1,
        mode: 'friend-mode',
      },
      { id: '2', role: 'assistant', content: 'ok', createdAt: 2, mode: 'friend-mode' },
    ],
  });
  assert.equal(shouldRolloverOnSend(approachingConv, 'Here is my next big question!'), true);
});

test('deriveContinuedTitle increments part numbers cleanly without stacking', () => {
  assert.equal(deriveContinuedTitle('Weekend chaos', 'friend-mode'), 'Weekend chaos (part 2)');
  assert.equal(deriveContinuedTitle('Weekend chaos (part 2)', 'friend-mode'), 'Weekend chaos (part 3)');
  assert.equal(deriveContinuedTitle('Weekend chaos (cont.)', 'friend-mode'), 'Weekend chaos (part 3)');
});

test('buildFallbackSummary preserves preferences, questions, AI responses, and prior summary within cap', () => {
  const summary = buildFallbackSummary(
    [
      { role: 'user', content: 'My name is Sam and I hate mornings. What should I eat?' },
      { role: 'assistant', content: 'Sam, grab iced coffee and a bagel before 9am.' },
    ],
    'Sam works in design.'
  );
  assert.match(summary, /Sam works in design/);
  assert.match(summary, /My name is Sam/);
  assert.match(summary, /What should I eat\?/);
  assert.match(summary, /iced coffee and a bagel/);
  assert.ok(summary.length <= MAX_CARRIED_CONTEXT_CHARS);
});

test('buildSummarizePrompt includes previous summary without duplicating messages', () => {
  const { systemInstruction, userPrompt } = buildSummarizePrompt(
    [{ role: 'user', content: 'New update: I got the job!' }],
    'User was prepping for a design interview.',
    'friend-mode'
  );
  assert.match(systemInstruction, /never duplicate/i);
  assert.match(userPrompt, /EARLIER THREAD MEMORY/);
  assert.match(userPrompt, /I got the job!/);
});

test('createContinuedConversation preserves original conversation and restores context into fresh thread', () => {
  const parent = makeConv({
    id: 'conv-old',
    title: 'Career crisis',
    mode: 'reality-check',
    messages: [
      { id: '1', role: 'user', content: 'Should I quit?', createdAt: 1, mode: 'reality-check' },
      { id: '2', role: 'assistant', content: 'Not before updating your resume.', createdAt: 2, mode: 'reality-check' },
    ],
  });

  const { updatedParent, nextConversation } = createContinuedConversation(
    parent,
    'User is debating quitting a job; WITTY advised updating resume first.'
  );

  assert.equal(updatedParent.messages.length, 2);
  assert.equal(updatedParent.continuedToId, nextConversation.id);
  assert.equal(nextConversation.title, 'Career crisis (part 2)');
  assert.equal(nextConversation.mode, 'reality-check');
  assert.deepEqual(nextConversation.continuedFrom, { id: 'conv-old', title: 'Career crisis' });
  assert.match(nextConversation.carriedContext ?? '', /updating resume first/);
  assert.equal(nextConversation.messages.length, 0);
});
