# @geepers/sse

SSE streaming chat client for multi-provider LLM APIs. No framework required.

Parses Server-Sent Events, extracts text from OpenAI / Anthropic / xAI / custom gateway response formats, and provides callbacks for streaming display.

Use a compatible gateway endpoint that accepts `provider`, `model`, `messages`, and `stream` in a JSON POST body and returns SSE events containing JSON. The default API key header is `X-API-Key`. Provider response format support does not imply direct compatibility with each provider's request or authentication API; use a compatible endpoint and configure `headers` as needed.

## Requirements

The runtime needs `fetch`, readable response streams, `TextDecoder`, and `AbortController`, as provided by modern browsers or Node.js 18+. A browser endpoint must also permit the request through CORS.

## Local development

With Node.js 18+ and npm installed:

```bash
npm ci
npm run build
npm test
```

`npm ci` installs the locked development dependency and needs registry access unless it is already cached. The build and mocked tests run locally without API keys or network requests once dependencies are installed. `npm test` builds the source and uses Node's built-in test runner.

The build generates JavaScript and declarations in `dist/`. The existing `prepublishOnly` script rebuilds them during `npm publish`. Dependencies and generated files are excluded from Git. TypeScript is a third-party development dependency with its own license and notices in the installed package.

## Install

```bash
npm install @geepers/sse
```

## Usage

```ts
import { SSEChat } from '@geepers/sse';

const chat = new SSEChat({
  apiUrl: 'https://api.example.com/v1/llm/chat',
  apiKey: 'sk_...',
});

await chat.send({
  provider: 'openai',
  model: 'gpt-4',
  messages: [{ role: 'user', content: 'Hello!' }],
  onChunk: (chunk, accumulated) => {
    document.getElementById('output').textContent = accumulated;
  },
  onDone: (fullText) => console.log('Done:', fullText),
  onError: (err) => console.error(err),
});
```

### Cancellation

```ts
const controller = new AbortController();

chat.send({
  provider: 'anthropic',
  model: 'claude-3-5-sonnet-20241022',
  messages: [{ role: 'user', content: 'Write me a novel...' }],
  signal: controller.signal,
  onDone: (text) => console.log(text),
});

// Cancel mid-stream: onDone fires with whatever arrived
setTimeout(() => controller.abort(), 2000);
```

### Extra parameters

```ts
await chat.send({
  provider: 'openai',
  model: 'gpt-4o',
  messages: [...],
  extraParams: { temperature: 0.7, max_tokens: 1000 },
  onChunk: (chunk) => process.stdout.write(chunk),
  onDone: (full) => console.log('\nDone.'),
});
```

## API

### `new SSEChat(options)`

| Option | Type | Description |
|--------|------|-------------|
| `apiUrl` | `string` | Compatible gateway chat endpoint |
| `apiKey` | `string?` | Sent as `X-API-Key` header |
| `headers` | `Record<string, string>?` | Additional headers |

### `chat.send(options): Promise<string>`

Streams the response and resolves with the full text when complete.

| Option | Type | Description |
|--------|------|-------------|
| `provider` | `string` | Provider name (e.g. `"openai"`, `"anthropic"`) |
| `model` | `string` | Model identifier |
| `messages` | `ChatMessage[]` | Conversation history |
| `onChunk` | `(chunk, accumulated) => void` | Called with each text chunk |
| `onDone` | `(fullText) => void` | Called when streaming completes |
| `onError` | `(error) => void` | Called once on a request or stream failure; the promise rejects |
| `signal` | `AbortSignal?` | For cancellation |
| `extraParams` | `Record<string, unknown>?` | Extra body params |

### `chat.setApiKey(key)`

Update the API key at runtime without creating a new instance.

### Provider format support

Automatically detects and extracts content from JSON events returned by a compatible endpoint:

- **OpenAI**: `choices[0].delta.content`
- **Anthropic**: `delta.text`, `content_block.text`
- **xAI / custom gateways**: direct `content` field

## Limits

This client reads text content only. It skips malformed JSON events and discards incomplete events without a terminating blank line. It does not reconnect or retry failed requests. Aborting a request resolves with the text received so far and calls `onDone`.

## License

MIT License. See [LICENSE](LICENSE) for details.
