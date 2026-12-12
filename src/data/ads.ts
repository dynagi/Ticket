// What plays on the city's screens. Add a promotion here and it joins the rotation; the pictures
// are drawn by scene/ads/adArt.ts. Every advert leads to one of AURA's own six sections.

import type { CategoryId } from './categories'

export type AdArt = 'plane' | 'globe' | 'train' | 'bus' | 'hotel' | 'pool' | 'cinema' | 'posters' | 'concert' | 'festival' | 'aura' | 'city'

export interface Ad {
  id: string
  /** Where a click leads. Adverts for AURA itself open the plaza instead. */
  category: CategoryId | null
  title: string
  line: string
  art: AdArt
  /** Background from top to bottom, then the accent. */
  colors: [string, string, string]
}

export const ADS: Ad[] = [
  { id: 'aura', category: null, title: 'AURA', line: 'One city. Endless experiences.', art: 'aura', colors: ['#2a0f6e', '#0b1030', '#3EE6D2'] },
  { id: 'flight', category: 'flights', title: 'Book your next flight', line: 'Walk the cabin before you choose', art: 'plane', colors: ['#0a4fa8', '#58c1f5', '#ffd46b'] },
  { id: 'cinema', category: 'movies', title: 'Experience movies in 3D', line: 'Raj Mahal Talkies, on the Promenade', art: 'cinema', colors: ['#3a0ca3', '#12053f', '#ffc83d'] },
  { id: 'stay', category: 'hotels', title: 'Find your perfect stay', line: 'Step inside the room first', art: 'hotel', colors: ['#f08a4b', '#5b1f52', '#ffe0a3'] },
  { id: 'concert', category: 'events', title: 'Feel the front row', line: 'Concerts, comedy and cricket', art: 'concert', colors: ['#c2185b', '#1c0636', '#ff9be0'] },
  { id: 'discover', category: 'flights', title: 'Discover your next destination', line: 'Goa, Leh, Kochi, Udaipur', art: 'globe', colors: ['#00796b', '#042a3f', '#9dfbe6'] },
  { id: 'train', category: 'trains', title: 'Your next adventure starts here', line: 'See the coach, pick the berth', art: 'train', colors: ['#f6a04d', '#8a2c5c', '#fff0c9'] },
  { id: 'posters', category: 'movies', title: 'Now showing', line: 'Find a film tonight', art: 'posters', colors: ['#11143a', '#4b22d6', '#ffc83d'] },
  { id: 'bus', category: 'buses', title: 'Night bus, window seat', line: 'Compare seaters and sleepers', art: 'bus', colors: ['#1b2a6b', '#e0662f', '#ffd9a0'] },
  { id: 'pool', category: 'hotels', title: 'Wake up to this view', line: 'Havelis, resorts and city stays', art: 'pool', colors: ['#12a5b8', '#063c5c', '#fff3c4'] },
  { id: 'festival', category: 'events', title: 'Every night is a mela', line: 'Find what’s on near you', art: 'festival', colors: ['#ffb02e', '#b3261e', '#fff1c1'] },
  { id: 'city', category: null, title: 'Explore the city', line: 'Six ways to go out. One place to start.', art: 'city', colors: ['#141a4a', '#5a2fd6', '#8df0ff'] },
]

/** How long each advert stays up, and how long the change between two takes, in seconds. */
export const AD_TIMING = { hold: 7, change: 0.9 }

/** The advert a screen is showing. `start` is its place in the playlist; neighbours are out of step. */
export const adAt = (start: number, time: number) => ADS[Math.floor(time / AD_TIMING.hold + start * 0.37 + start * 5) % ADS.length]
