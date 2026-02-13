import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

const WS_URL = 'ws://localhost:3001'

const SESSION_ID_KEY = 'chatSessionId'

function getSessionId(): string {
  let id = sessionStorage.getItem(SESSION_ID_KEY)
  if (!id) {
    id = crypto.randomUUID()
    sessionStorage.setItem(SESSION_ID_KEY, id)
  }
  return id
}

interface Quote {
  id: string
  text: string
}

interface Message {
  id: string
  text?: string
  image?: string
  isOwn: boolean
  time: string
  type?: 'user' | 'system'
  joinedId?: string
  quote?: Quote
}

export default function Chat() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [connected, setConnected] = useState(false)
  const [membersCount, setMembersCount] = useState<number | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const clientIdRef = useRef(getSessionId())
  const fileInputRef = useRef<HTMLInputElement>(null)
  const scrollRestoreRef = useRef<{ height: number; top: number } | null>(null)
  const isInitialLoadRef = useRef(true)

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
        if (data.type === 'history' && Array.isArray(data.messages)) {
          const myId = clientIdRef.current
          if (typeof data.membersCount === 'number') setMembersCount(data.membersCount)
          setHasMore(data.hasMore ?? false)
          setMessages(data.messages.map((m) => (m.type === 'system'
            ? { id: m.id, text: m.text, time: m.time, isOwn: false, type: 'system' as const, joinedId: m.joinedId }
            : {
                id: m.id,
                text: m.text,
                image: m.image,
                isOwn: m.senderId === myId,
                time: m.time,
                type: 'user' as const,
                quote: m.quote,
              })))
        } else if (data.type === 'historyPage' && Array.isArray(data.messages)) {
          const el = listRef.current
          if (el) scrollRestoreRef.current = { height: el.scrollHeight, top: el.scrollTop }
          const myId = clientIdRef.current
          const prepended = data.messages.map((m) => (m.type === 'system'
            ? { id: m.id, text: m.text, time: m.time, isOwn: false, type: 'system' as const, joinedId: m.joinedId }
            : {
                id: m.id,
                text: m.text,
                image: m.image,
                isOwn: m.senderId === myId,
                time: m.time,
                type: 'user' as const,
                quote: m.quote,
              }))
          setMessages((prev) => [...prepended, ...prev])
          setHasMore(data.hasMore ?? false)
          setLoadingMore(false)
        } else if (data.type === 'system') {
          if (typeof data.membersCount === 'number') setMembersCount(data.membersCount)
          setMessages((prev) => [...prev, {
            id: data.id,
            text: data.text,
            time: data.time,
            isOwn: false,
            type: 'system',
            joinedId: data.joinedId,
          }])
        } else if (data.type === 'message') {
          setMessages((prev) => [...prev, {
            id: data.id,
            text: data.text,
            image: data.image,
            isOwn: data.senderId === clientIdRef.current,
            time: data.time,
            quote: data.quote,
          }])
        }
      } catch (_) {}
    }

    return () => {
      ws.close()
      wsRef.current = null
    }
  }, [decodedRoomId])

  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    if (scrollRestoreRef.current) {
      const { height, top } = scrollRestoreRef.current
      el.scrollTop = el.scrollHeight - height + top
      scrollRestoreRef.current = null
    } else {
      if (isInitialLoadRef.current) isInitialLoadRef.current = false
      const scrollToBottom = () => {
        el.scrollTop = el.scrollHeight
      }
      scrollToBottom()
      requestAnimationFrame(scrollToBottom)
    }
  }, [messages])

  const timeStr = () => new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

  function sendMessage(e: React.FormEvent) {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    const id = crypto.randomUUID()
    setMessages((prev) => [...prev, { id, text, isOwn: true, time: timeStr() }])
    setInput('')
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'message', text, clientId: clientIdRef.current }))
    }
  }

  async function sendImage(file: File) {
    const MAX_SIZE = 10 * 1024 * 1024
    const MAX_WIDTH = 1200
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowed.includes(file.type) || file.size > MAX_SIZE) return
    return new Promise<string>((resolve, reject) => {
      const img = new Image()
      const url = URL.createObjectURL(file)
      img.onload = () => {
        URL.revokeObjectURL(url)
        const canvas = document.createElement('canvas')
        let { width, height } = img
        if (width > MAX_WIDTH) {
          height = (height * MAX_WIDTH) / width
          width = MAX_WIDTH
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(img, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
        resolve(dataUrl)
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error('Invalid image'))
      }
      img.src = url
    })
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    try {
      const dataUrl = await sendImage(file)
      const id = crypto.randomUUID()
      const time = timeStr()
      setMessages((prev) => [...prev, { id, image: dataUrl, isOwn: true, time }])
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'message',
          image: dataUrl,
          clientId: clientIdRef.current,
        }))
      }
    } catch (_) {}
  }

  function loadMore() {
    if (loadingMore || !hasMore || messages.length === 0) return
    const oldestId = messages[0].id
    setLoadingMore(true)
    wsRef.current?.send(JSON.stringify({
      type: 'loadHistory',
      beforeId: oldestId,
      limit: 20,
    }))
  }

  function leaveRoom() {
    sessionStorage.removeItem('chatRoomId')
    navigate('/')
  }

  return (
    <div style={styles.wrapper}>
      <header style={styles.header}>
        <span style={styles.roomId}>Комната: {decodedRoomId}</span>
        {membersCount != null && (
          <span style={{ ...styles.roomId, marginLeft: 12 }}>
            Участников: {membersCount}
          </span>
        )}
        <span style={{ ...styles.roomId, marginLeft: 12, opacity: connected ? 1 : 0.5 }}>
          {connected ? '● подключено' : '○ отключено'}
        </span>
        <button type="button" onClick={leaveRoom} style={styles.leaveBtn}>
          Выйти
        </button>
      </header>

      <div ref={listRef} style={styles.messages}>
        <div style={styles.messagesInner}>
        {hasMore && (
          <div style={styles.loadMoreWrap}>
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              style={styles.loadMoreBtn}
            >
              {loadingMore ? 'Загрузка…' : 'Загрузить ещё'}
            </button>
          </div>
        )}
        {messages.length === 0 && !loadingMore && (
          <div style={styles.empty}>Пока нет сообщений. Напишите первым.</div>
        )}
        {messages.map((m) =>
          m.type === 'system' ? (
            <div key={m.id} style={styles.systemMessage}>
              <span style={styles.systemText}>
                {m.joinedId === clientIdRef.current && m.text === 'Участник вошёл в чат'
                  ? 'Вы вошли в чат'
                  : m.text}
              </span>
              <span style={styles.systemTime}>{m.time}</span>
            </div>
          ) : (
            <div
              key={m.id}
              style={{
                ...styles.message,
                ...(m.isOwn ? styles.messageOwn : styles.messageOther),
              }}
            >
              {m.quote && (
                <div style={styles.quoteBlock}>
                  <span style={styles.quoteText}>{m.quote.text}</span>
                </div>
              )}
              {m.image && (
                <a href={m.image} target="_blank" rel="noopener noreferrer" style={styles.imageLink} title="Открыть в полном размере">
                  <img src={m.image} alt="" style={styles.image} />
                </a>
              )}
              {m.text && <span style={styles.messageText}>{m.text}</span>}
              <span style={styles.messageTime}>{m.time}</span>
            </div>
          )
        )}
        </div>
      </div>

      <form onSubmit={sendMessage} style={styles.form}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={onFileChange}
          style={{ display: 'none' }}
          aria-label="Выбрать фото"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={styles.photoBtn}
          title="Отправить фото"
        >
          📷
        </button>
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
    height: '100vh',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid var(--chat-border)',
    background: 'var(--chat-surface)',
  },
  roomId: {
    fontSize: 14,
    color: 'var(--chat-text-muted)',
  },
  leaveBtn: {
    marginLeft: 'auto',
    padding: '8px 16px',
    borderRadius: 8,
    border: '1px solid var(--chat-border-strong)',
    background: 'transparent',
    color: 'var(--chat-text-muted)',
    fontSize: 14,
    cursor: 'pointer',
  },
  messages: {
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    padding: 20,
  },
  messagesInner: {
    minHeight: '100%',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    gap: 12,
  },
  empty: {
    color: 'var(--chat-text-dim)',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  loadMoreWrap: {
    display: 'flex',
    justifyContent: 'center',
    paddingBottom: 12,
  },
  loadMoreBtn: {
    padding: '8px 20px',
    borderRadius: 8,
    border: '1px solid var(--chat-border)',
    background: 'var(--chat-surface)',
    color: 'var(--chat-text-muted)',
    fontSize: 14,
    cursor: 'pointer',
  },
  quoteBlock: {
    borderLeft: '3px solid var(--chat-accent)',
    paddingLeft: 8,
    marginBottom: 8,
    opacity: 0.9,
  },
  quoteText: {
    fontSize: 13,
    color: 'var(--chat-text-muted)',
    display: 'block',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: 280,
  },
  systemMessage: {
    alignSelf: 'center',
    textAlign: 'center',
    padding: '6px 12px',
  },
  systemText: {
    display: 'block',
    fontSize: 13,
    color: 'var(--chat-text-dim)',
    fontStyle: 'italic',
  },
  systemTime: {
    fontSize: 11,
    color: 'var(--chat-text-dimmer)',
    marginLeft: 8,
  },
  message: {
    maxWidth: '80%',
    padding: '10px 14px',
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  messageOwn: {
    alignSelf: 'flex-end',
    background: 'var(--chat-accent)',
    color: 'var(--chat-accent-text)',
  },
  messageOther: {
    background: 'var(--chat-message-other)',
  },
  imageLink: {
    display: 'block',
    marginBottom: 4,
  },
  image: {
    maxWidth: '100%',
    maxHeight: 320,
    borderRadius: 8,
    display: 'block',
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
    flexShrink: 0,
    display: 'flex',
    gap: 12,
    padding: 16,
    borderTop: '1px solid var(--chat-border)',
    background: 'var(--chat-surface)',
  },
  photoBtn: {
    padding: '12px 14px',
    borderRadius: 10,
    border: '1px solid var(--chat-border)',
    background: 'var(--chat-message-other)',
    color: 'var(--chat-text)',
    fontSize: 18,
    cursor: 'pointer',
    lineHeight: 1,
  },
  input: {
    flex: 1,
    padding: '12px 16px',
    borderRadius: 10,
    border: '1px solid var(--chat-border)',
    background: 'var(--chat-bg)',
    color: 'var(--chat-text)',
    fontSize: 15,
    outline: 'none',
  },
  sendBtn: {
    padding: '12px 20px',
    borderRadius: 10,
    border: 'none',
    background: 'var(--chat-accent)',
    color: 'var(--chat-accent-text)',
    fontWeight: 600,
    cursor: 'pointer',
  },
}
