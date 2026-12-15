import { Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { AssetBank } from './AssetBank';
import { computeViewportMetrics, GameConfig, LAB_SECTORS, ViewportMetrics } from './GameConfig';

const POOL_SCIENTIST = 'scientist';
const POOL_SCI_ALERT = 'sci_alert';

interface ScrollLayer {
    name: string;
    layerKey: 'farFrame' | 'midFrame' | 'floorFrame';
    holder: Node;
    tiles: Node[];
    factor: number;
}

interface ScientistNpc {
    node: Node;
    sprite: Sprite;
    alertNode: Node | null;
    alertTimer: number;
    state: 'calm' | 'panic' | 'down';
    dir: number;      // 1 = right, -1 = left
    walkSpeed: number;
    knockVx: number;
    animTimer: number;
    frameIdx: number;
}

/**
 * 3-layer seamless horizontal parallax laboratory background + interactive scientist NPCs:
 * - Before wall breach: leisurely strolling with calm expression & clipboard (`scientist_walk_0..3`).
 * - After wall breach (or when hero approaches): startled `!` popup + panicked sprinting (`scientist_run_0..1`).
 * - Shot by jetpack bullets: immediately collapses onto the floor (`scientist_down`).
 */
export class ParallaxBg {
    private layers: ScrollLayer[] = [];
    private scientists: ScientistNpc[] = [];
    private walkFrames: SpriteFrame[] = [];
    private panicFrames: SpriteFrame[] = [];
    private sciDownFrame: SpriteFrame | null = null;
    private sciSpawnTimer = 1.5;
    private root: Node;
    private assets: AssetBank;
    private vp: ViewportMetrics;
    private activeSectorIndex = 0;

    constructor(bgRoot: Node, assets: AssetBank, vp?: ViewportMetrics) {
        this.root = bgRoot;
        this.assets = assets;
        this.vp = vp ?? computeViewportMetrics();
        this.buildLayers();

        for (let i = 0; i < 4; i++) {
            const wf = assets.getFrame(`scientist_walk_${i}`);
            if (wf) this.walkFrames.push(wf);
        }
        for (let i = 0; i < 2; i++) {
            const pf = assets.getFrame(`scientist_run_${i}`);
            if (pf) this.panicFrames.push(pf);
        }
        this.sciDownFrame = assets.getFrame('scientist_down');
    }

    public setViewport(vp: ViewportMetrics): void {
        this.vp = vp;
        this.ensureTileCoverage();
    }

    /**
     * Switches to the redrawn pixel-art background set for `sectorIndex`.
     * When `immediate` is false (during gameplay at 1km, 2km, 3km...), incoming tiles
     * recycling on the right edge seamlessly adopt the new scene's textures!
     */
    public setSectorTheme(sectorIndex: number, immediate = false): void {
        this.activeSectorIndex = Math.max(0, sectorIndex);
        const halfTile = GameConfig.DESIGN_W * 0.5;
        for (const layer of this.layers) {
            const sf = this.getLayerFrame(layer.layerKey, this.activeSectorIndex);
            if (!sf) continue;
            for (const tile of layer.tiles) {
                if (immediate || tile.position.x - halfTile >= this.vp.halfW + 4) {
                    const sp = tile.getComponent(Sprite);
                    if (sp && sp.spriteFrame !== sf) {
                        sp.spriteFrame = sf;
                    }
                }
            }
        }
    }

    private getLayerFrame(layerKey: 'farFrame' | 'midFrame' | 'floorFrame', sectorIndex: number): SpriteFrame | null {
        const sector = LAB_SECTORS[sectorIndex % LAB_SECTORS.length];
        return this.assets.getFrame(sector[layerKey]);
    }

    private getNeededTileCount(): number {
        return Math.max(3, Math.ceil(this.vp.width / GameConfig.DESIGN_W) + 2);
    }

    private ensureTileCoverage(): void {
        const needed = this.getNeededTileCount();
        const W = GameConfig.DESIGN_W;
        for (const layer of this.layers) {
            if (layer.tiles.length >= needed) continue;
            let maxX = -Infinity;
            for (const t of layer.tiles) {
                if (t.position.x > maxX) maxX = t.position.x;
            }
            if (!isFinite(maxX)) maxX = -W;
            while (layer.tiles.length < needed) {
                const idx = layer.tiles.length;
                const frameName = LAB_SECTORS[this.activeSectorIndex % LAB_SECTORS.length][layer.layerKey];
                const tile = this.assets.createSpriteNode(
                    `${layer.name}_${idx}`,
                    frameName,
                    layer.holder,
                    W,
                    GameConfig.DESIGN_H
                );
                maxX += W;
                tile.setPosition(maxX, 0, 0);
                layer.tiles.push(tile);
            }
        }
    }

    private buildLayers(): void {
        const specs: Array<{ name: string; layerKey: 'farFrame' | 'midFrame' | 'floorFrame'; factor: number }> = [
            { name: 'FarLab', layerKey: 'farFrame', factor: 0.42 },
            { name: 'MidPipes', layerKey: 'midFrame', factor: 0.64 },
            { name: 'FloorCeiling', layerKey: 'floorFrame', factor: 1.0 },
        ];

        const count = this.getNeededTileCount();
        for (const spec of specs) {
            const holder = new Node(spec.name);
            holder.parent = this.root;
            const tiles: Node[] = [];
            const frameName = LAB_SECTORS[0][spec.layerKey];
            for (let i = 0; i < count; i++) {
                const tile = this.assets.createSpriteNode(
                    `${spec.name}_${i}`,
                    frameName,
                    holder,
                    GameConfig.DESIGN_W,
                    GameConfig.DESIGN_H
                );
                tile.setPosition((i - 1) * GameConfig.DESIGN_W, 0, 0);
                tiles.push(tile);
            }
            this.layers.push({
                name: spec.name,
                layerKey: spec.layerKey,
                holder,
                tiles,
                factor: spec.factor,
            });
        }
    }

    public reset(spawnTitleScientists = false): void {
        this.ensureTileCoverage();
        this.setSectorTheme(0, true);
        for (const layer of this.layers) {
            for (let i = 0; i < layer.tiles.length; i++) {
                layer.tiles[i].setPosition((i - 1) * GameConfig.DESIGN_W, 0, 0);
            }
        }
        for (const s of this.scientists) {
            this.releaseScientist(s);
        }
        this.scientists = [];
        this.sciSpawnTimer = 1.1;

        if (spawnTitleScientists) {
            const rightBound = Math.min(420, this.vp.halfW - 120);
            // 3 scientists calmly strolling in the lab BEFORE the wall is breached!
            this.spawnScientistAt(-160, 1, 28, 'calm');
            this.spawnScientistAt(150, -1, 24, 'calm');
            this.spawnScientistAt(rightBound, -1, 30, 'calm');
        }
    }

    private releaseScientist(s: ScientistNpc): void {
        if (s.alertNode) {
            this.assets.releaseSpriteNode(POOL_SCI_ALERT, s.alertNode, 16);
            s.alertNode = null;
        }
        this.assets.releaseSpriteNode(POOL_SCIENTIST, s.node, 16);
    }

    /** Called the instant the hero blasts open the left wall! */
    public triggerLabPanic(): void {
        for (const s of this.scientists) {
            if (s.state === 'calm') {
                this.switchToPanic(s, true);
            }
        }
    }

    private switchToPanic(s: ScientistNpc, showAlert: boolean): void {
        s.state = 'panic';
        s.dir = 1; // flee away to the right!
        s.node.setScale(1, 1, 1);
        s.walkSpeed = 145 + Math.random() * 55;
        s.frameIdx = 0;
        s.animTimer = 0;
        if (this.panicFrames[0]) {
            s.sprite.spriteFrame = this.panicFrames[0];
        }
        if (showAlert && !s.alertNode) {
            const alert = this.assets.acquireSpriteNode(POOL_SCI_ALERT, 'SciAlert', 'warning_alert', s.node, 30, 30);
            alert.setPosition(0, 68, 0);
            s.alertNode = alert;
            s.alertTimer = 0.7;
        }
    }

    /**
     * Checks if a downward jetpack bullet hits an alive scientist on the floor.
     * If hit, the scientist immediately collapses onto the floor!
     */
    public tryShootScientist(bx: number, by: number): { x: number; y: number } | null {
        if (by > GameConfig.FLOOR_Y + 106 || by < GameConfig.FLOOR_Y - 12) {
            return null;
        }
        for (const s of this.scientists) {
            if (s.state === 'down') continue;
            const sx = s.node.position.x;
            const sy = s.node.position.y;
            if (Math.abs(bx - sx) <= 36 && by <= sy + 52 && by >= GameConfig.FLOOR_Y - 6) {
                this.knockDownScientist(s);
                return { x: sx, y: Math.max(GameConfig.FLOOR_Y + 22, by) };
            }
        }
        return null;
    }

    private knockDownScientist(s: ScientistNpc): void {
        s.state = 'down';
        s.knockVx = 170;
        if (s.alertNode) {
            this.assets.releaseSpriteNode(POOL_SCI_ALERT, s.alertNode, 16);
            s.alertNode = null;
        }
        if (this.sciDownFrame) {
            s.sprite.spriteFrame = this.sciDownFrame;
        }
        const ui = s.node.getComponent(UITransform);
        if (ui) {
            ui.setContentSize(112, 64);
        }
        s.node.setScale(s.dir >= 0 ? 1 : -1, 1, 1);
        s.node.setPosition(s.node.position.x, GameConfig.FLOOR_Y + 24, 0);
    }

    /** Calm unhurried walking update on the Title Screen BEFORE the wall is blasted. */
    public updateTitleIdle(dt: number): void {
        const rightBound = Math.min(520, this.vp.halfW - 90);
        for (const s of this.scientists) {
            if (s.state !== 'calm') continue;
            let nx = s.node.position.x + s.dir * s.walkSpeed * dt;
            if (nx < -325) {
                nx = -325;
                s.dir = 1;
                s.node.setScale(1, 1, 1);
            } else if (nx > rightBound) {
                nx = rightBound;
                s.dir = -1;
                s.node.setScale(-1, 1, 1);
            }
            s.node.setPosition(nx, s.node.position.y, 0);
            // Slow leisurely stroll cycle (~3.8 fps)
            s.animTimer += dt * 3.8;
            if (s.animTimer >= 1 && this.walkFrames.length > 0) {
                s.animTimer = 0;
                s.frameIdx = (s.frameIdx + 1) % this.walkFrames.length;
                s.sprite.spriteFrame = this.walkFrames[s.frameIdx];
            }
        }
    }

    public update(dt: number, scrollSpeed: number, heroFlying: boolean, allowSpawn = true): void {
        const W = GameConfig.DESIGN_W;
        const halfW = W * 0.5;
        const recycleLeftX = -this.vp.halfW - W * 0.6;
        const offscreenRightEdge = this.vp.halfW + 6;

        for (const layer of this.layers) {
            const dx = scrollSpeed * layer.factor * dt;
            let maxX = -Infinity;
            for (const tile of layer.tiles) {
                const x = tile.position.x - dx;
                tile.setPosition(x, 0, 0);
                if (x > maxX) maxX = x;
            }
            const targetFrame = this.getLayerFrame(layer.layerKey, this.activeSectorIndex);
            for (const tile of layer.tiles) {
                if (tile.position.x <= recycleLeftX) {
                    tile.setPosition(maxX + W, 0, 0);
                    maxX += W;
                }
                // Guarantee EVERY tile waiting off-screen right immediately adopts the new 1km/2km/3km scene!
                if (targetFrame && tile.position.x - halfW >= offscreenRightEdge) {
                    const sp = tile.getComponent(Sprite);
                    if (sp && sp.spriteFrame !== targetFrame) {
                        sp.spriteFrame = targetFrame;
                    }
                }
            }
        }

        // Guaranteed >= 1 scientist on screen at all times, probabilistic multi-spawn up to max 6!
        if (allowSpawn) {
            const MAX_SCIENTISTS_ON_SCREEN = 6;
            let aliveVisible = 0;
            for (const s of this.scientists) {
                if (s.state !== 'down' && s.node.position.x >= -this.vp.halfW - 20 && s.node.position.x <= this.vp.halfW + 140) {
                    aliveVisible += 1;
                }
            }
            this.sciSpawnTimer -= dt;

            const mustGuaranteeOne = aliveVisible === 0 && this.scientists.length < MAX_SCIENTISTS_ON_SCREEN;
            const timerReady = this.sciSpawnTimer <= 0 && this.scientists.length < MAX_SCIENTISTS_ON_SCREEN;

            if (mustGuaranteeOne || timerReady) {
                const slots = MAX_SCIENTISTS_ON_SCREEN - this.scientists.length;
                // Probabilistic wave size: 1 (42%), 2 (28%), 3 (16%), 4 (9%), 5-6 (5%), capped at remaining slots!
                const r = Math.random();
                let desired = 1;
                if (r < 0.42) desired = 1;
                else if (r < 0.70) desired = 2;
                else if (r < 0.86) desired = 3;
                else if (r < 0.95) desired = 4;
                else if (r < 0.985) desired = 5;
                else desired = 6;

                const spawnCount = Math.min(slots, desired);
                let baseX = mustGuaranteeOne ? this.vp.halfW + 36 : this.vp.halfW + 84;
                for (let k = 0; k < spawnCount; k++) {
                    const dir = Math.random() < 0.55 ? -1 : 1;
                    this.spawnScientistAt(baseX, dir, 34 + Math.random() * 26, 'calm');
                    baseX += 72 + Math.random() * 68;
                }
                this.sciSpawnTimer = 1.2 + Math.random() * 1.4;
            }
        }

        const despawnLeftX = -this.vp.halfW - 160;

        // Update all scientists
        for (let i = this.scientists.length - 1; i >= 0; i--) {
            const s = this.scientists[i];

            // Auto-hide exclamation icon after brief startled moment
            if (s.alertNode) {
                s.alertTimer -= dt;
                if (s.alertTimer <= 0) {
                    this.assets.releaseSpriteNode(POOL_SCI_ALERT, s.alertNode, 16);
                    s.alertNode = null;
                }
            }

            if (s.state === 'down') {
                s.knockVx = Math.max(0, s.knockVx - 680 * dt);
                const nx = s.node.position.x + (-scrollSpeed + s.knockVx) * dt;
                s.node.setPosition(nx, GameConfig.FLOOR_Y + 24, 0);
                if (nx < despawnLeftX) {
                    this.releaseScientist(s);
                    this.scientists.splice(i, 1);
                }
                continue;
            }

            // Calm scientists spawned ahead spot the hero flying in and panic!
            if (s.state === 'calm' && s.node.position.x < GameConfig.HERO_X + 460) {
                this.switchToPanic(s, true);
            }

            const speedBoost = s.state === 'panic' ? (heroFlying ? 1.3 : 1.0) : 1.0;
            const vx = -scrollSpeed + s.dir * s.walkSpeed * speedBoost;
            const nx = s.node.position.x + vx * dt;
            s.node.setPosition(nx, s.node.position.y, 0);

            if (s.state === 'calm') {
                s.animTimer += dt * 4.2;
                if (s.animTimer >= 1 && this.walkFrames.length > 0) {
                    s.animTimer = 0;
                    s.frameIdx = (s.frameIdx + 1) % this.walkFrames.length;
                    s.sprite.spriteFrame = this.walkFrames[s.frameIdx];
                }
            } else {
                s.animTimer += dt * (heroFlying ? 12 : 9);
                if (s.animTimer >= 1 && this.panicFrames.length > 0) {
                    s.animTimer = 0;
                    s.frameIdx = (s.frameIdx + 1) % this.panicFrames.length;
                    s.sprite.spriteFrame = this.panicFrames[s.frameIdx];
                }
            }

            if (nx < despawnLeftX) {
                this.releaseScientist(s);
                this.scientists.splice(i, 1);
            }
        }
    }

    private spawnScientistAt(x: number, dir: number, walkSpeed: number, initialState: 'calm' | 'panic'): void {
        const startFrame = initialState === 'calm' ? 'scientist_walk_0' : 'scientist_run_0';
        const node = this.assets.acquireSpriteNode(POOL_SCIENTIST, 'Scientist', startFrame, this.root, 96, 112);
        node.setScale(dir, 1, 1);
        node.setPosition(x, GameConfig.FLOOR_Y + 46, 0);
        this.scientists.push({
            node,
            sprite: node.getComponent(Sprite)!,
            alertNode: null,
            alertTimer: 0,
            state: initialState,
            dir,
            walkSpeed,
            knockVx: 0,
            animTimer: Math.random(),
            frameIdx: 0,
        });
    }
}
