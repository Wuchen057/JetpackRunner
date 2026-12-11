import { Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { AssetBank } from './AssetBank';
import { GameConfig } from './GameConfig';

interface ScrollLayer {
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

    constructor(bgRoot: Node, assets: AssetBank) {
        this.root = bgRoot;
        this.assets = assets;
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

    private buildLayers(): void {
        const specs: Array<{ name: string; frame: string; factor: number }> = [
            { name: 'FarLab', frame: 'bg_far_lab', factor: 0.28 },
            { name: 'MidPipes', frame: 'bg_mid_pipes', factor: 0.58 },
            { name: 'FloorCeiling', frame: 'bg_floor_ceiling', factor: 1.0 },
        ];

        for (const spec of specs) {
            const holder = new Node(spec.name);
            holder.parent = this.root;
            const tiles: Node[] = [];
            for (let i = 0; i < 3; i++) {
                const tile = this.assets.createSpriteNode(
                    `${spec.name}_${i}`,
                    spec.frame,
                    holder,
                    GameConfig.DESIGN_W,
                    GameConfig.DESIGN_H
                );
                tile.setPosition((i - 1) * GameConfig.DESIGN_W, 0, 0);
                tiles.push(tile);
            }
            this.layers.push({ tiles, factor: spec.factor });
        }
    }

    public reset(spawnTitleScientists = false): void {
        for (const layer of this.layers) {
            for (let i = 0; i < layer.tiles.length; i++) {
                layer.tiles[i].setPosition((i - 1) * GameConfig.DESIGN_W, 0, 0);
            }
        }
        for (const s of this.scientists) {
            s.node.destroy();
        }
        this.scientists = [];
        this.sciSpawnTimer = 1.1;

        if (spawnTitleScientists) {
            // 3 scientists calmly strolling in the lab BEFORE the wall is breached!
            this.spawnScientistAt(-160, 1, 28, 'calm');
            this.spawnScientistAt(150, -1, 24, 'calm');
            this.spawnScientistAt(420, -1, 30, 'calm');
        }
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
            const alert = this.assets.createSpriteNode('SciAlert', 'warning_alert', s.node, 30, 30);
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
            s.alertNode.destroy();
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
        for (const s of this.scientists) {
            if (s.state !== 'calm') continue;
            let nx = s.node.position.x + s.dir * s.walkSpeed * dt;
            if (nx < -325) {
                nx = -325;
                s.dir = 1;
                s.node.setScale(1, 1, 1);
            } else if (nx > 520) {
                nx = 520;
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

        for (const layer of this.layers) {
            const dx = scrollSpeed * layer.factor * dt;
            let maxX = -Infinity;
            for (const tile of layer.tiles) {
                const x = tile.position.x - dx;
                tile.setPosition(x, 0, 0);
                if (x > maxX) maxX = x;
            }
            for (const tile of layer.tiles) {
                if (tile.position.x <= -W * 1.5) {
                    tile.setPosition(maxX + W, 0, 0);
                    maxX += W;
                }
            }
        }

        // Spawn scientists ahead (calm until hero draws near, then they panic!)
        if (allowSpawn) {
            this.sciSpawnTimer -= dt;
            if (this.sciSpawnTimer <= 0 && this.scientists.length < 5) {
                const dir = Math.random() < 0.55 ? -1 : 1;
                this.spawnScientistAt(GameConfig.HALF_W + 90, dir, 35 + Math.random() * 20, 'calm');
                this.sciSpawnTimer = 1.6 + Math.random() * 2.0;
            }
        }

        // Update all scientists
        for (let i = this.scientists.length - 1; i >= 0; i--) {
            const s = this.scientists[i];

            // Auto-hide exclamation icon after brief startled moment
            if (s.alertNode) {
                s.alertTimer -= dt;
                if (s.alertTimer <= 0) {
                    s.alertNode.destroy();
                    s.alertNode = null;
                }
            }

            if (s.state === 'down') {
                s.knockVx = Math.max(0, s.knockVx - 680 * dt);
                const nx = s.node.position.x + (-scrollSpeed + s.knockVx) * dt;
                s.node.setPosition(nx, GameConfig.FLOOR_Y + 24, 0);
                if (nx < -GameConfig.HALF_W - 160) {
                    s.node.destroy();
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

            if (nx < -GameConfig.HALF_W - 140) {
                s.node.destroy();
                this.scientists.splice(i, 1);
            }
        }
    }

    private spawnScientistAt(x: number, dir: number, walkSpeed: number, initialState: 'calm' | 'panic'): void {
        const startFrame = initialState === 'calm' ? 'scientist_walk_0' : 'scientist_run_0';
        const node = this.assets.createSpriteNode('Scientist', startFrame, this.root, 96, 112);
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
