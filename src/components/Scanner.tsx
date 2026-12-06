import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { motion } from 'motion/react'
import { Flashlight, FlashlightOff, Keyboard, X } from 'lucide-react'
import { haptic, isNative, pushBack } from '../lib/native'

/**
 * Öffnet den Barcode-Scanner im App-Design und liefert den Code (oder null bei Abbruch).
 * Android: Live-Kamera hinter der WebView (ML Kit). Browser: manuelle Eingabe.
 */
export function openScanner(): Promise<string | null> {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const done = (code: string | null) => {
      root.unmount()
      host.remove()
      resolve(code)
    }
    root.render(<ScannerView onDone={done} />)
  })
}

function ScannerView({ onDone }: { onDone: (code: string | null) => void }) {
  const [manual, setManual] = useState(!isNative)
  const [code, setCode] = useState('')
  const [torch, setTorch] = useState(false)
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const finished = useRef(false)

  const finish = (c: string | null) => {
    if (finished.current) return
    finished.current = true
    stop().finally(() => onDone(c))
  }

  useEffect(() => pushBack(() => finish(null)), [])

  useEffect(() => {
    if (!isNative || manual) return
    let cancelled = false
    ;(async () => {
      try {
        const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
        const perm = await BarcodeScanner.requestPermissions()
        if (perm.camera !== 'granted' && perm.camera !== 'limited') {
          setError('Ohne Kamera-Erlaubnis kann ich nicht scannen. Du kannst die Nummer unter dem Barcode auch eintippen.')
          setManual(true)
          return
        }
        if (cancelled) return
        document.body.classList.add('scanner-active')
        document.documentElement.classList.add('scanner-bg')
        await BarcodeScanner.addListener('barcodesScanned', (e) => {
          const v = e.barcodes[0]?.rawValue
          if (v) {
            haptic('success')
            finish(v)
          }
        })
        await BarcodeScanner.startScan({
          formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE, BarcodeFormat.Code128],
        })
        setTorchAvailable((await BarcodeScanner.isTorchAvailable()).available)
      } catch (e) {
        document.body.classList.remove('scanner-active')
        document.documentElement.classList.remove('scanner-bg')
        setError(e instanceof Error ? e.message : 'Kamera konnte nicht gestartet werden')
        setManual(true)
      }
    })()
    return () => { cancelled = true }
  }, [manual])

  const toggleTorch = async () => {
    const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')
    await BarcodeScanner.toggleTorch()
    setTorch((t) => !t)
    haptic('light')
  }

  const switchToManual = async () => {
    await stop()
    setManual(true)
  }

  if (manual) {
    return (
      <motion.div className="backdrop" style={{ zIndex: 100 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => finish(null)}>
        <motion.div className="sheet" initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 40 }} onClick={(e) => e.stopPropagation()}>
          <div className="grabber" />
          <div className="stack">
            <h2>Barcode eingeben</h2>
            {error && <div className="small" style={{ color: 'var(--warn)' }}>{error}</div>}
            {!isNative && !error && <div className="small muted">Der Kamera-Scanner läuft in der Android-App. Hier kannst du die Nummer unter dem Barcode eintippen.</div>}
            <input className="input big num" inputMode="numeric" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="4001234567890" />
            <button className="btn primary block" disabled={code.length < 6} onClick={() => finish(code)}>Produkt suchen</button>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  return (
    <div className="scanner">
      <div className="top">
        <button className="icon-btn round glass-btn" onClick={() => finish(null)} aria-label="Schließen"><X size={22} /></button>
        <span className="badge glass-btn" style={{ padding: '7px 12px', fontSize: '0.8rem' }}>Barcode scannen</span>
        {torchAvailable ? (
          <button className="icon-btn round glass-btn" onClick={toggleTorch} aria-label="Taschenlampe">{torch ? <FlashlightOff size={20} /> : <Flashlight size={20} />}</button>
        ) : <span style={{ width: 42 }} />}
      </div>
      <motion.div className="frame" initial={{ scale: 1.15, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
        <span className="corner c1" /><span className="corner c2" /><span className="corner c3" /><span className="corner c4" />
        <div className="laser" />
      </motion.div>
      <div className="bottom">
        <div className="small center" style={{ color: '#fff', textShadow: '0 1px 8px rgba(0,0,0,0.8)', fontWeight: 600 }}>Halte den Barcode in den Rahmen. Der Scan passiert automatisch.</div>
        <button className="btn glass-btn" onClick={switchToManual}><Keyboard size={18} /> Nummer eintippen</button>
      </div>
    </div>
  )
}

async function stop() {
  document.body.classList.remove('scanner-active')
  document.documentElement.classList.remove('scanner-bg')
  if (!isNative) return
  try {
    const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning')
    await BarcodeScanner.removeAllListeners()
    await BarcodeScanner.stopScan()
  } catch {
    /* schon gestoppt */
  }
}
