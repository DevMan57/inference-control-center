import React, { useState } from 'react'
import { Send, Copy, Trash2 } from 'lucide-react'
import { useRuntimeStore } from '../../store/runtime'
import { useProfileStore } from '../../store/profiles'
import { useUIStore } from '../../store/ui'

type TestTab = 'chat' | 'raw' | 'models' | 'health'

interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export function TestClient() {
  const [tab, setTab] = useState<TestTab>('chat')

  return (
    <div className="flex flex-col h-full">
      <div className="tab-nav px-3 flex-shrink-0">
        {(['chat', 'raw', 'models', 'health'] as TestTab[]).map((t) => (
          <button
            key={t}
            className={`tab-item ${tab === t ? 'active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-hidden">
        {tab === 'chat' && <ChatTab />}
        {tab === 'raw' && <RawTab />}
        {tab === 'models' && <ModelsTab />}
        {tab === 'health' && <HealthTab />}
      </div>
    </div>
  )
}

function ChatTab() {
  const runtimeState = useRuntimeStore((s) => s.state)
  const profile = useProfileStore((s) => s.selected())
  const notify = useUIStore((s) => s.notify)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const inf = profile?.inferenceDefaults

  const isRunning = runtimeState.status === 'running'

  async function sendMessage() {
    if (!input.trim() || loading || !isRunning) return

    const userMsg: ChatMessage = { role: 'user', content: input.trim() }
    const newMessages = [...messages, userMsg]
    setMessages(newMessages)
    setInput('')
    setLoading(true)

    try {
      const allMessages = inf?.systemPrompt
        ? [{ role: 'system', content: inf.systemPrompt }, ...newMessages]
        : newMessages

      const reply = await window.api.testChat(allMessages, {
        temperature: inf?.temperature ?? 0.7,
        max_tokens: inf?.maxTokens ?? 512,
        top_p: inf?.topP ?? 0.9
      })

      setMessages((prev) => [...prev, { role: 'assistant', content: reply }])
    } catch (e) {
      notify(`Chat failed: ${e}`, 'error')
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${e}` }
      ])
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {!isRunning && (
          <div
            className="card p-3 text-center"
            style={{ borderColor: 'var(--border-gold)' }}
          >
            <p className="text-xs" style={{ color: 'var(--accent-gold)' }}>
              No engine running. Launch a profile first.
            </p>
          </div>
        )}
        {messages.length === 0 && isRunning && (
          <p className="text-center text-xs py-4" style={{ color: 'var(--text-muted)' }}>
            Send a message to test the endpoint
          </p>
        )}
        {messages.map((msg, i) => (
          <ChatBubble key={i} message={msg} />
        ))}
        {loading && (
          <div className="flex gap-2 items-start">
            <span className="section-label">ASSISTANT</span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Generating...
            </span>
          </div>
        )}
      </div>

      {/* Input controls */}
      <div
        className="flex-shrink-0 p-3"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <div className="flex gap-2 mb-2">
          <textarea
            className="input flex-1"
            rows={2}
            style={{ resize: 'none', fontFamily: 'var(--font-body)', fontSize: '13px' }}
            placeholder={isRunning ? 'Type a message...' : 'Launch engine first'}
            value={input}
            disabled={!isRunning || loading}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendMessage()
              }
            }}
          />
          <div className="flex flex-col gap-1">
            <button
              className="btn btn-primary"
              onClick={sendMessage}
              disabled={!isRunning || loading || !input.trim()}
              style={{ height: '100%', minWidth: 48 }}
            >
              <Send size={13} />
            </button>
          </div>
        </div>
        <div className="flex justify-between items-center">
          <span className="section-label">
            {messages.length} messages
          </span>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => setMessages([])}
            disabled={messages.length === 0}
          >
            <Trash2 size={10} /> Clear
          </button>
        </div>
      </div>
    </div>
  )
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'
  const isSystem = message.role === 'system'
  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <span
        className="section-label mb-1"
        style={{
          color: isUser ? 'var(--accent-teal)' : isSystem ? 'var(--accent-gold)' : 'var(--accent-green)'
        }}
      >
        {message.role.toUpperCase()}
      </span>
      <div
        className="rounded p-3 text-xs"
        style={{
          background: isUser ? 'rgba(15,158,158,0.1)' : 'var(--bg-raised)',
          border: `1px solid ${isUser ? 'var(--border-teal)' : 'var(--border-default)'}`,
          color: 'var(--text-primary)',
          maxWidth: '90%',
          whiteSpace: 'pre-wrap',
          fontFamily: 'var(--font-body)',
          lineHeight: 1.6
        }}
      >
        {message.content}
      </div>
    </div>
  )
}

function RawTab() {
  const runtimeState = useRuntimeStore((s) => s.state)
  const notify = useUIStore((s) => s.notify)
  const [endpoint, setEndpoint] = useState('/v1/chat/completions')
  const [body, setBody] = useState(
    JSON.stringify(
      {
        model: 'default',
        messages: [{ role: 'user', content: 'Hello' }],
        max_tokens: 100
      },
      null,
      2
    )
  )
  const [response, setResponse] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function sendRaw() {
    setLoading(true)
    try {
      const parsed = JSON.parse(body)
      const result = await window.api.testRaw(endpoint, parsed)
      setResponse(JSON.stringify(result, null, 2))
    } catch (e) {
      setResponse(`Error: ${e}`)
      notify(`Request failed: ${e}`, 'error')
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-col h-full p-3 gap-3">
      <div className="flex gap-2">
        <input
          className="input input-mono flex-1"
          value={endpoint}
          onChange={(e) => setEndpoint(e.target.value)}
          placeholder="/v1/chat/completions"
        />
        <button
          className="btn btn-primary"
          onClick={sendRaw}
          disabled={loading || runtimeState.status !== 'running'}
        >
          <Send size={12} /> Send
        </button>
      </div>
      <textarea
        className="input input-mono flex-1"
        style={{ resize: 'none', fontFamily: 'var(--font-mono)', fontSize: '12px' }}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Request JSON body..."
      />
      {response && (
        <div className="flex-1 min-h-0">
          <div className="flex items-center justify-between mb-1">
            <p className="section-label">Response</p>
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => { window.api.copyToClipboard(response); notify('Copied', 'success') }}
            >
              <Copy size={10} /> Copy
            </button>
          </div>
          <pre
            className="code-block"
            style={{ maxHeight: 200, overflow: 'auto', fontSize: '11px' }}
          >
            {response}
          </pre>
        </div>
      )}
    </div>
  )
}

function ModelsTab() {
  const [models, setModels] = useState<Array<unknown> | null>(null)
  const [loading, setLoading] = useState(false)
  const runtimeState = useRuntimeStore((s) => s.state)
  const notify = useUIStore((s) => s.notify)

  async function load() {
    setLoading(true)
    try {
      const m = await window.api.testModels()
      setModels(m as Array<unknown>)
    } catch (e) {
      notify(`Failed: ${e}`, 'error')
    }
    setLoading(false)
  }

  return (
    <div className="p-3">
      <button
        className="btn btn-primary mb-3"
        onClick={load}
        disabled={loading || runtimeState.status !== 'running'}
      >
        {loading ? 'Loading...' : 'Fetch Models'}
      </button>
      {models && (
        <pre className="code-block" style={{ fontSize: '11px' }}>
          {JSON.stringify(models, null, 2)}
        </pre>
      )}
    </div>
  )
}

function HealthTab() {
  const [result, setResult] = useState<{ healthy: boolean; detail: unknown } | null>(null)
  const [loading, setLoading] = useState(false)
  const runtimeState = useRuntimeStore((s) => s.state)
  const notify = useUIStore((s) => s.notify)

  async function check() {
    setLoading(true)
    try {
      const r = await window.api.testHealth()
      setResult(r)
    } catch (e) {
      notify(`Failed: ${e}`, 'error')
    }
    setLoading(false)
  }

  return (
    <div className="p-3">
      <button
        className="btn btn-primary mb-3"
        onClick={check}
        disabled={loading || runtimeState.status !== 'running'}
      >
        {loading ? 'Checking...' : 'Check Health'}
      </button>
      {result && (
        <div>
          <div
            className="flex items-center gap-2 mb-3 p-3 card"
            style={{
              borderColor: result.healthy ? 'var(--border-green)' : 'var(--border-red)',
              background: result.healthy ? 'rgba(0,184,118,0.04)' : 'rgba(204,34,0,0.04)'
            }}
          >
            <span
              className="status-dot"
              style={{
                background: result.healthy ? 'var(--accent-green)' : 'var(--accent-red)',
                boxShadow: result.healthy ? 'var(--glow-green)' : 'var(--glow-red)'
              }}
            />
            <span
              className="text-display text-sm font-bold"
              style={{ color: result.healthy ? 'var(--accent-green)' : 'var(--accent-red)' }}
            >
              {result.healthy ? 'HEALTHY' : 'UNHEALTHY'}
            </span>
          </div>
          <pre className="code-block" style={{ fontSize: '11px' }}>
            {JSON.stringify(result.detail, null, 2)}
          </pre>
        </div>
      )}
    </div>
  )
}
