import { useEffect, useState } from 'react'
import { localISODate } from './dates'

/** The guest's local calendar date, kept current across midnight and tab switches. */
export function useToday(): string {
  const [today, setToday] = useState(() => localISODate())
  useEffect(() => {
    const tick = () => setToday(localISODate())
    const id = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}
