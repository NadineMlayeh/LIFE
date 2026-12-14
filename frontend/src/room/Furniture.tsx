import { useMemo } from 'react'
import { BoxGeometry, DoubleSide, PlaneGeometry, Vector2, Vector3, type BufferGeometry } from 'three'
import { hashString } from './palette'
import { createVelvetMaps, createWoodMaps } from './textures'

/**
 * A single leaf silhouette: broad at the base, tapering to a point. Scaled ellipsoids gave
 * every plant rounded, bulbous tips, which is most of why they read as toys — real foliage is
 * flat and pointed, and reads far better even at this level of simplification.
 */
const LEAF_GEOMETRY = (() => {
  const geometry = new PlaneGeometry(1, 1, 8, 18)
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i) * 2
    const t = position.getY(i) + 0.5
    const width = Math.max(0.008, Math.sin(Math.PI * t)) ** 0.85
    position.setXYZ(i, across * width * 0.36, t, 0.06 * t * t + 0.012 * width * (1 - Math.abs(across)))
  }
  geometry.computeVertexNormals()
  return geometry
})()

const FOLIAGE_TONES = ['#3E5836', '#4A6B41', '#33502E', '#56774A', '#2E4629'] as const

/**
 * A cushion, not a cube: a subdivided box whose vertices are eased toward a sphere. Corners
 * round off and the faces bulge, which is exactly how a stuffed cushion behaves — flat box
 * faces and hard corners are what made the scatter pillows read as blocks.
 *
 * `plump` controls how far toward the sphere the vertices travel.
 */
const cushionCache = new Map<string, BufferGeometry>()

function cushionGeometry(w: number, h: number, d: number, plump = 0.42): BufferGeometry {
  const key = `${w}:${h}:${d}:${plump}`
  const hit = cushionCache.get(key)
  if (hit) return hit

  const geometry = new BoxGeometry(1, 1, 1, 16, 16, 16)
  const pos = geometry.attributes.position
  const normals = geometry.attributes.normal
  const v = new Vector3()
  const exponent = 5.4 - 4 * plump
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const radius = (Math.abs(v.x) ** exponent + Math.abs(v.y) ** exponent + Math.abs(v.z) ** exponent) ** (1 / exponent)
    v.multiplyScalar(0.5 / radius)
    pos.setXYZ(i, v.x * w, v.y * h, v.z * d)
    v.set(Math.sign(v.x) * Math.abs(v.x) ** (exponent - 1) / w,
      Math.sign(v.y) * Math.abs(v.y) ** (exponent - 1) / h,
      Math.sign(v.z) * Math.abs(v.z) ** (exponent - 1) / d).normalize()
    normals.setXYZ(i, v.x, v.y, v.z)
  }
  cushionCache.set(key, geometry)
  return geometry
}

// Sculpt the diamond quilting into a continuous front surface. Both the folds and the
// recessed button wells then catch the moving window and lamp light.
function quiltedBack(width: number) {
  const geometry = new PlaneGeometry(width, 0.59, 120, 54)
  const vertices = geometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i)
    const y = vertices.getY(i)
    const u = x / 0.29
    const v = y / 0.15
    const folds = Math.abs(Math.sin(Math.PI * (u + v / 2)) * Math.sin(Math.PI * (u - v / 2)))
    const edge = Math.min(1, (width / 2 - Math.abs(x)) * 24, (0.295 - Math.abs(y)) * 35)
    vertices.setZ(i, 0.016 - y * 0.09 + 0.058 * folds ** 0.48 * edge)
  }
  geometry.computeVertexNormals()
  return geometry
}

function rolledVelvet(length: number, radius: number) {
  const end = radius * 0.48
  const profile = []
  for (let i = 0; i <= 40; i++) {
    const theta = Math.PI * i / 40
    const y = Math.cos(theta)
    profile.push(new Vector2(radius * Math.sin(theta), -y * end - Math.tanh(y * 10) * (length / 2 - end)))
  }
  return profile
}

const armRoll = rolledVelvet(0.84, 0.19)
const backRoll = rolledVelvet(1.78, 0.12)
const turnedFoot = [[0.036, 0], [0.052, 0.012], [0.056, 0.028], [0.04, 0.05],
  [0.031, 0.069], [0.052, 0.096], [0.061, 0.117], [0.048, 0.143]].map(([r, y]) => new Vector2(r, y))

/**
 * A buttoned Chesterfield in velvet. Purely furniture — it carries no data, it is there
 * because a room with nothing to sit on reads as a showroom.
 */
export function Couch({
  position,
  rotation = [0, 0, 0],
}: {
  position: [number, number, number]
  rotation?: [number, number, number]
}) {
  const velvet = useMemo(() => createVelvetMaps({ seed: 71, size: 256, repeat: 1 }), [])
  const legMaps = useMemo(
    () =>
      createWoodMaps({
        seed: 12,
        light: '#6B4A2E',
        dark: '#3E2818',
        size: 128,
        repeat: 1,
        ringFrequency: 6,
        knots: 0,
      }),
    [],
  )

  const W = 1.78
  const back = useMemo(() => quiltedBack(W - 0.16), [W])
  const D = 0.84
  const seatH = 0.38

  // Warm taupe, a shade or two below the ceramic pots. Cream was too loud, brown vanished
  // into the joinery and green was the wrong note entirely.
  const upholstery = (
    <meshPhysicalMaterial
      sheen={0.85}
      sheenColor="#C3A78D"
      sheenRoughness={0.75}
      map={velvet.map}
      normalMap={velvet.normalMap}
      roughnessMap={velvet.roughnessMap}
      color="#AB8977"
      roughness={0.84}
      metalness={0.04}
      normalScale={[0.7, 0.7]}
    />
  )

  const buttons: [number, number][] = []
  for (const row of [-1, 0, 1]) {
    for (let col = -3; col <= 3; col++) {
      const x = (col + row / 2) * 0.29
      if (Math.abs(x) < 0.78) buttons.push([x, row * 0.15])
    }
  }

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0.26, 0]} geometry={cushionGeometry(W, 0.29, D, 0.22)} castShadow receiveShadow>
        {upholstery}
      </mesh>

      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * W * 0.24, seatH + 0.06, 0.02]}
          geometry={cushionGeometry(W * 0.45, 0.16, D * 0.83, 0.26)}
          castShadow
        >
          {upholstery}
        </mesh>
      ))}

      <mesh position={[0, 0.72, -D / 2 + 0.12]} rotation={[-0.08, 0, 0]} castShadow receiveShadow>
        <primitive object={cushionGeometry(W, 0.7, 0.22, 0.21)} attach="geometry" />
        {upholstery}
      </mesh>
      <mesh position={[0, 1.05, -D / 2 + 0.1]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <latheGeometry args={[backRoll, 48]} />
        {upholstery}
      </mesh>

      <mesh geometry={back} position={[0, 0.74, -0.204]} castShadow receiveShadow>{upholstery}</mesh>

      {buttons.map(([bx, by], i) => (
        <mesh key={i} position={[bx, 0.74 + by, -0.183 - by * 0.09]}>
          <sphereGeometry args={[0.013, 12, 8]} />
          <meshStandardMaterial color="#9A876C" roughness={0.6} />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} position={[side * (W / 2 - 0.09), 0, 0]}>
          <mesh position={[0, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <latheGeometry args={[armRoll, 48]} />
            {upholstery}
          </mesh>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
            <primitive object={cushionGeometry(0.23, 0.42, D, 0.34)} attach="geometry" />
            {upholstery}
          </mesh>
        </group>
      ))}

      {/* scatter cushions, propped against the back */}
      {[-0.62, 0.02, 0.66].map((cx, i) => (
        <mesh
          key={i}
          position={[cx, 0.67, -0.15]}
          rotation={[0.34, i === 1 ? 0.12 : -0.14, i * 0.08 - 0.08]}
          geometry={cushionGeometry(0.33, 0.33, 0.15, 0.5)}
          castShadow
        >
          <meshStandardMaterial
            map={velvet.map}
            normalMap={velvet.normalMap}
            color="#8E7A5E"
            roughness={0.85}
            metalness={0.05}
          />
        </mesh>
      ))}

      {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (W / 2 - 0.14), 0, sz * (D / 2 - 0.14)]} castShadow>
          <latheGeometry args={[turnedFoot, 28]} />
          <meshStandardMaterial map={legMaps.map} normalMap={legMaps.normalMap} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

interface Blade {
  angle: number
  lean: number
  height: number
  length: number
  width: number
  tone: string
  curl: number
}

function buildBlades(seed: number, count: number, spread: number): Blade[] {
  const out: Blade[] = []
  for (let i = 0; i < count; i += 1) {
    const r = hashString(`blade:${seed}:${i}`)
    const r2 = hashString(`blade2:${seed}:${i}`)
    // Three loose tiers, so the plant has an inner crown and outer skirt rather than one
    // flat starburst.
    const tier = i % 3
    out.push({
      angle: (i / count) * Math.PI * 2 * 2.7 + r * 0.9,
      lean: (0.16 + tier * 0.16 + r * 0.14) * spread,
      height: 0.2 + (2 - tier) * 0.11 + r2 * 0.12,
      length: 0.26 + r2 * 0.16,
      width: 0.09 + r * 0.05,
      tone: FOLIAGE_TONES[i % FOLIAGE_TONES.length],
      curl: 0.25 + r2 * 0.5,
    })
  }
  return out
}

/** The leaves themselves, shared by the potted plants and the floor trough. */
function Foliage({ seed, count = 30, spread = 1 }: { seed: number; count?: number; spread?: number }) {
  const blades = useMemo(() => buildBlades(seed, count, spread), [seed, count, spread])

  return (
    <group>
      {blades.map((b, i) => {
        const tilt = Math.atan2(b.lean, b.height)
        return (
          <group key={i} rotation={[0, -b.angle, 0]}>
            <group rotation={[0, 0, -tilt]}>
              {/* stem */}
              <mesh position={[0, b.height * 0.5, 0]} castShadow>
                <cylinderGeometry args={[0.004, 0.006, b.height, 5]} />
                <meshStandardMaterial color="#3D5434" roughness={0.9} />
              </mesh>
              {/* leaf, arching over at its tip */}
              <mesh
                position={[0, b.height, 0]}
                rotation={[0, 0, b.curl]}
                scale={[b.width, b.length, 1]}
                geometry={LEAF_GEOMETRY}
                castShadow
              >
                <meshStandardMaterial
                  color={b.tone}
                  roughness={0.74}
                  metalness={0.02}
                  side={DoubleSide}
                />
              </mesh>
            </group>
          </group>
        )
      })}
    </group>
  )
}

/**
 * A potted plant: a glazed ceramic pot and a dense spray of pointed leaves in loose tiers.
 */
export function Plant({
  position,
  scale = 1,
  seed = 1,
  potColor = '#E2D6C0',
}: {
  position: [number, number, number]
  scale?: number
  seed?: number
  /** Cream glazed ceramic by default — terracotta added yet another brown to a brown room. */
  potColor?: string
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.15, 0.32, 24]} />
        <meshStandardMaterial color={potColor} roughness={0.42} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.325, 0]} castShadow>
        <cylinderGeometry args={[0.215, 0.205, 0.05, 24]} />
        <meshStandardMaterial color={potColor} roughness={0.36} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.335, 0]}>
        <cylinderGeometry args={[0.185, 0.185, 0.02, 20]} />
        <meshStandardMaterial color="#33281F" roughness={1} />
      </mesh>

      <group position={[0, 0.35, 0]}>
        <Foliage seed={seed} count={34} spread={1} />
      </group>
    </group>
  )
}

/**
 * A lit planter recess set into the wall: a dark reveal, a row of low foliage and a concealed
 * strip washing down over it. Built as a shallow box standing slightly proud of the plaster
 * rather than a genuine hole — from every angle in the room it reads as a recess, and cutting
 * the wall would mean rebuilding it in pieces the way the window opening is.
 *
 * Being on the wall also keeps the floor clear, which is what stopped the couch feeling
 * jammed against it.
 */
export function PlanterNiche({
  position,
  width = 1.5,
  height = 0.45,
}: {
  position: [number, number, number]
  width?: number
  height?: number
}) {
  const depth = 0.24

  const clumps = useMemo(() => {
    const out: { x: number; scale: number; seed: number }[] = []
    const count = 6
    for (let i = 0; i < count; i += 1) {
      const r = hashString(`niche:${i}`)
      out.push({
        x: (i / (count - 1) - 0.5) * (width - 0.28),
        // Low mounding planting, sized to sit comfortably inside the recess rather than
        // filling it — but not so small it reads as moss.
        scale: 0.4 + r * 0.16,
        seed: 60 + i,
      })
    }
    return out
  }, [width])

  return (
    <group position={position}>
      {/* dark interior */}
      <mesh position={[0, 0, -depth / 2]} receiveShadow>
        <boxGeometry args={[width, height, 0.02]} />
        <meshStandardMaterial color="#4A4036" roughness={0.95} />
      </mesh>

      {/* reveals: head, sill and two jambs */}
      {(
        [
          { pos: [0, height / 2, 0], size: [width, 0.03, depth] },
          { pos: [0, -height / 2, 0], size: [width, 0.03, depth] },
          { pos: [-width / 2, 0, 0], size: [0.03, height, depth] },
          { pos: [width / 2, 0, 0], size: [0.03, height, depth] },
        ] as const
      ).map((piece, i) => (
        <mesh key={i} position={piece.pos as unknown as [number, number, number]} receiveShadow>
          <boxGeometry args={piece.size as unknown as [number, number, number]} />
          <meshStandardMaterial color="#EFE4D2" roughness={0.92} />
        </mesh>
      ))}

      {/* concealed strip along the head, washing down over the foliage */}
      <mesh position={[0, height / 2 - 0.035, 0.055]}>
        <boxGeometry args={[width - 0.1, 0.012, 0.014]} />
        <meshBasicMaterial color="#FFE8C0" toneMapped={false} />
      </mesh>
      {[-0.26, 0.26].map((offset) => (
        <pointLight
          key={offset}
          position={[width * offset, height / 2 - 0.09, 0.02]}
          color="#FFDFAE"
          intensity={0.6}
          distance={1.2}
          decay={2}
        />
      ))}

      {/* soil tray */}
      <mesh position={[0, -height / 2 + 0.04, -0.015]}>
        <boxGeometry args={[width - 0.08, 0.05, depth * 0.66]} />
        <meshStandardMaterial color="#33281F" roughness={1} />
      </mesh>

      {clumps.map((c, i) => (
        <group key={i} position={[c.x, -height / 2 + 0.065, -0.015]} scale={c.scale}>
          <Foliage seed={c.seed} count={16} spread={1.35} />
        </group>
      ))}
    </group>
  )
}
