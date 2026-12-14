import { useEffect, useRef, useState } from 'react'
import { BarChart3, CalendarDays, X } from 'lucide-react'
import { searchActors } from '../adapters/scheduleApiSource'
import type { ActorSuggestion } from '../adapters/scheduleApiSource'
import type { SupportedLocale, ThemeMode } from '../types/events'
import { LOCALE_LABELS, SUPPORTED_LOCALES, getReportCopy, getUiCopy } from '../lib/localize'
import { currentProvider, sourceQuery } from '../lib/source'
import { MoonIcon, SunIcon } from './Icons'

type LandingMode = 'users' | 'actors'

interface LandingPageProps {
  theme: ThemeMode
  locale: SupportedLocale
  initialMode?: LandingMode
  onThemeToggle: () => void
  onLocaleChange: (locale: SupportedLocale) => void
}

export function LandingPage({
  theme,
  locale,
  initialMode = 'users',
  onThemeToggle,
  onLocaleChange,
}: LandingPageProps) {
  const [provider, setProvider] = useState(currentProvider)
  const nextProvider = provider === 'MyEventory' ? 'Eventernote' : 'MyEventory'
  const suffix = sourceQuery(provider)
  const [mode, setMode] = useState<LandingMode>(initialMode)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<ActorSuggestion[]>([])
  const [selectedActor, setSelectedActor] = useState<ActorSuggestion | null>(null)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const copy = getUiCopy(locale)
  const reportCopy = getReportCopy(locale)

  useEffect(() => {
    if (mode !== 'actors' || query.trim().length === 0 || selectedActor?.name === query) {
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(() => {
      setSearching(true)
      setSearchError(false)
      void searchActors(query.trim(), controller.signal, provider)
        .then((items) => {
          if (!controller.signal.aborted) {
            setSuggestions(items)
            setHighlightedIndex(items.length > 0 ? 0 : -1)
          }
        })
        .catch((error) => {
          if (error instanceof DOMException && error.name === 'AbortError') return
          setSuggestions([])
          setHighlightedIndex(-1)
          setSearchError(true)
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [mode, query, selectedActor, provider])

  function switchProvider() {
    setProvider(nextProvider)
    window.history.replaceState(null, '', window.location.pathname + sourceQuery(nextProvider))
    setSelectedActor(null)
    setSuggestions([])
    setHighlightedIndex(-1)
    setSuggestionsDismissed(false)
    setSearching(mode === 'actors' && Boolean(query.trim()))
    setSearchError(false)
  }

  function switchMode() {
    setMode((current) => current === 'users' ? 'actors' : 'users')
    setQuery('')
    setSuggestions([])
    setSelectedActor(null)
    setHighlightedIndex(-1)
    setSuggestionsDismissed(false)
    setSearching(false)
    setSearchError(false)
    inputRef.current?.focus()
  }

  function clearQuery() {
    setQuery('')
    setSelectedActor(null)
    setSuggestions([])
    setHighlightedIndex(-1)
    setSuggestionsDismissed(false)
    setSearching(false)
    setSearchError(false)
    inputRef.current?.focus()
  }

  function openActor(actor: ActorSuggestion) {
    window.location.href = `/actors/${encodeURIComponent(actor.name)}/${actor.id}${suffix}`
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'actors') {
      const actor = selectedActor ?? (highlightedIndex >= 0 ? suggestions[highlightedIndex] : suggestions[0])
      if (actor) openActor(actor)
      return
    }
    const id = query.trim()
    if (id) window.location.href = `/users/${encodeURIComponent(id)}${suffix}`
  }

  function openReport() {
    if (mode === 'actors') {
      const actor = selectedActor ?? (highlightedIndex >= 0 ? suggestions[highlightedIndex] : suggestions[0])
      if (actor) {
        window.location.href = `/report/actors/${encodeURIComponent(actor.name)}/${actor.id}${suffix}`
      }
      return
    }
    const id = query.trim()
    if (id) window.location.href = `/report/${encodeURIComponent(id)}${suffix}`
  }

  function selectActor(actor: ActorSuggestion) {
    setSelectedActor(actor)
    setQuery(actor.name)
    setSuggestions([])
    setHighlightedIndex(-1)
    setSuggestionsDismissed(false)
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (mode !== 'actors' || !showSuggestions || suggestions.length === 0) {
      if (e.key === 'Escape' && showSuggestions) {
        setSuggestionsDismissed(true)
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((current) => (current + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((current) => (current <= 0 ? suggestions.length - 1 : current - 1))
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setSuggestionsDismissed(true)
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && !selectedActor) {
      e.preventDefault()
      selectActor(suggestions[highlightedIndex])
    }
  }

  const canSubmit = mode === 'users' ? Boolean(query.trim()) : Boolean(selectedActor ?? suggestions[0])
  const showSuggestions = mode === 'actors'
    && !suggestionsDismissed
    && query.trim().length > 0
    && (searching || searchError || suggestions.length > 0 || (!selectedActor && !searching))
  const activeOptionId = highlightedIndex >= 0 && suggestions[highlightedIndex]
    ? `actor-option-${suggestions[highlightedIndex].id}`
    : undefined

  return (
    <div className="landing-root">
      <div className="landing-top-bar">
        <div className="landing-locale-switcher" role="group" aria-label={copy.language}>
          {SUPPORTED_LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              className={`landing-locale-btn${l === locale ? ' is-active' : ''}`}
              onClick={() => onLocaleChange(l)}
              aria-pressed={l === locale}
            >
              {LOCALE_LABELS[l]}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="landing-theme-btn"
          onClick={onThemeToggle}
          aria-label={theme === 'dark' ? copy.lightMode : copy.darkMode}
          title={theme === 'dark' ? copy.lightMode : copy.darkMode}
        >
          {theme === 'dark' ? <SunIcon className="ui-icon" /> : <MoonIcon className="ui-icon" />}
        </button>
      </div>

      <div className="landing-card">
        <p className="landing-eyebrow">{copy.viewerEyebrow}</p>
        <h1 className="landing-title">{copy.landingTitle}</h1>
        <p className="landing-desc">{mode === 'actors' ? copy.actorLandingDesc : copy.landingDesc}</p>

        <form onSubmit={handleSubmit} className="landing-form">
          <div className="landing-search">
            <div className="landing-input-wrap">
              <span className="landing-input-prefix">
                <button
                  type="button"
                  className="landing-mode-toggle"
                  onClick={switchProvider}
                  title={copy.switchProvider(nextProvider)}
                >
                  {provider === 'MyEventory' ? 'myeventory.app' : 'eventernote.com'}
                </button>
                <span className="landing-input-slash" aria-hidden="true">/</span>
                <button type="button" className="landing-mode-toggle" onClick={switchMode}>
                  {mode === 'actors' && provider === 'MyEventory' ? 'artists' : mode}/
                </button>
              </span>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  const value = e.target.value
                  setQuery(value)
                  setSelectedActor(null)
                  setSuggestions([])
                  setHighlightedIndex(-1)
                  setSuggestionsDismissed(false)
                  setSearching(mode === 'actors' && Boolean(value.trim()))
                  setSearchError(false)
                }}
                onKeyDown={handleInputKeyDown}
                onFocus={() => setSuggestionsDismissed(false)}
                placeholder={mode === 'actors' ? copy.actorSearchPlaceholder : provider === 'MyEventory' ? 'username' : 'userId'}
                className="landing-input"
                autoFocus
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                role={mode === 'actors' ? 'combobox' : undefined}
                aria-autocomplete={mode === 'actors' ? 'list' : undefined}
                aria-expanded={mode === 'actors' ? showSuggestions : undefined}
                aria-controls={mode === 'actors' ? 'actor-suggestions' : undefined}
                aria-activedescendant={mode === 'actors' && showSuggestions ? activeOptionId : undefined}
              />
              {query && (
                <button
                  type="button"
                  className="landing-input-clear"
                  onClick={clearQuery}
                  aria-label={copy.clearInput}
                  title={copy.clearInput}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>

            {showSuggestions && (
              <div className="landing-suggestions" id="actor-suggestions" role="listbox">
                {searching ? (
                  <p className="landing-suggestions__status">{copy.actorSearchLoading}</p>
                ) : searchError ? (
                  <p className="landing-suggestions__status">{copy.actorSearchError}</p>
                ) : suggestions.length === 0 ? (
                  <p className="landing-suggestions__status">{copy.actorSearchEmpty}</p>
                ) : suggestions.map((actor, index) => (
                  <button
                    key={actor.id}
                    id={`actor-option-${actor.id}`}
                    type="button"
                    className={`landing-suggestion${index === highlightedIndex ? ' is-highlighted' : ''}`}
                    role="option"
                    aria-selected={selectedActor?.id === actor.id || index === highlightedIndex}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => selectActor(actor)}
                  >
                    <strong>{actor.name}</strong>
                    {actor.kana && <small>{actor.kana}</small>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="landing-actions">
            <button type="submit" className="landing-btn" disabled={!canSubmit}>
              <CalendarDays size={17} aria-hidden="true" />
              <span><strong>{copy.landingSubmit}</strong><small>{copy.landingTitle}</small></span>
            </button>
            <button type="button" className="landing-btn landing-btn--report" disabled={!canSubmit} onClick={openReport}>
              <BarChart3 size={17} aria-hidden="true" />
              <span><strong>{reportCopy.landingSubmit}</strong><small>{reportCopy.landingTitle}</small></span>
            </button>
          </div>
          <p className="landing-report-hint">{reportCopy.landingDesc}</p>
        </form>
      </div>
    </div>
  )
}
