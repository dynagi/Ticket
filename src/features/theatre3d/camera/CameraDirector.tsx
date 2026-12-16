import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { useRuntime } from '../context'

/** Drives the camera from the director every frame, and hands it the canvas's pointer. */
export default function CameraDirector() {
  const { director } = useRuntime()
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera

  useEffect(() => {
    const cv = gl.domElement
    director.canvas = cv
    const down = (e: PointerEvent) => director.pointerDown(e)
    const move = (e: PointerEvent) => director.pointerMove(e)
    const up = (e: PointerEvent) => director.pointerUp(e)
    const cancel = (e: PointerEvent) => director.pointerCancel(e)
    const leave = () => director.pointerLeave()
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      director.wheel(e)
    }
    cv.addEventListener('pointerdown', down)
    cv.addEventListener('pointermove', move)
    cv.addEventListener('pointerup', up)
    cv.addEventListener('pointercancel', cancel)
    cv.addEventListener('pointerleave', leave)
    cv.addEventListener('wheel', wheel, { passive: false })
    return () => {
      cv.removeEventListener('pointerdown', down)
      cv.removeEventListener('pointermove', move)
      cv.removeEventListener('pointerup', up)
      cv.removeEventListener('pointercancel', cancel)
      cv.removeEventListener('pointerleave', leave)
      cv.removeEventListener('wheel', wheel)
    }
  }, [director, gl])

  useFrame(({ clock, size }, delta) => {
    director.frame(camera, Math.min(delta, 0.05), clock.elapsedTime, size)
  }, -1)
  return null
}
