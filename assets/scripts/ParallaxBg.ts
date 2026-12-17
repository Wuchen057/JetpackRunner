import { Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { AssetBank } from './AssetBank';
import { computeViewportMetrics, GameConfig, LAB_SECTORS, ViewportMetrics } from './GameConfig';

const POOL_SCIENTIST = 'scientist';
const POOL_SCI_ALERT = 'sci_alert';

type NpcArchetypeId = 'prof' | 'intern' | 'tech';

interface NpcFrameSet {
    id: NpcArchetypeId;
    walk: SpriteFrame[];
    startled: SpriteFrame | null;
    panic: SpriteFrame[];
    down: SpriteFrame | null;
}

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
    archetype: NpcFrameSet;
    alertNode: Node | null;
    alertTimer: number;
    startledTimer: number;
    state: 'calm' | 'startled' | 'panic' | 'down';
    dir: number;      // 1 = right, -1 = left
    walkSpeed: number;
    knockVx: number;
    animTimer: number;
    frameIdx: number;
}

/**
 * 3-layer seamless horizontal parallax laboratory background + 3 diverse HD Lab NPC archetypes
 * (Senior Professor, Coffee Intern, Hard-Hat Maintenance Technician):
 * - Before wall breach: leisurely 4-frame alternating stroll (`walk_0..3`).
 * - Wall breach / hero approach: comical mid-air startled jump (`startled`) -> frantic sprint (`panic_0..n`).
 * - Shot by jetpack bullets / hit by vehicle: immediately collapses flat on the floor (`down`).
 */
export class ParallaxBg {
    private layers: ScrollLayer[] = [];
    private scientists: ScientistNpc[] = [];
    private archetypes: NpcFrameSet[] = [];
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
        this.loadNpcArchetypes();
    }

    private loadNpcArchetypes(): void {
        const defs: Array<{ id: NpcArchetypeId; panicCount: number }> = [
            { id: 'prof', panicCount: 3 },
            { id: 'intern', panicCount: 4 },
            { id: 'tech', panicCount: 4 },
        ];
        for (const d of defs) {
            const walk: SpriteFrame[] = [];
            for (let i = 0; i < 4; i++) {
                const wf = this.assets.getFrame(`npc_${d.id}_walk_${i}`);
                if (wf) walk.push(wf);
            }
            const panic: SpriteFrame[] = [];
            for (let i = 0; i < d.panicCount; i++) {
                const pf = this.assets.getFrame(`npc_${d.id}_panic_${i}`);
                if (pf) panic.push(pf);
            }
            // Smooth alternating panic loop: ping-pong 3-frame professor [0,1,2,1]
            const smoothPanic =
                panic.length === 3 ? [panic[0], panic[1], panic[2], panic[1]] : panic;
            const startled = this.assets.getFrame(`npc_${d.id}_startled`);
            const down = this.assets.getFrame(`npc_${d.id}_down`);
            if (walk.length > 0) {
                this.archetypes.push({ id: d.id, walk, startled, panic: smoothPanic, down });
            }
        }
        // Fallback safety to legacy professor frames if needed
        if (this.archetypes.length === 0) {
            const walk: SpriteFrame[] = [];
            for (let i = 0; i < 4; i++) {
                const wf = this.assets.getFrame(`scientist_walk_${i}`);
                if (wf) walk.push(wf);
            }
            const panic: SpriteFrame[] = [];
            for (let i = 0; i < 2; i++) {
                const pf = this.assets.getFrame(`scientist_run_${i}`);
                if (pf) panic.push(pf);
            }
            this.archetypes.push({
                id: 'prof',
                walk,
                startled: panic[0] ?? null,
                panic,
                down: this.assets.getFrame('scientist_down'),
            });
        }
    }

    public setViewport(vp: ViewportMetrics): void {
        this.vp = vp;
        this.ensureTileCoverage();
    }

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
            // Showcase all 3 distinct lab staff strolling calmly before the wall blows open!
            this.spawnScientistAt(-160, 1, 28, 'calm', 0);
            this.spawnScientistAt(150, -1, 24, 'calm', 1);
            this.spawnScientistAt(rightBound, -1, 30, 'calm', 2);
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
                this.triggerStartledThenPanic(s, true);
            }
        }
    }

    private triggerStartledThenPanic(s: ScientistNpc, showAlert: boolean): void {
        s.dir = 1; // face away to flee right!
        s.node.setScale(1, 1, 1);
        s.walkSpeed = 148 + Math.random() * 56;
        s.frameIdx = 0;
        s.animTimer = 0;

        if (s.archetype.startled) {
            s.state = 'startled';
            s.startledTimer = 0.34;
            s.sprite.spriteFrame = s.archetype.startled;
            const ui = s.node.getComponent(UITransform);
            if (ui) ui.setContentSize(112, 112);
        } else {
            this.enterPanicRun(s);
        }

        if (showAlert && !s.alertNode) {
            const alert = this.assets.acquireSpriteNode(POOL_SCI_ALERT, 'SciAlert', 'warning_alert', s.node, 30, 30);
            alert.setPosition(0, 72, 0);
            s.alertNode = alert;
            s.alertTimer = 0.72;
        }
    }

    private enterPanicRun(s: ScientistNpc): void {
        s.state = 'panic';
        s.frameIdx = 0;
        s.animTimer = 0;
        const ui = s.node.getComponent(UITransform);
        if (ui) ui.setContentSize(112, 112);
        if (s.archetype.panic[0]) {
            s.sprite.spriteFrame = s.archetype.panic[0];
        }
        s.node.setPosition(s.node.position.x, GameConfig.FLOOR_Y + 52, 0);
    }

    public tryShootScientist(bx: number, by: number): { x: number; y: number } | null {
        if (by > GameConfig.FLOOR_Y + 108 || by < GameConfig.FLOOR_Y - 12) {
            return null;
        }
        for (const s of this.scientists) {
            if (s.state === 'down') continue;
            const sx = s.node.position.x;
            const sy = s.node.position.y;
            if (Math.abs(bx - sx) <= 38 && by <= sy + 54 && by >= GameConfig.FLOOR_Y - 6) {
                this.knockDownScientist(s);
                return { x: sx, y: Math.max(GameConfig.FLOOR_Y + 22, by) };
            }
        }
        return null;
    }

    private knockDownScientist(s: ScientistNpc): void {
        s.state = 'down';
        s.knockVx = 175;
        if (s.alertNode) {
            this.assets.releaseSpriteNode(POOL_SCI_ALERT, s.alertNode, 16);
            s.alertNode = null;
        }
        if (s.archetype.down) {
            s.sprite.spriteFrame = s.archetype.down;
        }
        const ui = s.node.getComponent(UITransform);
        if (ui) {
            ui.setContentSize(116, 70);
        }
        s.node.setScale(s.dir >= 0 ? 1 : -1, 1, 1);
        s.node.setPosition(s.node.position.x, GameConfig.FLOOR_Y + 30, 0);
    }

    /** Calm unhurried 4-frame alternating walking on Title Screen BEFORE wall breach. */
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
            s.animTimer += dt * 4.5;
            if (s.animTimer >= 1 && s.archetype.walk.length > 0) {
                s.animTimer = 0;
                s.frameIdx = (s.frameIdx + 1) % s.archetype.walk.length;
                s.sprite.spriteFrame = s.archetype.walk[s.frameIdx];
            }
        }
    }

    public update(dt: number, scrollSpeed: number, heroFlying: boolean, allowSpawn = true): void {
        const W = GameConfig.DESIGN_W;
        const leftRecycleEdge = -this.vp.halfW - W * 0.65;

        for (const layer of this.layers) {
            const dx = scrollSpeed * layer.factor * dt;
            let maxX = -Infinity;
            for (const tile of layer.tiles) {
                const x = tile.position.x - dx;
                tile.setPosition(x, 0, 0);
                if (x > maxX) maxX = x;
            }
            const targetSf = this.getLayerFrame(layer.layerKey, this.activeSectorIndex);
            for (const tile of layer.tiles) {
                if (tile.position.x <= leftRecycleEdge) {
                    maxX += W;
                    tile.setPosition(maxX, 0, 0);
                    if (targetSf) {
                        const sp = tile.getComponent(Sprite);
                        if (sp && sp.spriteFrame !== targetSf) {
                            sp.spriteFrame = targetSf;
                        }
                    }
                }
            }
        }

        if (allowSpawn) {
            this.sciSpawnTimer -= dt;
            if (this.sciSpawnTimer <= 0 && this.scientists.length < 5) {
                const dir = Math.random() < 0.55 ? -1 : 1;
                this.spawnScientistAt(this.vp.halfW + 90, dir, 35 + Math.random() * 20, 'calm');
                this.sciSpawnTimer = 1.6 + Math.random() * 2.0;
            }
        }

        const offLeft = -this.vp.halfW - 160;
        for (let i = this.scientists.length - 1; i >= 0; i--) {
            const s = this.scientists[i];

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
                s.node.setPosition(nx, GameConfig.FLOOR_Y + 30, 0);
                if (nx < offLeft) {
                    this.releaseScientist(s);
                    this.scientists.splice(i, 1);
                }
                continue;
            }

            if (s.state === 'startled') {
                s.startledTimer -= dt;
                // Parabolic startled jump hop in place relative to scrolling floor!
                const t = 1 - Math.max(0, s.startledTimer / 0.34);
                const hopY = Math.sin(t * Math.PI) * 44;
                const nx = s.node.position.x - scrollSpeed * dt;
                s.node.setPosition(nx, GameConfig.FLOOR_Y + 52 + hopY, 0);
                if (s.startledTimer <= 0) {
                    this.enterPanicRun(s);
                }
                if (nx < offLeft) {
                    this.releaseScientist(s);
                    this.scientists.splice(i, 1);
                }
                continue;
            }

            if (s.state === 'calm' && s.node.position.x < GameConfig.HERO_X + 480) {
                this.triggerStartledThenPanic(s, true);
            }

            const speedBoost = s.state === 'panic' ? (heroFlying ? 1.3 : 1.0) : 1.0;
            const vx = -scrollSpeed + s.dir * s.walkSpeed * speedBoost;
            const nx = s.node.position.x + vx * dt;
            s.node.setPosition(nx, s.node.position.y, 0);

            if (s.state === 'calm') {
                s.animTimer += dt * 4.8;
                if (s.animTimer >= 1 && s.archetype.walk.length > 0) {
                    s.animTimer = 0;
                    s.frameIdx = (s.frameIdx + 1) % s.archetype.walk.length;
                    s.sprite.spriteFrame = s.archetype.walk[s.frameIdx];
                }
            } else {
                s.animTimer += dt * (heroFlying ? 13 : 10);
                if (s.animTimer >= 1 && s.archetype.panic.length > 0) {
                    s.animTimer = 0;
                    s.frameIdx = (s.frameIdx + 1) % s.archetype.panic.length;
                    s.sprite.spriteFrame = s.archetype.panic[s.frameIdx];
                }
            }

            if (nx < offLeft) {
                this.releaseScientist(s);
                this.scientists.splice(i, 1);
            }
        }
    }

    private spawnScientistAt(
        x: number,
        dir: number,
        walkSpeed: number,
        initialState: 'calm' | 'panic',
        forcedArchetypeIdx?: number
    ): void {
        const arch =
            forcedArchetypeIdx !== undefined
                ? this.archetypes[forcedArchetypeIdx % this.archetypes.length]
                : this.archetypes[Math.floor(Math.random() * this.archetypes.length)];
        const startFrameName = initialState === 'calm' ? `npc_${arch.id}_walk_0` : `npc_${arch.id}_panic_0`;
        const node = this.assets.acquireSpriteNode(POOL_SCIENTIST, 'Scientist', startFrameName, this.root, 96, 112);
        node.setScale(dir, 1, 1);
        node.setPosition(x, GameConfig.FLOOR_Y + 52, 0);
        const sp = node.getComponent(Sprite)!;
        if (initialState === 'calm' && arch.walk[0]) {
            sp.spriteFrame = arch.walk[0];
        } else if (arch.panic[0]) {
            sp.spriteFrame = arch.panic[0];
        }
        this.scientists.push({
            node,
            sprite: sp,
            archetype: arch,
            alertNode: null,
            alertTimer: 0,
            startledTimer: 0,
            state: initialState,
            dir,
            walkSpeed,
            knockVx: 0,
            animTimer: Math.random(),
            frameIdx: 0,
        });
    }
}
