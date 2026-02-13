import { Routes, Route } from 'react-router-dom'
import CreateRoom from './screens/CreateRoom'
import Chat from './screens/Chat'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CreateRoom />} />
      <Route path="/chat/:roomId" element={<Chat />} />
    </Routes>
  )
}
