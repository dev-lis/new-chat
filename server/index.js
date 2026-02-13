import { WebSocketServer } from 'ws'
import crypto from 'node:crypto'

const PORT = 3001
const HISTORY_PAGE_SIZE = 20
const wss = new WebSocketServer({ port: PORT })

const rooms = new Map()
const roomHistory = new Map()

function getRoom(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map())
  return rooms.get(roomId)
}

function getHistory(roomId) {
  if (!roomHistory.has(roomId)) roomHistory.set(roomId, [])
  return roomHistory.get(roomId)
}

function leaveRoom(roomId, clientId) {
  const room = rooms.get(roomId)
  if (!room) return
  room.delete(clientId)
  if (room.size === 0) {
    rooms.delete(roomId)
    roomHistory.delete(roomId)
  }
}

function broadcastSystem(roomId, text, extra = {}) {
  const room = rooms.get(roomId)
  if (!room) return
  const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  const id = crypto.randomUUID?.() ?? `sys-${Date.now()}-${Math.random().toString(36).slice(2)}`
  const message = { id, type: 'system', text, time, membersCount: room.size, ...extra }
  getHistory(roomId).push(message)
  const payload = JSON.stringify({ type: 'system', ...message })
  for (const [, socket] of room) {
    if (socket.readyState === 1) socket.send(payload)
  }
}

wss.on('connection', (ws) => {
  let currentRoom = null
  let clientId = null

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString())
      if (msg.type === 'join') {
        currentRoom = msg.roomId
        clientId = msg.clientId
        if (!currentRoom || !clientId) return
        const room = getRoom(currentRoom)
        room.set(clientId, ws)
        const history = getHistory(currentRoom)
        const lastPage = history.slice(-HISTORY_PAGE_SIZE)
        const hasMore = history.length > HISTORY_PAGE_SIZE
        ws.send(JSON.stringify({
          type: 'history',
          messages: lastPage,
          membersCount: room.size,
          hasMore,
        }))
        broadcastSystem(currentRoom, 'Участник вошёл в чат', { joinedId: clientId })
      } else if (msg.type === 'loadHistory' && currentRoom && msg.beforeId) {
        const history = getHistory(currentRoom)
        const idx = history.findIndex((m) => m.id === msg.beforeId)
        if (idx <= 0) {
          ws.send(JSON.stringify({ type: 'historyPage', messages: [], hasMore: false }))
        } else {
          const start = Math.max(0, idx - (msg.limit || HISTORY_PAGE_SIZE))
          const page = history.slice(start, idx)
          ws.send(JSON.stringify({
            type: 'historyPage',
            messages: page,
            hasMore: start > 0,
          }))
        }
      } else if (msg.type === 'message' && currentRoom && (msg.text !== undefined || msg.image)) {
        const room = getRoom(currentRoom)
        const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
        const id = crypto.randomUUID?.() ?? `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`
        const message = {
          id,
          text: msg.text != null ? String(msg.text).trim() : undefined,
          image: msg.image || undefined,
          time,
          senderId: clientId,
        }
        getHistory(currentRoom).push(message)
        const payload = JSON.stringify({ type: 'message', ...message })
        for (const [id, socket] of room) {
          if (id !== clientId && socket.readyState === 1) {
            socket.send(payload)
          }
        }
      }
    } catch (_) {}
  })

  ws.on('close', () => {
    if (currentRoom && clientId) {
      leaveRoom(currentRoom, clientId)
      broadcastSystem(currentRoom, 'Участник вышел из чата')
    }
  })
})

console.log(`WebSocket server: ws://localhost:${PORT}`)
