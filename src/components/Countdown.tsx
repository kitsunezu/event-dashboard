import { lazy, Suspense } from 'react'
import type { CountdownStyle, ScheduleEvent, SupportedLocale } from '../types/events'
import { formatCountdown, formatEventDate, formatEventTime } from '../lib/date'
import { getUiCopy, resolveEventCopy } from '../lib/localize'
import { CalendarIcon, ClockIcon, PinIcon } from './Icons'

const AdmitOneTicket = lazy(() =>
  import('./ui/AdmitOneTicket').then((module) => ({ default: module.AdmitOneTicket })),
)

interface CountdownProps {
  locale: SupportedLocale
  nextEvent: ScheduleEvent | null
  style: CountdownStyle
  onOpenEvent?: (eventId: string) => void
}

export function Countdown({ locale, nextEvent, style, onOpenEvent }: CountdownProps) {
  const copy = getUiCopy(locale)
  const eventCopy = nextEvent ? resolveEventCopy(nextEvent, locale) : null
  const countdown = formatCountdown(nextEvent, locale)
  const isInteractive = Boolean(nextEvent && onOpenEvent)

  function handleOpen() {
    if (nextEvent && onOpenEvent) {
      onOpenEvent(nextEvent.id)
    }
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (!isInteractive) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleOpen()
    }
  }

  if (style === 'ticket') {
    const ticketFallback = (
      <div className="countdown countdown--ticket-fallback">
        <div className="countdown__summary">
          <strong>{eventCopy?.title ?? copy.noUpcoming}</strong>
        </div>
        <div className="countdown__pill">{countdown}</div>
      </div>
    )

    return (
      <section
        className={`countdown-ticket-shell${isInteractive ? ' is-interactive' : ''}`}
        aria-live="polite"
        role={isInteractive ? 'button' : undefined}
        tabIndex={isInteractive ? 0 : undefined}
        aria-label={isInteractive && eventCopy ? `${copy.details}: ${eventCopy.title}` : undefined}
        onClick={isInteractive ? handleOpen : undefined}
        onKeyDown={isInteractive ? handleKeyDown : undefined}
      >
        <Suspense fallback={ticketFallback}>
          <AdmitOneTicket
            name={eventCopy?.title ?? copy.noUpcoming}
            presenter={copy.nextEventTicket}
            venue={eventCopy?.location ?? ''}
            dates={nextEvent
              ? `${formatEventDate(nextEvent, locale)} · ${formatEventTime(nextEvent, locale)}`
              : ''}
            stubText={countdown}
            watermark={nextEvent ? new Date(nextEvent.startAt).getFullYear().toString() : '—'}
          />
        </Suspense>
      </section>
    )
  }

  return (
    <section
      className={`countdown${isInteractive ? ' is-interactive' : ''}`}
      aria-live="polite"
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={isInteractive && eventCopy ? `${copy.details}: ${eventCopy.title}` : undefined}
      onClick={isInteractive ? handleOpen : undefined}
      onKeyDown={isInteractive ? handleKeyDown : undefined}
    >
      <div className="countdown__summary">
        <strong>{eventCopy?.title ?? copy.noUpcoming}</strong>

        {nextEvent ? (
          <div className="countdown__facts">
            <span className="countdown__fact">
              <CalendarIcon className="ui-icon" />
              <span>{formatEventDate(nextEvent, locale)}</span>
            </span>
            <span className="countdown__fact">
              <ClockIcon className="ui-icon" />
              <span>{formatEventTime(nextEvent, locale)}</span>
            </span>
            {eventCopy?.location ? (
              <span className="countdown__fact">
                <PinIcon className="ui-icon" />
                <span>{eventCopy.location}</span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="countdown__pill">{countdown}</div>
    </section>
  )
}
