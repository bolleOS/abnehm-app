import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { db } from './db'
import { BASE_FOODS } from './lib/baseFoods'
import App from './App'
import './styles.css'

// Grunddatenbank beim allerersten Start anlegen
db.on('populate', (tx) => {
  tx.table('foods').bulkAdd(BASE_FOODS)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
