import { Toaster } from './components/Toaster'
import { BoardScreen } from './features/board/BoardScreen'
import { GuestGate } from './features/session/GuestGate'

export default function App() {
  return (
    <Toaster>
      <GuestGate>{(api, guest) => <BoardScreen key={guest.userId} api={api} guest={guest} />}</GuestGate>
    </Toaster>
  )
}
