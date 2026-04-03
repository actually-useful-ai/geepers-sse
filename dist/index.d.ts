/**
 * SSE Chat — Framework-agnostic SSE streaming chat client
 *
 * Handles Server-Sent Events streaming for multi-provider LLM chat APIs.
 * Parses SSE data lines, extracts content from various provider response formats,
 * and provides callbacks for streaming chunks and completion.
 *
 * @example
 * ```ts
 * import { SSEChat } from '@lukeslp/geepers-chat';
 *
 * const chat = new SSEChat({
 *   apiUrl: 'https://api.example.com/v1/llm/chat',
 *   apiKey: 'sk_...',
 * });
 *
 * await chat.send({
 *   provider: 'openai',
 *   model: 'gpt-4',
 *   messages: [{ role: 'user', content: 'Hello!' }],
 *   onChunk: (text) => console.log(text),
 *   onDone: (fullText) => console.log('Complete:', fullText),
 *   onError: (err) => console.error(err),
 * });
 * ```
 */
export interface SSEChatOptions {
    /** API endpoint URL for chat completions */
    apiUrl: string;
    /** API key sent as X-API-Key header */
    apiKey?: string;
    /** Additional headers to include in requests */
    headers?: Record<string, string>;
}
export interface ChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}
export interface SendOptions {
    /** LLM provider name */
    provider: string;
    /** Model identifier */
    model: string;
    /** Conversation messages */
    messages: ChatMessage[];
    /** Called with each text chunk as it streams in */
    onChunk?: (chunk: string, accumulated: string) => void;
    /** Called when streaming is complete */
    onDone?: (fullText: string) => void;
    /** Called on error */
    onError?: (error: Error) => void;
    /** Optional AbortSignal for cancellation */
    signal?: AbortSignal;
    /** Additional body parameters to include in the request */
    extraParams?: Record<string, unknown>;
}
export declare class SSEChat {
    private apiUrl;
    private apiKey?;
    private headers;
    constructor(options: SSEChatOptions);
    /** Update the API key at runtime */
    setApiKey(key: string): void;
    /**
     * Send a chat message and stream the response via SSE.
     * Returns a promise that resolves with the full response text.
     */
    send(options: SendOptions): Promise<string>;
}
export default SSEChat;
