import { Node, Sprite, SpriteFrame } from 'cc';
import { AssetBank } from './AssetBank';
import { COIN_PATTERNS, GameConfig } from './GameConfig';
import { HazardKind } from './HeroController';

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
}

interface LaserItem {
    phase: 'warn' | 'active' | 'done';
    timer: number;
    y: number;
    leftEmitter: Node;
    rightEmitter: Node;
    beamNode: Node;
    beamSprite: Sprite;
}

interface CoinItem {
    node: Node;
    sprite: Sprite;
    animTimer: number;
    frameIdx: number;
}

interface PowerupItem {
    node: Node;
    kind: 'shield' | 'magnet';
    baseY: number;
    phase: number;
}

interface ExplosionItem {
    node: Node;
    sprite: Sprite;
    timer: number;
    frameIdx: number;
}

export interface SpawnerCallbacks {
    onCoinCollected: () => void;
    onPowerupCollected: (kind: 'shield' | 'magnet') => void;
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

    private zapperFrames: SpriteFrame[] = [];
    private missileFrames: SpriteFrame[] = [];
    private coinFrames: SpriteFrame[] = [];
    private expFrames: SpriteFrame[] = [];

    private zappers: ZapperItem[] = [];
    private missiles: MissileItem[] = [];
    private lasers: LaserItem[] = [];
    private coins: CoinItem[] = [];
    private powerups: PowerupItem[] = [];
    private explosions: ExplosionItem[] = [];

    private zapperTimer = 1.4;
    private missileTimer = 5.5;
    private laserTimer = 11.0;
    private coinTimer = 1.1;
    private powerupTimer = 12.0;

    // Generous safety clearance (px) so players can collect EVERY coin in a pattern safely without touching any zapper!
    private readonly COIN_ZAPPER_CLEARANCE = 110;

    constructor(worldRoot: Node, fxRoot: Node, assets: AssetBank, cb: SpawnerCallbacks) {
        this.worldRoot = worldRoot;
        this.fxRoot = fxRoot;
        this.assets = assets;
        this.cb = cb;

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

    public reset(): void {
        for (const z of this.zappers) z.node.destroy();
        for (const m of this.missiles) {
            m.warnNode.destroy();
            if (m.missileNode) m.missileNode.destroy();
        }
        for (const l of this.lasers) {
            l.leftEmitter.destroy();
            l.rightEmitter.destroy();
            l.beamNode.destroy();
        }
        for (const c of this.coins) c.node.destroy();
        for (const p of this.powerups) p.node.destroy();
        for (const e of this.explosions) e.node.destroy();

        this.zappers = [];
        this.missiles = [];
        this.lasers = [];
        this.coins = [];
        this.powerups = [];
        this.explosions = [];

        this.zapperTimer = 1.3;
        this.missileTimer = 5.0;
        this.laserTimer = 11.5;
        this.coinTimer = 0.9;
        this.powerupTimer = 10.0;
    }

    public spawnExplosion(x: number, y: number): void {
        const node = this.assets.createSpriteNode('Explosion', 'explosion_0', this.fxRoot, 112, 112);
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
        allowSpawn = true
    ): void {
        this.updateExplosions(dt);

        if (!heroDead && allowSpawn) {
            const hasActiveLaser = this.lasers.length > 0;

            // 1. Spawn Zappers (paused while lasers are active)
            if (!hasActiveLaser) {
                this.zapperTimer -= dt;
                if (this.zapperTimer <= 0) {
                    const spawned = this.spawnZapper(distanceMeters);
                    const minGap = Math.max(0.95, 1.85 - distanceMeters * 0.0005);
                    this.zapperTimer = spawned ? minGap + Math.random() * 0.75 : 0.4;
                }
            }

            // 2. Spawn Homing Missiles (unlocks after 100m)
            if (distanceMeters >= 100 && !hasActiveLaser) {
                this.missileTimer -= dt;
                if (this.missileTimer <= 0) {
                    this.spawnMissile(heroCircle.y);
                    if (distanceMeters >= 850 && Math.random() < 0.35) {
                        const altY = heroCircle.y > 0 ? heroCircle.y - 170 : heroCircle.y + 170;
                        this.spawnMissile(this.clampLaneY(altY, 70));
                    }
                    const minInterval = Math.max(2.6, 5.4 - distanceMeters * 0.0012);
                    this.missileTimer = minInterval + Math.random() * 2.2;
                }
            }

            // 3. Spawn Laser Beams (unlocks after 320m)
            if (distanceMeters >= 320 && this.lasers.length === 0) {
                this.laserTimer -= dt;
                if (this.laserTimer <= 0) {
                    this.spawnLaserSet(distanceMeters);
                    this.laserTimer = 11.0 + Math.random() * 5.0;
                }
            }

            // 4. Spawn Coin Formations (guaranteed clear of all zappers!)
            this.coinTimer -= dt;
            if (this.coinTimer <= 0) {
                const spawned = this.spawnCoinPattern();
                this.coinTimer = spawned ? 2.0 + Math.random() * 1.1 : 0.45;
            }

            // 5. Spawn Shield / Magnet Powerups
            this.powerupTimer -= dt;
            if (this.powerupTimer <= 0) {
                this.spawnPowerup();
                this.powerupTimer = 14.0 + Math.random() * 7.0;
            }
        }

        // Continue scrolling zappers, coins, missiles, and powerups naturally even during death deceleration!
        this.updateZappers(dt, scrollSpeed, heroCircle, heroDead);
        this.updateMissiles(dt, scrollSpeed, heroCircle, heroDead);
        this.updateLasers(dt, heroCircle, heroDead);
        this.updateCoins(dt, scrollSpeed, heroCircle, magnetActive, heroDead);
        this.updatePowerups(dt, scrollSpeed, heroCircle, heroDead);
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
        const spawnX = GameConfig.HALF_W + 150;

        // Try up to 10 non-overlapping placements so zappers NEVER overlap coin formations!
        let chosenY = 0;
        let chosenAngle = 0;
        let found = false;
        for (let attempt = 0; attempt < 10; attempt++) {
            const angleDeg = orientations[Math.floor(Math.random() * orientations.length)];
            const y = this.clampLaneY(
                GameConfig.FLOOR_Y + margin + Math.random() * (GameConfig.CEILING_Y - GameConfig.FLOOR_Y - margin * 2),
                margin
            );
            if (this.isZapperClearOfCoins(spawnX, y, halfLen, angleDeg, canRotate, this.COIN_ZAPPER_CLEARANCE)) {
                chosenY = y;
                chosenAngle = angleDeg;
                found = true;
                break;
            }
        }
        if (!found) {
            return false;
        }

        const node = this.assets.createSpriteNode('Zapper', 'zapper_0', this.worldRoot, 64, len);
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
        heroDead: boolean
    ): void {
        for (let i = this.zappers.length - 1; i >= 0; i--) {
            const z = this.zappers[i];
            const nx = z.node.position.x - scrollSpeed * dt;
            z.node.setPosition(nx, z.node.position.y, 0);

            if (z.rotSpeed !== 0) {
                z.angleDeg = (z.angleDeg + z.rotSpeed * dt) % 360;
                z.node.setRotationFromEuler(0, 0, z.angleDeg);
            }

            z.animTimer += dt * 14;
            if (z.animTimer >= 1 && this.zapperFrames.length > 0) {
                z.animTimer = 0;
                z.frameIdx = (z.frameIdx + 1) % this.zapperFrames.length;
                z.sprite.spriteFrame = this.zapperFrames[z.frameIdx];
            }

            // Accurate rotated capsule-to-circle distance collision!
            // IMPORTANT: The zapper STAYS INTACT in its original position when touched!
            if (!heroDead) {
                const rad = (z.angleDeg * Math.PI) / 180;
                const dx = -Math.sin(rad) * z.halfLen;
                const dy = Math.cos(rad) * z.halfLen;
                const cx = z.node.position.x;
                const cy = z.node.position.y;
                const dist = this.pointToSegmentDist(hero.x, hero.y, cx - dx, cy - dy, cx + dx, cy + dy);
                if (dist < hero.r + z.radius) {
                    this.cb.onHeroHazardHit('zapper', hero.x, hero.y);
                }
            }

            if (nx < -GameConfig.HALF_W - 180) {
                z.node.destroy();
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
        const warnNode = this.assets.createSpriteNode('MissileWarn', 'warning_alert', this.fxRoot, 64, 64);
        warnNode.setPosition(GameConfig.HALF_W - 58, y, 0);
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
        });
    }

    private updateMissiles(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        heroDead: boolean
    ): void {
        const lockFrame = this.assets.getFrame('warning_lock');

        for (let i = this.missiles.length - 1; i >= 0; i--) {
            const m = this.missiles[i];
            if (heroDead && m.phase !== 'fly') {
                m.warnNode.active = false;
                continue;
            }
            if (m.phase === 'track') {
                m.timer -= dt;
                const targetY = this.clampLaneY(hero.y, 55);
                m.y += (targetY - m.y) * Math.min(1, dt * 4.5);
                m.warnNode.setPosition(GameConfig.HALF_W - 58, m.y, 0);
                const pulse = 1 + 0.14 * Math.sin(m.timer * 18);
                m.warnNode.setScale(pulse, pulse, 1);

                if (m.timer <= 0) {
                    m.phase = 'lock';
                    m.timer = 0.45;
                    if (lockFrame) m.warnSprite.spriteFrame = lockFrame;
                    this.assets.playSfx('sfx_missile_warn', 0.72);
                }
            } else if (m.phase === 'lock') {
                m.timer -= dt;
                const blink = Math.floor(m.timer * 24) % 2 === 0;
                m.warnNode.active = blink;
                if (m.timer <= 0) {
                    m.phase = 'fly';
                    m.warnNode.active = false;
                    const mNode = this.assets.createSpriteNode('Missile', 'missile_0', this.worldRoot, 96, 48);
                    mNode.setPosition(GameConfig.HALF_W + 70, m.y, 0);
                    m.missileNode = mNode;
                    m.missileSprite = mNode.getComponent(Sprite)!;
                    this.assets.playSfx('sfx_missile_launch', 0.75);
                }
            } else if (m.missileNode && m.missileSprite) {
                const mSpeed = scrollSpeed + 660;
                const nx = m.missileNode.position.x - mSpeed * dt;
                m.missileNode.setPosition(nx, m.y, 0);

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
                        this.cb.onHeroHazardHit('missile', nx, m.y);
                        m.warnNode.destroy();
                        m.missileNode.destroy();
                        this.missiles.splice(i, 1);
                        continue;
                    }
                }

                if (nx < -GameConfig.HALF_W - 120) {
                    m.warnNode.destroy();
                    m.missileNode.destroy();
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

        for (const y of picked) {
            const leftEmitter = this.assets.createSpriteNode('LaserLeft', 'laser_emitter', this.worldRoot, 56, 56);
            const rightEmitter = this.assets.createSpriteNode('LaserRight', 'laser_emitter', this.worldRoot, 56, 56);
            leftEmitter.setPosition(-GameConfig.HALF_W + 34, y, 0);
            rightEmitter.setPosition(GameConfig.HALF_W - 34, y, 0);

            const beamNode = this.assets.createSpriteNode(
                'LaserBeam',
                'laser_beam_warn',
                this.worldRoot,
                GameConfig.DESIGN_W - 100,
                44
            );
            beamNode.setPosition(0, y, 0);

            this.lasers.push({
                phase: 'warn',
                timer: 1.25,
                y,
                leftEmitter,
                rightEmitter,
                beamNode,
                beamSprite: beamNode.getComponent(Sprite)!,
            });
        }
        this.assets.playSfx('sfx_missile_warn', 0.55);
    }

    private updateLasers(dt: number, hero: { x: number; y: number; r: number }, heroDead: boolean): void {
        const activeFrame = this.assets.getFrame('laser_beam_active');

        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const l = this.lasers[i];
            l.timer -= dt;
            if (l.phase === 'warn') {
                l.beamNode.active = Math.floor(l.timer * 14) % 2 === 0;
                if (l.timer <= 0) {
                    l.phase = 'active';
                    l.timer = 1.15;
                    l.beamNode.active = true;
                    if (activeFrame) l.beamSprite.spriteFrame = activeFrame;
                    this.assets.playSfx('sfx_laser', 0.78);
                }
            } else if (l.phase === 'active') {
                if (!heroDead && Math.abs(hero.y - l.y) < hero.r + 15) {
                    this.cb.onHeroHazardHit('laser', hero.x, hero.y);
                }
                if (l.timer <= 0) {
                    l.leftEmitter.destroy();
                    l.rightEmitter.destroy();
                    l.beamNode.destroy();
                    this.lasers.splice(i, 1);
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // COINS & POWERUPS (100% CLEAR OF ZAPPERS!)
    // ------------------------------------------------------------------
    private spawnCoinPattern(): boolean {
        const pattern = COIN_PATTERNS[Math.floor(Math.random() * COIN_PATTERNS.length)];
        const step = 50;

        // Try multiple candidate positions until ALL coins in the formation have full clearance from zappers!
        for (let attempt = 0; attempt < 12; attempt++) {
            const baseX = GameConfig.HALF_W + 100 + Math.floor(attempt / 4) * 140;
            const baseY = this.clampLaneY((Math.random() - 0.5) * 320, 125);

            let allClear = true;
            const coords: Array<[number, number]> = [];
            for (const [col, row] of pattern) {
                const cx = baseX + col * step;
                const cy = this.clampLaneY(baseY + row * step, 42);
                if (!this.isPointClearOfZappers(cx, cy, this.COIN_ZAPPER_CLEARANCE)) {
                    allClear = false;
                    break;
                }
                coords.push([cx, cy]);
            }

            if (allClear) {
                for (let idx = 0; idx < coords.length; idx++) {
                    const [cx, cy] = coords[idx];
                    const node = this.assets.createSpriteNode('Coin', 'coin_0', this.worldRoot, 42, 42);
                    node.setPosition(cx, cy, 0);
                    this.coins.push({
                        node,
                        sprite: node.getComponent(Sprite)!,
                        animTimer: (idx * 0.12) % 1,
                        frameIdx: idx % 4,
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
        heroDead: boolean
    ): void {
        for (let i = this.coins.length - 1; i >= 0; i--) {
            const c = this.coins[i];
            let x = c.node.position.x - scrollSpeed * dt;
            let y = c.node.position.y;

            if (!heroDead && magnetActive) {
                const dx = hero.x - x;
                const dy = hero.y - y;
                const dist = Math.hypot(dx, dy);
                if (dist < GameConfig.MAGNET_RADIUS && dist > 1) {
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

            if (!heroDead && Math.hypot(hero.x - x, hero.y - y) < hero.r + 24) {
                // Softened coin volume so dense coin waves feel pleasant and non-intrusive!
                this.assets.playSfx('sfx_coin', 0.22);
                this.cb.onCoinCollected();
                c.node.destroy();
                this.coins.splice(i, 1);
                continue;
            }

            if (x < -GameConfig.HALF_W - 80) {
                c.node.destroy();
                this.coins.splice(i, 1);
            }
        }
    }

    private spawnPowerup(): void {
        const kind: 'shield' | 'magnet' = Math.random() < 0.55 ? 'shield' : 'magnet';
        const frame = kind === 'shield' ? 'powerup_shield' : 'powerup_magnet';
        const spawnX = GameConfig.HALF_W + 90;
        let baseY = this.clampLaneY((Math.random() - 0.5) * 300, 90);
        for (let attempt = 0; attempt < 6; attempt++) {
            const cand = this.clampLaneY((Math.random() - 0.5) * 300, 90);
            if (this.isPointClearOfZappers(spawnX, cand, 90)) {
                baseY = cand;
                break;
            }
        }
        const node = this.assets.createSpriteNode('Powerup', frame, this.worldRoot, 60, 60);
        node.setPosition(spawnX, baseY, 0);
        this.powerups.push({ node, kind, baseY, phase: 0 });
    }

    private updatePowerups(
        dt: number,
        scrollSpeed: number,
        hero: { x: number; y: number; r: number },
        heroDead: boolean
    ): void {
        for (let i = this.powerups.length - 1; i >= 0; i--) {
            const p = this.powerups[i];
            p.phase += dt * 4.5;
            const x = p.node.position.x - scrollSpeed * 0.82 * dt;
            const y = p.baseY + Math.sin(p.phase) * 28;
            p.node.setPosition(x, y, 0);

            if (!heroDead && Math.hypot(hero.x - x, hero.y - y) < hero.r + 32) {
                this.assets.playSfx('sfx_coin', 0.45);
                this.cb.onPowerupCollected(p.kind);
                p.node.destroy();
                this.powerups.splice(i, 1);
                continue;
            }

            if (x < -GameConfig.HALF_W - 80) {
                p.node.destroy();
                this.powerups.splice(i, 1);
            }
        }
    }

    private updateExplosions(dt: number): void {
        for (let i = this.explosions.length - 1; i >= 0; i--) {
            const e = this.explosions[i];
            e.timer += dt * 12;
            const idx = Math.floor(e.timer);
            if (idx >= this.expFrames.length) {
                e.node.destroy();
                this.explosions.splice(i, 1);
            } else if (idx !== e.frameIdx) {
                e.frameIdx = idx;
                e.sprite.spriteFrame = this.expFrames[idx];
            }
        }
    }
}
