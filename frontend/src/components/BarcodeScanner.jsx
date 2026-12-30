import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Camera, CheckCircle2, AlertCircle, Loader2, RefreshCw, Keyboard, ImagePlus } from 'lucide-react'

const WANTED_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code']

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 1000
    gain.gain.value = 0.08
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.09)
    osc.onended = () => ctx.close()
  } catch { /* sound is optional */ }
  try { navigator.vibrate?.(50) } catch { /* optional */ }
}

/** Read a barcode out of a photo (works on plain http:// pages, where the live camera is blocked). */
async function decodePhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image()
      im.onload = () => resolve(im)
      im.onerror = () => reject(new Error('Could not open the photo.'))
      im.src = url
    })
    // Phone photos are huge; try a few sizes because decoders prefer different scales.
    const tries = [[1600, 0], [1000, 0], [2400, 0], [1600, 90], [1000, 90]] // [longest side, rotation]
    for (const [maxSide, rotate] of tries) {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
      const w = Math.round(img.naturalWidth * scale)
      const h = Math.round(img.naturalHeight * scale)
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (rotate === 90) {
        canvas.width = h
        canvas.height = w
        ctx.translate(h, 0)
        ctx.rotate(Math.PI / 2)
      } else {
        canvas.width = w
        canvas.height = h
      }
      ctx.drawImage(img, 0, 0, w, h)

      if ('BarcodeDetector' in window) {
        try {
          const detector = new window.BarcodeDetector()
          const found = await detector.detect(canvas)
          if (found.length) return found[0].rawValue
        } catch { /* fall through to the JS decoder */ }
      }
      try {
        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ])
        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF,
          BarcodeFormat.CODABAR, BarcodeFormat.QR_CODE,
        ])
        hints.set(DecodeHintType.TRY_HARDER, true)
        const result = new BrowserMultiFormatReader(hints).decodeFromCanvas(canvas)
        if (result) return result.getText()
      } catch { /* not found at this size, try the next one */ }
    }
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

function explain(err) {
  if (!window.isSecureContext) {
    return 'Camera scanning needs a secure page (https://). It works on localhost, but not on a plain http:// network address.'
  }
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was blocked. Allow camera access for this site in your browser settings, then try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found on this device.'
    case 'NotReadableError':
      return 'The camera is being used by another app. Close it and try again.'
    default:
      return err?.message ? `Could not start the camera: ${err.message}` : 'Could not start the camera.'
  }
}

/**
 * Camera barcode scanner in a popup. Also has a box for typing a code (or using a USB/Bluetooth hand scanner).
 *
 * onScan(code) may return (or resolve to) { ok, message } which is shown under the camera.
 * continuous=false closes after a successful scan; continuous=true keeps scanning (for adding many items).
 */
export default function BarcodeScanner({ open, onClose, onScan, title = 'Scan barcode', continuous = false, accent = '#EA6C1F' }) {
  const videoRef = useRef(null)
  const last = useRef({ code: '', t: 0 })
  const busy = useRef(false)
  const feedbackTimer = useRef(null)
  const onScanRef = useRef(onScan)
  const onCloseRef = useRef(onClose)
  onScanRef.current = onScan
  onCloseRef.current = onClose

  const [status, setStatus] = useState('starting') // starting | scanning | error
  const [error, setError] = useState('')
  const [facing, setFacing] = useState('environment')
  const [feedback, setFeedback] = useState(null)
  const [manual, setManual] = useState('')
  const [reading, setReading] = useState(false)
  const photoRef = useRef(null)

  const showFeedback = (fb) => {
    setFeedback(fb)
    clearTimeout(feedbackTimer.current)
    feedbackTimer.current = setTimeout(() => setFeedback(null), 2600)
  }

  const handleCode = async (raw, { force = false } = {}) => {
    const code = String(raw || '').trim()
    if (!code || busy.current) return
    const now = Date.now()
    if (!force && last.current.code === code && now - last.current.t < 2000) return
    last.current = { code, t: now }
    busy.current = true
    beep()
    try {
      const res = await onScanRef.current(code)
      const fb = res && typeof res === 'object' ? res : { ok: true, message: code }
      showFeedback(fb)
      if (!continuous && fb.ok !== false) onCloseRef.current()
    } catch {
      showFeedback({ ok: false, message: 'Could not look up this code. Please try again.' })
    } finally {
      busy.current = false
    }
  }
  const handleCodeRef = useRef(handleCode)
  handleCodeRef.current = handleCode

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    let stop = () => {}
    setStatus('starting')
    setError('')
    setFeedback(null)
    setManual('')
    last.current = { code: '', t: 0 }

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
        throw Object.assign(new Error('insecure'), { name: 'SecurityError' })
      }
      const video = videoRef.current
      if (!video) return

      if ('BarcodeDetector' in window) {
        // Built-in detector (Chrome / Edge / Android): fastest and most accurate.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return }
        video.srcObject = stream
        await video.play().catch(() => {})
        let formats = WANTED_FORMATS
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats()
          formats = WANTED_FORMATS.filter((f) => supported.includes(f))
        } catch { /* use the default list */ }
        const detector = new window.BarcodeDetector({ formats })
        const timer = setInterval(async () => {
          if (video.readyState < 2) return
          try {
            const found = await detector.detect(video)
            if (found.length) handleCodeRef.current(found[0].rawValue)
          } catch { /* frame not ready */ }
        }, 150)
        stop = () => {
          clearInterval(timer)
          stream.getTracks().forEach((t) => t.stop())
          video.srcObject = null
        }
      } else {
        // Other browsers (Safari / Firefox): decode in JavaScript.
        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ])
        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF,
          BarcodeFormat.CODABAR, BarcodeFormat.QR_CODE,
        ])
        hints.set(DecodeHintType.TRY_HARDER, true)
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 })
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: facing } }, audio: false },
          video,
          (result) => { if (result) handleCodeRef.current(result.getText()) },
        )
        if (cancelled) { controls.stop(); return }
        stop = () => controls.stop()
      }
      if (!cancelled) setStatus('scanning')
    }

    start().catch((err) => {
      if (cancelled) return
      setError(explain(err))
      setStatus('error')
    })

    return () => {
      cancelled = true
      stop()
      clearTimeout(feedbackTimer.current)
    }
  }, [open, facing])

  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // lets the same photo be chosen again
    if (!file) return
    setReading(true)
    try {
      const code = await decodePhoto(file)
      if (code) await handleCode(code, { force: true })
      else showFeedback({ ok: false, message: "Couldn't read a barcode in that photo. Get closer, keep it flat and sharp, then try again." })
    } catch (err) {
      showFeedback({ ok: false, message: err?.message || "Couldn't read that photo." })
    } finally {
      setReading(false)
    }
  }

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  const submitManual = (e) => {
    e.preventDefault()
    e.stopPropagation()
    const v = manual
    setManual('')
    handleCode(v, { force: true })
  }

  return createPortal(
    <div className="bcs-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <style>{`
        .bcs-backdrop { position: fixed; inset: 0; z-index: 5000; background: rgba(20,24,48,.55); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; animation: bcsFade .18s ease-out; }
        @keyframes bcsFade { from { opacity: 0; } to { opacity: 1; } }
        .bcs-card { width: 100%; max-width: 440px; background: #fff; border-radius: 18px; box-shadow: 0 24px 60px rgba(20,24,48,.35); overflow: hidden; animation: bcsUp .22s cubic-bezier(.2,.8,.3,1); }
        @keyframes bcsUp { from { transform: translateY(14px) scale(.98); opacity: 0; } to { transform: none; opacity: 1; } }
        .bcs-head { display: flex; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid #eceef5; }
        .bcs-head-icon { width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; color: #fff; flex-shrink: 0; }
        .bcs-head h3 { margin: 0; font-size: 15px; color: #2B3467; }
        .bcs-head p { margin: 1px 0 0; font-size: 12px; color: #8a90a6; }
        .bcs-head-text { flex: 1; min-width: 0; }
        .bcs-icon-btn { border: none; background: #F1F2F8; color: #2B3467; width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
        .bcs-icon-btn:hover { background: #e4e6f2; }
        .bcs-view { position: relative; background: #0e1228; aspect-ratio: 4 / 3; overflow: hidden; }
        .bcs-view video { width: 100%; height: 100%; object-fit: cover; display: block; }
        .bcs-frame { position: absolute; left: 12%; right: 12%; top: 26%; bottom: 26%; pointer-events: none; }
        .bcs-frame i { position: absolute; width: 26px; height: 26px; border: 3px solid var(--bcs-accent); }
        .bcs-frame i:nth-child(1) { top: 0; left: 0; border-right: 0; border-bottom: 0; border-top-left-radius: 8px; }
        .bcs-frame i:nth-child(2) { top: 0; right: 0; border-left: 0; border-bottom: 0; border-top-right-radius: 8px; }
        .bcs-frame i:nth-child(3) { bottom: 0; left: 0; border-right: 0; border-top: 0; border-bottom-left-radius: 8px; }
        .bcs-frame i:nth-child(4) { bottom: 0; right: 0; border-left: 0; border-top: 0; border-bottom-right-radius: 8px; }
        .bcs-laser { position: absolute; left: 4%; right: 4%; height: 2px; background: var(--bcs-accent); box-shadow: 0 0 10px var(--bcs-accent); top: 8%; animation: bcsLaser 1.8s ease-in-out infinite alternate; }
        @keyframes bcsLaser { from { top: 8%; } to { top: 92%; } }
        .bcs-overlay { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: #fff; text-align: center; padding: 22px; font-size: 13.5px; line-height: 1.5; background: rgba(14,18,40,.82); }
        .bcs-overlay svg { opacity: .9; }
        .bcs-retry { margin-top: 4px; border: none; background: #fff; color: #2B3467; font-weight: 700; font-size: 13px; padding: 8px 16px; border-radius: 10px; cursor: pointer; }
        .bcs-spin { animation: bcsSpin 1s linear infinite; }
        @keyframes bcsSpin { to { transform: rotate(360deg); } }
        .bcs-feedback { position: absolute; left: 12px; right: 12px; bottom: 12px; display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 12px; font-size: 13px; font-weight: 600; color: #fff; animation: bcsUp .18s ease-out; }
        .bcs-feedback.ok { background: rgba(30,158,87,.95); }
        .bcs-feedback.bad { background: rgba(224,69,58,.95); }
        .bcs-feedback span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bcs-inline-feedback { display: flex; align-items: center; gap: 8px; margin: 12px 16px 0; padding: 10px 12px; border-radius: 12px; font-size: 13px; font-weight: 600; color: #fff; }
        .bcs-inline-feedback.ok { background: #1E9E57; }
        .bcs-inline-feedback.bad { background: #E0453A; }
        .bcs-photo-row { padding: 12px 16px 0; }
        .bcs-photo-btn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1.5px solid var(--bcs-accent); background: #fff; color: var(--bcs-accent); font-weight: 700; font-size: 13.5px; padding: 11px; border-radius: 10px; cursor: pointer; font-family: inherit; }
        .bcs-photo-btn:disabled { opacity: .6; cursor: default; }
        .bcs-retry:disabled { opacity: .6; }
        .bcs-manual { padding: 14px 16px 16px; }
        .bcs-manual label { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #8a90a6; margin-bottom: 7px; font-weight: 600; }
        .bcs-manual-row { display: flex; gap: 8px; }
        .bcs-manual input { flex: 1; min-width: 0; border: 1.5px solid #E3E6EE; border-radius: 10px; padding: 10px 12px; font-size: 16px; outline: none; }
        .bcs-manual input:focus { border-color: var(--bcs-accent); }
        .bcs-manual button { border: none; color: #fff; font-weight: 700; font-size: 13px; padding: 0 16px; border-radius: 10px; cursor: pointer; background: var(--bcs-accent); }
        .bcs-manual button:disabled { opacity: .5; cursor: default; }
        @media (max-width: 480px) { .bcs-card { max-width: 100%; } }
      `}</style>
      <div className="bcs-card" style={{ '--bcs-accent': accent }} role="dialog" aria-label={title}>
        <div className="bcs-head">
          <div className="bcs-head-icon" style={{ background: accent }}><Camera size={17} /></div>
          <div className="bcs-head-text">
            <h3>{title}</h3>
            <p>{status === 'error' ? 'Take a photo of the barcode, or type it' : continuous ? 'Keep scanning — each code is added automatically' : 'Point the camera at the barcode'}</p>
          </div>
          {status !== 'error' && (
            <button type="button" className="bcs-icon-btn" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))} title="Switch camera">
              <RefreshCw size={15} />
            </button>
          )}
          <button type="button" className="bcs-icon-btn" onClick={onClose} title="Close"><X size={16} /></button>
        </div>

        {status === 'error' ? (
          feedback && (
            <div className={`bcs-inline-feedback ${feedback.ok === false ? 'bad' : 'ok'}`}>
              {feedback.ok === false ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
              <span>{feedback.message}</span>
            </div>
          )
        ) : (
        <div className="bcs-view">
          <video ref={videoRef} playsInline muted autoPlay />
          {status === 'scanning' && (
            <>
              <div className="bcs-frame"><i /><i /><i /><i /></div>
              <div className="bcs-laser" />
            </>
          )}
          {status === 'starting' && (
            <div className="bcs-overlay"><Loader2 size={26} className="bcs-spin" /><div>Starting camera…<br />Allow camera access if your browser asks.</div></div>
          )}
          {feedback && (
            <div className={`bcs-feedback ${feedback.ok === false ? 'bad' : 'ok'}`}>
              {feedback.ok === false ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>
        )}

        <input ref={photoRef} type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
        <div className="bcs-photo-row">
          <button type="button" className="bcs-photo-btn" onClick={() => photoRef.current?.click()} disabled={reading}>
            {reading ? <Loader2 size={15} className="bcs-spin" /> : <ImagePlus size={15} />}
            {reading ? 'Reading photo…' : 'Take a photo of the barcode'}
          </button>
        </div>

        <form className="bcs-manual" onSubmit={submitManual}>
          <label><Keyboard size={13} /> Or type the barcode / use a hand scanner</label>
          <div className="bcs-manual-row">
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Barcode…"
              inputMode="text"
              autoComplete="off"
              autoFocus={typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches}
            />
            <button type="submit" disabled={!manual.trim()}>Add</button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
