import { Color, Graphics, Layers, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import { AssetBank } from './AssetBank';
import { COIN_PATTERNS, computeViewportMetrics, GameConfig, PowerupKind, ViewportMetrics } from './GameConfig';
import { HazardKind } from './HeroController';

const POOL_ZAPPER = 'zapper';
const POOL_MISSILE_WARN = 'missile_warn';
const POOL_MISSILE = 'missile';
const POOL_LASER_EMITTER = 'laser_emitter';
const POOL_LASER_BEAM = 'laser_beam';
const POOL_COIN = 'coin';
const POOL_POWERUP = 'powerup';
const POOL_VEHICLE_BOX = 'vehicle_box';
const POOL_EXPLOSION = 'explosion';
const POOL_FX_PUFF = 'spawner_fx_puff';

const COLOR_MISSILE_SMOKE = new Color(255, 206, 152, 255);
const COLOR_COIN_SPARK = new Color(255, 240, 128, 255);
const COLOR_TOKEN_SPARK = new Color(255, 198, 72, 255);
const COLOR_VEHICLE_SPARK = new Color(204, 134, 255, 255);
const COLOR_LASER_WARN_RING = new Color(255, 86, 86, 210);
const COLOR_LASER_WARN_CORE = new Color(255, 224, 180, 230);
const COLOR_LASER_SIGHT = new Color(255, 72, 72, 130);

interface ZapperItem {
    node: Node;
    sprite: Sprite;
    halfLen: number;
    radius: number;
    angleDeg: number;
    rotSpeed: number;
    animTimer: number;
    frameIdx: number;
}

interface MissileItem {
    phase: 'track' | 'lock' | 'fly';
    timer: number;
    y: number;
    warnNode: Node;
    warnSprite: Sprite;
    missileNode: Node | null;
    missileSprite: Sprite | null;
    animTimer: number;
    frameIdx: number;
    trailTimer: number;
}

interface LaserItem {
    phase: 'warn' | 'active' | 'done';
    timer: number;
    activeElapsed: number;
    y: number;
    leftEmitter: Node;
    rightEmitter: Node;
    beamNode: Node;
    beamSprite: Sprite;
    chargeNode: Node;
    chargeGfx: Graphics;
}

interface CoinItem {
    node: Node;
    sprite: Sprite;
    animTimer: number;
    frameIdx: number;
    waveId: number;
}

interface CoinWaveState {
    remaining: number;
    missed: boolean;
}

interface FxPuffItem {
    node: Node;
    opacity: UIOpacity;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    startScale: number;
    endScale: number;
}

interface PowerupItem {
    node: Node;
    kind: PowerupKind;
    baseY: number;
    phase: number;
}

interface VehicleBoxItem {
    node: Node;
    baseY: number;
    phase: number;
}

interface SpinTokenItem {
    node: Node;
    baseY: number;
    phase: number;
    angle: number;
}

interface ExplosionItem {
    node: Node;
    sprite: Sprite;
    timer: number;
    frameIdx: number;
}

export interface SpawnerCallbacks {
    onCoinCollected: (x: number, y: number) => void;
    onCoinWavePerfect: (x: number, y: number, bonusCoins: number) => void;
    onPowerupCollected: (kind: PowerupKind, x: number, y: number) => void;
    onVehicleBoxCollected: (x: number, y: number) => void;
    onSpinTokenCollected: (x: number, y: number) => void;
    onHeroHazardHit: (hazard: HazardKind, hitX: number, hitY: number) => void;
}

/**
 * Procedural fair obstacle, coin-pattern, powerup, and explosion manager.
 * Guarantees ZERO spatial overlap between coins and electric zappers,
 * and keeps electric zappers intact in place when touched!
 */
export class ObstacleSpawner {
    private worldRoot: Node;
    private fxRoot: Node;
    private assets: AssetBank;
    private cb: SpawnerCallbacks;
    private vp: ViewportMetrics;

    private zapperFrames: SpriteFrame[] = [];
    private missileFrames: SpriteFrame[] = [];
    private coinFrames: SpriteFrame[] = [];
    private expFrames: SpriteFrame[] = [];

    private zappers: ZapperItem[] = [];
    private missiles: MissileItem[] = [];
    private lasers: LaserItem[] = [];
    private coins: CoinItem[] = [];
    private coinWaves: Map<number, CoinWaveState> = new Map();
    private nextWaveId = 1;
    private powerups: PowerupItem[] = [];
    private vehicleBoxes: VehicleBoxItem[] = [];
    private spinTokens: SpinTokenItem[] = [];
    private explosions: ExplosionItem[] = [];
    private fxPuffs: FxPuffItem[] = [];

    private zapperTimer = 1.4;
    private missileTimer = 5.5;
    private laserTimer = 11.0;
    private coinTimer = 1.1;
    private powerupTimer = 12.0;
    private nextVehicleDist = GameConfig.VEHICLE_FIRST_DIST;
    private nextTokenDist = GameConfig.TOKEN_FIRST_DIST;

    // Upgrade-driven runtime modifiers
    private magnetRadius = GameConfig.MAGNET_RADIUS;
    private luckMultiplier = 1.0;
    private perfectBonus = GameConfig.PERFECT_WAVE_BONUS;

    // Generous safety clearance (px) so players can collect EVERY coin, powerup, vehicle & token safely without touching any zapper!
    private readonly COIN_ZAPPER_CLEARANCE = 110;
    private readonly PICKUP_ZAPPER_CLEARANCE = 140;

    constructor(
        worldRoot: Node,
        fxRoot: Node,
        assets: AssetBank,
        cb: SpawnerCallbacks,
        vp?: ViewportMetrics
    ) {
        this.worldRoot = worldRoot;
        this.fxRoot = fxRoot;
        this.assets = assets;
        this.cb = cb;
        this.vp = vp ?? computeViewportMetrics();

        for (let i = 0; i < 2; i++) {
            const z = assets.getFrame(`zapper_${i}`);
            if (z) this.zapperFrames.push(z);
            const m = assets.getFrame(`missile_${i}`);
            if (m) this.missileFrames.push(m);
        }
        for (let i = 0; i < 4; i++) {
            const c = assets.getFrame(`coin_${i}`);
            if (c) this.coinFrames.push(c);
            const e = assets.getFrame(`explosion_${i}`);
            if (e) this.expFrames.push(e);
        }
    }

    public setViewport(vp: ViewportMetrics): void {
        this.vp = vp;
        const warnX = this.getMissileWarnX();
        for (const m of this.missiles) {
            if (m.phase !== 'fly') {
                m.warnNode.setPosition(warnX, m.y, 0);
            }
        }
        const beamW = Math.max(200, this.vp.width - 68);
        for (const l of this.lasers) {
            l.leftEmitter.setPosition(-this.vp.halfW + 34, l.y, 0);
            l.rightEmitter.setPosition(this.vp.halfW - 34, l.y, 0);
            const ui = l.beamNode.getComponent(UITransform);
            if (ui) ui.setContentSize(beamW, 44);
        }
    }

    private getMissileWarnX(): number {
        return this.vp.halfW - this.vp.safeRight - 58;
    }

    public setRunModifiers(magnetRadius: number, luckMultiplier: number, perfectBonus: number): void {
        this.magnetRadius = magnetRadius;
        this.luckMultiplier = Math.max(0.5, luckMultiplier);
        this.perfectBonus = perfectBonus;
    }

    /** Destroys all active hazards on screen (used on Revive / Head-Start blast). */
    public clearAllHazards(withExplosion = true): void {
        for (const z of this.zappers) {
            if (withExplosion) this.spawnExplosion(z.node.position.x, z.node.position.y);
            this.assets.releaseSpriteNode(POOL_ZAPPER, z.node, 24);
        }
        for (const m of this.missiles) {
            if (withExplosion && m.missileNode) {
                this.spawnExplosion(m.missileNode.position.x, m.missileNode.position.y);
            }
            this.assets.releaseSpriteNode(POOL_MISSILE_WARN, m.warnNode, 12);
            if (m.missileNode) this.assets.releaseSpriteNode(POOL_MISSILE, m.missileNode, 12);
        }
        for (const l of this.lasers) {
            this.assets.releaseSpriteNode(POOL_LASER_EMITTER, l.leftEmitter, 12);
            this.assets.releaseSpriteNode(POOL_LASER_EMITTER, l.rightEmitter, 12);
            this.assets.releaseSpriteNode(POOL_LASER_BEAM, l.beamNode, 8);
            l.chargeNode.destroy();
        }
        this.zappers = [];
        this.missiles = [];
        this.lasers = [];
        this.zapperTimer = Math.max(this.zapperTimer, 1.5);
        this.missileTimer = Math.max(this.missileTimer, 4.5);
        this.laserTimer = Math.max(this.laserTimer, 6.0);
    }

    public reset(): void {
        for (const z of this.zappers) this.assets.releaseSpriteNode(POOL_ZAPPER, z.node, 24);
        for (const m of this.missiles) {
            this.assets.releaseSpriteNode(POOL_MISSILE_WARN, m.warnNode, 12);
            if (m.missileNode) this.assets.releaseSpriteNode(POOL_MISSILE, m.missileNode, 12);
        }
        for (const l of this.lasers) {
            this.assets.releaseSpriteNode(POOL_LASER_EMITTER, l.leftEmitter, 12);
            this.assets.releaseSpriteNode(POOL_LASER_EMITTER, l.rightEmitter, 12);
            this.assets.releaseSpriteNode(POOL_LASER_BEAM, l.beamNode, 8);
            l.chargeNode.destroy();
        }
        for (const c of this.coins) this.assets.releaseSpriteNode(POOL_COIN, c.node, 96);
        for (const p of this.powerups) this.assets.releaseSpriteNode(POOL_POWERUP, p.node, 12);
        for (const vb of this.vehicleBoxes) this.assets.releaseSpriteNode(POOL_VEHICLE_BOX, vb.node, 6);
        for (const tk of this.spinTokens) tk.node.destroy();
        for (const e of this.explosions) this.assets.releaseSpriteNode(POOL_EXPLOSION, e.node, 16);
        for (const f of this.fxPuffs) this.assets.releaseSpriteNode(POOL_FX_PUFF, f.node, 64);

        this.zappers = [];
        this.missiles = [];
        this.lasers = [];
        this.coins = [];
        this.coinWaves.clear();
        this.powerups = [];
        this.vehicleBoxes = [];
        this.spinTokens = [];
        this.explosions = [];
        this.fxPuffs = [];

        this.zapperTimer = 1.3;
        this.missileTimer = 6.0;
        this.laserTimer = 11.5;
        this.coinTimer = 0.9;
        this.powerupTimer = 10.0 / this.luckMultiplier;
        this.nextVehicleDist = GameConfig.VEHICLE_FIRST_DIST;
        this.nextTokenDist = GameConfig.TOKEN_FIRST_DIST;
    }

    public spawnExplosion(x: number, y: number): void {
        const node = this.assets.acquireSpriteNode(POOL_EXPLOSION, 'Explosion', 'explosion_0', this.fxRoot, 112, 112);
        node.setPosition(x, y, 0);
        this.explosions.push({
            node,
            sprite: node.getComponent(Sprite)!,
            timer: 0,
            frameIdx: 0,
        });
    }

    public update(
        dt: number,
        scrollSpeed: number,
        distanceMeters: number,
        heroCircle: { x: number; y: number; r: number },
        heroDead: boolean,
        magnetActive: boolean,
        allowSpawn = true,
        heroInVehicle = false,
        headStartActive = false,
        allowSlideCollect = false,
        timeScale = 1,
        coinRushActive = false
    ): void {
        this.updateExplosions(dt);
        this.updateFxPuffs(dt, scrollSpeed);

        if (!heroDead && allowSpawn) {
            const hasActiveLaser = this.lasers.length > 0;
            const hazardDt = dt * timeScale;

            // 1. Spawn Zappers (paused while lasers or invincible dash are active)
            if (!hasActiveLaser && !headStartActive) {
                this.zapperTimer -= hazardDt;
                if (this.zapperTimer <= 0) {
                    const spawned = this.spawnZapper(distanceMeters);
                    const minGap = Math.max(0.95, 1.85 - distanceMeters * 0.0005);
                    this.zapperTimer = spawned ? minGap + Math.random() * 0.75 : 0.4;
                }
            }

            // 2. Spawn Homing Missiles (unlocks after 200m, longer interval, dual salvo after 1km)
            if (distanceMeters >= 200 && !hasActiveLaser && !headStartActive) {
                this.missileTimer -= hazardDt;
                if (this.missileTimer <= 0) {
                    this.spawnMissile(heroCircle.y);
                    if (distanceMeters >= 1000 && Math.random() < 0.35) {
                        const altY = heroCircle.y > 0 ? heroCircle.y - 170 : heroCircle.y + 170;
                        this.spawnMissile(this.clampLaneY(altY, 70));
                    }
                    const minInterval = Math.max(4.0, 7.2 - distanceMeters * 0.0011);
                    this.missileTimer = minInterval + Math.random() * 2.8;
                }
            }

            // 3. Spawn Laser Beams (unlocks after 320m)
            if (distanceMeters >= 320 && this.lasers.length === 0 && !headStartActive) {
                this.laserTimer -= hazardDt;
                if (this.laserTimer <= 0) {
                    this.spawnLaserSet(distanceMeters);
                    this.laserTimer = 11.0 + Math.random() * 5.0;
                }
            }

            // 4. Spawn Coin Formations (dense huge piles during 10s Coin Rush!)
            this.coinTimer -= dt;
            if (this.coinTimer <= 0) {
                const spawned = this.spawnCoinPattern(coinRushActive);
                if (coinRushActive) {
                    this.coinTimer = spawned ? 0.56 + Math.random() * 0.34 : 0.22;
                } else {
                    this.coinTimer = spawned ? 2.0 + Math.random() * 1.1 : 0.45;
                }
            }

            // 5. Spawn Powerups (Shield / Magnet / CoinRush / Invincible Dash; Time-Stop Chip unlocks at 2km!)
            if (!headStartActive) {
                this.powerupTimer -= dt;
                if (this.powerupTimer <= 0) {
                    this.spawnPowerup(distanceMeters);
                    this.powerupTimer = (11.0 + Math.random() * 6.0) / this.luckMultiplier;
                }
            }

            // 6. Spawn Vehicle Mystery Box: first right after start (25m), then every 180m!
            if (!headStartActive && distanceMeters >= this.nextVehicleDist) {
                if (!heroInVehicle && this.vehicleBoxes.length === 0) {
                    this.spawnVehicleBox();
                }
                while (this.nextVehicleDist <= distanceMeters) {
                    this.nextVehicleDist += GameConfig.VEHICLE_INTERVAL_DIST;
                }
            }

            // 7. Spawn Spin Token: first at 1000m (1km), then every 500m!
            if (!headStartActive && distanceMeters >= this.nextTokenDist) {
                this.spawnSpinToken();
                while (this.nextTokenDist <= distanceMeters) {
                    this.nextTokenDist += GameConfig.TOKEN_INTERVAL_DIST;
                }
            }
        } else if (heroDead && allowSlideCollect && scrollSpeed > 260) {
            // During Slot Bomb-Launch parabolic flights, keep spawning coins ahead so the flying hero collects them!
            this.coinTimer -= dt;
            if (this.coinTimer <= 0) {
                const spawned = this.spawnCoinPattern(false);
                this.coinTimer = spawned ? 0.42 + Math.random() * 0.28 : 0.16;
            }
        }

        const canCollect = !heroDead || allowSlideCollect;

        // Continue scrolling zappers, coins, missiles, and pickups naturally even during death deceleration!
        this.updateZappers(dt, scrollSpeed, heroCircle, heroDead, headStartActive, timeScale);
        this.updateMissiles(dt, scrollSpeed, heroCircle, heroDead, headStartActive, timeScale);
        this.updateLasers(dt * timeScale, heroCircle, heroDead || headStartActive);
        this.updateCoins(dt, scrollSpeed, heroCircle, magnetActive, heroDead, canCollect);
        this.updatePowerups(dt, scrollSpeed, heroCircle, heroDead);
        this.updateVehicleBoxes(dt, scrollSpeed, heroCircle, heroDead || headStartActive);
        this.updateSpinTokens(dt, scrollSpeed, heroCircle, canCollect);
    }

    private clampLaneY(y: number, margin: number): number {
        const minY = GameConfig.FLOOR_Y + margin;
        const maxY = GameConfig.CEILING_Y - margin;
        return Math.max(minY, Math.min(maxY, y));
    }

    // ------------------------------------------------------------------
    // SPATIAL SEPARATION HELPERS (COINS <-> ZAPPERS)
    // ------------------------------------------------------------------
    private distToZapper(px: number, py: number, z: ZapperItem): number {
        const cx = z.node.position.x;
        const cy = z.node.position.y;
        // For rotating zappers, treat the entire swept circular area as restricted!
        if (z.rotSpeed !== 0) {
            return Math.max(0, Math.hypot(px - cx, py - cy) - z.halfLen);
        }
        const rad = (z.angleDeg * Math.PI) / 180;
        const dx = -Math.sin(rad) * z.halfLen;
        const dy = Math.cos(rad) * z.halfLen;
        return this.pointToSegmentDist(px, py, cx - dx, cy - dy, cx + dx, cy + dy);
    }

    private isPointClearOfZappers(px: number, py: number, clearance: number): boolean {
        for (const z of this.zappers) {
            if (this.distToZapper(px, py, z) < z.radius + clearance) {
                return false;
            }
        }
        return true;
    }

    private isVerticalBandClearOfZappers(px: number, baseY: number, bobAmp: number, clearance: number): boolean {
        const samples = 5;
        for (let s = 0; s < samples; s++) {
            const frac = samples > 1 ? s / (samples - 1) : 0.5;
            const py = baseY - bobAmp + frac * bobAmp * 2;
            if (!this.isPointClearOfZappers(px, py, clearance)) {
                return false;
            }
        }
        return true;
    }

    /** Finds a guaranteed 100% zapper-free (x, baseY) lane across the pickup's entire vertical bobbing flight path! */
    private findClearPickupPlacement(
        baseSpawnX: number,
        bobAmp: number,
        laneMargin: number,
        clearance: number
    ): { x: number; baseY: number } {
        const minY = GameConfig.FLOOR_Y + laneMargin;
        const maxY = GameConfig.CEILING_Y - laneMargin;
        const lanes = 9;
        const candYs: number[] = [];
        for (let i = 0; i < lanes; i++) {
            candYs.push(minY + (maxY - minY) * (i / (lanes - 1)));
        }

        // Try 4 progressive spawn X columns with shuffled corridor heights
        for (let col = 0; col < 4; col++) {
            const candX = baseSpawnX + col * 150;
            // Fisher-Yates shuffle heights so pickup height stays naturally varied
            for (let i = candYs.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = candYs[i];
                candYs[i] = candYs[j];
                candYs[j] = tmp;
            }
            for (const candY of candYs) {
                if (this.isVerticalBandClearOfZappers(candX, candY, bobAmp, clearance)) {
                    return { x: candX, baseY: candY };
                }
            }
        }

        // Mathematical fail-safe: place strictly beyond the rightmost active zapper so zero overlap is ever possible!
        let maxRight = baseSpawnX;
        for (const z of this.zappers) {
            const rightEdge = z.node.position.x + z.halfLen + z.radius + clearance + 60;
            if (rightEdge > maxRight) maxRight = rightEdge;
        }
        const safeY = this.clampLaneY((Math.random() - 0.5) * 260, laneMargin);
        return { x: maxRight, baseY: safeY };
    }

    private isZapperClearOfPickups(
        cx: number,
        cy: number,
        halfLen: number,
        angleDeg: number,
        isRotating: boolean,
        clearance: number
    ): boolean {
        const rad = (angleDeg * Math.PI) / 180;
        const dx = -Math.sin(rad) * halfLen;
        const dy = Math.cos(rad) * halfLen;
        const checkItemBand = (px: number, baseY: number, bobAmp: number): boolean => {
            const samples = 5;
            for (let s = 0; s < samples; s++) {
                const py = baseY - bobAmp + (s / (samples - 1)) * bobAmp * 2;
                const dist = isRotating
                    ? Math.max(0, Math.hypot(px - cx, py - cy) - halfLen)
                    : this.pointToSegmentDist(px, py, cx - dx, cy - dy, cx + dx, cy + dy);
                if (dist < clearance) {
                    return false;
                }
            }
            return true;
        };

        for (const p of this.powerups) {
            if (!checkItemBand(p.node.position.x, p.baseY, 28)) return false;
        }
        for (const vb of this.vehicleBoxes) {
            if (!checkItemBand(vb.node.position.x, vb.baseY, 34)) return false;
        }
        for (const tk of this.spinTokens) {
            if (!checkItemBand(tk.node.position.x, tk.baseY, 26)) return false;
        }
        return true;
    }

    private isZapperClearOfCoins(
        cx: number,
        cy: number,
        halfLen: number,
        angleDeg: number,
        isRotating: boolean,
        clearance: number
    ): boolean {
        const rad = (angleDeg * Math.PI) / 180;
        const dx = -Math.sin(rad) * halfLen;
        const dy = Math.cos(rad) * halfLen;
        for (const c of this.coins) {
            const px = c.node.position.x;
            const py = c.node.position.y;
            const dist = isRotating
                ? Math.max(0, Math.hypot(px - cx, py - cy) - halfLen)
                : this.pointToSegmentDist(px, py, cx - dx, cy - dy, cx + dx, cy + dy);
            if (dist < clearance) {
                return false;
            }
        }
        return true;
    }

    // ------------------------------------------------------------------
    // ZAPPERS
    // ------------------------------------------------------------------
    private spawnZapper(distanceMeters: number): boolean {
        const len = 175 + Math.random() * 55;
        const halfLen = len * 0.42;
        const orientations = [0, 90, 45, -45];
        const canRotate = distanceMeters >= 240 && Math.random() < 0.32;
        const margin = 118;
        const spawnX = this.vp.halfW + 150;

        // Try up to 14 non-overlapping placements so zappers NEVER overlap coins, powerups, vehicles or tokens!
        let chosenY = 0;
        let chosenAngle = 0;
        let found = false;
        for (let attempt = 0; attempt < 14; attempt++) {
            const angleDeg = orientations[Math.floor(Math.random() * orientations.length)];
            const y = this.clampLaneY(
                GameConfig.FLOOR_Y + margin + Math.random() * (GameConfig.CEILING_Y - GameConfig.FLOOR_Y - margin * 2),
                margin
            );
            if (
                this.isZapperClearOfCoins(spawnX, y, halfLen, angleDeg, canRotate, this.COIN_ZAPPER_CLEARANCE) &&
                this.isZapperClearOfPickups(spawnX, y, halfLen, angleDeg, canRotate, this.PICKUP_ZAPPER_CLEARANCE)
            ) {
                chosenY = y;
                chosenAngle = angleDeg;
                found = true;
                break;
            }
        }
        if (!found) {
            return false;
        }

        const node = this.assets.acquireSpriteNode(POOL_ZAPPER, 'Zapper', 'zapper_0', this.worldRoot, 64, len);
        const rotSpeed = canRotate ? (Math.random() < 0.5 ? 65 : -65) : 0;
        node.setPosition(spawnX, chosenY, 0);
        node.setRotationFromEuler(0, 0, chosenAngle);

        this.zappers.push({
            node,
            sprite: node.getComponent(Sprite)!,
            halfLen,
            radius: 17,
            angleDeg: chosenAngle,
            rotSpeed,
            animTimer: 0,
            frameIdx: 0,
        });
        return true;
    }

    private updateZappers(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        heroDead: boolean,
        headStartActive: boolean,
        timeScale = 1
    ): void {
        for (let i = this.zappers.length - 1; i >= 0; i--) {
            const z = this.zappers[i];
            const nx = z.node.position.x - scrollSpeed * dt;
            z.node.setPosition(nx, z.node.position.y, 0);

            if (z.rotSpeed !== 0) {
                z.angleDeg = (z.angleDeg + z.rotSpeed * dt * timeScale) % 360;
                z.node.setRotationFromEuler(0, 0, z.angleDeg);
            }

            z.animTimer += dt * 14;
            if (z.animTimer >= 1 && this.zapperFrames.length > 0) {
                z.animTimer = 0;
                z.frameIdx = (z.frameIdx + 1) % this.zapperFrames.length;
                z.sprite.spriteFrame = this.zapperFrames[z.frameIdx];
            }

            // Accurate rotated capsule-to-circle distance collision!
            if (!heroDead) {
                const rad = (z.angleDeg * Math.PI) / 180;
                const dx = -Math.sin(rad) * z.halfLen;
                const dy = Math.cos(rad) * z.halfLen;
                const cx = z.node.position.x;
                const cy = z.node.position.y;
                const dist = this.pointToSegmentDist(hero.x, hero.y, cx - dx, cy - dy, cx + dx, cy + dy);
                if (dist < hero.r + z.radius) {
                    if (headStartActive) {
                        // Head-start boost smashes right through obstacles!
                        this.spawnExplosion(cx, cy);
                        this.assets.playSfx('sfx_explosion', 0.5);
                        this.assets.releaseSpriteNode(POOL_ZAPPER, z.node, 24);
                        this.zappers.splice(i, 1);
                        continue;
                    }
                    this.cb.onHeroHazardHit('zapper', hero.x, hero.y);
                }
            }

            if (nx < -this.vp.halfW - 180) {
                this.assets.releaseSpriteNode(POOL_ZAPPER, z.node, 24);
                this.zappers.splice(i, 1);
            }
        }
    }

    private pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
        const vx = x2 - x1;
        const vy = y2 - y1;
        const lenSq = vx * vx + vy * vy;
        if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
        let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
    }

    // ------------------------------------------------------------------
    // HOMING MISSILES
    // ------------------------------------------------------------------
    private spawnMissile(targetY: number): void {
        const y = this.clampLaneY(targetY, 55);
        const warnNode = this.assets.acquireSpriteNode(POOL_MISSILE_WARN, 'MissileWarn', 'warning_alert', this.fxRoot, 64, 64);
        warnNode.setPosition(this.getMissileWarnX(), y, 0);
        this.assets.playSfx('sfx_missile_warn', 0.6);

        this.missiles.push({
            phase: 'track',
            timer: 1.35,
            y,
            warnNode,
            warnSprite: warnNode.getComponent(Sprite)!,
            missileNode: null,
            missileSprite: null,
            animTimer: 0,
            frameIdx: 0,
            trailTimer: 0,
        });
    }

    /** Allows Heavy Mech horizontal cannon shells to shoot down incoming flying missiles in mid-air! */
    public tryShootMissile(bx: number, by: number): { x: number; y: number } | null {
        for (let i = this.missiles.length - 1; i >= 0; i--) {
            const m = this.missiles[i];
            if (m.phase !== 'fly' || !m.missileNode) continue;
            const mx = m.missileNode.position.x;
            const my = m.y;
            if (Math.abs(bx - mx) <= 64 && Math.abs(by - my) <= 36) {
                this.spawnExplosion(mx, my);
                this.assets.playSfx('sfx_explosion', 0.68);
                this.assets.releaseSpriteNode(POOL_MISSILE_WARN, m.warnNode, 12);
                this.assets.releaseSpriteNode(POOL_MISSILE, m.missileNode, 12);
                this.missiles.splice(i, 1);
                return { x: mx, y: my };
            }
        }
        return null;
    }

    private updateMissiles(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        heroDead: boolean,
        headStartActive: boolean,
        timeScale = 1
    ): void {
        const lockFrame = this.assets.getFrame('warning_lock');
        const warnX = this.getMissileWarnX();
        const despawnX = -this.vp.halfW - 120;
        const mDt = dt * timeScale;

        for (let i = this.missiles.length - 1; i >= 0; i--) {
            const m = this.missiles[i];
            if (heroDead && m.phase !== 'fly') {
                m.warnNode.active = false;
                continue;
            }
            if (m.phase === 'track') {
                m.timer -= mDt;
                const targetY = this.clampLaneY(hero.y, 55);
                m.y += (targetY - m.y) * Math.min(1, mDt * 4.5);
                m.warnNode.setPosition(warnX, m.y, 0);
                const pulse = 1 + 0.14 * Math.sin(m.timer * 18);
                m.warnNode.setScale(pulse, pulse, 1);

                if (m.timer <= 0) {
                    m.phase = 'lock';
                    m.timer = 0.45;
                    if (lockFrame) m.warnSprite.spriteFrame = lockFrame;
                    this.assets.playSfx('sfx_missile_warn', 0.72);
                }
            } else if (m.phase === 'lock') {
                m.timer -= mDt;
                const blink = Math.floor(m.timer * 24) % 2 === 0;
                m.warnNode.active = blink;
                if (m.timer <= 0) {
                    m.phase = 'fly';
                    m.warnNode.active = false;
                    const mNode = this.assets.acquireSpriteNode(POOL_MISSILE, 'Missile', 'missile_0', this.worldRoot, 96, 48);
                    mNode.setPosition(this.vp.halfW + 70, m.y, 0);
                    m.missileNode = mNode;
                    m.missileSprite = mNode.getComponent(Sprite)!;
                    this.assets.playSfx('sfx_missile_launch', 0.75);
                }
            } else if (m.missileNode && m.missileSprite) {
                const mSpeed = scrollSpeed + 660 * timeScale;
                const nx = m.missileNode.position.x - mSpeed * dt;
                m.missileNode.setPosition(nx, m.y, 0);

                // Exhaust smoke/spark trail behind flying missile
                m.trailTimer -= dt;
                if (m.trailTimer <= 0) {
                    m.trailTimer = 0.026;
                    this.spawnFxPuff(
                        nx + 44,
                        m.y + (Math.random() - 0.5) * 10,
                        Math.random() < 0.5 ? 'spark_1' : 'flame_0',
                        22,
                        COLOR_MISSILE_SMOKE,
                        90 + Math.random() * 70,
                        (Math.random() - 0.5) * 45,
                        0.24,
                        0.75,
                        1.45
                    );
                }

                m.animTimer += dt * 18;
                if (m.animTimer >= 1 && this.missileFrames.length > 0) {
                    m.animTimer = 0;
                    m.frameIdx = (m.frameIdx + 1) % this.missileFrames.length;
                    m.missileSprite.spriteFrame = this.missileFrames[m.frameIdx];
                }

                if (!heroDead) {
                    const dx = Math.abs(hero.x - nx);
                    const dy = Math.abs(hero.y - m.y);
                    if (dx < hero.r + 34 && dy < hero.r + 14) {
                        this.spawnExplosion(nx, m.y);
                        if (!headStartActive) {
                            this.cb.onHeroHazardHit('missile', nx, m.y);
                        } else {
                            this.assets.playSfx('sfx_explosion', 0.5);
                        }
                        this.assets.releaseSpriteNode(POOL_MISSILE_WARN, m.warnNode, 12);
                        this.assets.releaseSpriteNode(POOL_MISSILE, m.missileNode, 12);
                        this.missiles.splice(i, 1);
                        continue;
                    }
                }

                if (nx < despawnX) {
                    this.assets.releaseSpriteNode(POOL_MISSILE_WARN, m.warnNode, 12);
                    this.assets.releaseSpriteNode(POOL_MISSILE, m.missileNode, 12);
                    this.missiles.splice(i, 1);
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // LASER BEAMS
    // ------------------------------------------------------------------
    private spawnLaserSet(distanceMeters: number): void {
        const lanes = [-175, -55, 65, 185];
        const count = distanceMeters >= 700 && Math.random() < 0.55 ? 2 : 1;
        const picked: number[] = [];
        const pool = [...lanes];
        for (let i = 0; i < count; i++) {
            const idx = Math.floor(Math.random() * pool.length);
            picked.push(pool.splice(idx, 1)[0]);
        }

        const beamW = Math.max(200, this.vp.width - 68);
        for (const y of picked) {
            const leftEmitter = this.assets.acquireSpriteNode(POOL_LASER_EMITTER, 'LaserLeft', 'laser_emitter', this.worldRoot, 56, 56);
            const rightEmitter = this.assets.acquireSpriteNode(POOL_LASER_EMITTER, 'LaserRight', 'laser_emitter', this.worldRoot, 56, 56);
            leftEmitter.setPosition(-this.vp.halfW + 34, y, 0);
            rightEmitter.setPosition(this.vp.halfW - 34, y, 0);

            const beamNode = this.assets.acquireSpriteNode(
                POOL_LASER_BEAM,
                'LaserBeam',
                'laser_beam_warn',
                this.worldRoot,
                beamW,
                44
            );
            beamNode.setPosition(0, y, 0);

            const chargeNode = new Node('LaserChargeGfx');
            chargeNode.layer = Layers.Enum.UI_2D;
            chargeNode.parent = this.fxRoot;
            chargeNode.addComponent(UITransform).setContentSize(this.vp.width, 120);
            chargeNode.setPosition(0, y, 0);
            const chargeGfx = chargeNode.addComponent(Graphics);

            this.lasers.push({
                phase: 'warn',
                timer: 1.25,
                activeElapsed: 0,
                y,
                leftEmitter,
                rightEmitter,
                beamNode,
                beamSprite: beamNode.getComponent(Sprite)!,
                chargeNode,
                chargeGfx,
            });
        }
        this.assets.playSfx('sfx_missile_warn', 0.55);
    }

    private updateLasers(dt: number, hero: { x: number; y: number; r: number }, heroDead: boolean): void {
        const activeFrame = this.assets.getFrame('laser_beam_active');
        const beamW = Math.max(200, this.vp.width - 68);

        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const l = this.lasers[i];
            l.timer -= dt;
            if (l.phase === 'warn') {
                const progress = Math.max(0, Math.min(1, 1 - l.timer / 1.25));
                l.beamNode.active = Math.floor(l.timer * 14) % 2 === 0;

                // Charging energy glow rings at both emitters + thin targeting sightline
                const g = l.chargeGfx;
                g.clear();
                const edgeX = this.vp.halfW - 34;
                const pulse = Math.sin(l.timer * 28) * 3;
                const outerR = 14 + progress * 22 + pulse;
                const coreR = 5 + progress * 10;

                g.lineWidth = 2 + progress * 3;
                g.strokeColor = COLOR_LASER_SIGHT;
                g.moveTo(-edgeX + 22, 0);
                g.lineTo(edgeX - 22, 0);
                g.stroke();

                g.lineWidth = 3;
                g.strokeColor = COLOR_LASER_WARN_RING;
                g.fillColor = COLOR_LASER_WARN_CORE;
                g.circle(-edgeX, 0, outerR);
                g.stroke();
                g.circle(edgeX, 0, outerR);
                g.stroke();
                g.circle(-edgeX, 0, coreR);
                g.fill();
                g.circle(edgeX, 0, coreR);
                g.fill();

                if (l.timer <= 0) {
                    l.phase = 'active';
                    l.timer = 1.15;
                    l.activeElapsed = 0;
                    g.clear();
                    l.beamNode.active = true;
                    if (activeFrame) l.beamSprite.spriteFrame = activeFrame;
                    if (!heroDead) {
                        this.assets.playSfx('sfx_laser', 0.78);
                    }
                }
            } else if (l.phase === 'active') {
                l.activeElapsed += dt;
                // Punchy initial beam expansion flare decaying smoothly to normal width
                const flare = Math.max(0, 1 - l.activeElapsed / 0.16);
                const ui = l.beamNode.getComponent(UITransform);
                if (ui) {
                    ui.setContentSize(beamW, 44 + flare * 24);
                }

                if (!heroDead && Math.abs(hero.y - l.y) < hero.r + 15) {
                    this.cb.onHeroHazardHit('laser', hero.x, hero.y);
                }
                if (l.timer <= 0) {
                    this.assets.releaseSpriteNode(POOL_LASER_EMITTER, l.leftEmitter, 12);
                    this.assets.releaseSpriteNode(POOL_LASER_EMITTER, l.rightEmitter, 12);
                    this.assets.releaseSpriteNode(POOL_LASER_BEAM, l.beamNode, 8);
                    l.chargeNode.destroy();
                    this.lasers.splice(i, 1);
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // COINS & POWERUPS (100% CLEAR OF ZAPPERS!)
    // ------------------------------------------------------------------
    private isPointClearOfCoins(px: number, py: number, minDist: number): boolean {
        for (const c of this.coins) {
            const dx = px - c.node.position.x;
            const dy = py - c.node.position.y;
            if (dx * dx + dy * dy < minDist * minDist) {
                return false;
            }
        }
        return true;
    }

    private getRightmostCoinX(): number {
        let maxX = -Infinity;
        for (const c of this.coins) {
            if (c.node.position.x > maxX) maxX = c.node.position.x;
        }
        return maxX;
    }

    private spawnCoinPattern(denseRush = false): boolean {
        const rushPatterns: Array<Array<[number, number]>> = [
            [
                [0, -1], [1, -1], [2, -1], [3, -1], [4, -1], [5, -1], [6, -1],
                [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0],
                [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
            ],
            [
                [3, 2], [4, 2],
                [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
                [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0],
                [1, -1], [2, -1], [3, -1], [4, -1], [5, -1], [6, -1],
                [3, -2], [4, -2],
            ],
        ];
        const pattern = denseRush
            ? rushPatterns[Math.floor(Math.random() * rushPatterns.length)]
            : COIN_PATTERNS[Math.floor(Math.random() * COIN_PATTERNS.length)];
        const step = denseRush ? 46 : 50;
        const coinMinClearance = 56;
        // Never allow a new coin formation to spawn horizontally overlapping an active formation!
        const minSpawnX = Math.max(this.vp.halfW + 100, this.getRightmostCoinX() + 110);

        // Try multiple candidate positions until ALL coins have full clearance from BOTH zappers AND existing coins!
        for (let attempt = 0; attempt < 16; attempt++) {
            const baseX = minSpawnX + Math.floor(attempt / 4) * 140;
            const baseY = this.clampLaneY((Math.random() - 0.5) * 320, 125);

            let allClear = true;
            const coords: Array<[number, number]> = [];
            for (const [col, row] of pattern) {
                const cx = baseX + col * step;
                const cy = this.clampLaneY(baseY + row * step, 42);
                if (
                    !this.isPointClearOfZappers(cx, cy, this.COIN_ZAPPER_CLEARANCE) ||
                    !this.isPointClearOfCoins(cx, cy, coinMinClearance)
                ) {
                    allClear = false;
                    break;
                }
                coords.push([cx, cy]);
            }

            if (allClear) {
                const waveId = this.nextWaveId++;
                this.coinWaves.set(waveId, { remaining: coords.length, missed: false });
                for (let idx = 0; idx < coords.length; idx++) {
                    const [cx, cy] = coords[idx];
                    const node = this.assets.acquireSpriteNode(POOL_COIN, 'Coin', 'coin_0', this.worldRoot, 42, 42);
                    node.setPosition(cx, cy, 0);
                    this.coins.push({
                        node,
                        sprite: node.getComponent(Sprite)!,
                        animTimer: (idx * 0.12) % 1,
                        frameIdx: idx % 4,
                        waveId,
                    });
                }
                return true;
            }
        }
        return false;
    }

    private updateCoins(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        magnetActive: boolean,
        heroDead: boolean,
        canCollect: boolean
    ): void {
        const despawnX = -this.vp.halfW - 80;
        for (let i = this.coins.length - 1; i >= 0; i--) {
            const c = this.coins[i];
            const prevX = c.node.position.x;
            let x = prevX - scrollSpeed * dt;
            let y = c.node.position.y;

            if (!heroDead && magnetActive) {
                const dx = hero.x - x;
                const dy = hero.y - y;
                const dist = Math.hypot(dx, dy);
                if (dist < this.magnetRadius && dist > 1) {
                    const pull = 780 * dt;
                    x += (dx / dist) * pull;
                    y += (dy / dist) * pull;
                }
            }

            c.node.setPosition(x, y, 0);

            c.animTimer += dt * 10;
            if (c.animTimer >= 1 && this.coinFrames.length > 0) {
                c.animTimer = 0;
                c.frameIdx = (c.frameIdx + 1) % this.coinFrames.length;
                c.sprite.spriteFrame = this.coinFrames[c.frameIdx];
            }

            // Swept segment pickup check so fast bomb-launch parabolic flights never tunnel past coins!
            const pickupDist =
                heroDead && canCollect
                    ? this.pointToSegmentDist(hero.x, hero.y, prevX, y, x, y)
                    : Math.hypot(hero.x - x, hero.y - y);
            const pickupRad = heroDead && canCollect ? hero.r + 48 : hero.r + 24;
            if (canCollect && pickupDist < pickupRad) {
                // Softened coin volume so dense coin waves feel pleasant and non-intrusive!
                this.assets.playSfx('sfx_coin', 0.22);
                this.spawnCoinPickupSparkle(x, y);
                this.cb.onCoinCollected(x, y);

                const wave = this.coinWaves.get(c.waveId);
                if (wave) {
                    wave.remaining -= 1;
                    if (wave.remaining <= 0) {
                        this.coinWaves.delete(c.waveId);
                        if (!wave.missed) {
                            this.cb.onCoinWavePerfect(x, y, this.perfectBonus);
                        }
                    }
                }

                this.assets.releaseSpriteNode(POOL_COIN, c.node, 96);
                this.coins.splice(i, 1);
                continue;
            }

            if (x < despawnX) {
                const wave = this.coinWaves.get(c.waveId);
                if (wave) {
                    wave.missed = true;
                    wave.remaining -= 1;
                    if (wave.remaining <= 0) {
                        this.coinWaves.delete(c.waveId);
                    }
                }
                this.assets.releaseSpriteNode(POOL_COIN, c.node, 96);
                this.coins.splice(i, 1);
            }
        }
    }

    private spawnPowerup(distanceMeters: number): void {
        const r = Math.random();
        let kind: PowerupKind = 'shield';
        if (distanceMeters < GameConfig.TIMESTOP_UNLOCK_DIST) {
            // Before 2km, never spawn Time-Stop Chip!
            if (r < 0.29) kind = 'shield';
            else if (r < 0.56) kind = 'magnet';
            else if (r < 0.78) kind = 'coinrush';
            else kind = 'dash';
        } else {
            if (r < 0.24) kind = 'shield';
            else if (r < 0.46) kind = 'magnet';
            else if (r < 0.64) kind = 'timestop';
            else if (r < 0.82) kind = 'coinrush';
            else kind = 'dash';
        }

        const frameMap: Record<PowerupKind, string> = {
            shield: 'powerup_shield',
            magnet: 'powerup_magnet',
            timestop: 'powerup_timestop',
            coinrush: 'powerup_coinrush',
            dash: 'powerup_dash',
        };
        const placement = this.findClearPickupPlacement(this.vp.halfW + 100, 28, 92, this.PICKUP_ZAPPER_CLEARANCE);
        const node = this.assets.acquireSpriteNode(POOL_POWERUP, 'Powerup', frameMap[kind], this.worldRoot, 64, 64);
        node.setPosition(placement.x, placement.baseY, 0);
        this.powerups.push({ node, kind, baseY: placement.baseY, phase: 0 });
    }

    private updatePowerups(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        heroDead: boolean
    ): void {
        const despawnX = -this.vp.halfW - 80;
        for (let i = this.powerups.length - 1; i >= 0; i--) {
            const p = this.powerups[i];
            p.phase += dt * 4.5;
            // Match zapper horizontal scroll speed (1.0x) so no zapper can ever overtake and overlap the powerup's flight path!
            const x = p.node.position.x - scrollSpeed * dt;
            const y = p.baseY + Math.sin(p.phase) * 28;
            p.node.setPosition(x, y, 0);

            if (!heroDead && Math.hypot(hero.x - x, hero.y - y) < hero.r + 32) {
                this.assets.playSfx('sfx_coin', 0.45);
                this.cb.onPowerupCollected(p.kind, x, y);
                this.assets.releaseSpriteNode(POOL_POWERUP, p.node, 12);
                this.powerups.splice(i, 1);
                continue;
            }

            if (x < despawnX) {
                this.assets.releaseSpriteNode(POOL_POWERUP, p.node, 12);
                this.powerups.splice(i, 1);
            }
        }
    }

    // ------------------------------------------------------------------
    // VEHICLE MYSTERY BOX & LUCKY SPIN TOKENS
    // ------------------------------------------------------------------
    private spawnVehicleBox(): void {
        const placement = this.findClearPickupPlacement(this.vp.halfW + 100, 34, 102, this.PICKUP_ZAPPER_CLEARANCE);
        const node = this.assets.acquireSpriteNode(POOL_VEHICLE_BOX, 'VehicleBox', 'vehicle_box', this.worldRoot, 68, 68);
        node.setPosition(placement.x, placement.baseY, 0);
        this.vehicleBoxes.push({ node, baseY: placement.baseY, phase: 0 });
    }

    private updateVehicleBoxes(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        disabled: boolean
    ): void {
        const despawnX = -this.vp.halfW - 90;
        for (let i = this.vehicleBoxes.length - 1; i >= 0; i--) {
            const vb = this.vehicleBoxes[i];
            vb.phase += dt * 4.2;
            // Match zapper horizontal scroll speed (1.0x) so no zapper can ever overtake and overlap the vehicle box!
            const x = vb.node.position.x - scrollSpeed * dt;
            const y = vb.baseY + Math.sin(vb.phase) * 34;
            vb.node.setPosition(x, y, 0);
            const pulse = 1 + 0.08 * Math.sin(vb.phase * 1.8);
            vb.node.setScale(pulse, pulse, 1);

            if (!disabled && Math.hypot(hero.x - x, hero.y - y) < hero.r + 38) {
                this.assets.playSfx('sfx_jet_rainbow', 0.3);
                for (let k = 0; k < 5; k++) {
                    const ang = (k / 5) * Math.PI * 2;
                    this.spawnFxPuff(x, y, 'spark_0', 30, COLOR_VEHICLE_SPARK, Math.cos(ang) * 180, Math.sin(ang) * 180, 0.28, 0.8, 1.4);
                }
                this.cb.onVehicleBoxCollected(x, y);
                this.assets.releaseSpriteNode(POOL_VEHICLE_BOX, vb.node, 6);
                this.vehicleBoxes.splice(i, 1);
                continue;
            }

            if (x < despawnX) {
                this.assets.releaseSpriteNode(POOL_VEHICLE_BOX, vb.node, 6);
                this.vehicleBoxes.splice(i, 1);
            }
        }
    }

    private spawnSpinToken(): void {
        const placement = this.findClearPickupPlacement(this.vp.halfW + 100, 26, 95, this.PICKUP_ZAPPER_CLEARANCE);
        const node = this.assets.createSpriteNode('SpinToken', 'spin_token', this.worldRoot, 58, 58);
        node.setPosition(placement.x, placement.baseY, 0);
        this.spinTokens.push({ node, baseY: placement.baseY, phase: 0, angle: 0 });
    }

    private updateSpinTokens(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        canCollect: boolean
    ): void {
        const despawnX = -this.vp.halfW - 90;
        for (let i = this.spinTokens.length - 1; i >= 0; i--) {
            const tk = this.spinTokens[i];
            tk.phase += dt * 4.8;
            tk.angle = (tk.angle + 110 * dt) % 360;
            // Match zapper horizontal scroll speed (1.0x) so no zapper can ever overtake and overlap the token!
            const x = tk.node.position.x - scrollSpeed * dt;
            const y = tk.baseY + Math.sin(tk.phase) * 26;
            tk.node.setPosition(x, y, 0);
            tk.node.setRotationFromEuler(0, 0, tk.angle);

            if (canCollect && Math.hypot(hero.x - x, hero.y - y) < hero.r + 34) {
                this.assets.playSfx('sfx_coin', 0.65);
                for (let k = 0; k < 4; k++) {
                    const ang = (k / 4) * Math.PI * 2;
                    this.spawnFxPuff(x, y, 'spark_0', 28, COLOR_TOKEN_SPARK, Math.cos(ang) * 160, Math.sin(ang) * 160, 0.25, 0.8, 1.35);
                }
                this.cb.onSpinTokenCollected(x, y);
                tk.node.destroy();
                this.spinTokens.splice(i, 1);
                continue;
            }

            if (x < despawnX) {
                tk.node.destroy();
                this.spinTokens.splice(i, 1);
            }
        }
    }

    private spawnCoinPickupSparkle(x: number, y: number): void {
        for (let i = 0; i < 2; i++) {
            const angle = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 90;
            this.spawnFxPuff(
                x,
                y,
                i === 0 ? 'spark_0' : 'spark_1',
                i === 0 ? 28 : 20,
                COLOR_COIN_SPARK,
                Math.cos(angle) * spd,
                Math.sin(angle) * spd,
                0.18,
                0.7,
                1.25
            );
        }
    }

    private spawnFxPuff(
        x: number,
        y: number,
        frameName: string,
        size: number,
        color: Color,
        vx: number,
        vy: number,
        maxLife: number,
        startScale: number,
        endScale: number
    ): void {
        const node = this.assets.acquireSpriteNode(POOL_FX_PUFF, 'FxPuff', frameName, this.fxRoot, size, size);
        node.setPosition(x, y, 0);
        node.setScale(startScale, startScale, 1);
        const sp = node.getComponent(Sprite);
        if (sp) sp.color = color;
        const opacity = node.getComponent(UIOpacity) ?? node.addComponent(UIOpacity);
        opacity.opacity = 230;
        this.fxPuffs.push({ node, opacity, vx, vy, life: 0, maxLife, startScale, endScale });
    }

    private updateFxPuffs(dt: number, scrollSpeed: number): void {
        for (let i = this.fxPuffs.length - 1; i >= 0; i--) {
            const f = this.fxPuffs[i];
            f.life += dt;
            const ratio = Math.min(1, f.life / f.maxLife);
            const nx = f.node.position.x + (f.vx - scrollSpeed * 0.35) * dt;
            const ny = f.node.position.y + f.vy * dt;
            f.node.setPosition(nx, ny, 0);
            const sc = f.startScale + (f.endScale - f.startScale) * ratio;
            f.node.setScale(sc, sc, 1);
            f.opacity.opacity = Math.floor(230 * (1 - ratio));
            if (f.life >= f.maxLife) {
                f.opacity.opacity = 255;
                this.assets.releaseSpriteNode(POOL_FX_PUFF, f.node, 64);
                this.fxPuffs.splice(i, 1);
            }
        }
    }

    private updateExplosions(dt: number): void {
        for (let i = this.explosions.length - 1; i >= 0; i--) {
            const e = this.explosions[i];
            e.timer += dt * 12;
            const idx = Math.floor(e.timer);
            if (idx >= this.expFrames.length) {
                this.assets.releaseSpriteNode(POOL_EXPLOSION, e.node, 16);
                this.explosions.splice(i, 1);
            } else if (idx !== e.frameIdx) {
                e.frameIdx = idx;
                e.sprite.spriteFrame = this.expFrames[idx];
            }
        }
    }
}
