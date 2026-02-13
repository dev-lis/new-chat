import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

export default function CreateRoom() {
  const [roomId, setRoomId] = useState('')
  const navigate = useNavigate()

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const id = roomId.trim()
    if (!id) return
    sessionStorage.setItem('chatRoomId', id)
    navigate(`/chat/${encodeURIComponent(id)}`)
  }

  return (
    <div style={styles.container}>
      <form onSubmit={handleSubmit} style={styles.form}>
        <input
          type="text"
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          placeholder="ID комнаты"
          style={styles.input}
          autoFocus
        />
        <button type="submit" style={styles.button}>
          Создать
        </button>
      </form>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    width: '100%',
    maxWidth: 360,
  },
  input: {
    padding: '14px 18px',
    borderRadius: 10,
    border: '1px solid var(--chat-border)',
    background: 'var(--chat-surface)',
    color: 'var(--chat-text)',
    fontSize: 16,
    outline: 'none',
  },
  button: {
    padding: 14,
    borderRadius: 10,
    border: 'none',
    background: 'var(--chat-accent)',
    color: 'var(--chat-accent-text)',
    fontSize: 16,
    fontWeight: 600,
    cursor: 'pointer',
  },
}
