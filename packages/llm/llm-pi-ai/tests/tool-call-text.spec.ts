import { describe, expect, it } from 'vitest'
import { createAssistantMessage, createToolResultMessage, createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import type { ContextFormed } from '@deepseek-ai/dsh-llm'
import { storedArgumentsText, toolCallTexts, withStoredToolCallText } from '../src/tool-call-text.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'tool-call-text-test': { kind: 'tool-call-text-test' } & ContextFormed
  }
}

/** Arguments as a model wrote them: spaces, a line break, and a number spelled `1.0`. */
const spaced = '{ "command" : "echo \\"héllo\\" && ls -la",\n  "timeoutMs": 1.0 }'
/** The same arguments as pi-ai serializes them again. */
const reserialized = '{"command":"echo \\"héllo\\" && ls -la","timeoutMs":1}'

describe('stored tool-call argument text', () => {
  it('keeps streamed text that is strict JSON for the parsed arguments', () => {
    expect(storedArgumentsText(spaced, { command: 'echo "héllo" && ls -la', timeoutMs: 1 })).toBe(spaced)
  })

  it('stores canonical JSON when no text was streamed, the text needed repair, or it is not one object', () => {
    const parsed = { path: 'C:\\q' }
    expect(storedArgumentsText(undefined, parsed)).toBe('{"path":"C:\\\\q"}')
    // An invalid escape that pi-ai repaired before parsing has no exact form to resend.
    expect(storedArgumentsText('{"path": "C:\\q"}', parsed)).toBe('{"path":"C:\\\\q"}')
    expect(storedArgumentsText('[1]', {})).toBe('{}')
  })

  it('stores canonical JSON when a number could read differently in another parser', () => {
    // Tool validation refuses negative zero; canonical JSON carries 0, as the call always did.
    expect(storedArgumentsText('{"dx": -0.0}', { dx: -0 })).toBe('{"dx":0}')
    // JSON.parse rounds an integer beyond 2^53; a server reading the text would not.
    expect(storedArgumentsText('{"n": 12345678901234567890}', { n: 12345678901234567000 }))
      .toBe('{"n":12345678901234567000}')
    expect(storedArgumentsText('{"x": [1e400]}', { x: [Infinity] })).toBe('{"x":[null]}')
    const nested = '{ "a": [1, 2.5, {"b": -3}], "s": "x", "t": true, "n": null }'
    expect(storedArgumentsText(nested, { a: [1, 2.5, { b: -3 }], s: 'x', t: true, n: null })).toBe(nested)
  })

  it('collects the stored texts of assistant tool calls by id, in history order', () => {
    const source = { provider: 'p', model: 'm' }
    const texts = toolCallTexts([
      createUserMessage({ content: [{ type: 'text', text: 'go' }], source: { kind: 'tool-call-text-test' } }),
      createAssistantMessage({ source, content: [
        { type: 'text', text: 'running' },
        { type: 'tool-call', id: ToolCallId('call_0'), name: 'bash', arguments: spaced },
      ] }),
      createToolResultMessage({ callId: ToolCallId('call_0'), content: [{ type: 'text', text: 'ok' }], isError: false }),
      createAssistantMessage({ source, content: [{ type: 'tool-call', id: ToolCallId('call_0'), name: 'read', arguments: '{"path": "a"}' }] }),
    ])
    expect([...texts]).toEqual([['call_0', [spaced, '{"path": "a"}']]])
  })
})

describe('chat-completions body with stored tool-call text', () => {
  function body(...calls: { id: string; function?: { name: string; arguments: string } }[]) {
    return {
      model: 'm',
      messages: [
        { role: 'user', content: 'go' },
        { role: 'assistant', content: null, tool_calls: calls.map(call => ({ type: 'function', ...call })) },
        { role: 'tool', tool_call_id: 'call_0', content: 'ok' },
      ],
    }
  }

  it('puts back the text the model wrote for each call', () => {
    const payload = body({ id: 'call_0', function: { name: 'bash', arguments: reserialized } })
    const sent = withStoredToolCallText(payload, new Map([['call_0', [spaced]]]))
    expect(sent).toEqual(body({ id: 'call_0', function: { name: 'bash', arguments: spaced } }))
    // pi-ai's own body is not modified.
    expect(payload.messages[1]).toEqual(body({ id: 'call_0', function: { name: 'bash', arguments: reserialized } }).messages[1])
  })

  it('gives calls that share an id the stored texts of that id in order', () => {
    const second = '{ "path" : "a" }'
    const sent = withStoredToolCallText(
      body(
        { id: 'call_0', function: { name: 'bash', arguments: reserialized } },
        { id: 'call_0', function: { name: 'read', arguments: '{"path":"a"}' } },
      ),
      new Map([['call_0', [spaced, second]]]),
    )
    expect(sent).toEqual(body(
      { id: 'call_0', function: { name: 'bash', arguments: spaced } },
      { id: 'call_0', function: { name: 'read', arguments: second } },
    ))
  })

  it('leaves a call alone when its stored text is not strict JSON for the arguments pi-ai sent', () => {
    const payload = body(
      // pi-ai replays text that is not one JSON object as `{}`.
      { id: 'call_0', function: { name: 'bash', arguments: '{}' } },
      { id: 'call_1', function: { name: 'read', arguments: '{"path":"b"}' } },
      { id: 'call_2', function: { name: 'read', arguments: '{"path":"c"}' } },
      { id: 'call_3' },
      { id: 'call_4', function: { name: 'read', arguments: '{"path":"d"}' } },
    )
    const texts = new Map([
      ['call_0', ['{"command": ']],
      ['call_1', ['{ "path" : "other" }']],
      ['call_2', ['{"path":"c"}']],
      ['call_3', ['{ }']],
    ])
    expect(withStoredToolCallText(payload, texts)).toBe(payload)
  })

  it('returns the body unchanged when the history has no tool calls', () => {
    const payload = { messages: [{ role: 'user', content: 'go' }] }
    expect(withStoredToolCallText(payload, new Map())).toBe(payload)
    expect(withStoredToolCallText(payload, new Map([['call_0', [spaced]]]))).toBe(payload)
  })
})
