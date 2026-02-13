import { useState, useRef, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

const WS_URL = 'ws://localhost:3001'

interface Message {
  id: string
  text: string
  isOwn: boolean
  time: string
}

export default function Chat() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [connected, setConnected] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const clientIdRef = useRef(crypto.randomUUID())

  const decodedRoomId = roomId ? decodeURIComponent(roomId) : ''

  useEffect(() => {
    const allowedRoom = sessionStorage.getItem('chatRoomId')
    if (allowedRoom !== decodedRoomId) {
      navigate('/', { replace: true })
      return
    }
  }, [decodedRoomId, navigate])

  useEffect(() => {
    if (!decodedRoomId) return
    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      ws.send(JSON.stringify({
        type: 'join',
        roomId: decodedRoomId,
        clientId: clientIdRef.current,
      }))
    }

    ws.onclose = () => setConnected(false)
    ws.onerror = () => setConnected(false)

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'message') {
          setMessages((prev) => [...prev, {
            id: data.id,
            text: data.text,
            isOwn: false,
            time: data.time,
          }])
        }
      } catch (_) {}
    }

    return () => {
      ws.close()
      wsRef.current = null
    }
  }, [decodedRoomId])

  useEffect(() => {
    listRef.current?.scrollTo(0, listRef.current.scrollHeight)
  }, [messages])

  function sendMessage(e: React.FormEvent) {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    const id = crypto.randomUUID()
    setMessages((prev) => [...prev, { id, text, isOwn: true, time }])
    setInput('')
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'message', text, clientId: clientIdRef.current }))
    }
  }

  return (
    <div style={styles.wrapper}>
      <header style={styles.header}>
        <span style={styles.roomId}>Комната: {decodedRoomId}</span>
        <span style={{ ...styles.roomId, marginLeft: 12, opacity: connected ? 1 : 0.5 }}>
          {connected ? '● подключено' : '○ отключено'}
        </span>
      </header>

      <div ref={listRef} style={styles.messages}>
        {messages.length === 0 && (
          <div style={styles.empty}>Пока нет сообщений. Напишите первым.</div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              ...styles.message,
              ...(m.isOwn ? styles.messageOwn : styles.messageOther),
            }}
          >
            <span style={styles.messageText}>{m.text}</span>
            <span style={styles.messageTime}>{m.time}</span>
          </div>
        ))}
      </div>

      <form onSubmit={sendMessage} style={styles.form}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Сообщение..."
          style={styles.input}
        />
        <button type="submit" style={styles.sendBtn}>
          Отправить
        </button>
      </form>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    padding: '16px 20px',
    borderBottom: '1px solid #27272a',
    background: '#18181b',
  },
  roomId: {
    fontSize: 14,
    color: '#a1a1aa',
  },
  messages: {
    flex: 1,
    overflow: 'auto',
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  empty: {
    color: '#71717a',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  message: {
    maxWidth: '80%',
    padding: '10px 14px',
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  messageOwn: {
    alignSelf: 'flex-end',
    background: '#3b82f6',
    color: '#fff',
  },
  messageOther: {
    background: '#27272a',
  },
  messageText: {
    display: 'block',
    marginBottom: 4,
  },
  messageTime: {
    fontSize: 11,
    opacity: 0.8,
  },
  form: {
    display: 'flex',
    gap: 12,
    padding: 16,
    borderTop: '1px solid #27272a',
    background: '#18181b',
  },
  input: {
    flex: 1,
    padding: '12px 16px',
    borderRadius: 10,
    border: '1px solid #27272a',
    background: '#0f0f12',
    color: '#e4e4e7',
    fontSize: 15,
    outline: 'none',
  },
  sendBtn: {
    padding: '12px 20px',
    borderRadius: 10,
    border: 'none',
    background: '#3b82f6',
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer',
  },
}
