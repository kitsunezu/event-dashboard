export type Provider = 'Eventernote' | 'MyEventory'

export function currentProvider(): Provider {
  return new URLSearchParams(window.location.search).get('source') === 'myeventory' ? 'MyEventory' : 'Eventernote'
}

export function sourceQuery(provider: Provider): string {
  return provider === 'MyEventory' ? '?source=myeventory' : ''
}

export const MYEVENTORY_PREFIX = 'myeventory:'
