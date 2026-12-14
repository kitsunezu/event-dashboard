import { useEffect, useRef } from 'react'

const TRACK_INSET = 8
const MIN_THUMB_SIZE = 28
const HIDE_DELAY = 700

export function CustomScrollbar() {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const thumbRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let animationFrame: number | null = null
    let hideTimer: number | undefined

    const updateMetrics = () => {
      if (animationFrame !== null) return

      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null
        const root = rootRef.current
        const thumb = thumbRef.current
        if (!root || !thumb) return

        const scrollingElement = document.scrollingElement ?? document.documentElement
        const viewportHeight = scrollingElement.clientHeight
        const scrollHeight = scrollingElement.scrollHeight
        const scrollRange = Math.max(0, scrollHeight - viewportHeight)

        if (scrollRange === 0) {
          root.hidden = true
          root.classList.remove('is-visible')
          return
        }

        const trackHeight = Math.max(1, viewportHeight - TRACK_INSET * 2)
        const thumbSize = Math.min(
          trackHeight,
          Math.max(MIN_THUMB_SIZE, trackHeight * viewportHeight / scrollHeight),
        )
        const scrollTop = Math.min(scrollRange, Math.max(0, scrollingElement.scrollTop))
        const thumbOffset = (trackHeight - thumbSize) * scrollTop / scrollRange

        root.hidden = false
        thumb.style.height = `${thumbSize}px`
        thumb.style.transform = `translate3d(0, ${thumbOffset}px, 0)`
      })
    }

    const handleScroll = () => {
      const root = rootRef.current
      if (root && !root.hidden) {
        root.classList.add('is-visible')
      }
      if (hideTimer !== undefined) window.clearTimeout(hideTimer)
      hideTimer = window.setTimeout(() => {
        hideTimer = undefined
        rootRef.current?.classList.remove('is-visible')
      }, HIDE_DELAY)
      updateMetrics()
    }

    updateMetrics()
    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', updateMetrics, { passive: true })

    const resizeObserver = new ResizeObserver(updateMetrics)
    resizeObserver.observe(document.body)

    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', updateMetrics)
      resizeObserver.disconnect()
      if (animationFrame !== null) window.cancelAnimationFrame(animationFrame)
      if (hideTimer !== undefined) window.clearTimeout(hideTimer)
    }
  }, [])

  return (
    <div
      ref={rootRef}
      className="custom-scrollbar"
      aria-hidden="true"
      hidden
    >
      <div className="custom-scrollbar__track">
        <div ref={thumbRef} className="custom-scrollbar__thumb" />
      </div>
    </div>
  )
}
