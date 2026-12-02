import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SSEChat } from '../dist/index.js';

const request = { provider: 'test', model: 'test', messages: [] };
const encoder = new TextEncoder();

function mockStream(t, chunks) {
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk);
      }
      controller.close();
    },
  })));
  return new SSEChat({ apiUrl: 'https://example.invalid/chat' });
}

for (const [name, chunks] of [
  ['data without a space', ['data:{"content":"hello"}\n\n']],
  ['data with a space', ['data: {"content":"hello"}\n\n']],
  ['multiline data', ['data: {"content":\ndata: "hello"}\n\n']],
  ['CRLF split across chunks', ['data:{"content":"hello"}\r', '\n\r', '\n']],
  ['CR line endings', ['data:{"content":"hello"}\r\r']],
  ['network chunk boundaries', ['da', 'ta:{"con', 'tent":"hello"}', '\n', '\n']],
]) {
  test(`parses ${name}`, async (t) => {
    const chat = mockStream(t, chunks);
    const received = [];
    const completed = [];
    const errors = [];
    assert.equal(await chat.send({
      ...request,
      onChunk: (...args) => received.push(args),
      onDone: (text) => completed.push(text),
      onError: (error) => errors.push(error),
    }), 'hello');
    assert.deepEqual(received, [['hello', 'hello']]);
    assert.deepEqual(completed, ['hello']);
    assert.deepEqual(errors, []);
  });
}

test('decodes UTF-8 split across byte boundaries', async (t) => {
  const bytes = encoder.encode('data: {"content":"Hello 🌎"}\n\n');
  const chat = mockStream(t, Array.from(bytes, (byte) => Uint8Array.of(byte)));
  assert.equal(await chat.send(request), 'Hello 🌎');
});

test('ignores comments, other fields, malformed events, and the done marker', async (t) => {
  const chat = mockStream(t, [
    ': keepalive\nevent: message\nid: 1\ndata: {"content":"A"}\n\n',
    'data: invalid\n\ndata:\n\ndata: [DONE]\n\n',
    'data: {"choices":[{"delta":{"content":"B"}}]}\n\n',
    'data: {"delta":{"text":"C"}}\n\n',
  ]);
  const received = [];
  assert.equal(await chat.send({ ...request, onChunk: (...args) => received.push(args) }), 'ABC');
  assert.deepEqual(received, [['A', 'A'], ['B', 'AB'], ['C', 'ABC']]);
});

test('waits for a blank line and discards an unfinished event at EOF', async (t) => {
  const chat = mockStream(t, ['data: {"content":"unfinished"}\n']);
  const received = [];
  assert.equal(await chat.send({ ...request, onChunk: (text) => received.push(text) }), '');
  assert.deepEqual(received, []);
});

test('dispatches a CR-terminated event before requesting more bytes', async (t) => {
  const received = [];
  let reads = 0;
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    body: {
      getReader: () => ({
        async read() {
          if (reads++ === 0) {
            return { value: encoder.encode('data:{"content":"hello"}\r\r'), done: false };
          }
          assert.deepEqual(received, ['hello']);
          return { done: true };
        },
      }),
    },
  }));
  const chat = new SSEChat({ apiUrl: 'https://example.invalid/chat' });
  assert.equal(await chat.send({ ...request, onChunk: (text) => received.push(text) }), 'hello');
});

for (const [status, message] of [
  [401, 'Invalid API key'],
  [429, 'Rate limit exceeded'],
  [500, 'HTTP 500: unavailable'],
]) {
  test(`reports HTTP ${status} exactly once and rejects`, async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response('unavailable', { status }));
    const chat = new SSEChat({ apiUrl: 'https://example.invalid/chat' });
    const errors = [];
    const completed = [];
    await assert.rejects(chat.send({
      ...request,
      onError: (error) => errors.push(error),
      onDone: (text) => completed.push(text),
    }), (error) => {
      assert.equal(error.message, message);
      assert.deepEqual(errors, [error]);
      return true;
    });
    assert.deepEqual(completed, []);
  });
}

test('reports a network failure exactly once', async (t) => {
  const failure = new Error('connection lost');
  t.mock.method(globalThis, 'fetch', async () => { throw failure; });
  const errors = [];
  const chat = new SSEChat({ apiUrl: 'https://example.invalid/chat' });
  await assert.rejects(chat.send({ ...request, onError: (error) => errors.push(error) }), failure);
  assert.deepEqual(errors, [failure]);
});

test('completes with partial text when the stream is aborted', async (t) => {
  let reads = 0;
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    body: {
      getReader: () => ({
        async read() {
          if (reads++ === 0) {
            return { value: encoder.encode('data: {"content":"partial"}\n\n'), done: false };
          }
          throw new DOMException('Aborted', 'AbortError');
        },
      }),
    },
  }));
  const chat = new SSEChat({ apiUrl: 'https://example.invalid/chat' });
  const completed = [];
  const errors = [];
  assert.equal(await chat.send({
    ...request,
    onDone: (text) => completed.push(text),
    onError: (error) => errors.push(error),
  }), 'partial');
  assert.deepEqual(completed, ['partial']);
  assert.deepEqual(errors, []);
});
