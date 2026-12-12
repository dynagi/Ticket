// Remembers that the welcome film has been watched, so it plays by itself only once.

const KEY = 'aura-intro-seen'

export function introSeen() {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    // Storage can be blocked. Showing the film on every visit would be worse than missing it.
    return true
  }
}

export function rememberIntro() {
  try {
    window.localStorage.setItem(KEY, '1')
  } catch {
    // Not remembered.
  }
}
