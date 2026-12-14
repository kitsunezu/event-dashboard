import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUp, HouseIcon } from 'lucide-react'
import { Countdown } from './components/Countdown'
import { EventDetailsDrawer } from './components/EventDetailsDrawer'
import { Header } from './components/Header'
import { TimelineView } from './components/TimelineView'
import { CustomScrollbar } from './components/ui/CustomScrollbar'
import { getNextEvent } from './lib/date'
import { currentProvider, MYEVENTORY_PREFIX, sourceQuery } from './lib/source'
import { getUiCopy } from './lib/localize'
import {
  CACHE_TTL_MS,
  selectSelectedEvent,
  selectVisibleEvents,
  useScheduleStore,
} from './store/useScheduleStore'

const LandingPage = lazy(() =>
  import('./components/LandingPage').then((module) => ({ default: module.LandingPage })),
)
const ReportPage = lazy(() =>
  import('./components/ReportPage').then((module) => ({ default: module.ReportPage })),
)
const CalendarView = lazy(() =>
  import('./components/CalendarView').then((module) => ({ default: module.CalendarView })),
)

function RouteLoadingFallback({ label }: { label: string }) {
  return (
    <div className="loading-state loading-state--route" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}

function ViewerSkeleton({ label }: { label: string }) {
  return (
    <div className="viewer-skeleton" role="status" aria-live="polite" aria-label={label}>
      <div className="viewer-skeleton__countdown" />
      <div className="viewer-skeleton__group">
        <div className="viewer-skeleton__heading" />
        <div className="viewer-skeleton__card" />
        <div className="viewer-skeleton__card" />
      </div>
      <div className="viewer-skeleton__group">
        <div className="viewer-skeleton__heading viewer-skeleton__heading--short" />
        <div className="viewer-skeleton__card" />
      </div>
      <span className="visually-hidden">{label}</span>
    </div>
  )
}

function BackToTopButton({ label }: { label: string }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let rafId: number | null = null
    const onScroll = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        setVisible(window.scrollY > 480)
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [])

  function scrollToTop() {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      className={`back-to-top${visible ? ' is-visible' : ''}`}
      onClick={scrollToTop}
      aria-label={label}
      title={label}
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
    >
      <ArrowUp className="ui-icon" aria-hidden="true" />
    </button>
  )
}

function App() {
  const pathSegments = window.location.pathname.split('/').filter(Boolean)
  const isReportRoute = pathSegments[0] === 'report'
  const isActorReportRoute = isReportRoute && pathSegments[1] === 'actors'
  const isActorRoute = pathSegments[0] === 'actors' || isActorReportRoute
  const isUserRoute = pathSegments[0] === 'users'
  const actorNameSegment = isActorReportRoute ? pathSegments[2] : isActorRoute ? pathSegments[1] : undefined
  const actorId = isActorReportRoute ? pathSegments[3] ?? null : isActorRoute ? pathSegments[2] ?? null : null
  const actorName = actorNameSegment ? decodeURIComponent(actorNameSegment) : null
  const userIdSegment = isReportRoute ? pathSegments[1] : isUserRoute ? pathSegments[1] : pathSegments[0]
  const userId = isActorRoute
    ? null
    : userIdSegment ? decodeURIComponent(userIdSegment) : null
  const provider = currentProvider()
  const subject = actorId && actorName ? `actor:${actorId}:${actorName}` : userId
  const sourceId = subject && provider === 'MyEventory' ? MYEVENTORY_PREFIX + subject : subject
  const subjectLabel = actorName ?? userId ?? sourceId

  const state = useScheduleStore()
  const {
    events,
    viewMode,
    daysToShow,
    selectedCategoryIds,
    selectedEventId,
    loadSchedule,
    selectEvent,
    refreshEvent,
    refreshUnmappedPlaces,
  } = state

  const visibleEvents = useMemo(
    () => selectVisibleEvents(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, viewMode, daysToShow, selectedCategoryIds],
  )
  const nextEvent = useMemo(() => getNextEvent(visibleEvents), [visibleEvents])
  const selectedEvent = useMemo(
    () => selectSelectedEvent(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, selectedEventId],
  )
  const copy = getUiCopy(state.locale)
  const hasCachedDataForCurrentUser =
    sourceId !== null
    && state.cachedUserId === sourceId
    && (events.length > 0 || (state.participationCalendar?.length ?? 0) > 0)
  const shouldShowLoadingState = state.loading
    ? !hasCachedDataForCurrentUser
    : !state.error && sourceId !== null && state.cachedUserId !== sourceId
  const shouldShowErrorState = Boolean(state.error) && !hasCachedDataForCurrentUser

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme
    document.documentElement.style.colorScheme = state.theme
  }, [state.theme])

  useEffect(() => {
    if (!sourceId) return
    // Skip auto-fetch only when cache is fresh AND belongs to the current user
    if (
      state.cachedAt &&
      state.cachedUserId === sourceId &&
      (events.length > 0 || (state.participationCalendar?.length ?? 0) > 0)
    ) {
      const age = Date.now() - new Date(state.cachedAt).getTime()
      if (age < CACHE_TTL_MS) return
    }
    void loadSchedule(sourceId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId])

  const handleOpenEvent = useCallback((eventId: string) => {
    selectEvent(eventId)
    if (sourceId) {
      void refreshEvent(sourceId, eventId)
    }
  }, [refreshEvent, selectEvent, sourceId])

  const handleCloseEvent = useCallback(() => {
    selectEvent(null)
  }, [selectEvent])

  const handleRefresh = useCallback(() => {
    if (sourceId) {
      void loadSchedule(sourceId, true)
    }
  }, [loadSchedule, sourceId])

  const handleRefreshEvent = useCallback((eventId: string) => {
    if (sourceId) {
      void refreshEvent(sourceId, eventId)
    }
  }, [refreshEvent, sourceId])

  const handleRefreshUnmappedPlaces = useCallback((placeIds: string[]) => {
    if (!sourceId) return Promise.resolve([])
    return refreshUnmappedPlaces(sourceId, placeIds)
  }, [refreshUnmappedPlaces, sourceId])

  if (!sourceId) {
    return (
      <Suspense fallback={<RouteLoadingFallback label={copy.loadingText} />}>
        <LandingPage
          theme={state.theme}
          locale={state.locale}
          initialMode={isActorRoute ? 'actors' : 'users'}
          onThemeToggle={state.toggleTheme}
          onLocaleChange={state.setLocale}
        />
      </Suspense>
    )
  }

  if (isReportRoute) {
    return (
      <Suspense fallback={<RouteLoadingFallback label={copy.loadingText} />}>
        <ReportPage
          userId={subjectLabel ?? sourceId}
          actorName={actorName ?? undefined}
          events={hasCachedDataForCurrentUser ? events : []}
          places={hasCachedDataForCurrentUser ? state.places : {}}
          participationCalendar={hasCachedDataForCurrentUser ? state.participationCalendar ?? [] : []}
          locale={state.locale}
          theme={state.theme}
          loading={shouldShowLoadingState || state.loading || state.backgroundRefreshing}
          indexProgress={state.indexProgress}
          backgroundRefreshing={state.backgroundRefreshing}
          error={state.error}
          onThemeToggle={state.toggleTheme}
          onRefresh={handleRefresh}
          onRefreshEvent={handleRefreshEvent}
          onRefreshUnmappedPlaces={handleRefreshUnmappedPlaces}
        />
      </Suspense>
    )
  }

  return (
    <div className="app-shell-root">
      <div className="app-shell app-shell--viewer">
        <aside className="app-header app-home-nav" aria-label={copy.returnToLanding}>
          <a
            className="button button--ghost icon-button"
            href={`/${sourceQuery(provider)}`}
            aria-label={copy.returnToLanding}
            title={copy.returnToLanding}
          >
            <HouseIcon className="ui-icon" aria-hidden="true" />
            <span className="visually-hidden">{copy.returnToLanding}</span>
          </a>
        </aside>

        <Header
          locale={state.locale}
          theme={state.theme}
          viewMode={viewMode}
          timelineImageLayout={state.timelineImageLayout}
          countdownStyle={state.countdownStyle}
          daysToShow={daysToShow}
          loading={state.loading || state.backgroundRefreshing}
          onThemeToggle={state.toggleTheme}
          onViewModeChange={state.setViewMode}
          onTimelineImageLayoutChange={state.setTimelineImageLayout}
          onCountdownStyleChange={state.setCountdownStyle}
          onDaysToShowChange={state.setDaysToShow}
          onLocaleChange={state.setLocale}
          onRefresh={handleRefresh}
        />

        <main className="viewer-layout">
          {/**
           * Show skeleton when:
           * - loading AND no correct-user data yet (first load or user switch)
           * - OR we have data but it belongs to a different user (pre-fetch 1-frame flash)
           * Same-user TTL refresh: loading=true but hasCachedDataForCurrentUser=true → show stale data + progress bar
           */}
          {shouldShowLoadingState ? (
            <ViewerSkeleton label={copy.loadingText} />
          ) : shouldShowErrorState ? (
            <div className="error-state" role="alert">
              <p className="error-state__title">{copy.loadErrorTitle}</p>
              <p className="error-state__body">{state.error}</p>
              <button
                type="button"
                className="error-state__retry"
                onClick={() => void loadSchedule(sourceId)}
              >
                {copy.loadRetry}
              </button>
            </div>
          ) : (
            <>
              {state.error && <p className="sync-warning" role="alert">{state.error}</p>}
              {(state.loading || state.backgroundRefreshing) && (
                <div className="refresh-progress" role="progressbar" aria-label={copy.refreshing} />
              )}
              <Countdown
                locale={state.locale}
                nextEvent={nextEvent}
                style={state.countdownStyle}
                onOpenEvent={handleOpenEvent}
              />

              <div className={`schedule-canvas${viewMode === 'calendar' ? ' schedule-canvas--calendar' : ''}`}>
                {visibleEvents.length === 0 ? (
                  <section className="empty-state" aria-live="polite">
                    <h2>{copy.noEventsTitle}</h2>
                    <p>{copy.emptyTitle}</p>
                  </section>
                ) : (
                  viewMode === 'calendar' ? (
                    <Suspense fallback={<RouteLoadingFallback label={copy.loadingText} />}>
                      <CalendarView
                        key={sourceId}
                        events={visibleEvents}
                        locale={state.locale}
                        onOpenEvent={handleOpenEvent}
                      />
                    </Suspense>
                  ) : (
                    <TimelineView
                      events={visibleEvents}
                      locale={state.locale}
                      imageLayout={state.timelineImageLayout}
                      onOpenEvent={handleOpenEvent}
                      onRefreshEvent={handleRefreshEvent}
                    />
                  )
                )}
              </div>
            </>
          )}
        </main>

        <EventDetailsDrawer
          event={selectedEvent}
          locale={state.locale}
          onClose={handleCloseEvent}
          onRefreshEvent={handleRefreshEvent}
        />

        <BackToTopButton label={copy.backToTop} />
        <CustomScrollbar />
      </div>
    </div>
  )
}

export default App

