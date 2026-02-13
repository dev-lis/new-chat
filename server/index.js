import { WebSocketServer } from 'ws'
import crypto from 'node:crypto'

const PORT = 3001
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
        // Отправляем новому пользователю все сообщения, отправленные в чат до его подключения
        const history = getHistory(currentRoom)
        ws.send(JSON.stringify({ type: 'history', messages: history.slice() }))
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
    if (currentRoom && clientId) leaveRoom(currentRoom, clientId)
  })
})

console.log(`WebSocket server: ws://localhost:${PORT}`)
