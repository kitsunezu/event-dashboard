import { z } from 'zod'
import { colorForRegion, detectRegion } from './regions.js'
import type { EventApiResponse } from './types.js'

const artist = z.object({ id: z.uuid(), canonicalName: z.string(), disambiguation: z.string().optional() })
const event = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.string(),
  schedulePrecision: z.string(),
  startDate: z.iso.date().nullable(),
  startAt: z.string().nullable(),
  endAt: z.string().nullable(),
  imageUrl: z.httpUrl().nullable(),
  venueName: z.string().nullable(),
  locationLabel: z.string().nullish(),
  locationRegion: z.string().nullish(),
  artists: z.array(artist),
  venue: z.object({
    id: z.uuid(),
    canonicalName: z.string(),
    address: z.string().nullish(),
    region: z.string().nullable(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
  }).nullable(),
})
const page = z.object({ nextCursor: z.string().nullable(), hasMore: z.boolean() })
const activities = z.object({ data: z.array(z.object({ event })), page })
const appearances = z.object({ data: z.array(event), page })

async function readPublicData<T>(path: string, query: URLSearchParams, schema: z.ZodType<T>, signal: AbortSignal) {
  const response = await fetch(`https://myeventory.app/api/${path}?${query}`, { signal })
  if (!response.ok) {
    throw new Error(response.status === 404 ? 'MyEventory public profile unavailable' : `MyEventory HTTP ${response.status}`)
  }
  const result = schema.safeParse(await response.json())
  if (!result.success) throw new Error('Invalid MyEventory response')
  return result.data
}

export async function searchArtists(keyword: string) {
  const query = new URLSearchParams({ q: keyword, sort: 'relevance', limit: '8' })
  const { data } = await readPublicData('artists', query, z.object({ data: z.array(artist) }), AbortSignal.timeout(10000))
  return data.map(({ id, canonicalName, disambiguation }) => ({ id, name: canonicalName, kana: disambiguation ?? '' }))
}

export async function loadMyEventory(kind: string, id: string): Promise<EventApiResponse> {
  const isArtist = kind === 'actors'
  const query = new URLSearchParams({ limit: '100' })
  if (isArtist) query.set('artistId', z.uuid().parse(id))
  else {
    z.string().regex(/^[a-zA-Z0-9_.-]{3,32}$/).parse(id)
    query.set('year', 'all')
    query.set('period', 'all')
  }
  const signal = AbortSignal.timeout(60000)
  const rows = new Map<string, z.infer<typeof event>>()
  const cursors = new Set<string>()
  while (true) {
    const result = isArtist
      ? await readPublicData('events', query, appearances, signal)
      : await readPublicData(`users/${id.toLowerCase()}/showcase/activities`, query, activities, signal)
    for (const item of result.data) {
      const row = 'event' in item ? item.event : item
      if (row.status === 'published' && row.startDate && ['exact', 'date_only'].includes(row.schedulePrecision)) {
        rows.set(row.id, row)
      }
    }
    if (!result.page.hasMore) break
    const cursor = result.page.nextCursor
    if (!cursor || cursors.has(cursor) || cursors.size >= 99) throw new Error('Incomplete MyEventory schedule')
    cursors.add(cursor)
    query.set('cursor', cursor)
  }

  const places: EventApiResponse['places'] = {}
  const months = new Map<string, number>()
  const events = Array.from(rows.values(), (row) => {
    const month = row.startDate!.slice(0, 7)
    months.set(month, (months.get(month) ?? 0) + 1)
    const venue = row.venue
    const location = venue?.canonicalName || row.venueName || row.locationLabel || undefined
    const region = venue?.region || row.locationRegion || detectRegion(location ?? '', row.title, venue?.address ?? '')
    if (venue) {
      places[venue.id] = {
        name: venue.canonicalName, address: venue.address ?? '', region,
        latitude: venue.latitude ?? undefined, longitude: venue.longitude ?? undefined,
      }
    }
    const startAt = row.startAt ?? `${row.startDate}T00:00:00`
    return {
      id: row.id, title: row.title, startAt, endAt: row.endAt ?? startAt,
      allDay: row.schedulePrecision === 'date_only',
      category: { id: region, label: region, color: colorForRegion(region) },
      description: row.artists.map((artist) => artist.canonicalName).join('、'),
      location,
      links: [{ label: 'MyEventory', url: `https://myeventory.app/events/${row.id}` }],
      sourceType: 'backend' as const,
      sourceMeta: venue ? { placeId: venue.id } : undefined,
      previewImageUrl: row.imageUrl ?? undefined,
    }
  })
  const importedAt = new Date().toISOString()
  return {
    events, places, warnings: [], importedAt, sourceType: 'backend',
    participationCalendar: Array.from(months, ([key, count]) => ({
      year: Number(key.slice(0, 4)), month: Number(key.slice(5)), count,
    })),
    cache: { status: 'fresh', refreshing: false, dataVersion: importedAt, pendingDetailCount: 0, pendingPlaceCount: 0 },
  }
}
