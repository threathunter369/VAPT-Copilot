"use client"

import { useEffect, useRef, useState, useMemo } from 'react'
import * as THREE from 'three'
import { Zap, Skull, Activity, ShieldAlert, Crosshair, AlertTriangle, Globe, Lock, Search, Play, Pause } from 'lucide-react'

// --- Constants & Types ---
const EARTH_RADIUS = 5
const CLOUDS_RADIUS = 5.08
const ATMOSPHERE_RADIUS = 5.3

// Extended Country List (Lat, Lon)
const COUNTRIES: Record<string, [number, number]> = {
    "US": [37.0902, -95.7129], // USA
    "CN": [35.8617, 104.1954], // China
    "RU": [61.5240, 105.3188], // Russia
    "BR": [-14.2350, -51.9253], // Brazil
    "IN": [20.5937, 78.9629], // India
    "DE": [51.1657, 10.4515], // Germany
    "GB": [55.3781, -3.4360], // UK
    "FR": [46.2276, 2.2137], // France
    "JP": [36.2048, 138.2529], // Japan
    "AU": [-25.2744, 133.7751], // Australia
    "CA": [56.1304, -106.3468], // Canada
    "KR": [35.9078, 127.7669], // South Korea
    "KP": [40.3399, 127.5101], // North Korea
    "IR": [32.4279, 53.6880], // Iran
    "IL": [31.0461, 34.8516], // Israel
    "UA": [48.3794, 31.1656], // Ukraine
    "SA": [23.8859, 45.0792], // Saudi Arabia
    "ZA": [-30.5595, 22.9375], // South Africa
    "NG": [9.0820, 8.6753], // Nigeria
    "MX": [23.6345, -102.5528], // Mexico
    "ID": [-0.7893, 113.9213], // Indonesia
    "TR": [38.9637, 35.2433], // Turkey
    "PK": [30.3753, 69.3451], // Pakistan
    "VN": [14.0583, 108.2772], // Vietnam
    "PH": [12.8797, 121.7740], // Philippines
    "EG": [26.8206, 30.8025], // Egypt
}

const ATTACK_TYPES = {
    ddos: { label: "DDoS", color: "#ef4444", icon: Zap },     // Red
    sql_injection: { label: "SQL Injection", color: "#facc15", icon: Activity }, // Yellow
    malware: { label: "Malware", color: "#a855f7", icon: Skull }, // Purple
    phishing: { label: "Phishing", color: "#3b82f6", icon: ShieldAlert }, // Blue
    ransomware: { label: "Ransomware", color: "#ec4899", icon: Lock }, // Pink
    apt: { label: "APT", color: "#22c55e", icon: Crosshair }, // Green
}

interface AttackEvent {
    id: string
    source_country: string
    target_country: string
    attack_type: keyof typeof ATTACK_TYPES
    intensity: number
    timestamp: number
}

// --- Helper Functions ---
const latLonToVector3 = (lat: number, lon: number, radius: number) => {
    const phi = (90 - lat) * (Math.PI / 180)
    const theta = (lon + 180) * (Math.PI / 180)
    const x = -(radius * Math.sin(phi) * Math.cos(theta))
    const z = radius * Math.sin(phi) * Math.sin(theta)
    const y = radius * Math.cos(phi)
    return new THREE.Vector3(x, y, z)
}

// --- Component ---
export function ThreatMap() {
    const mountRef = useRef<HTMLDivElement>(null)
    const [events, setEvents] = useState<AttackEvent[]>([])
    const [hoveredCountry, setHoveredCountry] = useState<string | null>(null)
    const [isPaused, setIsPaused] = useState(false)
    const [stats, setStats] = useState({ total_attacks: 0, active_threats: 0 })

    useEffect(() => {
        if (!mountRef.current) return

        // 1. Scene Setup
        const width = mountRef.current.clientWidth
        const height = mountRef.current.clientHeight

        const scene = new THREE.Scene()
        // scene.background = new THREE.Color(0x020205) // Deep space black/blue handled by CSS bg
        scene.fog = new THREE.FogExp2(0x000000, 0.02)

        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000)
        camera.position.set(0, 0, 16) // Centered

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
        renderer.setSize(width, height)
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        // Enable tone mapping for realistic lighting
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.outputColorSpace = THREE.SRGBColorSpace
        mountRef.current.appendChild(renderer.domElement)

        // 2. Lighting (Sunlight + Ambient)
        const ambientLight = new THREE.AmbientLight(0x111111, 2)
        scene.add(ambientLight)

        const sunLight = new THREE.DirectionalLight(0xffffff, 2.5)
        sunLight.position.set(50, 20, 30)
        sunLight.castShadow = true
        scene.add(sunLight)

        // Rim light for the "Glow rim"
        const rimLight = new THREE.SpotLight(0x4488ff, 5)
        rimLight.position.set(-20, 10, -10)
        rimLight.lookAt(0, 0, 0)
        scene.add(rimLight)

        // 3. Globals & Materials
        const textureLoader = new THREE.TextureLoader()
        const earthGroup = new THREE.Group() // Holds Earth + Clouds + Atmosphere
        scene.add(earthGroup)

        // --- EARTH MESH ---
        const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 64, 64)
        const earthMat = new THREE.MeshPhongMaterial({
            map: textureLoader.load('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg'),
            specularMap: textureLoader.load('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_specular_2048.jpg'),
            normalMap: textureLoader.load('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_normal_2048.jpg'),
            specular: new THREE.Color(0x333333),
            shininess: 15,
            emissiveMap: textureLoader.load('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_lights_2048.png'),
            emissive: new THREE.Color(0xffff88),
            emissiveIntensity: 0.4 // Night lights
        })
        const earth = new THREE.Mesh(earthGeo, earthMat)
        earthGroup.add(earth)

        // --- CLOUDS ---
        const cloudsGeo = new THREE.SphereGeometry(CLOUDS_RADIUS, 64, 64)
        const cloudsMat = new THREE.MeshPhongMaterial({
            map: textureLoader.load('https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_clouds_1024.png'),
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
        })
        const clouds = new THREE.Mesh(cloudsGeo, cloudsMat)
        earthGroup.add(clouds)

        // --- ATMOSPHERE GLOW ---
        const atmosGeo = new THREE.SphereGeometry(ATMOSPHERE_RADIUS, 64, 64)
        // Custom simple glow via fresnel-like opacity
        const atmosMat = new THREE.MeshPhongMaterial({
            color: 0x3b82f6,
            transparent: true,
            opacity: 0.15,
            side: THREE.BackSide,
            blending: THREE.AdditiveBlending,
        })
        const atmosphere = new THREE.Mesh(atmosGeo, atmosMat)
        earthGroup.add(atmosphere)

        // --- STARS ---
        const starGeo = new THREE.BufferGeometry()
        const starCount = 3000
        const starPos = new Float32Array(starCount * 3)
        for (let i = 0; i < starCount * 3; i++) {
            starPos[i] = (Math.random() - 0.5) * 100
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
        const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1, transparent: true, opacity: 0.8 })
        const stars = new THREE.Points(starGeo, starMat)
        scene.add(stars)

        // --- INTERACTION: Raycaster & Markers ---
        const raycaster = new THREE.Raycaster()
        const mouse = new THREE.Vector2()
        const markersGroup = new THREE.Group()
        earthGroup.add(markersGroup)

        // Pre-create generic markers (hidden)
        const markerMesh = new THREE.Mesh(
            new THREE.RingGeometry(0.1, 0.15, 32),
            new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
        )
        // We will repurpose this logic to dynamically "LookAt" the normal

        // --- ATTACK SYSTEM ---
        const attacksGroup = new THREE.Group()
        earthGroup.add(attacksGroup)

        let activeAttacks: any[] = []

        const createAttackVisual = (data: AttackEvent) => {
            const sCoords = COUNTRIES[data.source_country as keyof typeof COUNTRIES] || [0, 0]
            const tCoords = COUNTRIES[data.target_country as keyof typeof COUNTRIES] || [0, 0]

            const vStart = latLonToVector3(sCoords[0], sCoords[1], EARTH_RADIUS)
            const vEnd = latLonToVector3(tCoords[0], tCoords[1], EARTH_RADIUS)

            // Calculate height based on distance
            const dist = vStart.distanceTo(vEnd)
            const height = EARTH_RADIUS + Math.min(dist * 0.8, 4) // Vary arc height

            const mid = vStart.clone().add(vEnd).multiplyScalar(0.5).normalize().multiplyScalar(height)
            const curve = new THREE.QuadraticBezierCurve3(vStart, mid, vEnd)

            const points = curve.getPoints(40)
            const geometry = new THREE.BufferGeometry().setFromPoints(points)

            const color = ATTACK_TYPES[data.attack_type as keyof typeof ATTACK_TYPES].color || "#ffffff"
            const material = new THREE.LineBasicMaterial({
                color: new THREE.Color(color),
                transparent: true,
                opacity: 0.8,
                blending: THREE.AdditiveBlending
            })

            const line = new THREE.Line(geometry, material)
            attacksGroup.add(line)

            // Particle (Projectile)
            const particleGeo = new THREE.SphereGeometry(0.08, 8, 8)
            const particleMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) })
            const particle = new THREE.Mesh(particleGeo, particleMat)
            earthGroup.add(particle) // Add to earthGroup to rotate with it

            activeAttacks.push({
                line,
                particle,
                curve,
                progress: 0,
                speed: 0.005 + (Math.random() * 0.015), // Vary speed
                dead: false
            })
        }

        // --- ANIMATION LOOP ---
        let frameId = 0
        let targetRotationX = 0
        let targetRotationY = 0
        let isDragging = false
        let previousMousePosition = { x: 0, y: 0 }
        const autoRotateSpeed = 0.001

        const animate = () => {
            frameId = requestAnimationFrame(animate)

            // Auto Rotate or Drag
            if (!isDragging) {
                earthGroup.rotation.y += autoRotateSpeed
                // Slight recovery to center pitch
                earthGroup.rotation.x *= 0.95
            } else {
                // Drag inertia could be added here, but direct is distinct
            }

            // Clouds move independently
            clouds.rotation.y += 0.0003

            // Animate Attacks
            for (let i = activeAttacks.length - 1; i >= 0; i--) {
                const atk = activeAttacks[i]
                atk.progress += atk.speed

                if (atk.progress >= 1) {
                    atk.dead = true
                    attacksGroup.remove(atk.line)
                    earthGroup.remove(atk.particle)
                    atk.line.geometry.dispose()
                    atk.line.material.dispose()
                    atk.particle.geometry.dispose()
                    atk.particle.material.dispose()
                    activeAttacks.splice(i, 1)
                } else {
                    // Update opacity (fade out at end)
                    atk.line.material.opacity = Math.max(0, 1 - atk.progress)

                    // Move particle
                    const pos = atk.curve.getPoint(atk.progress)
                    // We need to apply the specific rotation of earthGroup if the particle wasn't child of it?
                    // Actually, if particle IS child of earthGroup, it rotates with earth.
                    // BUT the CURVE was calculated in local space (assuming earth is at 0,0,0 unrotated).
                    // Wait, createAttackVisual calculates vectors based on static lat/lon.
                    // If earthGroup rotates, the static vectors are correct relative to the group.
                    // So adding children to earthGroup is CORRECT.
                    atk.particle.position.copy(pos)
                }
            }

            // --- HOVER LOGIC ---
            // Simple logic: Find closest country point to mouse intersection
            raycaster.setFromCamera(mouse, camera)
            const intersects = raycaster.intersectObject(earth)

            if (intersects.length > 0) {
                const point = intersects[0].point.clone().applyMatrix4(earthGroup.matrixWorld.clone().invert()) // Get local point

                let minDist = 999
                let winner = null

                // Brute force check closest country
                for (const [code, [lat, lon]] of Object.entries(COUNTRIES)) {
                    const countryPos = latLonToVector3(lat, lon, EARTH_RADIUS)
                    const dist = point.distanceTo(countryPos)
                    if (dist < 0.6) { // Threshold
                        if (dist < minDist) {
                            minDist = dist
                            winner = code
                        }
                    }
                }
                setHoveredCountry(winner)

                // Slight rotation follow mouse (Parallax) if zoom allows
                if (!isDragging) {
                    // Very subtle look-at
                }
            } else {
                setHoveredCountry(null)
            }

            renderer.render(scene, camera)
        }
        animate()

        // --- EVENT HANDLERS ---
        const onMouseDown = (e: MouseEvent) => {
            isDragging = true
            previousMousePosition = { x: e.clientX, y: e.clientY }
        }
        const onMouseMove = (e: MouseEvent) => {
            // Update raycaster mouse
            const rect = mountRef.current!.getBoundingClientRect()
            mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
            mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1

            if (isDragging) {
                const deltaMove = {
                    x: e.clientX - previousMousePosition.x,
                    y: e.clientY - previousMousePosition.y
                }
                earthGroup.rotation.y += deltaMove.x * 0.005
                earthGroup.rotation.x += deltaMove.y * 0.005
                previousMousePosition = { x: e.clientX, y: e.clientY }
            }
        }
        const onMouseUp = () => { isDragging = false }
        const onWheel = (e: WheelEvent) => {
            e.preventDefault()
            const delta = e.deltaY * 0.01
            camera.position.z = Math.max(7, Math.min(30, camera.position.z + delta))
        }

        const dom = mountRef.current
        dom.addEventListener('mousedown', onMouseDown)
        dom.addEventListener('mousemove', onMouseMove)
        window.addEventListener('mouseup', onMouseUp) // catch drags outside
        dom.addEventListener('wheel', onWheel, { passive: false })


        // --- DATA GENERATOR LOOP ---
        const interval = setInterval(() => {
            if (isPaused) return

            // Burst logic
            const burst = Math.random() > 0.8
            const attackCount = burst ? Math.floor(Math.random() * 4) + 2 : 1

            const countryKeys = Object.keys(COUNTRIES)

            const newAttacks: AttackEvent[] = []

            for (let k = 0; k < attackCount; k++) {
                let src = countryKeys[Math.floor(Math.random() * countryKeys.length)]
                let tgt = countryKeys[Math.floor(Math.random() * countryKeys.length)]
                while (src === tgt) tgt = countryKeys[Math.floor(Math.random() * countryKeys.length)]

                const typeKeys = Object.keys(ATTACK_TYPES) as (keyof typeof ATTACK_TYPES)[]
                // Weight attacks from high-activity? Simulate by preferring major powers logic if needed
                const type = typeKeys[Math.floor(Math.random() * typeKeys.length)]

                const eventData: AttackEvent = {
                    id: Math.random().toString(36).substr(2, 9),
                    source_country: src,
                    target_country: tgt,
                    attack_type: type,
                    intensity: Math.random(),
                    timestamp: Date.now() / 1000
                }

                newAttacks.push(eventData)
                createAttackVisual(eventData)

                // Bidirectional chance
                if (Math.random() > 0.9) {
                    createAttackVisual({ ...eventData, source_country: tgt, target_country: src })
                }
            }

            setEvents(prev => [...newAttacks, ...prev].slice(0, 10))
            setStats(prev => ({
                total_attacks: prev.total_attacks + attackCount,
                active_threats: prev.active_threats + (Math.random() > 0.5 ? 1 : 0) // crude sim
            }))

        }, 1200) // Attack frequency

        // Cleanup
        return () => {
            cancelAnimationFrame(frameId)
            clearInterval(interval)
            dom.removeEventListener('mousedown', onMouseDown)
            dom.removeEventListener('mousemove', onMouseMove)
            window.removeEventListener('mouseup', onMouseUp)
            dom.removeEventListener('wheel', onWheel)
            dom.removeChild(renderer.domElement)

            earthGeo.dispose()
            earthMat.dispose()
            cloudsGeo.dispose()
            cloudsMat.dispose()
            renderer.dispose()
        }

    }, [isPaused])

    return (
        <div className="w-full relative bg-black/90 rounded-2xl border border-gray-800 shadow-2xl mb-8 overflow-hidden group">
            {/* Background Effects */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-blue-900/10 via-black to-black pointer-events-none" />

            {/* Top Bar */}
            <div className="absolute top-0 left-0 w-full p-4 flex justify-between items-start pointer-events-none z-10 bg-gradient-to-b from-black/80 to-transparent">
                <div>
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                        <Globe className="text-blue-500 animate-pulse" />
                        GLOBAL THREAT INTEL
                    </h2>
                    <div className="flex gap-4 mt-2 text-xs font-mono text-gray-400">
                        <span>MONITORED NODES: <span className="text-white">5,241</span></span>
                        <span>ACTIVE CAMPAIGNS: <span className="text-red-400">{stats.active_threats}</span></span>
                    </div>
                </div>

                {/* Control Panel (Paused state) */}
                <div className="pointer-events-auto">
                    <button
                        onClick={() => setIsPaused(!isPaused)}
                        className="p-2 rounded bg-gray-800 hover:bg-gray-700 text-white border border-gray-600 transition-colors"
                    >
                        {isPaused ? <Play size={16} /> : <Pause size={16} />}
                    </button>
                </div>
            </div>

            {/* Main 3D Canvas */}
            <div ref={mountRef} className="w-full h-[600px] cursor-move relative z-0" />

            {/* Hover Tooltip - Follows country check */}
            {hoveredCountry && (
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20">
                    <div className="bg-black/80 backdrop-blur border border-blue-500 text-blue-100 px-3 py-1 rounded text-sm font-mono shadow-[0_0_15px_rgba(59,130,246,0.5)]">
                        TARGET: {hoveredCountry}
                    </div>
                </div>
            )}

            {/* Interaction Hint */}
            <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-[10px] text-gray-500 font-mono opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                DRAG TO ROTATE • SCROLL TO ZOOM
            </div>

            {/* Live Feed Overlay (Right) */}
            <div className="absolute top-20 right-4 w-72 max-h-[500px] flex flex-col gap-2 z-10 pointer-events-none">
                {events.map((ev) => {
                    const typeInfo = ATTACK_TYPES[ev.attack_type]
                    const Icon = typeInfo.icon
                    return (
                        <div key={ev.id} className="bg-black/60 backdrop-blur-md border border-gray-700/50 p-3 rounded-r-lg border-l-4 shadow-lg animate-in slide-in-from-right duration-500"
                            style={{ borderLeftColor: typeInfo.color }}>
                            <div className="flex justify-between items-center mb-1">
                                <div className="flex items-center gap-2">
                                    <Icon size={12} style={{ color: typeInfo.color }} />
                                    <span className="text-[10px] font-bold text-gray-200 uppercase tracking-wider">{typeInfo.label}</span>
                                </div>
                                <span className="text-[9px] text-gray-500">{new Date(ev.timestamp * 1000).toLocaleTimeString()}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs font-mono text-gray-300">
                                <span>{ev.source_country}</span>
                                <span className="text-gray-600">➔</span>
                                <span>{ev.target_country}</span>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Legend (Bottom Left) */}
            <div className="absolute bottom-4 left-4 z-10 bg-black/50 backdrop-blur p-2 rounded border border-gray-800">
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {(Object.keys(ATTACK_TYPES) as Array<keyof typeof ATTACK_TYPES>).map(key => (
                        <div key={key} className="flex items-center gap-2">
                            <div className="w-1.5 h-1.5 rounded-full shadow-[0_0_5px]" style={{ backgroundColor: ATTACK_TYPES[key].color, boxShadow: `0 0 5px ${ATTACK_TYPES[key].color}` }}></div>
                            <span className="text-[10px] text-gray-400 capitalize">{ATTACK_TYPES[key].label}</span>
                        </div>
                    ))}
                </div>
            </div>

        </div>
    )
}
