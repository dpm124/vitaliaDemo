import { createContext, useContext, useState, type ReactNode } from 'react'
import { thisMonth } from '../../core/format'

interface View {
  month: string
  setMonth: (m: string) => void
  economyId: string
  setEconomyId: (id: string) => void
}
const Ctx = createContext<View | null>(null)

function remembered(k: string, def: string) {
  try {
    return localStorage.getItem('econom:view:' + k) ?? def
  } catch {
    return def
  }
}
function remember(k: string, v: string) {
  try {
    localStorage.setItem('econom:view:' + k, v)
  } catch {
    /* sin almacenamiento */
  }
}

export function ViewProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState(thisMonth())
  const [economyId, setEco] = useState(remembered('economy', 'all'))
  const setEconomyId = (id: string) => {
    setEco(id)
    remember('economy', id)
  }
  return <Ctx.Provider value={{ month, setMonth, economyId, setEconomyId }}>{children}</Ctx.Provider>
}
export function useView() {
  const v = useContext(Ctx)
  if (!v) throw new Error('ViewProvider missing')
  return v
}
