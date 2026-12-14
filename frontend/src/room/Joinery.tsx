import { extend } from '@react-three/fiber'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const RoundedTimber = extend(RoundedBoxGeometry)

export function TimberGeometry({ args }: { args: [number, number, number] }) {
  const radius = Math.min(0.009, Math.min(...args) * 0.16)
  return <RoundedTimber args={[...args, 2, radius]} attach="geometry" />
}
