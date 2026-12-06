import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { db } from './db'
import { BASE_FOODS } from './lib/baseFoods'
import App from './App'
import { applyPendingOnStart } from './lib/updater'
import './styles.css'

// Grunddatenbank beim allerersten Start anlegen
db.on('populate', (tx) => {
  tx.table('foods').bulkAdd(BASE_FOODS)
})

// Fertig geladenes Update zuerst einspielen (dauert nur einen Augenblick), sonst normal starten
let started = false
const start = () => {
  if (started) return
  started = true
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
// Nie länger als nötig warten – notfalls einfach normal starten
const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), 1500))
Promise.race([applyPendingOnStart(), timeout]).then((reloading) => {
  if (reloading) setTimeout(start, 4000) // falls der Neustart ausbleibt
  else start()
})
