import { afterEach, expect, it, vi } from 'vitest'
import { loadMyEventory, searchArtists } from './myeventory.js'

const id = 'ad00b34c-5dfa-4409-ab49-c192092abb12'
const artist = { id, canonicalName: 'Artist' }
const event = {
  id, title: 'Concert', status: 'published', startDate: '2027-01-02',
  schedulePrecision: 'date_only', startAt: null, endAt: null, imageUrl: null,
  artists: [artist], venueName: 'Hall',
  venue: { id, canonicalName: 'Hall', latitude: 35, longitude: 139, region: 'Tokyo' },
}
const page = { hasMore: false, nextCursor: null }

afterEach(() => vi.unstubAllGlobals())

it('loads public activities across pages and counts each dated event once', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [{ event }], page: { hasMore: true, nextCursor: 'next' } }))
    .mockResolvedValueOnce(Response.json({ data: [{ event }, { event: { ...event, startDate: null } }], page }))
  vi.stubGlobal('fetch', fetcher)
  const result = await loadMyEventory('users', 'User')
  expect(fetcher.mock.calls[1][0]).toContain('/users/user/showcase/activities?limit=100&year=all&period=all&cursor=next')
  expect(result.events).toHaveLength(1)
  expect(result.events[0]).toMatchObject({ allDay: true, startAt: '2027-01-02T00:00:00', sourceMeta: { placeId: id } })
  expect(result.places[id].latitude).toBe(35)
  expect(result.participationCalendar).toEqual([{ year: 2027, month: 1, count: 1 }])
})

it('maps artist suggestions and resolves appearances by UUID', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [artist] }))
    .mockResolvedValueOnce(Response.json({ data: [event], page }))
  vi.stubGlobal('fetch', fetcher)
  expect(await searchArtists('Artist')).toEqual([{ id, name: 'Artist', kana: '' }])
  const result = await loadMyEventory('actors', id)
  expect(fetcher.mock.calls[1][0]).toContain('artistId=' + id)
  expect(result.events[0].links[0].url).toBe('https://myeventory.app/events/' + id)
})

it('rejects an incomplete schedule instead of caching it as empty', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ data: [], page: { ...page, hasMore: true } })))
  await expect(loadMyEventory('users', 'test')).rejects.toThrow('Incomplete')
})
