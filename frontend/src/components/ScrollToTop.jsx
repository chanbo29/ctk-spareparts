import React, { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'

/**
 * Floating "back to top" button. Appears after scrolling down and smoothly
 * scrolls whichever container is scrolled (window or an inner panel) to top.
 */
export default function ScrollToTop({ threshold = 300 }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let ticking = false
    const check = () => {
      ticking = false
      const main = document.querySelector('.app-main')
      const y = Math.max(window.scrollY, main ? main.scrollTop : 0)
      setVisible(y > threshold)
    }
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(check)
    }
    // capture = true so scrolls inside inner containers are also caught
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    check()
    return () => window.removeEventListener('scroll', onScroll, { capture: true })
  }, [threshold])

  const goTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    const main = document.querySelector('.app-main')
    if (main && main.scrollTop > 0) main.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <style>{`
        .scroll-top-btn {
          position: fixed; right: 24px; bottom: 24px; z-index: 40;
          width: 44px; height: 44px; border-radius: 50%; border: none;
          background: #EA6C1F; color: #fff; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 6px 18px rgba(234,108,31,.4);
          opacity: 0; transform: translateY(16px) scale(.9); pointer-events: none;
          transition: opacity .25s ease, transform .25s ease, background .15s ease;
        }
        .scroll-top-btn.show { opacity: 1; transform: none; pointer-events: auto; }
        .scroll-top-btn:hover { background: #d45f17; transform: translateY(-2px); }
        .scroll-top-btn:active { transform: scale(.94); }
        @media (max-width: 768px) {
          .scroll-top-btn { right: 16px; bottom: 16px; width: 42px; height: 42px; }
        }
      `}</style>
      <button
        type="button"
        className={`scroll-top-btn ${visible ? 'show' : ''}`}
        onClick={goTop}
        aria-label="Scroll to top"
        title="Back to top"
        tabIndex={visible ? 0 : -1}
      >
        <ArrowUp size={20} />
      </button>
    </>
  )
}
