import { Color, Graphics, Layers, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import { AssetBank } from './AssetBank';
import { BulletStyle, GameConfig, HeroSkinId, VehicleType } from './GameConfig';
import { HeroSkinBundle, resolveHeroSkinBundle, VEHICLE_SPECS } from './HeroSkinRegistry';

export type HazardKind = 'zapper' | 'missile' | 'laser';
export type HitResult = 'died' | 'vehicle' | 'shield' | 'ignored';

interface BulletEntity {
    node: Node;
    sprite: Sprite;
    frames: SpriteFrame[];
    animTimer: number;
    frameIdx: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    style: BulletStyle;
    isMechShell?: boolean;
}

interface SparkEntity {
    node: Node;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    gravity: number;
    spinSpeed: number;
}

const RAINBOW_COLORS = [
    new Color(255, 86, 86, 255),
    new Color(255, 196, 56, 255),
    new Color(88, 244, 128, 255),
    new Color(64, 224, 255, 255),
    new Color(206, 112, 255, 255),
];

const COLOR_PLASMA_BULLET = new Color(92, 240, 255, 255);
const COLOR_PLASMA_SPARK = new Color(110, 246, 255, 255);
const COLOR_MAGMA_BULLET = new Color(255, 112, 42, 255);
const COLOR_MAGMA_SPARK = new Color(255, 186, 64, 255);
const COLOR_MECH_SHELL = new Color(255, 178, 66, 255);
const COLOR_GRAVITY_SPARK = new Color(196, 134, 255, 255);
const COLOR_BOOTS_SPARK = new Color(96, 250, 178, 255);
const COLOR_SHIELD_STROKE = new Color(72, 238, 255, 230);
const COLOR_SHIELD_RIM = new Color(196, 252, 255, 165);
const COLOR_SHIELD_FILL = new Color(64, 224, 248, 34);
const COLOR_GREEN_DASH_STROKE = new Color(72, 255, 152, 240);
const COLOR_GREEN_DASH_FILL = new Color(46, 228, 128, 56);
const COLOR_TIMESTOP_RING = new Color(188, 112, 255, 185);
const COLOR_BIKE_FLAME = new Color(255, 52, 36, 255);
const COLOR_DRAGON_AURA = new Color(255, 212, 74, 255);
const COLOR_HEADSTART_STROKE = new Color(255, 196, 64, 235);
const COLOR_HEADSTART_FILL = new Color(255, 124, 42, 52);
const COLOR_WHITE = new Color(255, 255, 255, 255);

const COLOR_VEH_BOOTS_FILL = new Color(46, 212, 146, 230);
const COLOR_VEH_BOOTS_STROKE = new Color(192, 255, 224, 245);
const COLOR_MUZZLE_FLASH = new Color(255, 244, 152, 255);

const POOL_BULLET = 'jet_bullet';
const POOL_SPARK = 'jet_spark';

/**
 * Controls the hero's Jetpack Joyride physics, wall-breach intro animation, sprite animations,
 * per-jetpack-type firing & floor-impact sound effects (ding-ding-ding for bullets!),
 * floor sparks, scientist KO, electric shock reaction, shield, and magnet.
 */
export class HeroController {
    public readonly node: Node;
    private uiTransform: UITransform;
    private sprite: Sprite;
    private opacity: UIOpacity;
    private vehicleGfx: Graphics;
    private shieldGfx: Graphics;
    private handMagnetNode: Node;
    private handMagnetSprite: Sprite;
    private riderNode: Node;
    private riderSprite: Sprite;
    private windConeNode: Node;
    private windConeSprite: Sprite;
    private windConeFrames: SpriteFrame[] = [];
    private windConeAnimTimer = 0;
    private windConeFrameIdx = 0;
    private windRingTimer = 0;
    private muzzleNode: Node;
    private muzzleSprite: Sprite;
    private muzzleUi: UITransform;

    private assets: AssetBank;
    private fxRoot: Node;

    private skinId: HeroSkinId = 'classic';
    private skinBundle!: HeroSkinBundle;
    private handMagnetFrames: SpriteFrame[] = [];
    private jetBulletFrames: Record<BulletStyle, SpriteFrame[]> = {
        classic: [],
        plasma: [],
        rainbow: [],
        magma: [],
    };
    private jetMuzzleFrames: Record<BulletStyle, SpriteFrame[]> = {
        classic: [],
        plasma: [],
        rainbow: [],
        magma: [],
    };
    private jetSparkFrames: Record<BulletStyle, SpriteFrame[]> = {
        classic: [],
        plasma: [],
        rainbow: [],
        magma: [],
    };

    public onHeavyLand: (() => void) | null = null;

    public vy = 0;
    public isThrusting = false;
    public isGrounded = true;
    public isDead = false;

    public shieldTimer = 0;
    public magnetTimer = 0;
    public timeStopTimer = 0;
    public coinRushTimer = 0;
    public vehicleTimer = 0;
    public invulnTimer = 0;
    private invulnBlink = false;
    public shieldInvulnDuration = GameConfig.INVULN_AFTER_SHIELD;
    public bulletStyle: BulletStyle = 'classic';
    public vehicle: VehicleType = 'none';
    public headStartActive = false;
    public greenDashActive = false;

    public get hasShield(): boolean {
        return this.shieldTimer > 0;
    }

    private gravityDir: -1 | 1 = -1; // -1 = normal down, +1 = inverted up
    private bootsBounceFlash = 0;
    private bootsTapCooldown = 0;
    private breachStartX = -548;
    private titleIdleTime = 0;
    private handMagnetAnimTimer = 0;
    private handMagnetFrameIdx = 0;
    private muzzleAnimTimer = 0;
    private muzzleFrameIdx = 0;
    private deathBounceCount = 0;
    private deathTumbleAngle = 0;
    private deathHazard: HazardKind = 'zapper';
    private isProneSliding = false;
    private slideSparkTimer = 0;
    private mechThrusterTimer = 0;
    private mechThrusterSfxCooldown = 0;
    private mechStompTimer = 0;
    private dragonFireXShift = 0;
    private headStartFlameTimer = 0;
    private curSizeW = 128;
    private curSizeH = 128;
    private vehFxTimer = 0;
    private vehSfxCooldown = 0;
    private windDashSfxCooldown = 0;

    private animTimer = 0;
    private frameIdx = 0;
    private bulletCooldown = 0;
    private fireSfxCooldown = 0;
    private floorSfxCooldown = 0;
    private auraPulse = 0;
    private rainbowIdx = 0;
    private shieldAuraDrawn = false;
    private vehicleDrawn = false;

    private bullets: BulletEntity[] = [];
    private sparks: SparkEntity[] = [];

    constructor(worldRoot: Node, fxRoot: Node, assets: AssetBank) {
        this.assets = assets;
        this.fxRoot = fxRoot;

        this.node = assets.createSpriteNode('Hero', 'hero_run_0', worldRoot, 140, 140);
        this.uiTransform = this.node.getComponent(UITransform)!;
        this.sprite = this.node.getComponent(Sprite)!;
        this.opacity = this.node.addComponent(UIOpacity);

        const vehicleNode = new Node('VehicleOverlay');
        vehicleNode.layer = Layers.Enum.UI_2D;
        vehicleNode.parent = this.node;
        vehicleNode.addComponent(UITransform).setContentSize(170, 170);
        this.vehicleGfx = vehicleNode.addComponent(Graphics);

        // Enlarged shield bubble container so it fully encloses hero, Heavy Mech & 2x-length Dragon!
        const shieldNode = new Node('ShieldAura');
        shieldNode.layer = Layers.Enum.UI_2D;
        shieldNode.parent = this.node;
        shieldNode.addComponent(UITransform).setContentSize(520, 260);
        this.shieldGfx = shieldNode.addComponent(Graphics);

        // Compact, naturally proportioned pixel-art Handheld Magnet right in hero's front fist!
        this.handMagnetNode = assets.createSpriteNode('HeroHandMagnet', 'hand_magnet_0', this.node, 48, 48);
        this.handMagnetSprite = this.handMagnetNode.getComponent(Sprite)!;
        this.handMagnetNode.setPosition(24, -8, 0);
        this.handMagnetNode.active = false;

        // Live dynamic Rider node so ANY equipped Hero Skin (Classic / DeepSeek / Qwen) rides Bike, Truck & Dragon!
        this.riderNode = assets.createSpriteNode('VehicleRider', 'hero_run_0', this.node, 128, 128);
        this.riderSprite = this.riderNode.getComponent(Sprite)!;
        this.riderNode.active = false;

        // Supersonic Mach Bow-Shock Cone (HD 4-frame anime cyan/emerald energy cone wrapping the hero)!
        this.windConeNode = assets.createSpriteNode('GreenWindCone', 'fx_wind_cone_0', this.node, 286, 190);
        this.windConeSprite = this.windConeNode.getComponent(Sprite)!;
        this.windConeNode.setPosition(46, 0, 0);
        this.windConeNode.active = false;

        // Live high-res animated jetpack nozzle muzzle flash right under exhaust
        this.muzzleNode = assets.createSpriteNode('JetMuzzleFlash', 'jet_classic_muzzle_0', this.node, 68, 68);
        this.muzzleSprite = this.muzzleNode.getComponent(Sprite)!;
        this.muzzleUi = this.muzzleNode.getComponent(UITransform)!;
        this.muzzleNode.setPosition(-18, -36, 0);
        this.muzzleNode.active = false;

        for (let i = 0; i < 4; i++) {
            const wc = assets.getFrame(`fx_wind_cone_${i}`);
            if (wc) this.windConeFrames.push(wc);
        }
        for (let i = 0; i < 2; i++) {
            const hm = assets.getFrame(`hand_magnet_${i}`);
            if (hm) this.handMagnetFrames.push(hm);
        }
        this.setSkin('classic');

        const styles: BulletStyle[] = ['classic', 'plasma', 'rainbow', 'magma'];
        for (const st of styles) {
            for (let i = 0; i < 2; i++) {
                const bf = assets.getFrame(`jet_${st}_bullet_${i}`);
                if (bf) this.jetBulletFrames[st].push(bf);
                const mf = assets.getFrame(`jet_${st}_muzzle_${i}`);
                if (mf) this.jetMuzzleFrames[st].push(mf);
                const sf = assets.getFrame(`jet_${st}_spark_${i}`);
                if (sf) this.jetSparkFrames[st].push(sf);
            }
        }

        this.reset();
    }

    /**
     * Atomically switches the active Hero Skin AND all 6 bound vehicle driving sprite sets.
     * Works safely both on Title/Shop screens and even if called live while riding a vehicle.
     */
    public setSkin(skin: HeroSkinId): void {
        this.skinId = skin;
        this.skinBundle = resolveHeroSkinBundle(skin, this.assets);
        this.syncCurrentPoseFrame();
    }

    private setSpriteSize(w: number, h: number): void {
        if (this.curSizeW !== w || this.curSizeH !== h) {
            this.curSizeW = w;
            this.curSizeH = h;
            this.uiTransform.setContentSize(w, h);
        }
    }

    /** Smoothly cycles a multi-frame array without jarring index resets or out-of-bounds glitches. */
    private playAnimFrames(frames: SpriteFrame[], dt: number, fps: number): void {
        if (frames.length === 0) return;
        const cur = this.sprite.spriteFrame;
        if (!cur || frames.indexOf(cur) < 0) {
            this.frameIdx = 0;
            this.animTimer = 0;
            this.sprite.spriteFrame = frames[0];
            return;
        }
        if (frames.length === 1) return;
        this.animTimer += dt * fps;
        if (this.animTimer >= 1) {
            const steps = Math.floor(this.animTimer);
            this.animTimer -= steps;
            this.frameIdx = (this.frameIdx + steps) % frames.length;
            this.sprite.spriteFrame = frames[this.frameIdx];
        }
    }

    /** Refreshes the displayed SpriteFrame immediately after a skin switch or vehicle mount. */
    private syncCurrentPoseFrame(): void {
        if (!this.skinBundle) return;
        if (this.isDead) {
            const f = this.isProneSliding
                ? this.skinBundle.down[0]
                : this.deathHazard === 'missile' && this.skinBundle.blast[0]
                ? this.skinBundle.blast[0]
                : this.skinBundle.hit[0];
            if (f) this.sprite.spriteFrame = f;
            return;
        }
        const v = this.skinBundle.vehicles;
        if (this.vehicle === 'mech') {
            const f = this.isThrusting || !this.isGrounded ? v.mech.fly[0] : v.mech.walk[0];
            if (f) this.sprite.spriteFrame = f;
        } else if (this.vehicle === 'gravity') {
            const f = this.isGrounded
                ? this.gravityDir === 1 && v.gravity.ceilRun.length > 0
                    ? v.gravity.ceilRun[0]
                    : v.gravity.run[0]
                : v.gravity.flip[0];
            if (f) this.sprite.spriteFrame = f;
        } else if (this.vehicle === 'boots') {
            const f = this.vy > 0 ? v.boots.jump[0] : v.boots.run[0];
            if (f) this.sprite.spriteFrame = f;
        } else if (this.vehicle === 'bike') {
            const f = !this.isGrounded && v.bike.jump[0] ? v.bike.jump[0] : v.bike.drive[0];
            if (f) this.sprite.spriteFrame = f;
        } else if (this.vehicle === 'truck') {
            const f = !this.isGrounded && v.truck.jump[0] ? v.truck.jump[0] : v.truck.drive[0];
            if (f) this.sprite.spriteFrame = f;
        } else if (this.vehicle === 'dragon') {
            if (v.dragon.fly[0]) this.sprite.spriteFrame = v.dragon.fly[0];
        } else if (this.skinBundle.idle) {
            this.sprite.spriteFrame = this.skinBundle.idle;
        } else if (this.skinBundle.run[0]) {
            this.sprite.spriteFrame = this.skinBundle.run[0];
        }
        this.updateMountedRider();
    }

    public reset(): void {
        this.vy = 0;
        this.isThrusting = false;
        this.isGrounded = true;
        this.isDead = false;
        this.shieldTimer = 0;
        this.magnetTimer = 0;
        this.timeStopTimer = 0;
        this.coinRushTimer = 0;
        this.vehicleTimer = 0;
        this.invulnTimer = 0;
        this.invulnBlink = false;
        this.vehicle = 'none';
        this.headStartActive = false;
        this.greenDashActive = false;
        this.gravityDir = -1;
        this.bootsBounceFlash = 0;
        this.bootsTapCooldown = 0;
        this.titleIdleTime = 0;
        this.handMagnetAnimTimer = 0;
        this.handMagnetFrameIdx = 0;
        this.muzzleAnimTimer = 0;
        this.muzzleFrameIdx = 0;
        this.deathBounceCount = 0;
        this.deathTumbleAngle = 0;
        this.isProneSliding = false;
        this.slideSparkTimer = 0;
        this.mechThrusterTimer = 0;
        this.mechThrusterSfxCooldown = 0;
        this.mechStompTimer = 0;
        this.dragonFireXShift = 0;
        this.deathHazard = 'zapper';
        this.headStartFlameTimer = 0;
        this.vehFxTimer = 0;
        this.vehSfxCooldown = 0;
        this.windDashSfxCooldown = 0;
        this.animTimer = 0;
        this.frameIdx = 0;
        this.bulletCooldown = 0;
        this.fireSfxCooldown = 0;
        this.floorSfxCooldown = 0;
        this.opacity.opacity = 255;
        this.node.active = true;
        this.setSpriteSize(140, 140);
        this.node.setScale(1, 1, 1);
        this.node.setPosition(GameConfig.HERO_X, GameConfig.HERO_MIN_Y, 0);
        this.node.setRotationFromEuler(0, 0, 0);
        if (this.skinBundle.idle) {
            this.sprite.spriteFrame = this.skinBundle.idle;
        } else if (this.skinBundle.run[0]) {
            this.sprite.spriteFrame = this.skinBundle.run[0];
        }
        this.vehicleGfx.clear();
        this.shieldGfx.clear();
        this.handMagnetNode.active = false;
        this.riderNode.active = false;
        this.windConeNode.active = false;
        this.windConeAnimTimer = 0;
        this.windConeFrameIdx = 0;
        this.windRingTimer = 0;
        this.muzzleNode.active = false;
        this.vehicleDrawn = false;
        this.shieldAuraDrawn = false;
        this.clearParticles();
    }

    /** Places hero visibly standing ready on the LEFT side of the lab wall on the Title Screen! */
    public showReadyLeftOfWall(startX = -548): void {
        this.reset();
        this.breachStartX = startX;
        this.node.setPosition(startX, GameConfig.HERO_MIN_Y, 0);
        this.node.setScale(1, 1, 1);
        this.node.setRotationFromEuler(0, 0, 0);
        this.node.active = true;
        const idleFrame = this.skinBundle.idle ?? this.skinBundle.run[0];
        if (idleFrame) {
            this.sprite.spriteFrame = idleFrame;
        }
    }

    /** Gentle breathing idle pose on the Title Screen while waiting to blast through the wall. */
    public updateTitleIdle(dt: number): void {
        this.titleIdleTime += dt;
        const breath = 1 + Math.sin(this.titleIdleTime * 3.2) * 0.018;
        this.node.setPosition(this.breachStartX, GameConfig.HERO_MIN_Y, 0);
        this.node.setScale(1, breath, 1);
        this.node.setRotationFromEuler(0, 0, Math.sin(this.titleIdleTime * 1.6) * 1.2);
    }

    public startBreachEntrance(startX = -548): void {
        this.breachStartX = startX;
        this.node.active = true;
        this.node.setScale(1, 1, 1);
        this.node.setPosition(startX, GameConfig.HERO_MIN_Y + 24, 0);
        this.isGrounded = false;
        this.isThrusting = true;
        if (this.skinBundle.breach) {
            this.setSpriteSize(160, 128);
            this.sprite.spriteFrame = this.skinBundle.breach;
        } else if (this.skinBundle.fly[0]) {
            this.setSpriteSize(140, 140);
            this.sprite.spriteFrame = this.skinBundle.fly[0];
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
        const x = this.breachStartX + (GameConfig.HERO_X - this.breachStartX) * ease;
        const arcY = GameConfig.HERO_MIN_Y + Math.sin(clamped * Math.PI) * 85;
        this.node.setPosition(x, arcY, 0);
        this.node.setRotationFromEuler(0, 0, -8 * (1 - clamped));

        if (clamped < 0.45 && this.skinBundle.breach) {
            this.setSpriteSize(160, 128);
            this.sprite.spriteFrame = this.skinBundle.breach;
        } else {
            this.setSpriteSize(140, 140);
            this.playAnimFrames(this.skinBundle.fly, dt, 16);
        }

        this.fireSfxCooldown = Math.max(0, this.fireSfxCooldown - dt);
        this.floorSfxCooldown = Math.max(0, this.floorSfxCooldown - dt);
        this.mechThrusterSfxCooldown = Math.max(0, this.mechThrusterSfxCooldown - dt);

        this.bulletCooldown -= dt;
        if (this.bulletCooldown <= 0) {
            this.spawnJetpackBullet();
            this.bulletCooldown = 0.055;
        }
        this.updateMuzzleFlash(dt, true);
        this.updateBulletsAndSparks(dt, scrollSpeed, onCheckScientistHit);
        this.updateAuras(dt);
    }

    public clearParticles(): void {
        for (const b of this.bullets) {
            b.sprite.color = COLOR_WHITE;
            b.node.setRotationFromEuler(0, 0, 0);
            this.assets.releaseSpriteNode(POOL_BULLET, b.node, 96);
        }
        for (const s of this.sparks) {
            const sp = s.node.getComponent(Sprite);
            if (sp) sp.color = COLOR_WHITE;
            s.node.setRotationFromEuler(0, 0, 0);
            this.assets.releaseSpriteNode(POOL_SPARK, s.node, 160);
        }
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

    /** Called on a fresh screen press / key-down (Gravity Suit, Spring Boots, Harley Bike & Monster Truck jump!). */
    public onPressDown(): void {
        if (this.isDead || this.headStartActive || this.greenDashActive) return;
        if (this.vehicle === 'gravity') {
            this.gravityDir = this.gravityDir === -1 ? 1 : -1;
            this.vy = this.gravityDir * 280;
            this.isGrounded = false;
            this.assets.playSfx('sfx_jet_plasma', 0.45);
            // Dramatic bilateral violet-cyan anti-gravity phase shockwave burst on every flip!
            this.spawnGravityFlipBurst(this.node.position.x, this.node.position.y);
        } else if (this.vehicle === 'boots' && this.isGrounded && this.bootsTapCooldown <= 0) {
            // Manual tap-triggered high spring jump: quick tap reaches 400px (v0^2 / (2*1720) = 400px), hold reaches ceiling!
            this.vy = 1173;
            this.isGrounded = false;
            this.bootsTapCooldown = 0.14;
            this.bootsBounceFlash = 0.22;
            this.assets.playSfx('sfx_spring_boing', 0.62);
            this.spawnColoredSparks(this.node.position.x, GameConfig.FLOOR_Y + 12, 8, COLOR_BOOTS_SPARK);
        } else if (this.vehicle === 'bike' && this.isGrounded) {
            // Harley motorcycle jumps cleanly to 260px height (h = 260px with g = -2000 -> v0 = 1020)!
            this.vy = 1020;
            this.isGrounded = false;
            this.assets.playSfx('sfx_veh_bike_rev', 0.68);
            this.spawnColoredSparks(this.node.position.x - 42, GameConfig.FLOOR_Y + 12, 8, COLOR_BIKE_FLAME);
        } else if (this.vehicle === 'truck' && this.isGrounded) {
            // Cthulhu monster truck leaps cleanly to 260px height (h = 260px with g = -2000 -> v0 = 1020)!
            this.vy = 1020;
            this.isGrounded = false;
            this.assets.playSfx('sfx_veh_truck_roar', 0.68);
            this.spawnColoredSparks(this.node.position.x, GameConfig.FLOOR_Y + 14, 10, COLOR_BOOTS_SPARK);
        }
    }

    public equipVehicle(type: Exclude<VehicleType, 'none'>, duration = GameConfig.VEHICLE_DURATION): void {
        this.vehicle = type;
        this.vehicleTimer = duration;
        this.gravityDir = -1;
        this.bootsBounceFlash = 0;
        this.vehFxTimer = 0;
        this.vehSfxCooldown = 0;
        this.windDashSfxCooldown = 0;
        this.node.setScale(1, 1, 1);
        // Grant brief silent pickup grace without flashing vehicle opacity!
        this.invulnTimer = Math.max(this.invulnTimer, 0.7);
        this.invulnBlink = false;
        const spec = VEHICLE_SPECS[type];
        this.setSpriteSize(spec.width, spec.height);
        this.syncCurrentPoseFrame();
        if (type === 'bike') {
            this.assets.playSfx('sfx_veh_bike_rev', 0.65);
        } else if (type === 'truck') {
            this.assets.playSfx('sfx_veh_truck_roar', 0.65);
        } else if (type === 'dragon') {
            // Majestic Dragon Roar played ONCE upon acquiring the Flying Dragon!
            this.assets.playSfx('sfx_veh_dragon_roar', 0.95);
        }
        if (type === 'boots' && this.node.position.y <= GameConfig.HERO_MIN_Y + 6) {
            this.vy = 1160;
            this.isGrounded = false;
            this.assets.playSfx('sfx_spring_boing', 0.55);
        }
        const tint =
            type === 'gravity'
                ? COLOR_GRAVITY_SPARK
                : type === 'mech'
                ? COLOR_MECH_SHELL
                : type === 'bike'
                ? COLOR_BIKE_FLAME
                : type === 'dragon'
                ? COLOR_DRAGON_AURA
                : COLOR_BOOTS_SPARK;
        this.spawnColoredSparks(this.node.position.x, this.node.position.y, 8, tint);
    }

    private dismountVehicle(grantGraceInvuln: boolean): void {
        this.vehicle = 'none';
        this.vehicleTimer = 0;
        this.gravityDir = -1;
        const baseSpec = VEHICLE_SPECS.none;
        this.setSpriteSize(baseSpec.width, baseSpec.height);
        this.node.setScale(1, 1, 1);
        this.node.setRotationFromEuler(0, 0, 0);
        this.node.setPosition(GameConfig.HERO_X, this.node.position.y, 0);
        this.vehicleGfx.clear();
        this.riderNode.active = false;
        this.vehicleDrawn = false;
        if (this.skinBundle.fly[0]) this.sprite.spriteFrame = this.skinBundle.fly[0];
        if (grantGraceInvuln) {
            this.invulnTimer = Math.max(this.invulnTimer, 1.0);
            this.invulnBlink = true;
        }
    }

    public setHeadStartActive(active: boolean): void {
        this.headStartActive = active;
        if (active) {
            this.invulnTimer = Math.max(this.invulnTimer, 0.6);
        } else {
            this.invulnTimer = Math.max(this.invulnTimer, 1.4);
        }
    }

    public setGreenDashActive(active: boolean): void {
        this.greenDashActive = active;
        if (active) {
            this.invulnTimer = Math.max(this.invulnTimer, 0.6);
            this.windDashSfxCooldown = 0.14;
        } else {
            this.invulnTimer = Math.max(this.invulnTimer, 1.2);
            this.windDashSfxCooldown = 0;
        }
    }

    public activateTimeStop(duration = GameConfig.TIMESTOP_DURATION): void {
        this.timeStopTimer = Math.max(this.timeStopTimer, duration);
    }

    public activateCoinRush(duration = GameConfig.COINRUSH_DURATION): void {
        this.coinRushTimer = Math.max(this.coinRushTimer, duration);
    }

    /** Drives exact cinematic parabolic arc & prone ground-slide pose during Slot Bomb Launch! */
    public setBombFlightPose(y: number, angleDeg: number, isProne: boolean, emitSmoke: boolean, emitSparks: boolean): void {
        this.isDead = true;
        this.vehicle = 'none';
        this.riderNode.active = false;
        this.windConeNode.active = false;
        this.handMagnetNode.active = false;
        this.muzzleNode.active = false;
        this.isProneSliding = isProne;
        if (isProne && this.skinBundle.down.length > 0) {
            this.sprite.spriteFrame = this.skinBundle.down[0];
            this.setSpriteSize(140, 88);
            this.node.setRotationFromEuler(0, 0, angleDeg);
        } else {
            const blastFrame = this.skinBundle.blast[0] ?? this.skinBundle.hit[0];
            if (blastFrame) this.sprite.spriteFrame = blastFrame;
            this.setSpriteSize(140, 140);
            this.node.setRotationFromEuler(0, 0, angleDeg);
        }
        this.node.setScale(1, 1, 1);
        this.node.setPosition(GameConfig.HERO_X, y, 0);
        if (emitSmoke) {
            const pNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'BombTrail',
                Math.random() < 0.5 ? 'jet_magma_muzzle_0' : 'jet_magma_spark_1',
                this.fxRoot,
                34,
                34
            );
            pNode.setPosition(GameConfig.HERO_X - 18, y, 0);
            pNode.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: pNode,
                vx: -260 - Math.random() * 140,
                vy: (Math.random() - 0.5) * 90,
                life: 0,
                maxLife: 0.24,
                gravity: 60,
                spinSpeed: 280,
            });
        }
        if (emitSparks) {
            this.spawnImpactSparks(GameConfig.HERO_X - 24, GameConfig.FLOOR_Y + 10, 3, 'classic');
        }
    }

    /** Updates hero particles & auras during slot-bomb parabolic flight without running conflicting death-slide gravity. */
    public updateBombParticlesOnly(
        dt: number,
        scrollSpeed: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        this.updateAuras(dt);
        this.updateBulletsAndSparks(dt, scrollSpeed, onCheckScientistHit);
    }

    /**
     * Legacy rider overlay ONLY used when a skin does not yet have integrated all-in-one driving art
     * for Bike / Truck / Dragon. Automatically turns OFF as soon as integrated skin vehicle art is registered!
     */
    private updateMountedRider(): void {
        if (this.isDead || (this.vehicle !== 'bike' && this.vehicle !== 'truck' && this.vehicle !== 'dragon')) {
            if (this.riderNode.active) this.riderNode.active = false;
            return;
        }
        const vehSlot = this.skinBundle.vehicles[this.vehicle];
        if (vehSlot.integrated) {
            if (this.riderNode.active) this.riderNode.active = false;
            return;
        }
        this.riderNode.active = true;
        const riderFrame =
            this.isGrounded && this.skinBundle.run[0]
                ? this.skinBundle.run[0]
                : this.skinBundle.fly[0] ?? this.skinBundle.run[0];
        if (riderFrame) {
            this.riderSprite.spriteFrame = riderFrame;
        }
        if (this.vehicle === 'bike') {
            this.riderNode.setPosition(-18, 28, 0);
            this.riderNode.setScale(0.66, 0.66, 1);
            this.riderNode.setRotationFromEuler(0, 0, -10);
        } else if (this.vehicle === 'truck') {
            this.riderNode.setPosition(28, 16, 0);
            this.riderNode.setScale(0.48, 0.48, 1);
            this.riderNode.setRotationFromEuler(0, 0, 0);
        } else {
            const headBob = this.frameIdx % 2 === 0 ? 3 : -3;
            this.riderNode.setPosition(160, 44 + headBob, 0);
            this.riderNode.setScale(0.58, 0.58, 1);
            this.riderNode.setRotationFromEuler(0, 0, -6);
        }
    }

    public revive(invulnSec = 2.4): void {
        this.isDead = false;
        this.isProneSliding = false;
        this.vehicle = 'none';
        this.vehicleTimer = 0;
        this.gravityDir = -1;
        this.deathBounceCount = 0;
        this.deathTumbleAngle = 0;
        this.shieldTimer = GameConfig.SHIELD_DURATION;
        this.invulnTimer = invulnSec;
        this.invulnBlink = true;
        this.vy = 220;
        this.isGrounded = false;
        this.opacity.opacity = 255;
        this.setSpriteSize(140, 140);
        this.node.setScale(1, 1, 1);
        this.node.setRotationFromEuler(0, 0, 0);
        this.node.setPosition(GameConfig.HERO_X, Math.max(this.node.position.y, -20), 0);
        this.vehicleGfx.clear();
        this.riderNode.active = false;
        this.vehicleDrawn = false;
        if (this.skinBundle.fly[0]) {
            this.sprite.spriteFrame = this.skinBundle.fly[0];
        }
        this.spawnColoredSparks(this.node.position.x, this.node.position.y, 10, COLOR_PLASMA_SPARK);
    }

    public activateShield(duration = GameConfig.SHIELD_DURATION): void {
        this.shieldTimer = Math.max(this.shieldTimer, duration);
    }

    public activateMagnet(duration = GameConfig.MAGNET_DURATION): void {
        this.magnetTimer = Math.max(this.magnetTimer, duration);
    }

    public isInvulnerable(): boolean {
        return this.invulnTimer > 0 || this.headStartActive || this.greenDashActive;
    }

    public isDeathSettled(): boolean {
        return this.isDead && this.isProneSliding && Math.abs(this.vy) < 12;
    }

    /**
     * Handles hitting a hazard with priority: Vehicle Armor -> Energy Shield -> Death Tumble!
     */
    public tryHit(hazard: HazardKind): HitResult {
        if (this.isDead || this.invulnTimer > 0 || this.headStartActive || this.greenDashActive) return 'ignored';

        if (this.vehicle !== 'none') {
            this.dismountVehicle(false);
            this.invulnTimer = Math.max(this.shieldInvulnDuration, 1.5);
            this.invulnBlink = true;
            this.vy = 220;
            this.assets.playSfx('sfx_explosion', 0.85);
            this.spawnImpactSparks(this.node.position.x, this.node.position.y, 8);
            return 'vehicle';
        }

        if (this.shieldTimer > 0) {
            this.shieldTimer = 0;
            this.invulnTimer = this.shieldInvulnDuration;
            this.invulnBlink = true;
            this.assets.playSfx(hazard === 'zapper' ? 'sfx_electric_zap' : 'sfx_explosion', 0.78);
            this.spawnImpactSparks(this.node.position.x, this.node.position.y, 6);
            return 'shield';
        }

        this.isDead = true;
        this.isProneSliding = false;
        this.isThrusting = false;
        this.vehicle = 'none';
        this.vehicleTimer = 0;
        this.shieldTimer = 0;
        this.gravityDir = -1;
        this.deathHazard = hazard;
        this.setSpriteSize(140, 140);
        this.node.setScale(1, 1, 1);
        this.vehicleGfx.clear();
        this.riderNode.active = false;
        this.vehicleDrawn = false;
        this.deathBounceCount = 0;
        this.deathTumbleAngle = 15;
        this.vy = 300;

        if (hazard === 'zapper' || hazard === 'laser') {
            this.assets.playSfx('sfx_electric_zap', 0.95);
            this.spawnImpactSparks(this.node.position.x, this.node.position.y, 8);
            if (this.skinBundle.hit[0]) {
                this.sprite.spriteFrame = this.skinBundle.hit[0];
            }
        } else {
            this.assets.playSfx('sfx_explosion', 0.92);
            const blastFrame = this.skinBundle.blast[0] ?? this.skinBundle.hit[0];
            if (blastFrame) {
                this.sprite.spriteFrame = blastFrame;
            }
        }
        return 'died';
    }

    public getHitCircle(): { x: number; y: number; r: number } {
        const spec = VEHICLE_SPECS[this.isDead ? 'none' : this.vehicle];
        const fireShift = this.vehicle === 'dragon' ? this.dragonFireXShift : 0;
        return {
            x: this.node.position.x - fireShift + spec.hitOffsetX,
            y: this.node.position.y + spec.hitOffsetY,
            r: spec.hitRadius,
        };
    }

    public update(
        dt: number,
        scrollSpeed: number,
        isPlaying: boolean,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null,
        onCheckMissileHit?: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        if (isPlaying && !this.isDead) {
            const dashing = this.headStartActive || this.greenDashActive;
            if (this.shieldTimer > 0 && !dashing) {
                this.shieldTimer = Math.max(0, this.shieldTimer - dt);
            }
            if (this.magnetTimer > 0) {
                this.magnetTimer = Math.max(0, this.magnetTimer - dt);
            }
            if (this.timeStopTimer > 0) {
                this.timeStopTimer = Math.max(0, this.timeStopTimer - dt);
            }
            if (this.coinRushTimer > 0) {
                this.coinRushTimer = Math.max(0, this.coinRushTimer - dt);
            }
            if (this.vehicle !== 'none' && !dashing) {
                this.vehicleTimer = Math.max(0, this.vehicleTimer - dt);
                if (this.vehicleTimer <= 0) {
                    this.dismountVehicle(true);
                }
            }
        }
        if (this.invulnTimer > 0) {
            this.invulnTimer = Math.max(0, this.invulnTimer - dt);
            this.opacity.opacity = this.invulnBlink && Math.floor(this.invulnTimer * 18) % 2 === 0 ? 110 : 255;
        } else {
            this.invulnBlink = false;
            this.opacity.opacity = 255;
        }

        this.fireSfxCooldown = Math.max(0, this.fireSfxCooldown - dt);
        this.floorSfxCooldown = Math.max(0, this.floorSfxCooldown - dt);
        this.mechThrusterSfxCooldown = Math.max(0, this.mechThrusterSfxCooldown - dt);
        this.vehSfxCooldown = Math.max(0, this.vehSfxCooldown - dt);
        this.windDashSfxCooldown = Math.max(0, this.windDashSfxCooldown - dt);

        this.updateAuras(dt);
        this.updateVehicleVisuals(dt);
        this.updateMountedRider();
        this.updateMuzzleFlash(
            dt,
            isPlaying && !this.isDead && !this.headStartActive && !this.greenDashActive && this.vehicle === 'none' && this.isThrusting
        );
        this.updateBulletsAndSparks(dt, scrollSpeed, onCheckScientistHit, onCheckMissileHit);

        if (!isPlaying && !this.isDead) {
            return;
        }

        // Death tumble -> prone face-down inertial floor slide (with animated shock/blast & spinning KO stars!)
        if (this.isDead) {
            const proneY = GameConfig.FLOOR_Y + 40;
            const groundY = this.isProneSliding ? proneY : GameConfig.HERO_MIN_Y;
            this.vy += GameConfig.GRAVITY * dt;
            let ny = this.node.position.y + this.vy * dt;
            if (ny <= groundY) {
                if (!this.isProneSliding) {
                    this.isProneSliding = true;
                    if (this.skinBundle.down.length > 0) {
                        this.sprite.spriteFrame = this.skinBundle.down[0];
                        this.setSpriteSize(140, 88);
                    }
                }
                ny = proneY;
                if (Math.abs(this.vy) > 160 && this.deathBounceCount < 2) {
                    this.vy = Math.abs(this.vy) * 0.4;
                    this.deathBounceCount += 1;
                    this.spawnImpactSparks(GameConfig.HERO_X, GameConfig.FLOOR_Y + 10, 5);
                    this.assets.playSfx('sfx_hit', 0.36);
                } else {
                    this.vy = 0;
                    if (scrollSpeed > 45) {
                        this.slideSparkTimer -= dt;
                        if (this.slideSparkTimer <= 0) {
                            this.slideSparkTimer = 0.08;
                            this.spawnImpactSparks(GameConfig.HERO_X - 30, GameConfig.FLOOR_Y + 8, 2);
                        }
                    }
                }
            }
            if (!this.isProneSliding) {
                const airFrames =
                    this.deathHazard === 'missile' && this.skinBundle.blast.length > 0
                        ? this.skinBundle.blast
                        : this.skinBundle.hit;
                this.playAnimFrames(airFrames, dt, 12);
                this.deathTumbleAngle = (this.deathTumbleAngle - 360 * dt) % 360;
                this.node.setRotationFromEuler(0, 0, this.deathTumbleAngle);
            } else {
                this.playAnimFrames(this.skinBundle.down, dt, 6);
                const bounceTilt = ny > proneY + 4 ? -10 : 0;
                this.node.setRotationFromEuler(0, 0, bounceTilt);
            }
            this.node.setPosition(GameConfig.HERO_X, ny, 0);
            return;
        }

        // Head-start super boost OR Green Wind-Dash (uses dedicated 4-frame supersonic horizontal Dash animation!)
        if (this.headStartActive || this.greenDashActive) {
            let accel = GameConfig.GRAVITY;
            if (this.isThrusting) {
                accel += GameConfig.THRUST_ACCEL;
            }
            this.vy += accel * dt;
            this.vy = Math.max(-680, Math.min(640, this.vy));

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

            this.node.setScale(1, 1, 1);
            this.node.setPosition(GameConfig.HERO_X, ny, 0);
            const boostTilt = Math.max(-12, Math.min(10, -this.vy * 0.012));
            this.node.setRotationFromEuler(0, 0, boostTilt);
            if (this.vehicle === 'none') {
                if (this.skinBundle.dash.length > 0) {
                    this.setSpriteSize(245, 140);
                    this.playAnimFrames(this.skinBundle.dash, dt, 16);
                } else {
                    this.setSpriteSize(140, 140);
                    this.playAnimFrames(this.skinBundle.fly, dt, 18);
                }
            }
            this.headStartFlameTimer -= dt;
            if (this.headStartFlameTimer <= 0) {
                this.headStartFlameTimer = 0.024;
                if (this.greenDashActive) {
                    this.spawnGreenWindDashFx(GameConfig.HERO_X, ny);
                } else {
                    this.spawnHeadStartFlame(GameConfig.HERO_X - 42, ny - 6);
                }
            }
            if (this.greenDashActive && this.windDashSfxCooldown <= 0) {
                this.assets.playSfx('sfx_green_dash_loop', 0.58);
                this.windDashSfxCooldown = 0.175;
            }
            return;
        }

        // Vehicle-specific physics & animations!
        if (this.vehicle === 'gravity') {
            this.updateGravitySuit(dt, scrollSpeed);
            return;
        }
        if (this.vehicle === 'mech') {
            this.updateHeavyMech(dt, scrollSpeed);
            return;
        }
        if (this.vehicle === 'boots') {
            this.updateSpringBoots(dt, scrollSpeed);
            return;
        }
        if (this.vehicle === 'bike') {
            this.updateHarleyBike(dt, scrollSpeed, onCheckScientistHit);
            return;
        }
        if (this.vehicle === 'truck') {
            this.updateMonsterTruck(dt, scrollSpeed, onCheckScientistHit);
            return;
        }
        if (this.vehicle === 'dragon') {
            this.updateFlyingDragon(dt, scrollSpeed);
            return;
        }

        // Default Jetpack Joyride vertical physics
        this.node.setScale(1, 1, 1);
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

        // Sprite state animation: seamlessly switches between normal poses & integrated Handheld-Magnet poses!
        const useIntegratedMagnet = this.magnetTimer > 0 && this.skinBundle.magRun.length > 0;
        this.setSpriteSize(useIntegratedMagnet ? 175 : 140, 140);

        if (this.isThrusting) {
            const flyFrames = useIntegratedMagnet && this.skinBundle.magFly.length > 0 ? this.skinBundle.magFly : this.skinBundle.fly;
            this.playAnimFrames(flyFrames, dt, 15);
        } else if (this.isGrounded) {
            const runFrames = useIntegratedMagnet ? this.skinBundle.magRun : this.skinBundle.run;
            // Tuned 6-frame run cadence for silky-smooth alternating arms & legs matching corridor speed!
            const fps = 11.5 + (scrollSpeed - GameConfig.BASE_SPEED) * 0.016;
            this.playAnimFrames(runFrames, dt, fps);
        } else {
            const fallFrames = useIntegratedMagnet && this.skinBundle.magFall.length > 0 ? this.skinBundle.magFall : this.skinBundle.fall;
            this.playAnimFrames(fallFrames, dt, 8);
        }
    }

    private updateGravitySuit(dt: number, scrollSpeed: number): void {
        const spec = VEHICLE_SPECS.gravity;
        const gravFrames = this.skinBundle.vehicles.gravity;
        const floorY = GameConfig.FLOOR_Y + spec.floorOffsetY;
        const ceilY = GameConfig.CEILING_Y - spec.ceilOffsetY;

        this.vy += this.gravityDir * 2500 * dt;
        this.vy = Math.max(-780, Math.min(780, this.vy));

        let ny = this.node.position.y + this.vy * dt;
        let onSurface = false;
        if (ny <= floorY) {
            ny = floorY;
            if (this.vy < 0) this.vy = 0;
            if (this.gravityDir === -1) onSurface = true;
        }
        if (ny >= ceilY) {
            ny = ceilY;
            if (this.vy > 0) this.vy = 0;
            if (this.gravityDir === 1) onSurface = true;
        }
        this.isGrounded = onSurface;

        const hasCeilArt = gravFrames.ceilRun.length > 0;
        this.node.setPosition(GameConfig.HERO_X + spec.xOffset, ny, 0);
        // Use dedicated upside-down ceiling sprite (scaleY = 1) whenever available; only flip scaleY as fallback!
        const flipScaleY = this.gravityDir === 1 && !hasCeilArt ? -1 : 1;
        this.node.setScale(1, flipScaleY, 1);
        this.node.setRotationFromEuler(0, 0, onSurface ? 0 : this.gravityDir * -6);

        // Live Gravity Suit VFX: magnetic levitation sole sparks on floor/ceiling + quantum warp trail while flipping!
        this.vehFxTimer -= dt;
        if (this.vehFxTimer <= 0) {
            if (onSurface) {
                this.vehFxTimer = 0.055;
                const bootY = this.gravityDir === -1 ? GameConfig.FLOOR_Y + 10 : GameConfig.CEILING_Y - 10;
                const sNode = this.assets.acquireSpriteNode(
                    POOL_SPARK,
                    'GravBootSpark',
                    Math.random() < 0.5 ? 'jet_plasma_spark_0' : 'jet_plasma_spark_1',
                    this.fxRoot,
                    26,
                    26
                );
                sNode.setPosition(GameConfig.HERO_X - 18 + (Math.random() - 0.5) * 18, bootY, 0);
                sNode.getComponent(Sprite)!.color = Math.random() < 0.55 ? COLOR_PLASMA_SPARK : COLOR_GRAVITY_SPARK;
                this.sparks.push({
                    node: sNode,
                    vx: -260 - Math.random() * 140,
                    vy: -this.gravityDir * (55 + Math.random() * 75),
                    life: 0,
                    maxLife: 0.22,
                    gravity: 0,
                    spinSpeed: 280,
                });
            } else {
                this.vehFxTimer = 0.032;
                const wNode = this.assets.acquireSpriteNode(
                    POOL_SPARK,
                    'GravWarpMote',
                    Math.random() < 0.5 ? 'jet_plasma_muzzle_0' : 'jet_plasma_spark_1',
                    this.fxRoot,
                    32,
                    32
                );
                wNode.setPosition(GameConfig.HERO_X - 24 + (Math.random() - 0.5) * 20, ny + (Math.random() - 0.5) * 34, 0);
                wNode.getComponent(Sprite)!.color = Math.random() < 0.5 ? COLOR_GRAVITY_SPARK : COLOR_PLASMA_SPARK;
                this.sparks.push({
                    node: wNode,
                    vx: -340 - Math.random() * 160,
                    vy: -this.vy * 0.22 + (Math.random() - 0.5) * 60,
                    life: 0,
                    maxLife: 0.24,
                    gravity: 0,
                    spinSpeed: 360,
                });
            }
        }

        // Smooth alternating leg sprint on both floor AND dedicated inverted ceiling sprites!
        if (onSurface) {
            if (this.gravityDir === 1 && hasCeilArt) {
                this.playAnimFrames(gravFrames.ceilRun, dt, 12);
            } else {
                this.playAnimFrames(gravFrames.run, dt, 11);
            }
        } else {
            this.playAnimFrames(gravFrames.flip, dt, 11);
        }
    }

    private updateHeavyMech(dt: number, scrollSpeed: number): void {
        const spec = VEHICLE_SPECS.mech;
        const mechFrames = this.skinBundle.vehicles.mech;
        this.node.setScale(1, 1, 1);
        const wasGrounded = this.isGrounded;
        const mechFloorY = GameConfig.FLOOR_Y + spec.floorOffsetY;
        const mechCeilY = GameConfig.CEILING_Y - spec.ceilOffsetY;

        let accel = -2450;
        if (this.isThrusting) {
            accel += 5100;
        }
        this.vy += accel * dt;
        this.vy = Math.max(-860, Math.min(640, this.vy));

        let ny = this.node.position.y + this.vy * dt;
        if (ny <= mechFloorY) {
            ny = mechFloorY;
            if (!wasGrounded && this.vy < -180) {
                // Dramatic heavy mech ground-slam spark spray + thud + stomp frame + micro-shake!
                this.mechStompTimer = 0.2;
                this.spawnMechGroundSlamSparks(GameConfig.HERO_X, GameConfig.FLOOR_Y + 10);
                this.assets.playSfx('sfx_debris_fall', 0.55);
                this.assets.playSfx('sfx_hit', 0.42);
                if (this.onHeavyLand) this.onHeavyLand();
            }
            this.vy = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
        if (ny >= mechCeilY) {
            ny = mechCeilY;
            if (this.vy > 0) this.vy = 0;
        }

        this.node.setPosition(GameConfig.HERO_X + spec.xOffset, ny, 0);
        this.node.setRotationFromEuler(0, 0, this.isGrounded ? 0 : Math.max(-8, Math.min(8, -this.vy * 0.011)));

        // Hover jet thruster particles + dedicated mech thruster roar & horizontal forward gatling fire!
        if (this.isThrusting) {
            this.mechThrusterTimer -= dt;
            if (this.mechThrusterTimer <= 0) {
                this.mechThrusterTimer = 0.015;
                this.spawnMechThrusterPlume(GameConfig.HERO_X - 58, ny - 20);
            }
            if (this.mechThrusterSfxCooldown <= 0) {
                this.assets.playSfx('sfx_mech_thruster', 0.45);
                this.mechThrusterSfxCooldown = 0.15;
            }
            this.bulletCooldown -= dt;
            if (this.bulletCooldown <= 0) {
                this.spawnMechShells();
                this.bulletCooldown = 0.078;
            }
            if (this.fireSfxCooldown <= 0) {
                this.assets.playSfx('sfx_mech_cannon', 0.46);
                this.fireSfxCooldown = 0.13;
            }
        }

        // Heavy Mech: alternating bipedal walk cycle on ground (left-right footsteps!);
        // switches to blazing hover+gatling fire when thrusting or airborne!
        this.mechStompTimer = Math.max(0, this.mechStompTimer - dt);
        if (this.isThrusting || !this.isGrounded) {
            this.setSpriteSize(184, 164);
            this.playAnimFrames(mechFrames.fly, dt, this.isThrusting ? 12 : 6);
        } else if (this.mechStompTimer > 0 && mechFrames.stomp) {
            this.setSpriteSize(164, 164);
            this.sprite.spriteFrame = mechFrames.stomp;
        } else {
            this.setSpriteSize(164, 164);
            const walkFps = 8.5 + Math.max(0, scrollSpeed - GameConfig.BASE_SPEED) * 0.012;
            this.playAnimFrames(mechFrames.walk, dt, walkFps);
        }
    }

    private updateSpringBoots(dt: number, scrollSpeed: number): void {
        const spec = VEHICLE_SPECS.boots;
        const bootsFrames = this.skinBundle.vehicles.boots;
        const floorY = GameConfig.FLOOR_Y + spec.floorOffsetY;
        const ceilY = GameConfig.CEILING_Y - spec.ceilOffsetY;

        this.bootsBounceFlash = Math.max(0, this.bootsBounceFlash - dt);
        this.bootsTapCooldown = Math.max(0, this.bootsTapCooldown - dt);

        // Manual spring-boot physics: runs smoothly on ground without auto-bouncing;
        // player taps screen to trigger the full high-soaring spring jump (~85-92% corridor height)!
        let accel = -1850;
        if (this.vy > 0) {
            accel = this.isThrusting ? -1320 : -1720;
        }
        this.vy += accel * dt;
        this.vy = Math.max(-960, Math.min(1340, this.vy));

        let ny = this.node.position.y + this.vy * dt;
        if (ny <= floorY) {
            ny = floorY;
            this.vy = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
        if (ny >= ceilY) {
            ny = ceilY;
            if (this.vy > 0) this.vy = -80;
        }

        const squash = this.bootsBounceFlash > 0 ? 1 + this.bootsBounceFlash * 0.75 : 1;
        this.node.setScale(1 / Math.sqrt(squash), squash, 1);
        this.node.setPosition(GameConfig.HERO_X + spec.xOffset, ny, 0);
        this.node.setRotationFromEuler(0, 0, this.isGrounded ? 0 : Math.max(-12, Math.min(12, -this.vy * 0.012)));

        if (bootsFrames.integrated) {
            if (this.bootsBounceFlash > 0.11 && bootsFrames.charge[0]) {
                this.setSpriteSize(128, 128);
                this.sprite.spriteFrame = bootsFrames.charge[0];
            } else if (!this.isGrounded && this.vy > 60 && bootsFrames.jump[0]) {
                this.setSpriteSize(128, 140);
                this.sprite.spriteFrame = bootsFrames.jump[0];
            } else if (this.isGrounded && bootsFrames.run.length > 0) {
                this.setSpriteSize(128, 128);
                const fps = 10 + Math.max(0, scrollSpeed - GameConfig.BASE_SPEED) * 0.012;
                this.playAnimFrames(bootsFrames.run, dt, fps);
            } else if (bootsFrames.run[0]) {
                this.setSpriteSize(128, 128);
                this.sprite.spriteFrame = bootsFrames.run[0];
            }
        } else if (!this.isGrounded && this.vy > 0 && this.skinBundle.fly[0]) {
            this.sprite.spriteFrame = this.skinBundle.fly[0];
        } else if (this.isGrounded && this.skinBundle.run.length > 0) {
            this.playAnimFrames(this.skinBundle.run, dt, 11);
        } else if (this.skinBundle.fall[0]) {
            this.sprite.spriteFrame = this.skinBundle.fall[0];
        }
    }

    /** Knocks down lab scientists directly struck by ground vehicles (Harley Bike / Monster Truck)! */
    private checkGroundVehicleRamScientists(
        vehX: number,
        vehY: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        if (vehY > GameConfig.FLOOR_Y + 135) return;
        const probeY = GameConfig.FLOOR_Y + 40;
        const probes = [vehX + 82, vehX + 36, vehX - 14];
        for (const px of probes) {
            const hitPos = onCheckScientistHit(px, probeY);
            if (hitPos) {
                this.spawnImpactSparks(hitPos.x, hitPos.y, 5, 'classic');
                this.assets.playSfx('sfx_hit', 0.42);
            }
        }
    }

    /** 凶猛机车: Harley cruiser driving on floor, blasting red exhaust flame; tap when grounded to jump 50% corridor height! */
    private updateHarleyBike(
        dt: number,
        scrollSpeed: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        const spec = VEHICLE_SPECS.bike;
        const bikeFrames = this.skinBundle.vehicles.bike;
        this.node.setScale(1, 1, 1);
        const wasGrounded = this.isGrounded;
        const floorY = GameConfig.FLOOR_Y + spec.floorOffsetY;
        const ceilY = GameConfig.CEILING_Y - spec.ceilOffsetY;

        this.vy += -2000 * dt;
        this.vy = Math.max(-960, Math.min(1080, this.vy));
        let ny = this.node.position.y + this.vy * dt;
        if (ny <= floorY) {
            ny = floorY;
            if (!wasGrounded && this.vy < -200) {
                this.spawnColoredSparks(GameConfig.HERO_X, GameConfig.FLOOR_Y + 10, 8, COLOR_BIKE_FLAME);
                this.assets.playSfx('sfx_hit', 0.35);
            }
            this.vy = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
        if (ny >= ceilY) {
            ny = ceilY;
            if (this.vy > 0) this.vy = 0;
        }

        this.node.setPosition(GameConfig.HERO_X + spec.xOffset, ny, 0);
        const tilt = this.isGrounded ? 0 : Math.max(-14, Math.min(20, this.vy * 0.02));
        this.node.setRotationFromEuler(0, 0, tilt);

        // Continuous blazing twin-pipe exhaust flames + high-speed rear tire road sparks + Harley exhaust roar!
        this.vehFxTimer -= dt;
        if (this.vehFxTimer <= 0) {
            this.vehFxTimer = 0.022;
            const pipeY = ny - (Math.random() < 0.5 ? 20 : 30) + (Math.random() - 0.5) * 6;
            const fNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'BikeFlame',
                Math.random() < 0.5 ? 'jet_magma_muzzle_0' : 'jet_magma_muzzle_1',
                this.fxRoot,
                38,
                38
            );
            fNode.setPosition(GameConfig.HERO_X - 88, pipeY, 0);
            fNode.getComponent(Sprite)!.color = Math.random() < 0.7 ? COLOR_BIKE_FLAME : COLOR_MECH_SHELL;
            this.sparks.push({
                node: fNode,
                vx: -460 - Math.random() * 210,
                vy: (Math.random() - 0.5) * 52,
                life: 0,
                maxLife: 0.16,
                gravity: 0,
                spinSpeed: 220,
            });
            // Crisp rear-tire asphalt friction sparks when cruising on the lab floor!
            if (this.isGrounded && Math.random() < 0.42) {
                const tSpark = this.assets.acquireSpriteNode(
                    POOL_SPARK,
                    'BikeTireSpark',
                    Math.random() < 0.5 ? 'jet_classic_spark_0' : 'jet_classic_spark_1',
                    this.fxRoot,
                    22,
                    22
                );
                tSpark.setPosition(GameConfig.HERO_X - 54 + (Math.random() - 0.5) * 12, GameConfig.FLOOR_Y + 8, 0);
                tSpark.getComponent(Sprite)!.color = COLOR_MECH_SHELL;
                this.sparks.push({
                    node: tSpark,
                    vx: -340 - Math.random() * 180,
                    vy: 90 + Math.random() * 130,
                    life: 0,
                    maxLife: 0.18,
                    gravity: -920,
                    spinSpeed: -360,
                });
            }
        }
        // Continuous roaring Harley V-Twin + fiery tailpipe exhaust SFX while riding (both grounded & airborne)!
        if (this.vehSfxCooldown <= 0) {
            this.assets.playSfx('sfx_veh_bike_loop', 0.42);
            this.vehSfxCooldown = 0.165;
        }

        // Harley Bike: zero-flicker rock-steady chassis with smooth rolling spiked wheels on ground;
        // switches cleanly to wheelie jump pose when player taps to leap!
        if (!this.isGrounded && bikeFrames.jump[0]) {
            this.sprite.spriteFrame = bikeFrames.jump[0];
        } else if (bikeFrames.drive.length > 0) {
            const wheelFps = 16 + Math.max(0, scrollSpeed - GameConfig.BASE_SPEED) * 0.015;
            this.playAnimFrames(bikeFrames.drive, dt, wheelFps);
        }
        this.checkGroundVehicleRamScientists(GameConfig.HERO_X + spec.xOffset, ny, onCheckScientistHit);
    }

    /** 怪兽卡车: Cthulhu-octopus monster truck; tap when grounded to jump 50% corridor height with heavy stomp! */
    private updateMonsterTruck(
        dt: number,
        scrollSpeed: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        const spec = VEHICLE_SPECS.truck;
        const truckFrames = this.skinBundle.vehicles.truck;
        this.node.setScale(1, 1, 1);
        const wasGrounded = this.isGrounded;
        const floorY = GameConfig.FLOOR_Y + spec.floorOffsetY;
        const ceilY = GameConfig.CEILING_Y - spec.ceilOffsetY;

        this.vy += -2000 * dt;
        this.vy = Math.max(-960, Math.min(1080, this.vy));
        let ny = this.node.position.y + this.vy * dt;
        if (ny <= floorY) {
            ny = floorY;
            if (!wasGrounded && this.vy < -220) {
                this.spawnMechGroundSlamSparks(GameConfig.HERO_X, GameConfig.FLOOR_Y + 10);
                this.assets.playSfx('sfx_debris_fall', 0.48);
                if (this.onHeavyLand) this.onHeavyLand();
            }
            this.vy = 0;
            this.isGrounded = true;
        } else {
            this.isGrounded = false;
        }
        if (ny >= ceilY) {
            ny = ceilY;
            if (this.vy > 0) this.vy = 0;
        }

        this.node.setPosition(GameConfig.HERO_X + spec.xOffset, ny, 0);
        const tilt = this.isGrounded ? 0 : Math.max(-12, Math.min(16, this.vy * 0.017));
        this.node.setRotationFromEuler(0, 0, tilt);

        this.vehFxTimer -= dt;
        if (this.vehFxTimer <= 0) {
            this.vehFxTimer = 0.065;
            // Eldritch emerald-teal & violet Cthulhu spore/slime energy motes drifting off roof monster!
            const mNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'CthulhuMote',
                Math.random() < 0.5 ? 'jet_plasma_spark_0' : 'spark_1',
                this.fxRoot,
                26,
                26
            );
            mNode.setPosition(GameConfig.HERO_X + (Math.random() - 0.5) * 90, ny + 26 + Math.random() * 34, 0);
            mNode.getComponent(Sprite)!.color = Math.random() < 0.65 ? COLOR_BOOTS_SPARK : COLOR_GRAVITY_SPARK;
            this.sparks.push({
                node: mNode,
                vx: -260 - Math.random() * 140,
                vy: 40 + (Math.random() - 0.5) * 90,
                life: 0,
                maxLife: 0.28,
                gravity: -160,
                spinSpeed: 240,
            });
            // Rear vertical exhaust stack sparks & floor tire kick-up sparks!
            if (this.isGrounded) {
                this.spawnColoredSparks(GameConfig.HERO_X - 58, GameConfig.FLOOR_Y + 10, 2, COLOR_MECH_SHELL);
            }
        }
        if (this.vehSfxCooldown <= 0) {
            this.assets.playSfx('sfx_veh_truck_roar', 0.24);
            this.vehSfxCooldown = 1.1;
        }

        // Monster Truck: zero-flicker rock-steady chassis with perspective-rolling monster tires on ground;
        // switches cleanly to airborne leap pose when player taps to jump!
        if (!this.isGrounded && truckFrames.jump[0]) {
            this.sprite.spriteFrame = truckFrames.jump[0];
        } else if (truckFrames.drive.length > 0) {
            const wheelFps = 14 + Math.max(0, scrollSpeed - GameConfig.BASE_SPEED) * 0.014;
            this.playAnimFrames(truckFrames.drive, dt, wheelFps);
        }
        this.checkGroundVehicleRamScientists(GameConfig.HERO_X + spec.xOffset, ny, onCheckScientistHit);
    }

    /** 无敌飞龙: Undulating flying dragon with hero seated on head; press/hold to climb, release to descend smoothly! */
    private updateFlyingDragon(dt: number, _scrollSpeed: number): void {
        const spec = VEHICLE_SPECS.dragon;
        const dragonFrames = this.skinBundle.vehicles.dragon;
        this.node.setScale(1, 1, 1);
        const floorY = GameConfig.FLOOR_Y + spec.floorOffsetY;
        const ceilY = GameConfig.CEILING_Y - spec.ceilOffsetY;

        const accel = this.isThrusting ? 2350 : -1950;
        this.vy += accel * dt;
        this.vy = Math.max(-540, Math.min(560, this.vy));

        let ny = this.node.position.y + this.vy * dt;
        if (ny <= floorY) {
            ny = floorY;
            if (this.vy < 0) this.vy = 0;
        }
        if (ny >= ceilY) {
            ny = ceilY;
            if (this.vy > 0) this.vy = 0;
        }
        this.isGrounded = false;

        const dragonX = GameConfig.HERO_X + spec.xOffset;
        const breathingFire = this.isThrusting && this.vy > 70 && !!dragonFrames.fire;
        if (breathingFire && dragonFrames.fire) {
            // Expanded fire-breath canvas (1220x296 -> 610x148) shifted +73px right so dragon body & rider stay 100% locked!
            this.dragonFireXShift = 73;
            this.setSpriteSize(610, 148);
            this.node.setPosition(dragonX + this.dragonFireXShift, ny, 0);
            this.sprite.spriteFrame = dragonFrames.fire;
        } else {
            this.dragonFireXShift = 0;
            this.setSpriteSize(spec.width, spec.height);
            this.node.setPosition(dragonX, ny, 0);
            if (dragonFrames.fly.length > 0) {
                this.playAnimFrames(dragonFrames.fly, dt, this.isThrusting ? 12 : 8);
            }
        }
        const pitch = Math.max(-18, Math.min(18, this.vy * 0.032));
        this.node.setRotationFromEuler(0, 0, pitch);

        // Majestic turquoise wind-ribbon slipstream & golden draconic embers streaming along the 2x-length dragon!
        this.vehFxTimer -= dt;
        if (this.vehFxTimer <= 0) {
            this.vehFxTimer = 0.036;
            const isWindRibbon = Math.random() < 0.52;
            const sNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                isWindRibbon ? 'DragonWind' : 'DragonAura',
                isWindRibbon
                    ? Math.random() < 0.5
                        ? 'fx_wind_streak_0'
                        : 'fx_wind_streak_1'
                    : Math.random() < 0.5
                    ? 'jet_classic_spark_0'
                    : 'jet_magma_spark_1',
                this.fxRoot,
                isWindRibbon ? 106 : 34,
                isWindRibbon ? 40 : 34
            );
            const emitX = isWindRibbon ? dragonX + 70 + (Math.random() - 0.5) * 120 : dragonX - 198;
            const emitY = ny + (Math.random() - 0.5) * (isWindRibbon ? 72 : 30);
            sNode.setPosition(emitX, emitY, 0);
            sNode.getComponent(Sprite)!.color = isWindRibbon ? COLOR_PLASMA_SPARK : COLOR_DRAGON_AURA;
            this.sparks.push({
                node: sNode,
                vx: isWindRibbon ? -560 - Math.random() * 220 : -260 - Math.random() * 140,
                vy: (Math.random() - 0.5) * (isWindRibbon ? 55 : 90),
                life: 0,
                maxLife: isWindRibbon ? 0.22 : 0.26,
                gravity: 0,
                spinSpeed: isWindRibbon ? 0 : 280,
            });
        }
    }

    /** Supersonic Cyan-Emerald Mach Shockwave ("超音速破空") razor speed blades & expanding sonic rings! */
    private spawnGreenWindDashFx(x: number, y: number): void {
        // High-velocity razor-sharp HD cyan/emerald speed blades peeling back off the Mach cone!
        for (let k = 0; k < 2; k++) {
            const side = k === 0 ? 1 : -1;
            const bladeKey = Math.random() < 0.5 ? 'fx_wind_streak_0' : 'fx_wind_streak_1';
            const wNode = this.assets.acquireSpriteNode(POOL_SPARK, 'GreenWind', bladeKey, this.fxRoot, 154, 58);
            wNode.setPosition(x + 24 + (Math.random() - 0.5) * 32, y + side * (24 + Math.random() * 48), 0);
            wNode.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: wNode,
                vx: -1180 - Math.random() * 420,
                vy: side * (24 + Math.random() * 42),
                life: 0,
                maxLife: 0.2,
                gravity: 0,
                spinSpeed: 0,
            });
        }
        // Periodic supersonic cyan/emerald Mach sonic boom ring left in the hero's wake!
        this.windRingTimer += 0.024;
        if (this.windRingTimer >= 0.092) {
            this.windRingTimer = 0;
            const ringKey = Math.random() < 0.5 ? 'fx_wind_ring_0' : 'fx_wind_ring_1';
            const rNode = this.assets.acquireSpriteNode(POOL_SPARK, 'WindMachRing', ringKey, this.fxRoot, 96, 156);
            rNode.setPosition(x - 18, y, 0);
            rNode.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: rNode,
                vx: -640,
                vy: 0,
                life: 0,
                maxLife: 0.28,
                gravity: 0,
                spinSpeed: 0,
            });
        }
    }

    private spawnGravityFlipBurst(x: number, y: number): void {
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            const isCyan = i % 2 === 0;
            const sNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'GravFlipSpark',
                isCyan ? 'jet_plasma_spark_0' : 'jet_plasma_spark_1',
                this.fxRoot,
                isCyan ? 32 : 26,
                isCyan ? 32 : 26
            );
            sNode.setPosition(x + Math.cos(ang) * 20, y + Math.sin(ang) * 14, 0);
            sNode.getComponent(Sprite)!.color = isCyan ? COLOR_PLASMA_SPARK : COLOR_GRAVITY_SPARK;
            this.sparks.push({
                node: sNode,
                vx: Math.cos(ang) * 280 - 60,
                vy: Math.sin(ang) * 180,
                life: 0,
                maxLife: 0.24,
                gravity: 0,
                spinSpeed: isCyan ? 340 : -340,
            });
        }
    }

    private spawnMechThrusterPlume(x: number, y: number): void {
        // Powerful multi-layered heavy rocket jet exhaust: roaring outer flame + white-hot core + downward spark spray!
        const outerFlame = this.assets.acquireSpriteNode(
            POOL_SPARK,
            'MechJetOuter',
            Math.random() < 0.5 ? 'jet_magma_muzzle_0' : 'jet_magma_muzzle_1',
            this.fxRoot,
            66,
            66
        );
        outerFlame.setPosition(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 10, 0);
        outerFlame.getComponent(Sprite)!.color = COLOR_WHITE;
        this.sparks.push({
            node: outerFlame,
            vx: -340 + (Math.random() - 0.5) * 90,
            vy: -480 - Math.random() * 190,
            life: 0,
            maxLife: 0.24,
            gravity: 0,
            spinSpeed: 240,
        });

        // Superheated bright plasma-gold inner jet core
        const core = this.assets.acquireSpriteNode(
            POOL_SPARK,
            'MechJetCore',
            Math.random() < 0.5 ? 'jet_classic_muzzle_0' : 'jet_plasma_spark_0',
            this.fxRoot,
            44,
            44
        );
        core.setPosition(x + 4 + (Math.random() - 0.5) * 8, y + 4 + (Math.random() - 0.5) * 8, 0);
        core.getComponent(Sprite)!.color = COLOR_MUZZLE_FLASH;
        this.sparks.push({
            node: core,
            vx: -280 + (Math.random() - 0.5) * 70,
            vy: -420 - Math.random() * 160,
            life: 0,
            maxLife: 0.16,
            gravity: 0,
            spinSpeed: -320,
        });

        // Fiery downward ember sparks
        if (Math.random() < 0.75) {
            const ember = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'MechJetEmber',
                Math.random() < 0.5 ? 'jet_magma_spark_0' : 'jet_magma_spark_1',
                this.fxRoot,
                32,
                32
            );
            ember.setPosition(x - 6 + (Math.random() - 0.5) * 16, y - 8, 0);
            ember.getComponent(Sprite)!.color = COLOR_MECH_SHELL;
            this.sparks.push({
                node: ember,
                vx: -420 - Math.random() * 160,
                vy: -520 - Math.random() * 180,
                life: 0,
                maxLife: 0.28,
                gravity: -400,
                spinSpeed: 480,
            });
        }
    }

    private spawnMechGroundSlamSparks(x: number, y: number): void {
        // Wide bilateral metal spark spray + blazing impact flare on heavy mech stomp!
        for (let i = 0; i < 12; i++) {
            const side = i % 2 === 0 ? 1 : -1;
            const sNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'MechSlamSpark',
                i < 4 ? 'jet_classic_spark_0' : 'jet_classic_spark_1',
                this.fxRoot,
                i < 4 ? 42 : 28,
                i < 4 ? 42 : 28
            );
            sNode.setPosition(x + side * (16 + Math.random() * 24), y + 4, 0);
            sNode.getComponent(Sprite)!.color = i < 4 ? COLOR_MUZZLE_FLASH : COLOR_MECH_SHELL;
            this.sparks.push({
                node: sNode,
                vx: side * (160 + Math.random() * 340),
                vy: 140 + Math.random() * 260,
                life: 0,
                maxLife: 0.28 + Math.random() * 0.16,
                gravity: -1150,
                spinSpeed: side * 360,
            });
        }
    }

    private spawnHeadStartFlame(x: number, y: number): void {
        const fNode = this.assets.acquireSpriteNode(
            POOL_SPARK,
            'BoostFlame',
            Math.random() < 0.5 ? 'jet_magma_muzzle_0' : 'jet_magma_muzzle_1',
            this.fxRoot,
            46,
            46
        );
        fNode.setPosition(x, y + (Math.random() - 0.5) * 14, 0);
        fNode.getComponent(Sprite)!.color = COLOR_WHITE;
        this.sparks.push({
            node: fNode,
            vx: -460 - Math.random() * 180,
            vy: (Math.random() - 0.5) * 90,
            life: 0,
            maxLife: 0.18,
            gravity: 0,
            spinSpeed: 180,
        });
    }

    private spawnMechShells(): void {
        const muzzleX = this.node.position.x + 74;
        const muzzleY = this.node.position.y + 4;

        // Blazing heavy rotary gatling muzzle burst right at horizontal barrel tip
        const flash = this.assets.acquireSpriteNode(
            POOL_SPARK,
            'MechMuzzle',
            Math.random() < 0.5 ? 'jet_magma_muzzle_0' : 'jet_magma_muzzle_1',
            this.fxRoot,
            56,
            56
        );
        flash.setPosition(muzzleX + 8, muzzleY, 0);
        flash.getComponent(Sprite)!.color = COLOR_WHITE;
        this.sparks.push({
            node: flash,
            vx: 160,
            vy: (Math.random() - 0.5) * 40,
            life: 0,
            maxLife: 0.11,
            gravity: 0,
            spinSpeed: 260,
        });

        // Eject heavy golden gatling brass shell casing backward-up from breech!
        if (Math.random() < 0.78) {
            const shell = this.assets.acquireSpriteNode(POOL_SPARK, 'MechBrassShell', 'jet_classic_shell', this.fxRoot, 24, 24);
            shell.setPosition(muzzleX - 30, muzzleY + 6, 0);
            shell.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: shell,
                vx: -140 - Math.random() * 120,
                vy: 150 + Math.random() * 130,
                life: 0,
                maxLife: 0.5,
                gravity: -1200,
                spinSpeed: -760,
            });
        }

        // Twin blazing heavy incendiary rounds firing HORIZONTALLY FORWARD straight along the gatling barrel!
        const frames = this.jetBulletFrames.magma;
        for (const spreadY of [-7, 7]) {
            const vx = 1160 + Math.random() * 160;
            const vy = spreadY * 3.5 + (Math.random() - 0.5) * 35;
            const angleDeg = Math.atan2(vx, -vy) * (180 / Math.PI);
            const bNode = this.assets.acquireSpriteNode(POOL_BULLET, 'MechShell', 'jet_magma_bullet_0', this.fxRoot, 30, 48);
            bNode.setPosition(muzzleX + 10, muzzleY + spreadY, 0);
            bNode.setRotationFromEuler(0, 0, angleDeg);
            const sp = bNode.getComponent(Sprite)!;
            sp.color = COLOR_WHITE;
            this.bullets.push({
                node: bNode,
                sprite: sp,
                frames,
                animTimer: 0,
                frameIdx: 0,
                vx,
                vy,
                life: 0,
                maxLife: 0.85,
                style: 'magma',
                isMechShell: true,
            });
        }
    }

    private spawnColoredSparks(x: number, y: number, count: number, color: Color): void {
        for (let i = 0; i < count; i++) {
            const sNode = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'VehSpark',
                i % 2 === 0 ? 'spark_0' : 'spark_1',
                this.fxRoot,
                28,
                28
            );
            sNode.setPosition(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 16, 0);
            sNode.getComponent(Sprite)!.color = color;
            this.sparks.push({
                node: sNode,
                vx: (Math.random() - 0.5) * 320,
                vy: (Math.random() - 0.2) * 260,
                life: 0,
                maxLife: 0.24 + Math.random() * 0.12,
                gravity: -900,
                spinSpeed: (Math.random() - 0.5) * 420,
            });
        }
    }

    private updateVehicleVisuals(_dt: number): void {
        // Legacy spring-boots Graphics fallback ONLY runs until skin-bound integrated boots art is registered!
        if (this.vehicle !== 'boots' || this.isDead || this.skinBundle.vehicles.boots.integrated) {
            if (this.vehicleDrawn) {
                this.vehicleGfx.clear();
                this.vehicleDrawn = false;
            }
            return;
        }
        const g = this.vehicleGfx;
        g.clear();
        this.vehicleDrawn = true;

        // Neon spring-loaded boots below hero feet + visible coil springs
        g.lineWidth = 4;
        g.strokeColor = COLOR_VEH_BOOTS_STROKE;
        g.fillColor = COLOR_VEH_BOOTS_FILL;
        g.moveTo(-18, -32);
        g.lineTo(-26, -42);
        g.lineTo(-10, -48);
        g.lineTo(-24, -56);
        g.moveTo(12, -32);
        g.lineTo(4, -42);
        g.lineTo(20, -48);
        g.lineTo(6, -56);
        g.stroke();
        g.roundRect(-32, -62, 26, 12, 4);
        g.roundRect(0, -62, 26, 12, 4);
        g.fill();
        g.stroke();
    }

    private playJetpackFireSfx(): void {
        if (this.bulletStyle === 'classic') {
            this.assets.playSfx('sfx_gun_fire', 0.42);
            this.fireSfxCooldown = 0.082;
        } else if (this.bulletStyle === 'plasma') {
            this.assets.playSfx('sfx_jet_plasma', 0.44);
            this.fireSfxCooldown = 0.095;
        } else if (this.bulletStyle === 'magma') {
            this.assets.playSfx('sfx_jet_magma', 0.48);
            this.fireSfxCooldown = 0.105;
        } else {
            this.assets.playSfx('sfx_jet_rainbow', 0.42);
            this.fireSfxCooldown = 0.105;
        }
    }

    private playFloorImpactSfx(style: BulletStyle = this.bulletStyle, isMechShell = false): void {
        if (this.floorSfxCooldown > 0) return;
        if (isMechShell) {
            this.assets.playSfx('sfx_mech_impact', 0.44);
            this.floorSfxCooldown = 0.09;
            return;
        }
        if (style === 'classic') {
            // Punchy rapid-fire machine-gun bullet kinetic impact on lab floor!
            this.assets.playSfx('sfx_shell_ding', 0.46);
            this.floorSfxCooldown = 0.055;
        } else if (style === 'plasma') {
            this.assets.playSfx('sfx_spark_plasma', 0.38);
            this.floorSfxCooldown = 0.082;
        } else if (style === 'magma') {
            this.assets.playSfx('sfx_spark_magma', 0.42);
            this.floorSfxCooldown = 0.092;
        } else {
            this.assets.playSfx('sfx_spark_rainbow', 0.34);
            this.floorSfxCooldown = 0.095;
        }
    }

    /** Exact pixel-calibrated jetpack nozzle exit offset per Hero Skin (and Magnet pose) relative to hero center! */
    private getJetpackNozzleOffset(): { x: number; y: number } {
        const useMag =
            this.magnetTimer > 0 &&
            this.vehicle === 'none' &&
            !this.headStartActive &&
            !this.greenDashActive &&
            this.skinBundle.magFly.length > 0;
        if (this.skinId === 'deepseek') {
            return useMag ? { x: -30, y: -1 } : { x: -14, y: -2 };
        }
        if (this.skinId === 'qwen') {
            return useMag ? { x: -28, y: -4 } : { x: -12, y: -8 };
        }
        // Classic agent jetpack nozzle
        return useMag ? { x: -39, y: -8 } : { x: -26, y: -13 };
    }

    private updateMuzzleFlash(dt: number, active: boolean): void {
        if (!active) {
            if (this.muzzleNode.active) this.muzzleNode.active = false;
            return;
        }
        const frames = this.jetMuzzleFrames[this.bulletStyle];
        if (!frames || frames.length === 0) return;

        this.muzzleNode.active = true;
        this.muzzleAnimTimer += dt * 22;
        if (this.muzzleAnimTimer >= 1) {
            this.muzzleAnimTimer = 0;
            this.muzzleFrameIdx = (this.muzzleFrameIdx + 1) % frames.length;
        }
        this.muzzleSprite.spriteFrame = frames[this.muzzleFrameIdx];
        this.muzzleSprite.color = COLOR_WHITE;

        const size = this.bulletStyle === 'magma' ? 76 : this.bulletStyle === 'rainbow' ? 70 : 64;
        this.muzzleUi.setContentSize(size, size);
        const pulse = 0.9 + Math.random() * 0.25;
        this.muzzleNode.setScale(pulse, pulse, 1);
        const noz = this.getJetpackNozzleOffset();
        this.muzzleNode.setPosition(noz.x + (Math.random() - 0.5) * 3, noz.y - 6 + (Math.random() - 0.5) * 3, 0);
        this.muzzleNode.setRotationFromEuler(0, 0, (Math.random() - 0.5) * 24);
    }

    private advanceRunAnim(dt: number, fps: number): void {
        this.animTimer += dt * fps;
        if (this.animTimer >= 1 && this.skinBundle.run.length > 0) {
            this.animTimer = 0;
            this.frameIdx = (this.frameIdx + 1) % this.skinBundle.run.length;
            this.sprite.spriteFrame = this.skinBundle.run[this.frameIdx];
        }
    }

    private spawnJetpackBullet(): void {
        const style = this.bulletStyle;
        const noz = this.getJetpackNozzleOffset();
        const px = this.node.position.x + noz.x + (Math.random() * 10 - 5);
        const py = this.node.position.y + noz.y - 10;

        const frames = this.jetBulletFrames[style];
        const bw = style === 'magma' ? 40 : style === 'rainbow' ? 36 : style === 'plasma' ? 32 : 28;
        const bh = style === 'magma' ? 54 : style === 'rainbow' ? 48 : style === 'plasma' ? 48 : 44;
        const frameKey = `jet_${style}_bullet_${this.rainbowIdx % 2}`;
        this.rainbowIdx++;

        const bNode = this.assets.acquireSpriteNode(POOL_BULLET, 'JetBullet', frameKey, this.fxRoot, bw, bh);
        bNode.setPosition(px, py, 0);
        const sp = bNode.getComponent(Sprite)!;
        sp.color = COLOR_WHITE;

        const vx = (Math.random() - 0.5) * (style === 'magma' ? 120 : 160) - 28;
        const vy = style === 'plasma' ? -1040 - Math.random() * 200 : style === 'magma' ? -840 - Math.random() * 180 : -920 - Math.random() * 220;
        const angleDeg = Math.atan2(vx, -vy) * (180 / Math.PI);
        bNode.setRotationFromEuler(0, 0, angleDeg);

        this.bullets.push({
            node: bNode,
            sprite: sp,
            frames,
            animTimer: 0,
            frameIdx: this.rainbowIdx % Math.max(1, frames.length),
            vx,
            vy,
            life: 0,
            maxLife: 0.78,
            style,
        });

        // Style-specific secondary thruster exhaust FX!
        if (style === 'classic') {
            // Eject spinning golden brass shell casing sideways-back!
            if (Math.random() < 0.72) {
                const shell = this.assets.acquireSpriteNode(POOL_SPARK, 'BrassShell', 'jet_classic_shell', this.fxRoot, 22, 22);
                shell.setPosition(px - 6, py + 8, 0);
                shell.getComponent(Sprite)!.color = COLOR_WHITE;
                this.sparks.push({
                    node: shell,
                    vx: -140 - Math.random() * 140,
                    vy: 90 + Math.random() * 130,
                    life: 0,
                    maxLife: 0.55,
                    gravity: -1250,
                    spinSpeed: -720 - Math.random() * 360,
                });
            }
        } else if (style === 'plasma') {
            // Crackling cyan ion ring puff behind exhaust
            if (Math.random() < 0.7) {
                const ion = this.assets.acquireSpriteNode(
                    POOL_SPARK,
                    'PlasmaIon',
                    Math.random() < 0.5 ? 'jet_plasma_spark_0' : 'jet_plasma_spark_1',
                    this.fxRoot,
                    30,
                    30
                );
                ion.setPosition(px, py - 4, 0);
                ion.getComponent(Sprite)!.color = COLOR_WHITE;
                this.sparks.push({
                    node: ion,
                    vx: (Math.random() - 0.5) * 90 - 60,
                    vy: -260 - Math.random() * 120,
                    life: 0,
                    maxLife: 0.17,
                    gravity: 0,
                    spinSpeed: 320,
                });
            }
        } else if (style === 'rainbow') {
            // Sparkling prism star particles fluttering off the neon stream
            const star = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'RainbowStar',
                Math.random() < 0.5 ? 'jet_rainbow_spark_0' : 'jet_rainbow_spark_1',
                this.fxRoot,
                32,
                32
            );
            star.setPosition(px + (Math.random() - 0.5) * 16, py - 2, 0);
            star.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: star,
                vx: (Math.random() - 0.5) * 150 - 70,
                vy: -220 - Math.random() * 140,
                life: 0,
                maxLife: 0.24,
                gravity: -180,
                spinSpeed: 420,
            });
        } else if (style === 'magma') {
            // Roaring flame plume & embers billowing out of the magma nozzle
            const plume = this.assets.acquireSpriteNode(
                POOL_SPARK,
                'MagmaPlume',
                Math.random() < 0.5 ? 'jet_magma_muzzle_0' : 'jet_magma_muzzle_1',
                this.fxRoot,
                38,
                38
            );
            plume.setPosition(px + (Math.random() - 0.5) * 10, py - 6, 0);
            plume.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: plume,
                vx: (Math.random() - 0.5) * 90 - 80,
                vy: -280 - Math.random() * 120,
                life: 0,
                maxLife: 0.2,
                gravity: 60,
                spinSpeed: (Math.random() - 0.5) * 260,
            });
        }
    }

    public spawnImpactSparks(x: number, y: number, count = 3, style: BulletStyle = this.bulletStyle): void {
        for (let i = 0; i < count; i++) {
            const frame = `jet_${style}_spark_${i % 2}`;
            const baseSize = style === 'magma' ? 42 : style === 'rainbow' ? 38 : 34;
            const size = i === 0 ? baseSize : Math.round(baseSize * 0.72);
            const sNode = this.assets.acquireSpriteNode(POOL_SPARK, 'FloorSpark', frame, this.fxRoot, size, size);
            sNode.setPosition(x + (Math.random() - 0.5) * 16, y, 0);
            sNode.getComponent(Sprite)!.color = COLOR_WHITE;
            this.sparks.push({
                node: sNode,
                vx: (Math.random() - 0.5) * (style === 'magma' ? 320 : 280),
                vy: i === 0 ? 55 : 140 + Math.random() * 210,
                life: 0,
                maxLife: i === 0 ? 0.16 : 0.24 + Math.random() * 0.14,
                gravity: i === 0 ? 0 : -1100,
                spinSpeed: (Math.random() - 0.5) * 520,
            });
        }
    }

    private updateBulletsAndSparks(
        dt: number,
        scrollSpeed: number,
        onCheckScientistHit: (bx: number, by: number) => { x: number; y: number } | null,
        onCheckMissileHit?: (bx: number, by: number) => { x: number; y: number } | null
    ): void {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.life += dt;
            if (b.frames.length > 1) {
                b.animTimer += dt * 20;
                if (b.animTimer >= 1) {
                    b.animTimer = 0;
                    b.frameIdx = (b.frameIdx + 1) % b.frames.length;
                    b.sprite.spriteFrame = b.frames[b.frameIdx];
                }
            }
            const nx = b.node.position.x + (b.isMechShell ? b.vx : b.vx - scrollSpeed * 0.12) * dt;
            const ny = b.node.position.y + b.vy * dt;
            b.node.setPosition(nx, ny, 0);

            if (b.isMechShell && onCheckMissileHit) {
                const mHit = onCheckMissileHit(nx, ny);
                if (mHit) {
                    this.spawnImpactSparks(mHit.x, mHit.y, 6, 'magma');
                    b.sprite.color = COLOR_WHITE;
                    b.node.setRotationFromEuler(0, 0, 0);
                    this.assets.releaseSpriteNode(POOL_BULLET, b.node, 96);
                    this.bullets.splice(i, 1);
                    continue;
                }
            }

            const hitPos = onCheckScientistHit(nx, ny);
            if (hitPos) {
                this.spawnImpactSparks(hitPos.x, hitPos.y, 4, b.style);
                this.assets.playSfx('sfx_hit', 0.35);
                b.sprite.color = COLOR_WHITE;
                b.node.setRotationFromEuler(0, 0, 0);
                this.assets.releaseSpriteNode(POOL_BULLET, b.node, 96);
                this.bullets.splice(i, 1);
                continue;
            }

            if (ny <= GameConfig.FLOOR_Y + 8) {
                this.spawnImpactSparks(nx, GameConfig.FLOOR_Y + 12, 3, b.style);
                this.playFloorImpactSfx(b.style, !!b.isMechShell);
                b.sprite.color = COLOR_WHITE;
                b.node.setRotationFromEuler(0, 0, 0);
                this.assets.releaseSpriteNode(POOL_BULLET, b.node, 96);
                this.bullets.splice(i, 1);
                continue;
            }

            if (b.life >= b.maxLife) {
                b.sprite.color = COLOR_WHITE;
                b.node.setRotationFromEuler(0, 0, 0);
                this.assets.releaseSpriteNode(POOL_BULLET, b.node, 96);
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
                s.vy = -s.vy * 0.42;
            }
            s.node.setPosition(nx, ny, 0);
            if (s.spinSpeed !== 0) {
                const curZ = s.node.eulerAngles.z;
                s.node.setRotationFromEuler(0, 0, curZ + s.spinSpeed * dt);
            }
            const scale = Math.max(0.22, 1 - s.life / s.maxLife);
            s.node.setScale(scale, scale, 1);

            if (s.life >= s.maxLife) {
                const sp = s.node.getComponent(Sprite);
                if (sp) sp.color = COLOR_WHITE;
                s.node.setRotationFromEuler(0, 0, 0);
                this.assets.releaseSpriteNode(POOL_SPARK, s.node, 160);
                this.sparks.splice(i, 1);
            }
        }
    }

    private updateAuras(dt: number): void {
        // Note: Green Wind-Dash now uses the dedicated HD 4-frame Mach shockwave cone sprite (no flat green circle!).
        const showShield = (this.hasShield || this.headStartActive || this.timeStopTimer > 0) && !this.isDead;
        const showMagnet = this.magnetTimer > 0 && !this.isDead;

        if (showShield || this.greenDashActive || this.shieldAuraDrawn) {
            this.auraPulse += dt * 6;
        }

        const spec = VEHICLE_SPECS[this.vehicle];

        // Enlarged full-enclosure Energy Shield / Head-Start Barrier / Purple Time-Stop Ring!
        const fireShift = this.vehicle === 'dragon' ? this.dragonFireXShift : 0;
        if (showShield) {
            this.shieldGfx.clear();
            const cx = spec.shieldCenterX - fireShift;
            const cy = spec.shieldCenterY;
            const baseR =
                this.vehicle === 'none' && this.headStartActive
                    ? 84
                    : spec.shieldRadius;
            const r = baseR + Math.sin(this.auraPulse) * 3.5;

            if (this.headStartActive) {
                this.shieldGfx.lineWidth = 5;
                this.shieldGfx.strokeColor = COLOR_HEADSTART_STROKE;
                this.shieldGfx.fillColor = COLOR_HEADSTART_FILL;
                this.shieldGfx.circle(cx, cy, r);
                this.shieldGfx.fill();
                this.shieldGfx.stroke();
            } else if (this.hasShield && !this.greenDashActive) {
                this.shieldGfx.lineWidth = 4.5;
                this.shieldGfx.strokeColor = COLOR_SHIELD_STROKE;
                this.shieldGfx.fillColor = COLOR_SHIELD_FILL;
                this.shieldGfx.circle(cx, cy, r);
                this.shieldGfx.fill();
                this.shieldGfx.stroke();
                this.shieldGfx.lineWidth = 2;
                this.shieldGfx.strokeColor = COLOR_SHIELD_RIM;
                this.shieldGfx.circle(cx, cy, r - 6);
                this.shieldGfx.stroke();
            }

            // Subtle pulsing purple clock-time halo whenever Time-Stop Chip is active!
            if (this.timeStopTimer > 0) {
                const tr = r + 10 + Math.cos(this.auraPulse * 0.7) * 4;
                this.shieldGfx.lineWidth = 3;
                this.shieldGfx.strokeColor = COLOR_TIMESTOP_RING;
                this.shieldGfx.circle(cx, cy, tr);
                this.shieldGfx.stroke();
            }
            this.shieldAuraDrawn = true;
        } else if (this.shieldAuraDrawn) {
            this.shieldGfx.clear();
            this.shieldAuraDrawn = false;
        }

        // Supersonic HD 4-frame Cyan/Emerald Mach Bow-Shock Cone wrapping the hero!
        if (this.greenDashActive && !this.isDead) {
            this.windConeNode.active = true;
            this.windConeAnimTimer += dt * 18;
            if (this.windConeAnimTimer >= 1 && this.windConeFrames.length > 0) {
                this.windConeAnimTimer = 0;
                this.windConeFrameIdx = (this.windConeFrameIdx + 1) % this.windConeFrames.length;
                this.windConeSprite.spriteFrame = this.windConeFrames[this.windConeFrameIdx];
            }
            const pulseX = 1.0 + Math.sin(this.auraPulse * 3.0) * 0.06;
            const pulseY = 1.0 + Math.cos(this.auraPulse * 2.6) * 0.05;
            this.windConeNode.setScale(pulseX, pulseY, 1);
            this.windConeNode.setPosition(spec.windConeX - fireShift + 12, spec.windConeY, 0);
        } else if (this.windConeNode.active) {
            this.windConeNode.active = false;
        }

        // Legacy Handheld Magnet overlay: hidden on foot (uses integrated art) AND hidden for ALL vehicles
        // (keeps pure magnetic coin-pull effect without floating magnet cluttering any vehicle!).
        const hasIntegratedFootMagnet =
            this.vehicle === 'none' && !this.headStartActive && !this.greenDashActive && this.skinBundle.magRun.length > 0;
        const hideMagnetSprite = hasIntegratedFootMagnet || this.vehicle !== 'none';
        if (showMagnet && !hideMagnetSprite) {
            this.handMagnetNode.active = true;
            this.handMagnetAnimTimer += dt * 10;
            if (this.handMagnetAnimTimer >= 1 && this.handMagnetFrames.length > 0) {
                this.handMagnetAnimTimer = 0;
                this.handMagnetFrameIdx = (this.handMagnetFrameIdx + 1) % this.handMagnetFrames.length;
                this.handMagnetSprite.spriteFrame = this.handMagnetFrames[this.handMagnetFrameIdx];
            }
            const mx = spec.magnetX;
            const my = spec.magnetY + Math.sin(this.auraPulse * 1.3) * 1.5;
            this.handMagnetNode.setPosition(mx, my, 0);
        } else if (this.handMagnetNode.active) {
            this.handMagnetNode.active = false;
        }
    }
}
