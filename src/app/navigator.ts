// Lets code outside React (the 3D camera, the store) change the route.

type Go = (path: string) => void
let go: Go = () => {}

export function setNavigator(fn: Go) {
  go = fn
}
export const navigateTo: Go = (path) => go(path)
