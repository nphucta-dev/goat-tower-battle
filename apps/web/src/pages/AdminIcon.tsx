export type IconName = 'overview' | 'battle' | 'provider' | 'gift' | 'testing' | 'history' | 'statistics' | 'audio' | 'settings' | 'backup' | 'trophy' | 'game' | 'screen' | 'menu' | 'collapse' | 'close' | 'play' | 'pause' | 'stop' | 'reset' | 'check' | 'link' | 'unlink' | 'info' | 'plus' | 'search' | 'arrow';
const paths: Record<IconName, string> = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  battle: 'm4 3 14 14m-2-14L3 16m12-2 6 6m-2-6-5 5M5 14l5 5M3 20l6-6M3 3l1 6 5-5zM21 3l-1 6-5-5z',
  provider: 'M3 8a14 14 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9 16a4 4 0 0 1 6 0M12 20h.01',
  gift: 'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9H8a3 3 0 1 1 3-3l1 3Zm0 0h4a3 3 0 1 0-3-3l-1 3Z',
  testing: 'M9 3h6M10 3v7l-6 9a1.3 1.3 0 0 0 1 2h14a1.3 1.3 0 0 0 1-2l-6-9V3M7 16h10',
  history: 'M3 10a9 9 0 1 1 1 8M3 4v6h6M12 7v5l3 2',
  statistics: 'M4 13h3v8H4zM10 8h3v13h-3zM16 3h3v18h-3z',
  audio: 'M11 4 6 8H3v8h3l5 4zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14',
  settings: 'm10 3-1 3-3 1-3-1-1 4 2 2-1 3 2 3 3-1 3 2 3-1 1-3 3-1 2 1 2-3-1-3 2-2-1-4-3 1-3-1-1-3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  backup: 'M20 6c0 2-4 3-8 3S4 8 4 6s4-3 8-3 8 1 8 3ZM4 6v12c0 2 4 3 8 3s8-1 8-3V6M4 12c0 2 4 3 8 3s8-1 8-3',
  trophy: 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 5 4M17 5h4v3a4 4 0 0 1-5 4M12 14v5M8 21v-2h8v2',
  game: 'M7 7h10c3 0 5 10 3 11-2 1-4-3-5-3H9c-1 0-3 4-5 3C2 17 4 7 7 7ZM8 10v4M6 12h4M16 11h.01M18 13h.01',
  screen: 'M3 4h18v13H3zM12 17v4M8 21h8',
  menu: 'M4 6h16M4 12h16M4 18h16',
  collapse: 'm13 6-6 6 6 6m6-12-6 6 6 6',
  close: 'm6 6 12 12M18 6 6 18',
  play: 'm8 4 12 8-12 8z', pause: 'M7 4v16M17 4v16', stop: 'M5 5h14v14H5z',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6', check: 'm5 12 4 4 10-10',
  link: 'm10 14 4-4M8 16l-2 2a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l5-5a3 3 0 0 0-4-4l-2 2',
  unlink: 'm4 4 16 16M9 9l-5 5a3 3 0 0 0 4 4l2-2m5-1 5-5a3 3 0 0 0-4-4l-2 2',
  info: 'M12 17v-5M12 7h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  plus: 'M12 5v14M5 12h14', search: 'm16 16 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
};
export function AdminIcon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg>;
}
