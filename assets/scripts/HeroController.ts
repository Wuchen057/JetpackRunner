import { Color, Graphics, Layers, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import { AssetBank } from './AssetBank';
import { BulletStyle, GameConfig } from './GameConfig';

export type HazardKind = 'zapper' | 'missile' | 'laser';

interface BulletEntity {
    node: Node;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
}

interface SparkEntity {
    node: Node;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    gravity: number;
}

const RAINBOW_COLORS = [
    new Color(255, 86, 86, 255),
    new Color(255, 196, 56, 255),
    new Color(88, 244, 128, 255),
    new Color(64, 224, 255, 255),
    new Color(206, 112, 255, 255),
];

/**
 * Controls the hero's Jetpack Joyride physics, wall-breach intro animation, sprite animations,
 * per-jetpack-type firing & floor-impact sound effects (ding-ding-ding for bullets!),
 * floor sparks, scientist KO, electric shock reaction, shield, and magnet.
 */
export class HeroController {
    public readonly node: Node;
    private sprite: Sprite;
    private opacity: UIOpacity;
    private shieldGfx: Graphics;
    private magnetGfx: Graphics;

    private assets: AssetBank;
    private fxRoot: Node;

    private runFrames: SpriteFrame[] = [];
    private flyFrames: SpriteFrame[] = [];
    private fallFrame: SpriteFrame | null = null;
    private hitFrame: SpriteFrame | null = null;

    public vy = 0;
    public isThrusting = false;
    public isGrounded = true;
    public isDead = false;

    public hasShield = false;
    public magnetTimer = 0;
    public invulnTimer = 0;
    public bulletStyle: BulletStyle = 'classic';

    private animTimer = 0;
    private frameIdx = 0;
    private bulletCooldown = 0;
    private fireSfxCooldown = 0;
    private floorSfxCooldown = 0;
    private auraPulse = 0;
    private rainbowIdx = 0;

    private bullets: BulletEntity[] = [];
    private sparks: SparkEntity[] = [];

    constructor(worldRoot: Node, fxRoot: Node, assets: AssetBank) {
        this.assets = assets;
        this.fxRoot = fxRoot;

        this.node = assets.createSpriteNode('Hero', 'hero_run_0', worldRoot, 128, 128);
        this.sprite = this.node.getComponent(Sprite)!;
        this.opacity = this.node.addComponent(UIOpacity);

        const shieldNode = new Node('ShieldAura');
        shieldNode.layer = Layers.Enum.UI_2D;
        shieldNode.parent = this.node;
        shieldNode.addComponent(UITransform).setContentSize(140, 140);
        this.shieldGfx = shieldNode.addComponent(Graphics);

        const magnetNode = new Node('MagnetAura');
        magnetNode.layer = Layers.Enum.UI_2D;
        magnetNode.parent = this.node;
        magnetNode.addComponent(UITransform).setContentSize(150, 150);
        this.magnetGfx = magnetNode.addComponent(Graphics);

        for (let i = 0; i < 4; i++) {
            const f = assets.getFrame(`hero_run_${i}`);
            if (f) this.runFrames.push(f);
        }
        for (let i = 0; i < 2; i++) {
            const f = assets.getFrame(`hero_fly_${i}`);
            if (f) this.flyFrames.push(f);
        }
        this.fallFrame = assets.getFrame('hero_fall');
        this.hitFrame = assets.getFrame('hero_hit');

        this.reset();
    }

    public reset(): void {
        this.vy = 0;
        this.isThrusting = false;
        this.isGrounded = true;
        this.isDead = false;
        this.hasShield = false;
        this.magnetTimer = 0;
        this.invulnTimer = 0;
        this.animTimer = 0;
        this.frameIdx = 0;
        this.bulletCooldown = 0;
        this.fireSfxCooldown = 0;
        this.floorSfxCooldown = 0;
        this.opacity.opacity = 255;
        this.node.active = true;
        this.node.setPosition(GameConfig.HERO_X, GameConfig.HERO_MIN_Y, 0);
        this.node.setRotationFromEuler(0, 0, 0);
        if (this.runFrames[0]) {
            this.sprite.spriteFrame = this.runFrames[0];
        }
        this.shieldGfx.clear();
        this.magnetGfx.clear();
        this.clearParticles();
    }

    public hideBehindWall(): void {
        this.reset();
        this.node.setPosition(-580, GameConfig.HERO_MIN_Y, 0);
        this.node.active = false;
    }

    public startBreachEntrance(): void {
        this.node.active = true;
        this.node.setPosition(-580, GameConfig.HERO_MIN_Y + 24, 0);
        this.isGrounded = false;
        this.isThrusting = true;
        if (this.flyFrames[0]) {
            this.sprite.spriteFrame = this.flyFrames[0];
        }
    }

    public updateBreachEntrance(
        dt: number,
        progress: number,
        scrollSpeed: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        const clamped = Math.max(0, Math.min(1, progress));
        const ease = 1 - Math.pow(1 - clamped, 3);
        const x = -580 + (GameConfig.HERO_X - -580) * ease;
        const arcY = GameConfig.HERO_MIN_Y + Math.sin(clamped * Math.PI) * 85;
        this.node.setPosition(x, arcY, 0);
        this.node.setRotationFromEuler(0, 0, -8 * (1 - clamped));

        this.animTimer += dt * 18;
        if (this.animTimer >= 1 && this.flyFrames.length > 0) {
            this.animTimer = 0;
            this.frameIdx = (this.frameIdx + 1) % this.flyFrames.length;
            this.sprite.spriteFrame = this.flyFrames[this.frameIdx];
        }

        this.fireSfxCooldown = Math.max(0, this.fireSfxCooldown - dt);
        this.floorSfxCooldown = Math.max(0, this.floorSfxCooldown - dt);

        this.bulletCooldown -= dt;
        if (this.bulletCooldown <= 0) {
            this.spawnJetpackBullet();
            this.bulletCooldown = 0.055;
        }
        this.updateBulletsAndSparks(dt, scrollSpeed, onCheckScientistHit);
        this.updateAuras(dt);
    }

    public clearParticles(): void {
        for (const b of this.bullets) b.node.destroy();
        for (const s of this.sparks) s.node.destroy();
        this.bullets = [];
        this.sparks = [];
    }

    public setThrust(active: boolean): void {
        if (this.isDead) {
            this.isThrusting = false;
            return;
        }
        this.isThrusting = active;
    }

    public activateShield(): void {
        this.hasShield = true;
    }

    public activateMagnet(): void {
        this.magnetTimer = GameConfig.MAGNET_DURATION;
    }

    public isInvulnerable(): boolean {
        return this.invulnTimer > 0;
    }

    /**
     * Handles hitting a hazard with distinct SFX per hazard type!
     * Returns 'died', 'shield', or 'ignored'.
     */
    public tryHit(hazard: HazardKind): 'died' | 'shield' | 'ignored' {
        if (this.isDead || this.invulnTimer > 0) return 'ignored';

        if (this.hasShield) {
            this.hasShield = false;
            this.invulnTimer = GameConfig.INVULN_AFTER_SHIELD;
            this.assets.playSfx(hazard === 'zapper' ? 'sfx_electric_zap' : 'sfx_explosion', 0.78);
            this.spawnImpactSparks(this.node.position.x, this.node.position.y, 6);
            return 'shield';
        }

        this.isDead = true;
        this.isThrusting = false;
        this.vy = 260;

        if (hazard === 'zapper' || hazard === 'laser') {
            this.assets.playSfx('sfx_electric_zap', 0.95);
            this.spawnImpactSparks(this.node.position.x, this.node.position.y, 8);
        } else {
            this.assets.playSfx('sfx_explosion', 0.92);
        }

        if (this.hitFrame) {
            this.sprite.spriteFrame = this.hitFrame;
        }
        return 'died';
    }

    public getHitCircle(): { x: number; y: number; r: number } {
        return {
            x: this.node.position.x + 2,
            y: this.node.position.y - 2,
            r: GameConfig.HERO_HIT_RADIUS,
        };
    }

    public update(
        dt: number,
        scrollSpeed: number,
        isPlaying: boolean,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        if (this.magnetTimer > 0) {
            this.magnetTimer = Math.max(0, this.magnetTimer - dt);
        }
        if (this.invulnTimer > 0) {
            this.invulnTimer = Math.max(0, this.invulnTimer - dt);
            this.opacity.opacity = Math.floor(this.invulnTimer * 18) % 2 === 0 ? 110 : 255;
        } else {
            this.opacity.opacity = 255;
        }

        this.fireSfxCooldown = Math.max(0, this.fireSfxCooldown - dt);
        this.floorSfxCooldown = Math.max(0, this.floorSfxCooldown - dt);

        this.updateAuras(dt);
        this.updateBulletsAndSparks(dt, scrollSpeed, onCheckScientistHit);

        if (!isPlaying && !this.isDead) {
            return;
        }

        if (this.isDead) {
            this.vy += GameConfig.GRAVITY * dt;
            let ny = this.node.position.y + this.vy * dt;
            if (ny <= GameConfig.HERO_MIN_Y) {
                ny = GameConfig.HERO_MIN_Y;
                this.vy = 0;
            }
            this.node.setPosition(GameConfig.HERO_X, ny, 0);
            this.node.setRotationFromEuler(0, 0, ny > GameConfig.HERO_MIN_Y ? 18 : -10);
            return;
        }

        // Active Jetpack Joyride vertical physics
        let accel = GameConfig.GRAVITY;
        if (this.isThrusting) {
            accel += GameConfig.THRUST_ACCEL;
        }
        this.vy += accel * dt;
        if (this.vy > GameConfig.MAX_RISE_SPEED) this.vy = GameConfig.MAX_RISE_SPEED;
        if (this.vy < GameConfig.MAX_FALL_SPEED) this.vy = GameConfig.MAX_FALL_SPEED;

        let ny = this.node.position.y + this.vy * dt;
        if (ny <= GameConfig.HERO_MIN_Y) {
            ny = GameConfig.HERO_MIN_Y;
            this.vy = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
        if (ny >= GameConfig.HERO_MAX_Y) {
            ny = GameConfig.HERO_MAX_Y;
            if (this.vy > 0) this.vy = 0;
        }

        this.node.setPosition(GameConfig.HERO_X, ny, 0);
        const tilt = this.isGrounded ? 0 : Math.max(-10, Math.min(8, -this.vy * 0.012));
        this.node.setRotationFromEuler(0, 0, tilt);

        // Downward rapid-fire bullets + material-specific jetpack SFX!
        if (this.isThrusting) {
            this.bulletCooldown -= dt;
            if (this.bulletCooldown <= 0) {
                this.spawnJetpackBullet();
                this.bulletCooldown = 0.048;
            }
            if (this.fireSfxCooldown <= 0) {
                this.playJetpackFireSfx();
            }
        }

        // Sprite state animation
        if (this.isThrusting) {
            this.animTimer += dt * 16;
            if (this.animTimer >= 1 && this.flyFrames.length > 0) {
                this.animTimer = 0;
                this.frameIdx = (this.frameIdx + 1) % this.flyFrames.length;
                this.sprite.spriteFrame = this.flyFrames[this.frameIdx];
            }
        } else if (this.isGrounded) {
            const fps = 9 + (scrollSpeed - GameConfig.BASE_SPEED) * 0.015;
            this.advanceRunAnim(dt, fps);
        } else if (this.fallFrame) {
            this.sprite.spriteFrame = this.fallFrame;
        }
    }

    private playJetpackFireSfx(): void {
        if (this.bulletStyle === 'classic') {
            this.assets.playSfx('sfx_gun_fire', 0.30);
            this.fireSfxCooldown = 0.088;
        } else if (this.bulletStyle === 'plasma') {
            this.assets.playSfx('sfx_jet_plasma', 0.32);
            this.fireSfxCooldown = 0.105;
        } else {
            this.assets.playSfx('sfx_jet_rainbow', 0.28);
            this.fireSfxCooldown = 0.115;
        }
    }

    private playFloorImpactSfx(): void {
        if (this.floorSfxCooldown > 0) return;
        if (this.bulletStyle === 'classic') {
            // Iconic metallic "ding-ding-ding" bullet-on-metal-floor sound!
            this.assets.playSfx('sfx_shell_ding', 0.38);
            this.floorSfxCooldown = 0.068;
        } else if (this.bulletStyle === 'plasma') {
            this.assets.playSfx('sfx_spark_plasma', 0.28);
            this.floorSfxCooldown = 0.085;
        } else {
            // Rainbow particles softly shimmer without harsh metallic clink
            this.floorSfxCooldown = 0.12;
        }
    }

    private advanceRunAnim(dt: number, fps: number): void {
        this.animTimer += dt * fps;
        if (this.animTimer >= 1 && this.runFrames.length > 0) {
            this.animTimer = 0;
            this.frameIdx = (this.frameIdx + 1) % this.runFrames.length;
            this.sprite.spriteFrame = this.runFrames[this.frameIdx];
        }
    }

    private spawnJetpackBullet(): void {
        const px = this.node.position.x - 16 + (Math.random() * 14 - 7);
        const py = this.node.position.y - 26;

        const bNode = this.assets.createSpriteNode('JetBullet', 'bullet', this.fxRoot, 26, 26);
        bNode.setPosition(px, py, 0);
        const sp = bNode.getComponent(Sprite)!;
        if (this.bulletStyle === 'plasma') {
            sp.color = new Color(92, 240, 255, 255);
        } else if (this.bulletStyle === 'rainbow') {
            sp.color = RAINBOW_COLORS[this.rainbowIdx % RAINBOW_COLORS.length].clone();
            this.rainbowIdx++;
        }

        this.bullets.push({
            node: bNode,
            vx: (Math.random() - 0.5) * 140 - 30,
            vy: -880 - Math.random() * 220,
            life: 0,
            maxLife: 0.75,
        });

        if (Math.random() < 0.65) {
            const fNode = this.assets.createSpriteNode(
                'JetFlame',
                Math.random() < 0.5 ? 'flame_0' : 'flame_1',
                this.fxRoot,
                22,
                22
            );
            fNode.setPosition(px, py - 4, 0);
            if (this.bulletStyle === 'plasma') {
                fNode.getComponent(Sprite)!.color = new Color(92, 240, 255, 255);
            }
            this.sparks.push({
                node: fNode,
                vx: (Math.random() - 0.5) * 60 - 60,
                vy: -240 - Math.random() * 100,
                life: 0,
                maxLife: 0.14,
                gravity: 0,
            });
        }
    }

    public spawnImpactSparks(x: number, y: number, count = 3): void {
        for (let i = 0; i < count; i++) {
            const frame = i === 0 ? 'spark_0' : 'spark_1';
            const size = i === 0 ? 32 : 22;
            const sNode = this.assets.createSpriteNode('FloorSpark', frame, this.fxRoot, size, size);
            sNode.setPosition(x + (Math.random() - 0.5) * 12, y, 0);
            if (this.bulletStyle === 'plasma') {
                sNode.getComponent(Sprite)!.color = new Color(110, 246, 255, 255);
            } else if (this.bulletStyle === 'rainbow') {
                sNode.getComponent(Sprite)!.color = RAINBOW_COLORS[Math.floor(Math.random() * RAINBOW_COLORS.length)].clone();
            }
            this.sparks.push({
                node: sNode,
                vx: (Math.random() - 0.5) * 260,
                vy: i === 0 ? 45 : 130 + Math.random() * 190,
                life: 0,
                maxLife: i === 0 ? 0.12 : 0.22 + Math.random() * 0.12,
                gravity: i === 0 ? 0 : -1100,
            });
        }
    }

    private updateBulletsAndSparks(
        dt: number,
        scrollSpeed: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.life += dt;
            const nx = b.node.position.x + (b.vx - scrollSpeed * 0.12) * dt;
            const ny = b.node.position.y + b.vy * dt;
            b.node.setPosition(nx, ny, 0);

            const hitPos = onCheckScientistHit(nx, ny);
            if (hitPos) {
                this.spawnImpactSparks(hitPos.x, hitPos.y, 4);
                this.assets.playSfx('sfx_hit', 0.35);
                b.node.destroy();
                this.bullets.splice(i, 1);
                continue;
            }

            if (ny <= GameConfig.FLOOR_Y + 8) {
                this.spawnImpactSparks(nx, GameConfig.FLOOR_Y + 10, 3);
                this.playFloorImpactSfx();
                b.node.destroy();
                this.bullets.splice(i, 1);
                continue;
            }

            if (b.life >= b.maxLife) {
                b.node.destroy();
                this.bullets.splice(i, 1);
            }
        }

        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life += dt;
            s.vy += s.gravity * dt;
            const nx = s.node.position.x + (s.vx - scrollSpeed * 0.85) * dt;
            let ny = s.node.position.y + s.vy * dt;
            if (ny < GameConfig.FLOOR_Y + 4 && s.gravity < 0) {
                ny = GameConfig.FLOOR_Y + 4;
                s.vy = -s.vy * 0.35;
            }
            s.node.setPosition(nx, ny, 0);
            const scale = Math.max(0.2, 1 - s.life / s.maxLife);
            s.node.setScale(scale, scale, 1);

            if (s.life >= s.maxLife) {
                s.node.destroy();
                this.sparks.splice(i, 1);
            }
        }
    }

    private updateAuras(dt: number): void {
        this.auraPulse += dt * 6;
        this.shieldGfx.clear();
        if (this.hasShield && !this.isDead) {
            const r = 56 + Math.sin(this.auraPulse) * 4;
            this.shieldGfx.lineWidth = 4;
            this.shieldGfx.strokeColor = new Color(72, 238, 255, 220);
            this.shieldGfx.fillColor = new Color(64, 224, 248, 36);
            this.shieldGfx.circle(0, 0, r);
            this.shieldGfx.fill();
            this.shieldGfx.stroke();
        }

        this.magnetGfx.clear();
        if (this.magnetTimer > 0 && !this.isDead) {
            const r = 64 + Math.cos(this.auraPulse * 1.4) * 5;
            this.magnetGfx.lineWidth = 3;
            this.magnetGfx.strokeColor = new Color(255, 196, 64, 180);
            this.magnetGfx.circle(0, 0, r);
            this.magnetGfx.stroke();
        }
    }
}
