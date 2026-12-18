import {
    _decorator,
    Color,
    Component,
    EventKeyboard,
    EventMouse,
    EventTouch,
    Game,
    game,
    Graphics,
    Input,
    input,
    KeyCode,
    Label,
    LabelOutline,
    Layers,
    Mask,
    Node,
    Sprite,
    sys,
    UIOpacity,
    UITransform,
    view,
} from 'cc';
import { AssetBank } from './AssetBank';
import {
    ACHIEVEMENT_DEFS,
    AchievementCategory,
    AchievementDef,
    BulletStyle,
    computeViewportMetrics,
    CONSUMABLE_DEFS,
    ConsumableDef,
    ConsumableId,
    GameConfig,
    HERO_SKIN_ITEMS,
    HeroSkinDef,
    HeroSkinId,
    LAB_SECTORS,
    PowerupKind,
    SHOP_ITEMS,
    ShopItemDef,
    SlotPrizeId,
    UPGRADE_DEFS,
    UpgradeDef,
    UpgradeId,
    VEHICLE_META,
    VehicleType,
    ViewportMetrics,
} from './GameConfig';
import { HazardKind, HeroController } from './HeroController';
import { HapticBridge } from './HapticBridge';
import { ObstacleSpawner } from './ObstacleSpawner';
import { ParallaxBg } from './ParallaxBg';

const { ccclass } = _decorator;

const POOL_WALL_DEBRIS = 'wall_debris';

const COLOR_FLASH_BREACH = new Color(255, 242, 200, 255);
const COLOR_FLOAT_PERFECT = new Color(255, 224, 64, 255);
const COLOR_FLOAT_SHIELD = new Color(110, 246, 255, 255);
const COLOR_FLOAT_MAGNET = new Color(255, 200, 76, 255);
const COLOR_FLOAT_TOKEN = new Color(255, 214, 72, 255);
const COLOR_FLOAT_REVIVE = new Color(110, 255, 168, 255);
const COLOR_FLOAT_BOOST = new Color(255, 162, 66, 255);
const COLOR_FLOAT_TIMESTOP = new Color(198, 128, 255, 255);
const COLOR_FLOAT_DASH = new Color(84, 255, 162, 255);

type GameState = 'loading' | 'title' | 'intro' | 'playing' | 'paused' | 'dying' | 'slot' | 'bomb_launch' | 'gameover';
type ShopTab = 'skins' | 'bullets' | 'upgrades' | 'consumables';

interface FloatingTextItem {
    node: Node;
    label: Label;
    opacity: UIOpacity;
    vy: number;
    life: number;
    maxLife: number;
    popScale: number;
}

const SLOT_PRIZE_IDS: SlotPrizeId[] = [
    'revive',
    'double_coins',
    'head_start',
    'bomb_small',
    'bomb_big',
    'bomb_nuke',
    'coins_100',
    'coins_300',
    'coins_500',
    'coins_1000',
    'extra_token',
];

interface WallDebris {
    node: Node;
    vx: number;
    vy: number;
    rotSpeed: number;
    angle: number;
    life: number;
    maxLife: number;
}

/**
 * Main entry component for JetpackRunner (attach directly to Canvas).
 * Features classic Jetpack Joyride live-lab start screen (tap anywhere to blast open the wall!),
 * top-right Settings & Shop popups, bottom-right total coins display, bullet sparks & scientist KO.
 */
@ccclass('GameMain')
export class GameMain extends Component {
    private assets = new AssetBank();
    private state: GameState = 'loading';

    private gameRoot!: Node;
    private bgLayer!: Node;
    private worldLayer!: Node;
    private fxLayer!: Node;
    private uiLayer!: Node;
    private overlayLayer!: Node;

    private parallax!: ParallaxBg;
    private hero!: HeroController;
    private spawner!: ObstacleSpawner;

    // Intro wall-breach objects
    private wallNode!: Node;
    private wallSprite!: Sprite;
    private wallVisible = false;
    private introTimer = 0;
    private readonly INTRO_DURATION = 0.78;
    private debrisList: WallDebris[] = [];

    // HUD (shown during gameplay)
    private hudGroup!: Node;
    private distLabel!: Label;
    private bestLabel!: Label;
    private hudCoinIcon!: Node;
    private coinLabel!: Label;
    private tokenLabel!: Label;
    private buffLabel!: Label;
    private pauseBtn!: Node;

    // Title UI (live-lab overlay: title + pulse prompt + top-right Achievements/Shop/Settings + bottom-right Coins)
    private titleUi!: Node;
    private titlePromptOpacity!: UIOpacity;
    private titleLoadoutLabel!: Label;
    private titleAchBtn!: Node;
    private titleAchCap!: Label;
    private titleAchDot!: Node;
    private titleShopBtn!: Node;
    private titleShopCap!: Label;
    private titleSetBtn!: Node;
    private titleSetCap!: Label;
    private titleCoinBadge!: Node;
    private titleCoinLabel!: Label;
    private titlePulseTimer = 0;

    // In-game Achievement Unlock Toast Banner
    private achToastNode!: Node;
    private achToastOpacity!: UIOpacity;
    private achToastTitle!: Label;
    private achToastSub!: Label;
    private achToastQueue: AchievementDef[] = [];
    private achToastTimer = 0;
    private readonly ACH_TOAST_DURATION = 2.6;

    // Responsive viewport & full-screen hit layers
    private vp: ViewportMetrics = computeViewportMetrics();
    private inputCatcher!: Node;
    private backdropDims: Array<{ node: Node; alpha: number }> = [];

    // Screen flash & floating text juice
    private flashNode!: Node;
    private flashGfx!: Graphics;
    private flashOpacity!: UIOpacity;
    private flashTimer = 0;
    private flashDuration = 0.2;
    private flashMaxAlpha = 0;
    private flashColor: Color = COLOR_FLASH_BREACH;
    private floatingTexts: FloatingTextItem[] = [];
    private floatingTextPool: Node[] = [];

    // Popups & Overlays
    private settingsPopup!: Node;
    private bgmToggleLabel!: Label;
    private sfxToggleLabel!: Label;
    private hapticToggleLabel!: Label;
    private settingsStatsLabel!: Label;

    private shopPopup!: Node;
    private shopCoinsLabel!: Label;
    private shopTabButtons: Map<ShopTab, { bg: Graphics; label: Label }> = new Map();
    private shopListContainer!: Node;
    private activeShopTab: ShopTab = 'bullets';

    private achievementsPopup!: Node;
    private achCoinsLabel!: Label;
    private achTabButtons: Map<AchievementCategory, { bg: Graphics; label: Label; dot: Node }> = new Map();
    private achViewport!: Node;
    private achListContainer!: Node;
    private achScrollbarGfx!: Graphics;
    private achScrollHint!: Label;
    private achScrollY = 0;
    private achMaxScroll = 0;
    private achLastTouchY = 0;
    private activeAchTab: AchievementCategory = 'distance';

    // Post-death Lucky Slot Machine Overlay (pure icon-based reels!)
    private slotOverlay!: Node;
    private slotTokenLabel!: Label;
    private slotReelNodes: Node[] = [];
    private slotReelFrames: Graphics[] = [];
    private slotReelSprites: Sprite[] = [];
    private slotSpinBtn!: Node;
    private slotSkipBtn!: Node;
    private slotSpinning = false;
    private slotSpinElapsed = 0;
    private slotReelStopped: boolean[] = [false, false, false];
    private slotReelTickTimer = 0;
    private slotPendingPrize: SlotPrizeId = 'double_coins';
    private slotAutoAdvanceTimer = 0;
    private slotWillRevive = false;
    private slotPendingBomb: 'none' | 'small' | 'big' | 'nuke' = 'none';
    private slotWinPulseTimer = 0;

    // Slot Bomb-Drop & Parabolic Blast Flight (Small <2s, Big <5s, Nuke <10s!)
    private bombPhase: 'drop' | 'blast' = 'drop';
    private bombKind: 'small' | 'big' | 'nuke' = 'small';
    private bombDropNode: Node | null = null;
    private bombDropElapsed = 0;
    private bombDropDuration = 0.24;
    private bombBlastElapsed = 0;
    private bombBlastDuration = 1.5;
    private bombTargetDist = 200;
    private bombRemainingDist = 0;
    private bombPrevProgress = 0;
    private bombLastBounceStage = 0;
    private bombFxAccum = 0;
    private mushroomNode: Node | null = null;
    private mushroomLife = 0;

    private pauseOverlay!: Node;
    private gameOverOverlay!: Node;
    private goStatsLabel!: Label;
    private goNewBestLabel!: Label;

    // Run stats & persistent save data
    private scrollSpeed = 0;
    private distanceMeters = 0;
    private runCoins = 0;
    private runTokens = 0;
    private currentSector = 0;
    private lastVehiclePicked: VehicleType = 'none';
    private revivesUsedThisRun = 0;
    private hasAutoReviveChip = false;
    private headStartRemaining = 0;
    private greenDashRemaining = 0;
    private deathSlideStartDist = 0;
    private deathSettleTimer = 0;
    private bestDistance = 0;
    private totalCoins = 0;
    private totalScientistsHit = 0;
    private totalTokensCollected = 0;
    private sfxEnabled = true;
    private bgmEnabled = true;
    private hapticEnabled = true;
    private ownedItems: Set<string> = new Set(['bullet_classic', 'skin_classic']);
    private equippedBullet: BulletStyle = 'classic';
    private equippedSkin: HeroSkinId = 'classic';
    private upgrades: Record<UpgradeId, number> = { shield: 0, magnet: 0, luck: 0, greed: 0 };
    private consumables: Record<ConsumableId, number> = { head_start: 0, bonus_token: 0, auto_revive: 0 };
    private unlockedAchievements: Set<string> = new Set();
    private claimedAchievements: Set<string> = new Set();

    // HUD dirty-check cache (avoids rebuilding Label textures every frame)
    private lastHudDist = -1;
    private lastHudBest = -1;
    private lastHudCoins = -1;
    private lastHudTokens = -1;
    private lastHudBuff = '__init__';

    // Input, pause state, hitstop & screen shake
    private activeTouchIds: Set<number> = new Set();
    private keyHeld = false;
    private pausedFromState: 'playing' | 'intro' = 'playing';
    private hitstopTimer = 0;
    private shakeTimer = 0;
    private shakeIntensity = 0;

    onLoad(): void {
        this.loadSaveData();
        this.vp = computeViewportMetrics();

        const ui = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
        if (ui.width <= 0 || ui.height <= 0) {
            ui.setContentSize(this.vp.width, this.vp.height);
        }

        this.assets.initAudio(this.node);
        this.assets.setSfxEnabled(this.sfxEnabled);
        this.assets.setBgmEnabled(this.bgmEnabled);
        HapticBridge.setEnabled(this.hapticEnabled);
        this.assets
            .loadAll()
            .then(() => this.setupGame())
            .catch((err) => console.error('[GameMain] Asset init failed:', err));
    }

    onDestroy(): void {
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
        view.off('canvas-resize', this.onViewportResize, this);
        game.off(Game.EVENT_HIDE, this.onAppHide, this);
        game.off(Game.EVENT_SHOW, this.onAppShow, this);
        this.assets.stopBgm();
        this.clearFloatingTexts();
        for (const n of this.floatingTextPool) {
            if (n && n.isValid) n.destroy();
        }
        this.floatingTextPool = [];
        this.assets.clearPools();
    }

    private setupGame(): void {
        this.vp = computeViewportMetrics();

        // World containers inside shakeable root
        this.gameRoot = this.makeContainer('GameRoot', this.node);
        this.bgLayer = this.makeContainer('BgLayer', this.gameRoot);
        this.worldLayer = this.makeContainer('WorldLayer', this.gameRoot);
        this.fxLayer = this.makeContainer('FxLayer', this.gameRoot);

        // Full-screen touch catcher (dynamically sized for ultra-wide 20:9 / foldable phones edge-to-edge)
        this.inputCatcher = this.makeContainer('TouchInput', this.node);
        this.inputCatcher.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.inputCatcher.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.inputCatcher.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        this.uiLayer = this.makeContainer('UiLayer', this.node);
        this.overlayLayer = this.makeContainer('OverlayLayer', this.node);

        // Core gameplay subsystems
        this.parallax = new ParallaxBg(this.bgLayer, this.assets, this.vp);

        // Left laboratory reinforced bulkhead wall created BEFORE hero so hero stands visibly in front of the outer wall on Title Screen!
        this.wallNode = this.assets.createSpriteNode('LabBulkheadWall', 'lab_wall_intact', this.worldLayer, 160, 576);
        this.wallSprite = this.wallNode.getComponent(Sprite)!;
        this.attachWallLeftBackfill(this.wallNode);

        this.hero = new HeroController(this.worldLayer, this.fxLayer, this.assets);
        this.hero.bulletStyle = this.equippedBullet;
        this.hero.setSkin(this.equippedSkin);
        this.hero.onHeavyLand = () => {
            this.triggerShake(0.14, 6);
        };
        this.wallNode.setPosition(-475, 8, 0);
        // (attachWallLeftBackfill already called right after wallNode creation)

        this.spawner = new ObstacleSpawner(
            this.worldLayer,
            this.fxLayer,
            this.assets,
            {
                onCoinCollected: (_x, _y) => {
                    this.runCoins += 1;
                    this.refreshHud();
                },
                onCoinWavePerfect: (x, y, bonusCoins) => {
                    this.runCoins += bonusCoins;
                    const clampedY = Math.max(-160, Math.min(200, y + 48));
                    this.spawnFloatingText(
                        Math.max(-this.vp.halfW + 180, Math.min(this.vp.halfW - 180, x + 20)),
                        clampedY,
                        `★ PERFECT! +${bonusCoins} ★`,
                        COLOR_FLOAT_PERFECT,
                        30,
                        56,
                        1.15,
                        1.38
                    );
                    this.assets.playSfx('sfx_coin', 0.65);
                    this.scheduleOnce(() => {
                        if (this.state === 'playing') {
                            this.assets.playSfx('sfx_coin', 0.55);
                        }
                    }, 0.08);
                    this.refreshHud();
                },
                onPowerupCollected: (kind: PowerupKind, x, y) => {
                    if (kind === 'shield') {
                        this.hero.activateShield();
                        this.spawnFloatingText(x, y + 30, '🛡 能量护盾 20s!', COLOR_FLOAT_SHIELD, 24, 60, 0.9, 1.25);
                    } else if (kind === 'magnet') {
                        const dur = this.getMagnetDuration();
                        this.hero.activateMagnet(dur);
                        this.spawnFloatingText(x, y + 30, `🧲 吸金磁铁 ${dur}s!`, COLOR_FLOAT_MAGNET, 24, 60, 0.9, 1.25);
                    } else if (kind === 'timestop') {
                        this.hero.activateTimeStop(GameConfig.TIMESTOP_DURATION);
                        this.assets.playSfx('sfx_time_slow', 0.72);
                        this.spawnFloatingText(x, y + 34, '⏱ 时停芯片 20s!', COLOR_FLOAT_TIMESTOP, 26, 60, 1.0, 1.3);
                    } else if (kind === 'coinrush') {
                        this.hero.activateCoinRush(GameConfig.COINRUSH_DURATION);
                        this.assets.playSfx('sfx_coin_rush', 0.72);
                        this.spawnFloatingText(x, y + 34, '💰 金币大丰收 10s!', COLOR_FLOAT_PERFECT, 26, 62, 1.0, 1.32);
                    } else if (kind === 'dash') {
                        this.greenDashRemaining = Math.max(this.greenDashRemaining, GameConfig.GREEN_DASH_DIST);
                        this.hero.setGreenDashActive(true);
                        this.spawner.clearAllHazards(true);
                        this.assets.playSfx('sfx_green_dash', 0.78);
                        this.triggerShake(0.22, 8);
                        this.spawnFloatingText(x, y + 36, '🌪 风遁无敌冲刺 200m!', COLOR_FLOAT_DASH, 28, 62, 1.05, 1.35);
                    }
                    this.refreshHud();
                },
                onVehicleBoxCollected: (x, y) => {
                    const choices: Array<Exclude<VehicleType, 'none'>> = [
                        'gravity',
                        'mech',
                        'boots',
                        'bike',
                        'truck',
                        'dragon',
                    ];
                    const filtered = choices.filter((v) => v !== this.lastVehiclePicked);
                    const pool = filtered.length > 0 ? filtered : choices;
                    const picked = pool[Math.floor(Math.random() * pool.length)];
                    this.lastVehiclePicked = picked;
                    this.hero.equipVehicle(picked);
                    const meta = VEHICLE_META[picked];
                    this.spawnFloatingText(
                        x,
                        Math.max(-160, Math.min(200, y + 40)),
                        `🎁 载具：${meta.name}!`,
                        new Color(meta.color[0], meta.color[1], meta.color[2], 255),
                        28,
                        58,
                        1.15,
                        1.35
                    );
                    this.refreshHud();
                },
                onSpinTokenCollected: (x, y) => {
                    this.runTokens += 1;
                    this.totalTokensCollected += 1;
                    this.checkAchievements('token');
                    this.saveData();
                    this.spawnFloatingText(x, y + 34, '🎰 +1', COLOR_FLOAT_TOKEN, 24, 62, 0.9, 1.3);
                    this.refreshHud();
                },
                onHeroHazardHit: (hazard: HazardKind, hitX: number, hitY: number) => {
                    const res = this.hero.tryHit(hazard);
                    if (res === 'ignored') return;
                    if (res === 'vehicle') {
                        this.triggerShake(0.26, 11);
                        HapticBridge.trigger('medium');
                        this.spawner.spawnExplosion(hitX, hitY);
                        this.spawnFloatingText(hitX, hitY + 42, '💥 载具装甲抵挡!', COLOR_FLOAT_BOOST, 26, 60, 0.95, 1.3);
                    } else if (res === 'shield') {
                        this.triggerShake(0.22, 9);
                        HapticBridge.trigger('medium');
                        this.spawnFloatingText(hitX, hitY + 40, '🛡 护盾抵挡!', COLOR_FLOAT_SHIELD, 25, 62, 0.85, 1.28);
                    } else if (this.hasAutoReviveChip) {
                        // Emergency revive chip saves the player immediately!
                        this.hasAutoReviveChip = false;
                        this.revivesUsedThisRun += 1;
                        this.triggerShake(0.32, 13);
                        HapticBridge.trigger('medium');
                        this.spawner.clearAllHazards(true);
                        this.hero.revive(2.4);
                        this.spawnFloatingText(hitX, hitY + 48, '🧪 紧急复活芯片生效!', COLOR_FLOAT_REVIVE, 28, 56, 1.2, 1.35);
                    } else {
                        this.triggerShake(0.36, 15);
                        HapticBridge.trigger('heavy');
                        this.hitstopTimer = 0.045;
                        this.enterDeathSlide();
                    }
                    this.refreshHud();
                },
            },
            this.vp
        );

        this.buildFlashOverlay();
        this.buildHud();
        this.buildAchievementToast();
        this.buildTitleUi();
        this.buildSettingsPopup();
        this.buildShopPopup();
        this.buildAchievementsPopup();
        this.buildSlotOverlay();
        this.buildPauseOverlay();
        this.buildGameOverOverlay();
        this.applyViewportLayout();

        // Keyboard controls for PC browser testing & mobile back key
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        view.on('canvas-resize', this.onViewportResize, this);
        game.on(Game.EVENT_HIDE, this.onAppHide, this);
        game.on(Game.EVENT_SHOW, this.onAppShow, this);

        this.enterTitle();
    }

    /** Extends dark steel bulkhead plating to the left so ultra-wide phones show no exposed corridor behind the wall. */
    private attachWallLeftBackfill(wallNode: Node): void {
        const backfill = new Node('LabWallBackfill');
        backfill.layer = Layers.Enum.UI_2D;
        backfill.parent = wallNode;
        backfill.addComponent(UITransform).setContentSize(1800, 576);
        backfill.setPosition(-80, 0, 0);
        const g = backfill.addComponent(Graphics);
        g.fillColor = new Color(34, 44, 60, 255);
        g.rect(-1800, -288, 1800, 576);
        g.fill();
        g.strokeColor = new Color(24, 31, 44, 255);
        g.lineWidth = 4;
        for (let y = -192; y <= 192; y += 96) {
            g.moveTo(-1800, y);
            g.lineTo(0, y);
        }
        g.stroke();
    }

    private onViewportResize(): void {
        this.applyViewportLayout();
    }

    private applyViewportLayout(): void {
        this.vp = computeViewportMetrics();
        const coverW = Math.max(2400, this.vp.width + 400);
        const coverH = Math.max(1200, this.vp.height + 400);

        if (this.inputCatcher) {
            this.inputCatcher.getComponent(UITransform)?.setContentSize(coverW, coverH);
        }
        if (this.flashNode) {
            this.flashNode.getComponent(UITransform)?.setContentSize(coverW, coverH);
            this.redrawFlashRect(coverW, coverH);
        }
        for (const dim of this.backdropDims) {
            if (!dim.node || !dim.node.isValid) continue;
            dim.node.getComponent(UITransform)?.setContentSize(coverW, coverH);
            const g = dim.node.getComponent(Graphics);
            if (g) {
                g.clear();
                g.fillColor = new Color(10, 14, 24, dim.alpha);
                g.rect(-coverW * 0.5, -coverH * 0.5, coverW, coverH);
                g.fill();
            }
        }

        const leftEdge = -this.vp.halfW + this.vp.safeLeft;
        const rightEdge = this.vp.halfW - this.vp.safeRight;
        const topEdge = this.vp.halfH - this.vp.safeTop;
        const bottomEdge = -this.vp.halfH + this.vp.safeBottom;

        if (this.distLabel) {
            this.distLabel.node.setPosition(leftEdge + 28, topEdge - 18, 0);
        }
        if (this.bestLabel) {
            this.bestLabel.node.setPosition(leftEdge + 28, topEdge - 58, 0);
        }
        if (this.hudCoinIcon) {
            this.hudCoinIcon.setPosition(leftEdge + 44, topEdge - 102, 0);
        }
        if (this.coinLabel) {
            this.coinLabel.node.setPosition(leftEdge + 68, topEdge - 102, 0);
        }
        if (this.tokenLabel) {
            this.tokenLabel.node.setPosition(leftEdge + 28, topEdge - 134, 0);
        }
        if (this.buffLabel) {
            this.buffLabel.node.setPosition(0, topEdge - 16, 0);
        }
        if (this.achToastNode) {
            this.achToastNode.setPosition(0, topEdge - 78, 0);
        }
        if (this.pauseBtn) {
            this.pauseBtn.setPosition(rightEdge - 52, topEdge - 48, 0);
        }

        if (this.titleAchBtn && this.titleAchCap) {
            this.titleAchBtn.setPosition(rightEdge - 238, topEdge - 54, 0);
            this.titleAchCap.node.setPosition(rightEdge - 238, topEdge - 102, 0);
        }
        if (this.titleShopBtn && this.titleShopCap) {
            this.titleShopBtn.setPosition(rightEdge - 148, topEdge - 54, 0);
            this.titleShopCap.node.setPosition(rightEdge - 148, topEdge - 102, 0);
        }
        if (this.titleSetBtn && this.titleSetCap) {
            this.titleSetBtn.setPosition(rightEdge - 58, topEdge - 54, 0);
            this.titleSetCap.node.setPosition(rightEdge - 58, topEdge - 102, 0);
        }
        if (this.titleCoinBadge) {
            this.titleCoinBadge.setPosition(rightEdge - 128, bottomEdge + 46, 0);
        }

        // Keep Title Screen hero visibly waiting on the left of the wall across all screen ratios & safe-area cutouts!
        if (this.state === 'title' && this.wallNode && this.hero) {
            const { heroX, wallX } = this.getTitleWallLayout();
            this.wallNode.setPosition(wallX, 8, 0);
            this.hero.showReadyLeftOfWall(heroX);
        }

        this.parallax?.setViewport(this.vp);
        this.spawner?.setViewport(this.vp);
    }

    private getTitleWallLayout(): { heroX: number; wallX: number } {
        const leftSafe = -this.vp.halfW + this.vp.safeLeft;
        // Position hero cleanly inside left visible area, facing the reinforced bulkhead wall right ahead!
        const heroX = Math.max(leftSafe + 92, -528);
        const wallX = heroX + 148;
        return { heroX, wallX };
    }

    private onAppHide(): void {
        this.activeTouchIds.clear();
        this.keyHeld = false;
        this.hero?.setThrust(false);
        this.assets.pauseBgm();
        if (this.state === 'playing' || this.state === 'intro') {
            this.pauseGame(true);
        }
    }

    private onAppShow(): void {
        this.applyViewportLayout();
    }

    // ------------------------------------------------------------------
    // STATE TRANSITIONS
    // ------------------------------------------------------------------
    private enterTitle(): void {
        this.state = 'title';
        this.scrollSpeed = 0;
        this.distanceMeters = 0;
        this.runCoins = 0;
        this.runTokens = 0;
        this.currentSector = 0;
        this.revivesUsedThisRun = 0;
        this.hasAutoReviveChip = false;
        this.headStartRemaining = 0;
        this.greenDashRemaining = 0;
        this.slotSpinning = false;
        this.slotPendingBomb = 'none';
        this.cleanupBombNodes();
        this.activeTouchIds.clear();
        this.keyHeld = false;
        this.hitstopTimer = 0;
        this.shakeTimer = 0;
        this.flashTimer = 0;
        if (this.flashNode) this.flashNode.active = false;
        this.gameRoot.setPosition(0, 0, 0);

        this.assets.stopBgm();
        this.clearDebris();
        this.clearFloatingTexts();
        this.parallax.reset(true); // Live lab with strolling scientists!
        this.applyUpgradeModifiersToSpawner();
        this.spawner.reset();
        const { heroX, wallX } = this.getTitleWallLayout();
        this.hero.bulletStyle = this.equippedBullet;
        this.hero.setSkin(this.equippedSkin);
        this.hero.showReadyLeftOfWall(heroX);

        // Restore intact left laboratory wall (behind hero in worldLayer so hero stands visibly to its left!)
        const intactSf = this.assets.getFrame('lab_wall_intact');
        if (intactSf) this.wallSprite.spriteFrame = intactSf;
        this.wallNode.setPosition(wallX, 8, 0);
        this.wallNode.active = true;
        this.wallVisible = true;

        // Show Title UI (live lab view), hide Gameplay HUD & popups
        this.hudGroup.active = false;
        this.titleUi.active = true;
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
        this.achievementsPopup.active = false;
        this.slotOverlay.active = false;
        this.pauseOverlay.active = false;
        this.gameOverOverlay.active = false;

        this.refreshTitleCoins();
    }

    /** Triggered when tapping anywhere on the Title Screen: BLAST OPEN THE WALL! */
    private triggerWallBreachIntro(): void {
        if (this.state !== 'title') return;
        this.state = 'intro';
        this.introTimer = 0;
        this.distanceMeters = 0;
        this.runCoins = 0;
        this.runTokens = 0;
        this.currentSector = 0;
        this.revivesUsedThisRun = 0;
        this.hasAutoReviveChip = false;
        this.headStartRemaining = 0;
        this.greenDashRemaining = 0;
        this.slotPendingBomb = 'none';
        this.cleanupBombNodes();
        this.scrollSpeed = 120;

        // Hide title UI, show HUD cleanly
        this.titleUi.active = false;
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
        this.achievementsPopup.active = false;
        this.slotOverlay.active = false;
        this.hudGroup.active = true;
        this.pauseBtn.active = true;

        // Swap intact wall -> blown-open jagged wall!
        const brokenSf = this.assets.getFrame('lab_wall_broken');
        if (brokenSf) this.wallSprite.spriteFrame = brokenSf;

        // Dramatic wall-breach soundscape + heavy vibration (no screen flash for crisp breach visual!)
        // 1. Loud deep bomb blast immediately!
        this.assets.playSfx('sfx_wall_bomb', 1.0);
        HapticBridge.trigger('heavy');
        // 2. Startled scientists scream in fear!
        this.scheduleOnce(() => {
            if (this.state === 'intro' || this.state === 'playing') {
                this.assets.playSfx('sfx_scientist_scream', 0.82);
            }
        }, 0.12);
        // 3. Heavy wall rubble & steel debris crashing and clattering onto the metal floor!
        this.scheduleOnce(() => {
            if (this.state === 'intro' || this.state === 'playing') {
                this.assets.playSfx('sfx_debris_fall', 0.90);
            }
        }, 0.18);
        // 4. Kick in upbeat retro BGM right after the blast!
        this.scheduleOnce(() => {
            if (this.state === 'intro' || this.state === 'playing') {
                this.assets.playBgm('bgm_lab_run', 0.34);
            }
        }, 0.22);

        const { heroX, wallX } = this.getTitleWallLayout();
        this.triggerShake(0.48, 19);
        this.spawner.spawnExplosion(wallX + 10, -140);
        this.spawner.spawnExplosion(wallX + 28, -40);
        this.spawner.spawnExplosion(wallX - 8, -210);
        this.spawnWallDebris(wallX + 5, -135);

        // Scientists panic and flee!
        this.parallax.triggerLabPanic();

        // Hero bursts through the wall from the left side!
        this.applyUpgradeModifiersToSpawner();
        this.spawner.reset();
        this.hero.reset();
        this.hero.bulletStyle = this.equippedBullet;
        this.hero.setSkin(this.equippedSkin);
        this.applyShopPerksAndConsumables();
        this.hero.startBreachEntrance(heroX);

        this.refreshHud(true);
    }

    /** Quick restart from Pause or Game Over (also plays the exhilarating wall breach!). */
    private startNewRunWithBreach(): void {
        this.assets.playSfx('sfx_click', 0.7);
        this.enterTitle();
        this.triggerWallBreachIntro();
    }

    private getMagnetDuration(): number {
        const lv = Math.max(1, this.upgrades.magnet);
        return GameConfig.MAGNET_DURATION + (lv - 1) * 2;
    }

    private getMagnetRadius(): number {
        const lv = Math.max(1, this.upgrades.magnet);
        return GameConfig.MAGNET_RADIUS + (lv - 1) * 30;
    }

    private getHeadStartDistance(): number {
        return GameConfig.HEAD_START_BASE_DIST;
    }

    private getHeadStartSpeed(): number {
        return GameConfig.HEAD_START_SPEED + this.upgrades.luck * 60;
    }

    private applyUpgradeModifiersToSpawner(): void {
        const luckMult = 1 + this.upgrades.luck * 0.1;
        const perfectBonus = GameConfig.PERFECT_WAVE_BONUS + this.upgrades.greed * 4;
        this.spawner.setRunModifiers(this.getMagnetRadius(), luckMult, perfectBonus);
    }

    private applyShopPerksAndConsumables(): void {
        this.hero.shieldInvulnDuration =
            GameConfig.INVULN_AFTER_SHIELD + Math.max(0, this.upgrades.shield - 1) * 0.3;

        if (this.upgrades.shield >= 1) {
            this.hero.activateShield();
        }
        if (this.upgrades.magnet >= 1) {
            this.hero.activateMagnet(this.getMagnetDuration());
        }

        let consumedAny = false;
        if (this.consumables.head_start > 0) {
            this.consumables.head_start -= 1;
            this.headStartRemaining = this.getHeadStartDistance();
            consumedAny = true;
        }
        if (this.consumables.bonus_token > 0) {
            this.consumables.bonus_token -= 1;
            this.runTokens += 1;
            consumedAny = true;
        }
        if (this.consumables.auto_revive > 0) {
            this.consumables.auto_revive -= 1;
            this.hasAutoReviveChip = true;
            consumedAny = true;
        }
        if (consumedAny) {
            this.saveData();
        }
    }

    private pauseGame(silent = false): void {
        if (this.state !== 'playing' && this.state !== 'intro') return;
        if (!silent) this.assets.playSfx('sfx_click', 0.7);
        this.pausedFromState = this.state;
        this.state = 'paused';
        this.activeTouchIds.clear();
        this.keyHeld = false;
        this.hero.setThrust(false);
        this.assets.pauseBgm();
        this.pauseOverlay.active = true;
    }

    private resumeGame(silent = false): void {
        if (this.state !== 'paused') return;
        if (!silent) this.assets.playSfx('sfx_click', 0.7);
        this.state = this.pausedFromState;
        this.pauseOverlay.active = false;
        this.assets.resumeBgm();
    }

    private togglePause(): void {
        if (this.state === 'playing' || this.state === 'intro') {
            this.pauseGame(false);
        } else if (this.state === 'paused') {
            this.resumeGame(false);
        }
    }

    /** Phase 1 of death: inertial tumble & floor slide gaining extra tens of meters! */
    private enterDeathSlide(): void {
        this.state = 'dying';
        this.deathSlideStartDist = this.distanceMeters;
        this.deathSettleTimer = 0.45;
        this.scrollSpeed = Math.max(this.scrollSpeed * 0.92, 470);
        this.activeTouchIds.clear();
        this.keyHeld = false;
        this.pauseBtn.active = false;
        this.assets.stopBgm();
    }

    /** Phase 2 (when player collected Spin Tokens): Pure-icon Lucky Slot Machine! */
    private enterSlotMachine(): void {
        this.state = 'slot';
        this.slotSpinning = false;
        this.slotWillRevive = false;
        this.slotAutoAdvanceTimer = 0;
        this.slotWinPulseTimer = 0;
        this.slotOverlay.active = true;
        for (let i = 0; i < 3; i++) {
            this.slotReelNodes[i].setScale(1, 1, 1);
            this.drawReelFrame(this.slotReelFrames[i], false);
            this.setSlotSymbol(this.slotReelSprites[i], 'question');
        }
        this.refreshSlotUi();
    }

    /** Triggered when winning Revive on the slot machine! */
    private reviveHeroInRun(): void {
        this.revivesUsedThisRun += 1;
        this.slotOverlay.active = false;
        this.state = 'playing';
        this.pauseBtn.active = true;
        this.scrollSpeed = Math.max(GameConfig.BASE_SPEED, Math.min(GameConfig.MAX_SPEED, GameConfig.BASE_SPEED + this.distanceMeters * 0.28));
        this.spawner.clearAllHazards(true);
        this.hero.revive(2.4);
        this.assets.playBgm('bgm_lab_run', 0.34);
        this.spawnFloatingText(0, 60, '💚 奇迹复活！继续冲刺！', COLOR_FLOAT_REVIVE, 32, 48, 1.25, 1.35);
        this.refreshHud(true);
    }

    /** Final Game Over settlement screen */
    private finalizeGameOver(): void {
        this.state = 'gameover';
        this.slotOverlay.active = false;
        this.activeTouchIds.clear();
        this.keyHeld = false;
        this.pauseBtn.active = false;
        this.assets.stopBgm();

        const greedBonus = this.upgrades.greed > 0 ? Math.floor(this.runCoins * this.upgrades.greed * 0.1) : 0;
        const settledCoins = this.runCoins + greedBonus;
        const finalDist = Math.floor(this.distanceMeters);
        const slideGain = Math.max(0, Math.floor(this.distanceMeters - this.deathSlideStartDist));
        const isNewBest = finalDist > this.bestDistance;
        if (isNewBest) {
            this.bestDistance = finalDist;
        }
        this.totalCoins += settledCoins;
        this.saveData();

        const sectorDef = LAB_SECTORS[this.currentSector % LAB_SECTORS.length];
        this.goNewBestLabel.node.active = isNewBest;
        const greedLine = greedBonus > 0 ? `（含增幅 +${greedBonus}）` : '';
        this.goStatsLabel.string =
            `本次飞行距离:  ${finalDist} m（滑行 +${slideGain}m）\n` +
            `抵达区域:  S${this.currentSector + 1} · ${sectorDef.name}\n` +
            `本次获得金币:  ${settledCoins} ${greedLine}\n` +
            `历史最高记录:  ${this.bestDistance} m   |   总金币: ${this.totalCoins}`;
        this.gameOverOverlay.active = true;
    }

    // ------------------------------------------------------------------
    // MAIN LOOP
    // ------------------------------------------------------------------
    update(rawDt: number): void {
        if (this.state === 'loading' || this.state === 'paused') return;
        const dt = Math.min(rawDt, 0.05);

        this.updateFlash(dt);
        this.updateFloatingTexts(dt);
        this.updateAchievementToast(dt);

        // Brief impact hitstop for tactile punch on fatal collision
        if (this.hitstopTimer > 0) {
            this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
            return;
        }

        // Screen shake decay
        if (this.shakeTimer > 0) {
            this.shakeTimer = Math.max(0, this.shakeTimer - dt);
            const mag = this.shakeIntensity * (this.shakeTimer / 0.45);
            this.gameRoot.setPosition((Math.random() - 0.5) * 2 * mag, (Math.random() - 0.5) * 2 * mag, 0);
        } else {
            this.gameRoot.setPosition(0, 0, 0);
        }

        // Update flying wall debris in any non-paused state
        this.updateWallDebris(dt);

        // 1. Live-Lab Title Screen
        if (this.state === 'title') {
            this.parallax.updateTitleIdle(dt);
            this.hero.updateTitleIdle(dt);
            this.titlePulseTimer += dt * 3.6;
            const alpha = Math.floor(155 + 100 * Math.sin(this.titlePulseTimer));
            this.titlePromptOpacity.opacity = Math.max(90, Math.min(255, alpha));
            return;
        }

        // 2. Seamless Wall-Breach Intro -> Playing
        if (this.state === 'intro') {
            this.introTimer += dt;
            const progress = Math.min(1, this.introTimer / this.INTRO_DURATION);

            // Smoothly ramp camera scroll speed up to BASE_SPEED
            this.scrollSpeed = 120 + (GameConfig.BASE_SPEED - 120) * progress;
            this.distanceMeters += (this.scrollSpeed * dt) / GameConfig.PIXELS_PER_METER;

            // Scroll shattered wall off the left edge
            this.scrollWallOut(dt);

            this.parallax.update(dt, this.scrollSpeed, true, false);
            this.hero.updateBreachEntrance(dt, progress, this.scrollSpeed, (bx, by) =>
                this.handleCheckScientistHit(bx, by)
            );
            this.spawner.update(
                dt,
                this.scrollSpeed,
                this.distanceMeters,
                this.hero.getHitCircle(),
                true,
                false,
                false
            );
            this.refreshHud();

            if (progress >= 1) {
                // Seamlessly hand off to active gameplay (or 400m steerable Head-Start Super Boost)!
                this.state = 'playing';
                if (this.headStartRemaining > 0) {
                    this.hero.setHeadStartActive(true);
                    this.hero.setThrust(this.isThrustHeld());
                    this.scrollSpeed = this.getHeadStartSpeed();
                    this.assets.playSfx('sfx_missile_launch', 0.85);
                    this.spawnFloatingText(
                        0,
                        80,
                        `🚀 超级冲刺 ${Math.round(this.headStartRemaining)}m!`,
                        COLOR_FLOAT_BOOST,
                        34,
                        45,
                        1.3,
                        1.4
                    );
                } else {
                    this.hero.setThrust(this.isThrustHeld());
                }
            }
            return;
        }

        // 3. Death Inertial Tumble & Floor Slide (keeps rolling 30~65m and collecting coins/tokens!)
        if (this.state === 'dying') {
            this.scrollSpeed = Math.max(0, this.scrollSpeed - 225 * dt);
            this.distanceMeters += (this.scrollSpeed * dt) / GameConfig.PIXELS_PER_METER;
            this.scrollWallOut(dt);
            this.parallax.update(dt, this.scrollSpeed, false, false);
            this.hero.update(dt, this.scrollSpeed, false, (bx, by) => this.handleCheckScientistHit(bx, by));
            this.spawner.update(
                dt,
                this.scrollSpeed,
                this.distanceMeters,
                this.hero.getHitCircle(),
                true,
                false,
                false,
                false,
                false,
                true
            );
            this.checkSectorProgression();
            this.checkAchievements('distance');
            this.refreshHud();

            if (this.scrollSpeed <= 14 && this.hero.isDeathSettled()) {
                this.deathSettleTimer -= dt;
                if (this.deathSettleTimer <= 0) {
                    if (this.runTokens > 0) {
                        this.enterSlotMachine();
                    } else {
                        this.finalizeGameOver();
                    }
                }
            }
            return;
        }

        // 4. Lucky Slot Machine animation loop (background lab stays alive behind overlay!)
        if (this.state === 'slot') {
            this.updateAmbientSettlementScene(dt);
            this.updateSlotMachine(dt);
            return;
        }

        // 4B. Slot Bomb Drop -> Explosion / Mushroom Cloud -> High-Speed Blast Launch (collects coins!)
        if (this.state === 'bomb_launch') {
            this.updateBombLaunch(dt);
            return;
        }

        // 5. Final Game Over screen (scene stays live: hero KO stars, panicked NPCs running, zappers & coins animating!)
        if (this.state === 'gameover') {
            this.updateAmbientSettlementScene(dt);
            return;
        }

        // 6. Active Gameplay (Head-Start 400m / Green Wind-Dash 200m / Time-Stop 20s / Coin-Rush 10s / 6 Vehicles!)
        const isHeadStart = this.headStartRemaining > 0;
        const isGreenDash = this.greenDashRemaining > 0;
        const isInvincibleDash = isHeadStart || isGreenDash;
        const isTimeStopped = this.hero.timeStopTimer > 0 && !isInvincibleDash;
        const timeScale = isTimeStopped ? 0.5 : 1.0;
        const coinRushActive = this.hero.coinRushTimer > 0;

        let effectiveScrollSpeed = this.scrollSpeed;
        if (isHeadStart) {
            this.scrollSpeed = this.getHeadStartSpeed();
            effectiveScrollSpeed = this.scrollSpeed;
            const stepMeters = (effectiveScrollSpeed * dt) / GameConfig.PIXELS_PER_METER;
            this.distanceMeters += stepMeters;
            this.headStartRemaining = Math.max(0, this.headStartRemaining - stepMeters);
            if (this.headStartRemaining <= 0) {
                this.hero.setHeadStartActive(false);
                this.spawner.clearAllHazards(true);
                this.scrollSpeed = Math.min(
                    GameConfig.MAX_SPEED,
                    GameConfig.BASE_SPEED + this.distanceMeters * 0.28
                );
            }
        } else if (isGreenDash) {
            effectiveScrollSpeed = GameConfig.GREEN_DASH_SPEED;
            const stepMeters = (effectiveScrollSpeed * dt) / GameConfig.PIXELS_PER_METER;
            this.distanceMeters += stepMeters;
            this.greenDashRemaining = Math.max(0, this.greenDashRemaining - stepMeters);
            if (this.greenDashRemaining <= 0) {
                this.hero.setGreenDashActive(false);
                this.spawner.clearAllHazards(true);
            }
        } else {
            this.scrollSpeed = Math.min(GameConfig.MAX_SPEED, this.scrollSpeed + GameConfig.SPEED_RAMP_PER_SEC * dt * timeScale);
            // Bike, Monster Truck & Flying Dragon accelerate to 1.2x current speed; dismounting restores normal speed!
            const isFastVehicle =
                this.hero.vehicle === 'bike' ||
                this.hero.vehicle === 'truck' ||
                this.hero.vehicle === 'dragon';
            const speedWithVehicle = isFastVehicle
                ? this.scrollSpeed * GameConfig.FAST_VEHICLE_SPEED_MULT
                : this.scrollSpeed;
            effectiveScrollSpeed = speedWithVehicle * (isTimeStopped ? 0.55 : 1.0);
            this.distanceMeters += (effectiveScrollSpeed * dt) / GameConfig.PIXELS_PER_METER;
        }

        this.scrollWallOut(dt);
        this.checkSectorProgression();
        this.checkAchievements('distance');

        const thrusting = this.isThrustHeld();
        this.hero.setThrust(thrusting);

        this.parallax.update(dt, effectiveScrollSpeed, thrusting || isInvincibleDash, true);
        this.hero.update(
            dt,
            effectiveScrollSpeed,
            true,
            (bx, by) => this.handleCheckScientistHit(bx, by),
            (bx, by) => {
                const hit = this.spawner.tryShootMissile(bx, by);
                if (hit) {
                    this.triggerShake(0.1, 5);
                }
                return hit;
            }
        );
        this.spawner.update(
            dt,
            effectiveScrollSpeed,
            this.distanceMeters,
            this.hero.getHitCircle(),
            this.hero.isDead,
            this.hero.magnetTimer > 0,
            true,
            this.hero.vehicle !== 'none',
            isInvincibleDash,
            false,
            timeScale,
            coinRushActive
        );

        this.refreshHud();
    }

    /** Keeps crashed hero, panicked NPCs, crackling zappers, and spinning coins alive behind Slot / Game Over screens. */
    private updateAmbientSettlementScene(dt: number): void {
        this.parallax.updateGameOverIdle(dt);
        this.hero.update(dt, 0, false, () => null);
        this.spawner.update(
            dt,
            0,
            this.distanceMeters,
            this.hero.getHitCircle(),
            true,
            false,
            false
        );
    }

    private cleanupBombNodes(): void {
        if (this.bombDropNode && this.bombDropNode.isValid) {
            this.bombDropNode.destroy();
        }
        this.bombDropNode = null;
        if (this.mushroomNode && this.mushroomNode.isValid) {
            this.mushroomNode.destroy();
        }
        this.mushroomNode = null;
        this.mushroomLife = 0;
    }

    private startBombLaunchSequence(kind: 'small' | 'big' | 'nuke'): void {
        this.slotOverlay.active = false;
        this.state = 'bomb_launch';
        this.bombKind = kind;
        this.bombPhase = 'drop';
        this.bombDropElapsed = 0;
        // Strict total duration budgets: Small = 0.24 + 1.50 = 1.74s (<2s), Big = 0.30 + 4.20 = 4.50s (<5s), Nuke = 0.38 + 8.60 = 8.98s (<10s)!
        this.bombDropDuration = kind === 'nuke' ? 0.38 : kind === 'big' ? 0.30 : 0.24;
        this.bombBlastDuration = kind === 'nuke' ? 8.60 : kind === 'big' ? 4.20 : 1.50;
        this.bombTargetDist = kind === 'nuke' ? 1000 : kind === 'big' ? 500 : 200;
        this.bombRemainingDist = this.bombTargetDist;
        this.bombBlastElapsed = 0;
        this.bombPrevProgress = 0;
        this.bombLastBounceStage = 0;
        this.bombFxAccum = 0;
        this.scrollSpeed = 0;
        this.cleanupBombNodes();

        const spriteKey = kind === 'nuke' ? 'slot_bomb_nuke' : kind === 'big' ? 'slot_bomb_big' : 'slot_bomb_small';
        const size = kind === 'nuke' ? 116 : kind === 'big' ? 96 : 78;
        this.bombDropNode = this.assets.createSpriteNode('SlotDropBomb', spriteKey, this.fxLayer, size, size);
        this.bombDropNode.setPosition(GameConfig.HERO_X, GameConfig.HALF_H + 56, 0);
        this.assets.playSfx('sfx_missile_launch', 0.55);
        this.refreshHud(true);
    }

    private updateBombLaunch(dt: number): void {
        // Animate mushroom cloud billowing & scrolling back if active!
        if (this.mushroomNode && this.mushroomNode.isValid) {
            this.mushroomLife += dt;
            const grow = Math.min(1.65, 0.35 + this.mushroomLife * 1.55);
            this.mushroomNode.setScale(grow, grow, 1);
            const mx = this.mushroomNode.position.x - Math.min(this.scrollSpeed, 1800) * 0.36 * dt;
            this.mushroomNode.setPosition(mx, GameConfig.FLOOR_Y + 150 * Math.min(1.2, grow), 0);
            const op = this.mushroomNode.getComponent(UIOpacity);
            if (op && this.mushroomLife > 1.35) {
                op.opacity = Math.max(0, Math.floor(255 * (1 - (this.mushroomLife - 1.35) / 0.9)));
            }
            if (this.mushroomLife >= 2.25) {
                this.mushroomNode.destroy();
                this.mushroomNode = null;
            }
        }

        if (this.bombPhase === 'drop') {
            this.bombDropElapsed += dt;
            const u = Math.min(1, this.bombDropElapsed / this.bombDropDuration);
            const startY = GameConfig.HALF_H + 56;
            const targetY = GameConfig.FLOOR_Y + 46;
            const ny = startY + (targetY - startY) * (u * u);
            if (this.bombDropNode && this.bombDropNode.isValid) {
                this.bombDropNode.setPosition(GameConfig.HERO_X, ny, 0);
            }
            if (u >= 1) {
                if (this.bombDropNode && this.bombDropNode.isValid) {
                    this.bombDropNode.destroy();
                }
                this.bombDropNode = null;
                this.detonateSlotBomb();
            }
            return;
        }

        // Phase 'blast': Exact time-bounded Parabolic Air Arc -> Floor Bounce(s) -> Prone Ground Slide!
        this.bombBlastElapsed = Math.min(this.bombBlastDuration, this.bombBlastElapsed + dt);
        const u = this.bombBlastElapsed / this.bombBlastDuration;

        // Smooth ease-out forward travel curve integrating to EXACTLY 200m / 500m / 1000m!
        const nextProg = 1 - Math.pow(1 - u, 1.85);
        const deltaMeters = Math.max(0, (nextProg - this.bombPrevProgress) * this.bombTargetDist);
        this.bombPrevProgress = nextProg;
        this.distanceMeters += deltaMeters;
        this.bombRemainingDist = Math.max(0, this.bombTargetDist * (1 - nextProg));

        const rawSpeed = dt > 0.0001 ? (deltaMeters * GameConfig.PIXELS_PER_METER) / dt : 0;
        // Cap visual scroll speed slightly so scenery & coins stay readable and sweepable without blur!
        this.scrollSpeed = Math.min(rawSpeed, this.bombKind === 'nuke' ? 2500 : this.bombKind === 'big' ? 2350 : 2250);

        // Compute cinematic Parabolic Trajectory y(u) + spin angle + bounce impacts!
        const floorY = GameConfig.FLOOR_Y + 34;
        let heroY = floorY;
        let angleDeg = 0;
        let isProne = true;
        let bounceStage = this.bombLastBounceStage;

        if (this.bombKind === 'small') {
            // Small Bomb (1.50s): 0..0.62 High Parabolic Arc -> 0.62..1.00 Prone Floor Slide
            if (u < 0.62) {
                const p = u / 0.62;
                heroY = floorY + 4 * p * (1 - p) * 310;
                angleDeg = -p * 540;
                isProne = false;
            } else {
                bounceStage = 1;
                heroY = floorY;
                angleDeg = 0;
                isProne = true;
            }
        } else if (this.bombKind === 'big') {
            // Big Bomb (4.20s): 0..0.56 High Parabolic Arc -> 0.56..0.74 Skip Bounce -> 0.74..1.00 Prone Slide
            if (u < 0.56) {
                const p = u / 0.56;
                heroY = floorY + 4 * p * (1 - p) * 410;
                angleDeg = -p * 900;
                isProne = false;
            } else if (u < 0.74) {
                bounceStage = 1;
                const p = (u - 0.56) / 0.18;
                heroY = floorY + 4 * p * (1 - p) * 145;
                angleDeg = -(p * 360);
                isProne = false;
            } else {
                bounceStage = 2;
                heroY = floorY;
                angleDeg = 0;
                isProne = true;
            }
        } else {
            // Nuke Bomb (8.60s): 0..0.52 Sky-High Parabolic Arc -> 0.52..0.68 Bounce 1 -> 0.68..0.78 Bounce 2 -> 0.78..1.00 Prone Slide
            if (u < 0.52) {
                const p = u / 0.52;
                heroY = floorY + 4 * p * (1 - p) * 468;
                angleDeg = -p * 1440;
                isProne = false;
            } else if (u < 0.68) {
                bounceStage = 1;
                const p = (u - 0.52) / 0.16;
                heroY = floorY + 4 * p * (1 - p) * 215;
                angleDeg = -p * 540;
                isProne = false;
            } else if (u < 0.78) {
                bounceStage = 2;
                const p = (u - 0.68) / 0.10;
                heroY = floorY + 4 * p * (1 - p) * 95;
                angleDeg = -p * 360;
                isProne = false;
            } else {
                bounceStage = 3;
                heroY = floorY;
                angleDeg = 0;
                isProne = true;
            }
        }

        // Trigger floor-slam spark spray + thud sound on each touchdown bounce!
        if (bounceStage > this.bombLastBounceStage) {
            this.bombLastBounceStage = bounceStage;
            this.assets.playSfx('sfx_hit', 0.45);
            this.triggerShake(0.14, 7);
            this.hero.spawnImpactSparks(GameConfig.HERO_X, GameConfig.FLOOR_Y + 10, 7, 'classic');
        }

        this.bombFxAccum += dt;
        const emitFx = this.bombFxAccum >= 0.055;
        if (emitFx) this.bombFxAccum = 0;

        this.hero.setBombFlightPose(
            heroY,
            angleDeg,
            isProne,
            emitFx && !isProne,
            emitFx && isProne && this.scrollSpeed > 80
        );

        this.parallax.update(dt, this.scrollSpeed, false, false);
        // Update hero particle trails without running conflicting death-slide gravity!
        this.hero.updateBombParticlesOnly(dt, this.scrollSpeed, (bx, by) => this.handleCheckScientistHit(bx, by));

        this.spawner.update(
            dt,
            this.scrollSpeed,
            this.distanceMeters,
            this.hero.getHitCircle(),
            true,
            false,
            false,
            false,
            false,
            true
        );
        this.checkSectorProgression();
        this.checkAchievements('distance');
        this.refreshHud();

        if (u >= 1) {
            this.scrollSpeed = 0;
            this.cleanupBombNodes();
            if (this.runTokens > 0) {
                this.enterSlotMachine();
            } else {
                this.finalizeGameOver();
            }
        }
    }

    private detonateSlotBomb(): void {
        this.bombPhase = 'blast';
        this.bombBlastElapsed = 0;
        this.bombPrevProgress = 0;
        this.bombLastBounceStage = 0;
        this.spawner.clearAllHazards(true);
        const hx = GameConfig.HERO_X;
        const hy = GameConfig.FLOOR_Y + 46;

        if (this.bombKind === 'nuke') {
            this.assets.playSfx('sfx_nuke_blast', 1.0);
            HapticBridge.trigger('heavy');
            this.triggerShake(0.85, 28);
            this.triggerFlash(new Color(255, 244, 186, 255), 235, 0.42);
            this.spawner.spawnExplosion(hx, hy + 20);
            this.spawner.spawnExplosion(hx - 60, hy + 50);
            this.spawner.spawnExplosion(hx + 60, hy + 50);
            // Spawn dramatic towering HD Mushroom Cloud!
            this.mushroomNode = this.assets.createSpriteNode('NukeMushroomCloud', 'fx_mushroom_cloud', this.fxLayer, 320, 320);
            this.mushroomNode.addComponent(UIOpacity).opacity = 255;
            this.mushroomNode.setPosition(hx - 20, GameConfig.FLOOR_Y + 110, 0);
            this.mushroomNode.setScale(0.35, 0.35, 1);
            this.mushroomLife = 0;
            this.spawnFloatingText(hx + 60, hy + 130, '☢ 核爆冲天 +1000m!', COLOR_FLOAT_PERFECT, 34, 64, 1.35, 1.45);
        } else if (this.bombKind === 'big') {
            this.assets.playSfx('sfx_wall_bomb', 0.95);
            this.assets.playSfx('sfx_explosion', 0.95);
            HapticBridge.trigger('heavy');
            this.triggerShake(0.55, 21);
            this.triggerFlash(COLOR_FLASH_BREACH, 195, 0.25);
            this.spawner.spawnExplosion(hx, hy + 10);
            this.spawner.spawnExplosion(hx - 42, hy + 30);
            this.spawner.spawnExplosion(hx + 42, hy + 30);
            this.spawnFloatingText(hx + 50, hy + 115, '💥 大炸弹爆冲 +500m!', COLOR_FLOAT_BOOST, 32, 60, 1.25, 1.4);
        } else {
            this.assets.playSfx('sfx_explosion', 0.92);
            HapticBridge.trigger('medium');
            this.triggerShake(0.38, 15);
            this.spawner.spawnExplosion(hx, hy + 10);
            this.spawnFloatingText(hx + 40, hy + 105, '💣 小炸弹爆冲 +200m!', COLOR_FLOAT_BOOST, 30, 58, 1.15, 1.35);
        }

        this.hero.spawnImpactSparks(hx, hy, this.bombKind === 'nuke' ? 14 : 9, 'magma');
    }

    private handleCheckScientistHit(bx: number, by: number): { x: number; y: number } | null {
        const hit = this.parallax.tryShootScientist(bx, by);
        if (hit) {
            this.totalScientistsHit += 1;
            this.checkAchievements('scientist');
            this.saveData();
        }
        return hit;
    }

    /** Silently switches to the next redrawn background every 1km (no text popup!). */
    private checkSectorProgression(): void {
        const nextSector = Math.floor(this.distanceMeters / GameConfig.SECTOR_DISTANCE_STEP);
        if (nextSector > this.currentSector) {
            this.currentSector = nextSector;
            this.parallax.setSectorTheme(nextSector, false);
        }
    }

    private scrollWallOut(dt: number): void {
        if (!this.wallVisible) return;
        const wx = this.wallNode.position.x - this.scrollSpeed * dt;
        this.wallNode.setPosition(wx, this.wallNode.position.y, 0);
        if (wx < -this.vp.halfW - 220) {
            this.wallNode.active = false;
            this.wallVisible = false;
        }
    }

    // ------------------------------------------------------------------
    // WALL EXPLOSION DEBRIS PHYSICS
    // ------------------------------------------------------------------
    private spawnWallDebris(originX: number, originY: number): void {
        for (let i = 0; i < 16; i++) {
            const frame = `wall_debris_${i % 3}`;
            const size = 38 + Math.floor(Math.random() * 28);
            const node = this.assets.acquireSpriteNode(POOL_WALL_DEBRIS, 'WallDebris', frame, this.fxLayer, size, size);
            node.setPosition(originX + (Math.random() - 0.5) * 35, originY + (Math.random() - 0.5) * 180, 0);
            this.debrisList.push({
                node,
                vx: 260 + Math.random() * 540,
                vy: 140 + Math.random() * 440,
                rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 420),
                angle: Math.random() * 360,
                life: 0,
                maxLife: 1.3 + Math.random() * 0.55,
            });
        }
    }

    private updateWallDebris(dt: number): void {
        const despawnLeftX = -this.vp.halfW - 140;
        for (let i = this.debrisList.length - 1; i >= 0; i--) {
            const d = this.debrisList[i];
            d.life += dt;
            d.vy -= 1450 * dt;
            const nx = d.node.position.x + (d.vx - this.scrollSpeed * 0.55) * dt;
            let ny = d.node.position.y + d.vy * dt;
            if (ny < GameConfig.FLOOR_Y + 14) {
                ny = GameConfig.FLOOR_Y + 14;
                d.vy = Math.abs(d.vy) * 0.42;
                d.vx *= 0.72;
            }
            d.angle = (d.angle + d.rotSpeed * dt) % 360;
            d.node.setPosition(nx, ny, 0);
            d.node.setRotationFromEuler(0, 0, d.angle);

            if (d.life >= d.maxLife || nx < despawnLeftX) {
                this.assets.releaseSpriteNode(POOL_WALL_DEBRIS, d.node, 32);
                this.debrisList.splice(i, 1);
            }
        }
    }

    private clearDebris(): void {
        for (const d of this.debrisList) this.assets.releaseSpriteNode(POOL_WALL_DEBRIS, d.node, 32);
        this.debrisList = [];
    }

    // ------------------------------------------------------------------
    // INPUT HANDLERS (MULTI-TOUCH SAFE + TAP ANYWHERE TO BREACH WALL!)
    // ------------------------------------------------------------------
    private isThrustHeld(): boolean {
        return this.activeTouchIds.size > 0 || this.keyHeld;
    }

    private isModalPopupOpen(): boolean {
        return this.settingsPopup.active || this.shopPopup.active || this.achievementsPopup.active;
    }

    private onTouchStart(ev: EventTouch): void {
        const id = ev.getID();
        if (this.state === 'title') {
            if (!this.isModalPopupOpen()) {
                this.activeTouchIds.add(id);
                this.triggerWallBreachIntro();
            }
            return;
        }
        if (this.state === 'intro' || this.state === 'playing') {
            this.activeTouchIds.add(id);
            if (this.state === 'playing') {
                this.hero.onPressDown();
            }
        }
    }

    private onTouchEnd(ev: EventTouch): void {
        this.activeTouchIds.delete(ev.getID());
    }

    private onKeyDown(e: EventKeyboard): void {
        if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.ARROW_UP || e.keyCode === KeyCode.KEY_W) {
            if (this.state === 'title' && !this.isModalPopupOpen()) {
                this.keyHeld = true;
                this.triggerWallBreachIntro();
            } else if (this.state === 'gameover' && this.gameOverOverlay.active) {
                this.startNewRunWithBreach();
            } else if (this.state === 'slot' && !this.slotSpinning && this.runTokens > 0) {
                this.startSlotSpin();
            } else if (this.state === 'intro' || this.state === 'playing') {
                const isFresh = !this.keyHeld;
                this.keyHeld = true;
                if (isFresh && this.state === 'playing') {
                    this.hero.onPressDown();
                }
            }
        } else if (
            e.keyCode === KeyCode.KEY_P ||
            e.keyCode === KeyCode.ESCAPE ||
            e.keyCode === KeyCode.MOBILE_BACK
        ) {
            if (this.settingsPopup.active || this.shopPopup.active || this.achievementsPopup.active) {
                this.closePopups();
            } else if (this.state === 'playing' || this.state === 'intro' || this.state === 'paused') {
                this.togglePause();
            }
        }
    }

    private onKeyUp(e: EventKeyboard): void {
        if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.ARROW_UP || e.keyCode === KeyCode.KEY_W) {
            this.keyHeld = false;
        }
    }

    // ------------------------------------------------------------------
    // UI: GAMEPLAY HUD
    // ------------------------------------------------------------------
    private buildHud(): void {
        this.hudGroup = this.makeContainer('HudGroup', this.uiLayer);

        this.distLabel = this.createLabel('DistLabel', '0000m', 34, new Color(255, 255, 255, 255), this.hudGroup, true);
        this.distLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.distLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 1);
        this.distLabel.node.setPosition(-GameConfig.HALF_W + 28, GameConfig.HALF_H - 18, 0);

        this.bestLabel = this.createLabel('BestLabel', 'BEST 0m', 20, new Color(180, 212, 244, 255), this.hudGroup, true);
        this.bestLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.bestLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 1);
        this.bestLabel.node.setPosition(-GameConfig.HALF_W + 28, GameConfig.HALF_H - 58, 0);

        this.hudCoinIcon = this.assets.createSpriteNode('HudCoinIcon', 'coin_0', this.hudGroup, 32, 32);
        this.hudCoinIcon.setPosition(-GameConfig.HALF_W + 44, GameConfig.HALF_H - 102, 0);

        this.coinLabel = this.createLabel('CoinLabel', '0', 26, new Color(255, 232, 82, 255), this.hudGroup, true);
        this.coinLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.coinLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.coinLabel.node.setPosition(-GameConfig.HALF_W + 68, GameConfig.HALF_H - 102, 0);

        this.tokenLabel = this.createLabel('TokenLabel', '🎰 0', 20, new Color(255, 198, 92, 255), this.hudGroup, true);
        this.tokenLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.tokenLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.tokenLabel.node.setPosition(-GameConfig.HALF_W + 28, GameConfig.HALF_H - 134, 0);

        this.buffLabel = this.createLabel('BuffLabel', '', 22, new Color(72, 238, 255, 255), this.hudGroup, true);
        this.buffLabel.node.setPosition(0, GameConfig.HALF_H - 16, 0);

        this.pauseBtn = this.assets.createSpriteNode('PauseBtn', 'ui_btn_pause', this.hudGroup, 60, 60);
        this.pauseBtn.setPosition(GameConfig.HALF_W - 52, GameConfig.HALF_H - 48, 0);
        this.bindButton(this.pauseBtn, () => this.togglePause());
    }

    // ------------------------------------------------------------------
    // UI: CLASSIC JETPACK JOYRIDE LIVE-LAB START SCREEN
    // ------------------------------------------------------------------
    private buildTitleUi(): void {
        this.titleUi = this.makeContainer('TitleUi', this.uiLayer);

        // Floating bold retro logo right over the live lab!
        const logoMain = this.createLabel('LogoMain', 'JETPACK RUNNER', 64, new Color(255, 232, 72, 255), this.titleUi, true, 5);
        logoMain.node.setPosition(60, 148, 0);

        const logoSub = this.createLabel('LogoSub', '喷 气 大 冒 险', 30, new Color(110, 242, 255, 255), this.titleUi, true, 4);
        logoSub.node.setPosition(60, 82, 0);

        // Pulsing "Tap anywhere to start" prompt
        const prompt = this.createLabel('TapPrompt', '点击屏幕任意位置开始游戏', 28, new Color(255, 255, 255, 255), this.titleUi, true, 4);
        prompt.node.setPosition(60, -28, 0);
        this.titlePromptOpacity = prompt.node.addComponent(UIOpacity);

        // Pre-run active consumables indicator right under the start prompt
        this.titleLoadoutLabel = this.createLabel('TitleLoadout', '', 19, new Color(164, 246, 198, 255), this.titleUi, true, 3);
        this.titleLoadoutLabel.node.setPosition(60, -72, 0);

        // TOP-RIGHT: Three buttons — Achievements (left) & Shop (middle) & Settings (right)
        this.titleAchBtn = this.assets.createSpriteNode('TitleAchBtn', 'ui_btn_trophy', this.titleUi, 68, 68);
        this.titleAchBtn.setPosition(GameConfig.HALF_W - 238, GameConfig.HALF_H - 54, 0);
        this.bindButton(this.titleAchBtn, () => this.openAchievementsPopup());
        this.titleAchCap = this.createLabel('AchCap', '成就', 18, new Color(255, 236, 128, 255), this.titleUi, true, 3);
        this.titleAchCap.node.setPosition(GameConfig.HALF_W - 238, GameConfig.HALF_H - 102, 0);

        // Red claimable-reward badge dot on top-right corner of Achievements button
        this.titleAchDot = new Node('AchNotifyDot');
        this.titleAchDot.layer = Layers.Enum.UI_2D;
        this.titleAchDot.parent = this.titleAchBtn;
        this.titleAchDot.addComponent(UITransform).setContentSize(20, 20);
        this.titleAchDot.setPosition(28, 28, 0);
        const dotG = this.titleAchDot.addComponent(Graphics);
        dotG.fillColor = new Color(246, 56, 56, 255);
        dotG.strokeColor = new Color(255, 255, 255, 255);
        dotG.lineWidth = 2;
        dotG.circle(0, 0, 8);
        dotG.fill();
        dotG.stroke();
        this.titleAchDot.active = false;

        this.titleShopBtn = this.assets.createSpriteNode('TitleShopBtn', 'ui_btn_shop', this.titleUi, 68, 68);
        this.titleShopBtn.setPosition(GameConfig.HALF_W - 148, GameConfig.HALF_H - 54, 0);
        this.bindButton(this.titleShopBtn, () => this.openShopPopup());
        this.titleShopCap = this.createLabel('ShopCap', '商店', 18, new Color(255, 236, 128, 255), this.titleUi, true, 3);
        this.titleShopCap.node.setPosition(GameConfig.HALF_W - 148, GameConfig.HALF_H - 102, 0);

        this.titleSetBtn = this.assets.createSpriteNode('TitleSettingsBtn', 'ui_btn_settings', this.titleUi, 68, 68);
        this.titleSetBtn.setPosition(GameConfig.HALF_W - 58, GameConfig.HALF_H - 54, 0);
        this.bindButton(this.titleSetBtn, () => this.openSettingsPopup());
        this.titleSetCap = this.createLabel('SetCap', '设置', 18, new Color(172, 224, 255, 255), this.titleUi, true, 3);
        this.titleSetCap.node.setPosition(GameConfig.HALF_W - 58, GameConfig.HALF_H - 102, 0);

        // BOTTOM-RIGHT: Current total coins badge!
        const coinBadge = new Node('TitleCoinBadge');
        coinBadge.layer = Layers.Enum.UI_2D;
        coinBadge.parent = this.titleUi;
        coinBadge.addComponent(UITransform).setContentSize(210, 56);
        coinBadge.setPosition(GameConfig.HALF_W - 128, -GameConfig.HALF_H + 46, 0);
        this.titleCoinBadge = coinBadge;

        const badgeBg = coinBadge.addComponent(Graphics);
        badgeBg.fillColor = new Color(18, 24, 38, 220);
        badgeBg.strokeColor = new Color(255, 216, 64, 255);
        badgeBg.lineWidth = 3;
        badgeBg.roundRect(-105, -26, 210, 52, 8);
        badgeBg.fill();
        badgeBg.stroke();

        const badgeIcon = this.assets.createSpriteNode('TitleCoinIcon', 'coin_0', coinBadge, 36, 36);
        badgeIcon.setPosition(-72, 0, 0);

        this.titleCoinLabel = this.createLabel('TitleCoinText', '0', 28, new Color(255, 232, 82, 255), coinBadge, true, 3);
        this.titleCoinLabel.horizontalAlign = Label.HorizontalAlign.RIGHT;
        this.titleCoinLabel.node.getComponent(UITransform)!.setAnchorPoint(1, 0.5);
        this.titleCoinLabel.node.setPosition(88, 0, 0);
    }

    private refreshTitleCoins(): void {
        if (this.titleCoinLabel) {
            this.titleCoinLabel.string = `${this.totalCoins}`;
        }
        if (this.titleAchDot) {
            this.titleAchDot.active = this.getClaimableAchievementCount() > 0;
        }
        if (this.titleLoadoutLabel) {
            const tags: string[] = [];
            if (this.consumables.head_start > 0) tags.push(`🚀 冲刺×${this.consumables.head_start}`);
            if (this.consumables.bonus_token > 0) tags.push(`🎰 代币×${this.consumables.bonus_token}`);
            if (this.consumables.auto_revive > 0) tags.push(`🧪 复活芯片×${this.consumables.auto_revive}`);
            this.titleLoadoutLabel.string = tags.length > 0 ? `下局装备已就绪：${tags.join('  ')}` : '';
        }
    }

    // ------------------------------------------------------------------
    // UI: SETTINGS POPUP (BGM + SFX + HAPTIC)
    // ------------------------------------------------------------------
    private buildSettingsPopup(): void {
        this.settingsPopup = this.makeContainer('SettingsPopup', this.overlayLayer);
        this.addBackdropDim(this.settingsPopup, 165);

        const panel = this.assets.createSpriteNode('SettingsPanel', 'ui_panel', this.settingsPopup, 580, 460);
        panel.setPosition(0, 0, 0);

        const header = this.createLabel('SettingsTitle', '游 戏 设 置', 38, new Color(118, 242, 255, 255), this.settingsPopup, true);
        header.node.setPosition(0, 178, 0);

        const closeBtn = this.assets.createSpriteNode('SettingsClose', 'ui_btn_close', this.settingsPopup, 54, 54);
        closeBtn.setPosition(244, 184, 0);
        this.bindButton(closeBtn, () => this.closePopups());

        // Row 1: BGM Toggle Button
        this.bgmToggleLabel = this.createSettingsToggleButton(
            'BgmToggleBtn',
            106,
            () => {
                this.bgmEnabled = !this.bgmEnabled;
                this.assets.setBgmEnabled(this.bgmEnabled);
                this.saveData();
                this.refreshSettingsUi();
                this.assets.playSfx('sfx_click', 0.8);
            }
        );

        // Row 2: SFX Toggle Button
        this.sfxToggleLabel = this.createSettingsToggleButton(
            'SfxToggleBtn',
            40,
            () => {
                this.sfxEnabled = !this.sfxEnabled;
                this.assets.setSfxEnabled(this.sfxEnabled);
                this.saveData();
                this.refreshSettingsUi();
                if (this.sfxEnabled) this.assets.playSfx('sfx_click', 0.8);
            }
        );

        // Row 3: Haptic Toggle Button (blast & impact only)
        this.hapticToggleLabel = this.createSettingsToggleButton(
            'HapticToggleBtn',
            -26,
            () => {
                this.hapticEnabled = !this.hapticEnabled;
                HapticBridge.setEnabled(this.hapticEnabled);
                this.saveData();
                this.refreshSettingsUi();
                this.assets.playSfx('sfx_click', 0.8);
            }
        );

        this.settingsStatsLabel = this.createLabel('SettingsStats', '', 20, new Color(224, 234, 248, 255), this.settingsPopup, false);
        this.settingsStatsLabel.lineHeight = 32;
        this.settingsStatsLabel.node.setPosition(0, -134, 0);
    }

    private createSettingsToggleButton(name: string, posY: number, onClick: () => void): Label {
        const btnNode = new Node(name);
        btnNode.layer = Layers.Enum.UI_2D;
        btnNode.parent = this.settingsPopup;
        btnNode.addComponent(UITransform).setContentSize(390, 52);
        btnNode.setPosition(0, posY, 0);
        const bg = btnNode.addComponent(Graphics);
        bg.fillColor = new Color(40, 62, 102, 255);
        bg.strokeColor = new Color(110, 220, 255, 255);
        bg.lineWidth = 3;
        bg.roundRect(-195, -26, 390, 52, 6);
        bg.fill();
        bg.stroke();

        const lbl = this.createLabel(`${name}Text`, '', 22, new Color(255, 255, 255, 255), btnNode, true);
        this.bindButton(btnNode, onClick);
        return lbl;
    }

    private openSettingsPopup(): void {
        this.assets.playSfx('sfx_click', 0.8);
        this.shopPopup.active = false;
        this.achievementsPopup.active = false;
        this.settingsPopup.active = true;
        this.refreshSettingsUi();
    }

    private refreshSettingsUi(): void {
        this.bgmToggleLabel.string = this.bgmEnabled ? '🎵 背景音乐：已开启（点击关闭）' : '🔇 背景音乐：已关闭（点击开启）';
        this.sfxToggleLabel.string = this.sfxEnabled ? '🔊 游戏音效：已开启（点击关闭）' : '🔇 游戏音效：已关闭（点击开启）';
        this.hapticToggleLabel.string = this.hapticEnabled ? '📳 撞击震动：已开启（点击关闭）' : '📴 撞击震动：已关闭（点击开启）';
        this.settingsStatsLabel.string =
            `历史最高飞行距离：${this.bestDistance} m\n` +
            `当前累计金币：${this.totalCoins}\n` +
            `操作方式：按住屏幕喷气上升并向下扫射，松开下落`;
    }

    // ------------------------------------------------------------------
    // UI: TABBED SHOP POPUP (BULLETS / UPGRADES / CONSUMABLES)
    // ------------------------------------------------------------------
    private buildShopPopup(): void {
        this.shopPopup = this.makeContainer('ShopPopup', this.overlayLayer);
        this.addBackdropDim(this.shopPopup, 170);

        const panel = this.assets.createSpriteNode('ShopPanel', 'ui_panel', this.shopPopup, 820, 560);
        panel.setPosition(0, 0, 0);

        const header = this.createLabel('ShopTitle', '实 验 室 商 店', 36, new Color(255, 232, 82, 255), this.shopPopup, true);
        header.node.setPosition(-150, 232, 0);

        const coinIcon = this.assets.createSpriteNode('ShopCoinIcon', 'coin_0', this.shopPopup, 32, 32);
        coinIcon.setPosition(110, 232, 0);
        this.shopCoinsLabel = this.createLabel('ShopCoins', '0', 28, new Color(255, 232, 82, 255), this.shopPopup, true);
        this.shopCoinsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.shopCoinsLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.shopCoinsLabel.node.setPosition(134, 232, 0);

        const closeBtn = this.assets.createSpriteNode('ShopClose', 'ui_btn_close', this.shopPopup, 54, 54);
        closeBtn.setPosition(362, 234, 0);
        this.bindButton(closeBtn, () => this.closePopups());

        // 4 Shop Category Tabs (Hero Skins / Jetpack Bullets / Tech Upgrades / Consumables)
        const tabs: Array<{ id: ShopTab; text: string; x: number }> = [
            { id: 'skins', text: '👤 角色形象', x: -285 },
            { id: 'bullets', text: '🔥 喷气外观', x: -95 },
            { id: 'upgrades', text: '⚙ 科技升级', x: 95 },
            { id: 'consumables', text: '🎒 消耗补给', x: 285 },
        ];
        this.shopTabButtons.clear();
        for (const tab of tabs) {
            const tabNode = new Node(`ShopTab_${tab.id}`);
            tabNode.layer = Layers.Enum.UI_2D;
            tabNode.parent = this.shopPopup;
            tabNode.addComponent(UITransform).setContentSize(180, 44);
            tabNode.setPosition(tab.x, 174, 0);
            const bg = tabNode.addComponent(Graphics);
            const label = this.createLabel(`TabLbl_${tab.id}`, tab.text, 18, new Color(255, 255, 255, 255), tabNode, true, 2);
            this.shopTabButtons.set(tab.id, { bg, label });
            this.bindButton(tabNode, () => {
                if (this.activeShopTab !== tab.id) {
                    this.activeShopTab = tab.id;
                    this.assets.playSfx('sfx_click', 0.7);
                    this.rebuildShopList();
                }
            });
        }

        this.shopListContainer = this.makeContainer('ShopList', this.shopPopup);
    }

    private openShopPopup(): void {
        this.assets.playSfx('sfx_click', 0.8);
        this.settingsPopup.active = false;
        this.achievementsPopup.active = false;
        this.shopPopup.active = true;
        this.rebuildShopList();
    }

    private refreshShopTabVisuals(): void {
        this.shopTabButtons.forEach((entry, tabId) => {
            const active = tabId === this.activeShopTab;
            entry.bg.clear();
            entry.bg.fillColor = active ? new Color(56, 118, 206, 255) : new Color(34, 46, 70, 235);
            entry.bg.strokeColor = active ? new Color(128, 236, 255, 255) : new Color(76, 102, 142, 255);
            entry.bg.lineWidth = active ? 3 : 2;
            entry.bg.roundRect(-90, -22, 180, 44, 6);
            entry.bg.fill();
            entry.bg.stroke();
            entry.label.color = active ? new Color(255, 242, 128, 255) : new Color(196, 214, 236, 255);
        });
    }

    private rebuildShopList(): void {
        this.shopCoinsLabel.string = `${this.totalCoins}`;
        this.refreshShopTabVisuals();
        this.shopListContainer.removeAllChildren();

        const startY = 104;
        const rowStep = 94;

        if (this.activeShopTab === 'skins') {
            HERO_SKIN_ITEMS.forEach((item: HeroSkinDef, idx: number) => {
                const owned = this.ownedItems.has(item.id);
                const equipped = item.skinId === this.equippedSkin;

                let btnText = `${item.price} 金币`;
                let btnFill = new Color(214, 142, 24, 255);
                let btnBorder = new Color(255, 232, 92, 255);
                if (equipped) {
                    btnText = '使用中';
                    btnFill = new Color(36, 136, 78, 255);
                    btnBorder = new Color(110, 244, 154, 255);
                } else if (owned) {
                    btnText = '切换形象';
                    btnFill = new Color(46, 108, 192, 255);
                    btnBorder = new Color(110, 224, 255, 255);
                } else if (this.totalCoins < item.price) {
                    btnFill = new Color(76, 82, 98, 255);
                    btnBorder = new Color(126, 136, 156, 255);
                }

                this.createShopRow(
                    `ShopSkin_${item.id}`,
                    startY - idx * 108,
                    item.icon,
                    item.name,
                    item.desc,
                    btnText,
                    btnFill,
                    btnBorder,
                    () => this.onHeroSkinItemClick(item)
                );
            });
        } else if (this.activeShopTab === 'bullets') {
            SHOP_ITEMS.forEach((item: ShopItemDef, idx: number) => {
                const owned = this.ownedItems.has(item.id);
                const equipped = item.bulletStyle === this.equippedBullet;

                let btnText = `${item.price} 金币`;
                let btnFill = new Color(214, 142, 24, 255);
                let btnBorder = new Color(255, 232, 92, 255);

                if (equipped) {
                    btnText = '已装备';
                    btnFill = new Color(36, 136, 78, 255);
                    btnBorder = new Color(110, 244, 154, 255);
                } else if (owned) {
                    btnText = '装备';
                    btnFill = new Color(46, 108, 192, 255);
                    btnBorder = new Color(110, 224, 255, 255);
                } else if (this.totalCoins < item.price) {
                    btnFill = new Color(76, 82, 98, 255);
                    btnBorder = new Color(126, 136, 156, 255);
                }

                this.createShopRow(
                    `ShopBullet_${item.id}`,
                    startY - idx * rowStep,
                    item.icon,
                    item.name,
                    item.desc,
                    btnText,
                    btnFill,
                    btnBorder,
                    () => this.onBulletItemClick(item)
                );
            });
        } else if (this.activeShopTab === 'upgrades') {
            UPGRADE_DEFS.forEach((up: UpgradeDef, idx: number) => {
                const lv = this.upgrades[up.id] ?? 0;
                const isMax = lv >= up.maxLevel;
                const price = isMax ? 0 : up.prices[lv];

                let btnText = isMax ? '已满级' : `升级 ${price}`;
                let btnFill = isMax
                    ? new Color(36, 136, 78, 255)
                    : this.totalCoins >= price
                        ? new Color(214, 142, 24, 255)
                        : new Color(76, 82, 98, 255);
                let btnBorder = isMax
                    ? new Color(110, 244, 154, 255)
                    : this.totalCoins >= price
                        ? new Color(255, 232, 92, 255)
                        : new Color(126, 136, 156, 255);

                this.createShopRow(
                    `ShopUpgrade_${up.id}`,
                    startY - idx * rowStep,
                    up.icon,
                    `${up.name}  (Lv.${lv}/${up.maxLevel})`,
                    up.descByLevel(lv),
                    btnText,
                    btnFill,
                    btnBorder,
                    () => this.onUpgradeItemClick(up)
                );
            });
        } else {
            CONSUMABLE_DEFS.forEach((c: ConsumableDef, idx: number) => {
                const count = this.consumables[c.id] ?? 0;
                const canAfford = this.totalCoins >= c.price;
                const btnFill = canAfford ? new Color(214, 142, 24, 255) : new Color(76, 82, 98, 255);
                const btnBorder = canAfford ? new Color(255, 232, 92, 255) : new Color(126, 136, 156, 255);

                this.createShopRow(
                    `ShopConsumable_${c.id}`,
                    startY - idx * 108,
                    c.icon,
                    `${c.name}  [持有: ${count}]`,
                    c.desc,
                    `购买 ${c.price}`,
                    btnFill,
                    btnBorder,
                    () => this.onConsumableItemClick(c)
                );
            });
        }
    }

    private createShopRow(
        nodeName: string,
        y: number,
        iconFrame: string,
        titleText: string,
        descText: string,
        btnText: string,
        btnFill: Color,
        btnBorder: Color,
        onClick: () => void
    ): void {
        const row = new Node(nodeName);
        row.layer = Layers.Enum.UI_2D;
        row.parent = this.shopListContainer;
        row.addComponent(UITransform).setContentSize(740, 80);
        row.setPosition(0, y, 0);

        const g = row.addComponent(Graphics);
        g.fillColor = new Color(34, 46, 70, 235);
        g.strokeColor = new Color(72, 102, 146, 255);
        g.lineWidth = 2;
        g.roundRect(-370, -39, 740, 78, 6);
        g.fill();
        g.stroke();

        const icon = this.assets.createSpriteNode('ItemIcon', iconFrame, row, 46, 46);
        icon.setPosition(-326, 0, 0);

        const nameLbl = this.createLabel('ItemName', titleText, 22, new Color(255, 255, 255, 255), row, true, 2);
        nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        nameLbl.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        nameLbl.node.setPosition(-286, 15, 0);

        const descLbl = this.createLabel('ItemDesc', descText, 16, new Color(176, 200, 228, 255), row, false, 2);
        descLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        descLbl.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        descLbl.node.setPosition(-286, -15, 0);

        const actBtn = new Node('ActBtn');
        actBtn.layer = Layers.Enum.UI_2D;
        actBtn.parent = row;
        actBtn.addComponent(UITransform).setContentSize(148, 48);
        actBtn.setPosition(276, 0, 0);
        const bg = actBtn.addComponent(Graphics);
        bg.fillColor = btnFill;
        bg.strokeColor = btnBorder;
        bg.lineWidth = 2;
        bg.roundRect(-74, -24, 148, 48, 6);
        bg.fill();
        bg.stroke();

        this.createLabel('ActTxt', btnText, 19, new Color(255, 255, 255, 255), actBtn, true, 2);
        this.bindButton(actBtn, onClick);
    }

    private onHeroSkinItemClick(item: HeroSkinDef): void {
        if (!this.ownedItems.has(item.id)) {
            if (this.totalCoins < item.price) {
                this.assets.playSfx('sfx_hit', 0.4);
                return;
            }
            this.totalCoins -= item.price;
            this.ownedItems.add(item.id);
            this.assets.playSfx('sfx_coin', 0.9);
        } else {
            this.assets.playSfx('sfx_click', 0.8);
        }
        this.equippedSkin = item.skinId;
        this.hero.setSkin(item.skinId);
        this.saveData();
        this.refreshTitleCoins();
        this.rebuildShopList();
    }

    private onBulletItemClick(item: ShopItemDef): void {
        const owned = this.ownedItems.has(item.id);
        if (owned) {
            this.equippedBullet = item.bulletStyle;
            this.hero.bulletStyle = this.equippedBullet;
            this.assets.playSfx('sfx_click', 0.8);
            this.saveData();
            this.rebuildShopList();
            return;
        }
        if (this.totalCoins >= item.price) {
            this.totalCoins -= item.price;
            this.ownedItems.add(item.id);
            this.equippedBullet = item.bulletStyle;
            this.hero.bulletStyle = this.equippedBullet;
            this.assets.playSfx('sfx_coin', 0.95);
            this.saveData();
            this.refreshTitleCoins();
            this.rebuildShopList();
        } else {
            this.assets.playSfx('sfx_hit', 0.4);
        }
    }

    private onUpgradeItemClick(up: UpgradeDef): void {
        const lv = this.upgrades[up.id] ?? 0;
        if (lv >= up.maxLevel) return;
        const price = up.prices[lv];
        if (this.totalCoins >= price) {
            this.totalCoins -= price;
            this.upgrades[up.id] = lv + 1;
            this.assets.playSfx('sfx_coin', 0.95);
            this.saveData();
            this.refreshTitleCoins();
            this.rebuildShopList();
        } else {
            this.assets.playSfx('sfx_hit', 0.4);
        }
    }

    private onConsumableItemClick(c: ConsumableDef): void {
        if (this.totalCoins >= c.price) {
            this.totalCoins -= c.price;
            this.consumables[c.id] = (this.consumables[c.id] ?? 0) + 1;
            this.assets.playSfx('sfx_coin', 0.95);
            this.saveData();
            this.refreshTitleCoins();
            this.rebuildShopList();
        } else {
            this.assets.playSfx('sfx_hit', 0.4);
        }
    }

    // ------------------------------------------------------------------
    // UI: ACHIEVEMENTS POPUP & IN-GAME UNLOCK TOAST
    // ------------------------------------------------------------------
    private buildAchievementToast(): void {
        this.achToastNode = new Node('AchievementToast');
        this.achToastNode.layer = Layers.Enum.UI_2D;
        this.achToastNode.parent = this.overlayLayer;
        this.achToastNode.addComponent(UITransform).setContentSize(460, 68);
        this.achToastNode.setPosition(0, GameConfig.HALF_H - 78, 0);
        this.achToastOpacity = this.achToastNode.addComponent(UIOpacity);
        this.achToastOpacity.opacity = 0;

        const bg = this.achToastNode.addComponent(Graphics);
        bg.fillColor = new Color(18, 26, 44, 238);
        bg.strokeColor = new Color(255, 214, 66, 255);
        bg.lineWidth = 3;
        bg.roundRect(-230, -34, 460, 68, 10);
        bg.fill();
        bg.stroke();

        const icon = this.assets.createSpriteNode('ToastTrophy', 'ui_btn_trophy', this.achToastNode, 44, 44);
        icon.setPosition(-192, 0, 0);

        this.achToastTitle = this.createLabel('ToastTitle', '', 21, new Color(255, 232, 86, 255), this.achToastNode, true, 2);
        this.achToastTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.achToastTitle.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.achToastTitle.node.setPosition(-158, 12, 0);

        this.achToastSub = this.createLabel('ToastSub', '', 16, new Color(200, 224, 248, 255), this.achToastNode, false, 2);
        this.achToastSub.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.achToastSub.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.achToastSub.node.setPosition(-158, -13, 0);

        this.achToastNode.active = false;
    }

    private getAchievementProgress(category: AchievementCategory): number {
        if (category === 'distance') {
            return Math.max(this.bestDistance, Math.floor(this.distanceMeters));
        }
        if (category === 'scientist') {
            return this.totalScientistsHit;
        }
        return this.totalTokensCollected;
    }

    private getClaimableAchievementCount(): number {
        let count = 0;
        for (const def of ACHIEVEMENT_DEFS) {
            if (this.unlockedAchievements.has(def.id) && !this.claimedAchievements.has(def.id)) {
                count += 1;
            }
        }
        return count;
    }

    private getClaimableAchievementCountByCategory(category: AchievementCategory): number {
        const curVal = this.getAchievementProgress(category);
        let count = 0;
        for (const def of ACHIEVEMENT_DEFS) {
            if (def.category !== category) continue;
            const unlocked = this.unlockedAchievements.has(def.id) || curVal >= def.target;
            if (unlocked && !this.claimedAchievements.has(def.id)) {
                count += 1;
            }
        }
        return count;
    }

    private checkAchievements(category: AchievementCategory, silent = false): void {
        const value = this.getAchievementProgress(category);
        let newlyUnlocked = false;
        for (const def of ACHIEVEMENT_DEFS) {
            if (def.category !== category) continue;
            if (this.unlockedAchievements.has(def.id)) continue;
            if (value >= def.target) {
                this.unlockedAchievements.add(def.id);
                newlyUnlocked = true;
                if (!silent) {
                    this.achToastQueue.push(def);
                }
            }
        }
        if (newlyUnlocked) {
            this.saveData();
        }
    }

    private updateAchievementToast(dt: number): void {
        if (this.achToastTimer > 0) {
            this.achToastTimer = Math.max(0, this.achToastTimer - dt);
            const elapsed = this.ACH_TOAST_DURATION - this.achToastTimer;
            if (elapsed < 0.22) {
                const t = elapsed / 0.22;
                this.achToastOpacity.opacity = Math.floor(255 * t);
                this.achToastNode.setScale(0.88 + 0.12 * t, 0.88 + 0.12 * t, 1);
            } else if (this.achToastTimer < 0.35) {
                this.achToastOpacity.opacity = Math.floor(255 * (this.achToastTimer / 0.35));
            } else {
                this.achToastOpacity.opacity = 255;
                this.achToastNode.setScale(1, 1, 1);
            }
            if (this.achToastTimer <= 0) {
                this.achToastNode.active = false;
            }
            return;
        }

        if (this.achToastQueue.length > 0) {
            const next = this.achToastQueue.shift()!;
            this.achToastTitle.string = `🏆 达成成就：${next.name}`;
            this.achToastSub.string = `${next.desc}（可领 +${next.rewardCoins} 金币）`;
            this.achToastNode.active = true;
            this.achToastOpacity.opacity = 0;
            this.achToastTimer = this.ACH_TOAST_DURATION;
            this.assets.playSfx('sfx_coin', 0.6);
        }
    }

    private buildAchievementsPopup(): void {
        this.achievementsPopup = this.makeContainer('AchievementsPopup', this.overlayLayer);
        this.addBackdropDim(this.achievementsPopup, 175);

        const panel = this.assets.createSpriteNode('AchPanel', 'ui_panel', this.achievementsPopup, 840, 580);
        panel.setPosition(0, 0, 0);

        const header = this.createLabel('AchTitle', '成 就 系 统', 36, new Color(255, 232, 82, 255), this.achievementsPopup, true);
        header.node.setPosition(-150, 244, 0);

        const coinIcon = this.assets.createSpriteNode('AchCoinIcon', 'coin_0', this.achievementsPopup, 30, 30);
        coinIcon.setPosition(110, 244, 0);
        this.achCoinsLabel = this.createLabel('AchCoins', '0', 26, new Color(255, 232, 82, 255), this.achievementsPopup, true);
        this.achCoinsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.achCoinsLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.achCoinsLabel.node.setPosition(132, 244, 0);

        const closeBtn = this.assets.createSpriteNode('AchClose', 'ui_btn_close', this.achievementsPopup, 54, 54);
        closeBtn.setPosition(372, 246, 0);
        this.bindButton(closeBtn, () => this.closePopups());

        const tabs: Array<{ id: AchievementCategory; text: string; x: number; dotX: number }> = [
            { id: 'distance', text: '📏 飞行里程', x: -240, dotX: 66 },
            { id: 'scientist', text: '🥼 击倒科学家', x: 0, dotX: 74 },
            { id: 'token', text: '🎰 幸运代币', x: 240, dotX: 66 },
        ];
        this.achTabButtons.clear();
        for (const tab of tabs) {
            const tabNode = new Node(`AchTab_${tab.id}`);
            tabNode.layer = Layers.Enum.UI_2D;
            tabNode.parent = this.achievementsPopup;
            tabNode.addComponent(UITransform).setContentSize(220, 42);
            tabNode.setPosition(tab.x, 190, 0);
            const bg = tabNode.addComponent(Graphics);
            const label = this.createLabel(`AchTabLbl_${tab.id}`, tab.text, 19, new Color(255, 255, 255, 255), tabNode, true, 2);

            // Red notification dot at the top-right corner of the tab text when unclaimed rewards exist!
            const dot = new Node(`AchTabDot_${tab.id}`);
            dot.layer = Layers.Enum.UI_2D;
            dot.parent = tabNode;
            dot.addComponent(UITransform).setContentSize(16, 16);
            dot.setPosition(tab.dotX, 11, 0);
            const dg = dot.addComponent(Graphics);
            dg.fillColor = new Color(248, 48, 60, 255);
            dg.strokeColor = new Color(255, 255, 255, 255);
            dg.lineWidth = 2;
            dg.circle(0, 0, 6);
            dg.fill();
            dg.stroke();
            dot.active = false;

            this.achTabButtons.set(tab.id, { bg, label, dot });
            this.bindButton(tabNode, () => {
                if (this.activeAchTab !== tab.id) {
                    this.activeAchTab = tab.id;
                    this.achScrollY = 0;
                    this.assets.playSfx('sfx_click', 0.7);
                    this.rebuildAchievementsList();
                }
            });
        }

        // Clipped scrollable viewport so all 11+ achievements scroll smoothly inside the panel!
        this.achViewport = new Node('AchViewport');
        this.achViewport.layer = Layers.Enum.UI_2D;
        this.achViewport.parent = this.achievementsPopup;
        this.achViewport.addComponent(UITransform).setContentSize(784, 396);
        this.achViewport.setPosition(0, -48, 0);
        const mask = this.achViewport.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;

        this.achListContainer = new Node('AchList');
        this.achListContainer.layer = Layers.Enum.UI_2D;
        this.achListContainer.parent = this.achViewport;
        this.achListContainer.addComponent(UITransform).setContentSize(784, 396);
        this.achListContainer.setPosition(0, 0, 0);

        // Touch-drag + Mouse-wheel vertical scrolling on the achievements viewport
        this.achViewport.on(Node.EventType.TOUCH_START, (ev: EventTouch) => {
            ev.propagationStopped = true;
            this.achLastTouchY = ev.getUILocation().y;
        });
        this.achViewport.on(Node.EventType.TOUCH_MOVE, (ev: EventTouch) => {
            ev.propagationStopped = true;
            if (this.achMaxScroll <= 0) return;
            const curY = ev.getUILocation().y;
            const dy = curY - this.achLastTouchY;
            this.achLastTouchY = curY;
            this.setAchievementScroll(this.achScrollY + dy);
        });
        this.achViewport.on(Node.EventType.MOUSE_WHEEL, (ev: EventMouse) => {
            if (this.achMaxScroll <= 0) return;
            this.setAchievementScroll(this.achScrollY - ev.getScrollY() * 0.45);
        });

        const sbNode = new Node('AchScrollbar');
        sbNode.layer = Layers.Enum.UI_2D;
        sbNode.parent = this.achievementsPopup;
        sbNode.addComponent(UITransform).setContentSize(12, 396);
        sbNode.setPosition(398, -48, 0);
        this.achScrollbarGfx = sbNode.addComponent(Graphics);

        this.achScrollHint = this.createLabel(
            'AchScrollHint',
            '↕ 上下滑动查看更多成就',
            15,
            new Color(160, 204, 242, 230),
            this.achievementsPopup,
            false,
            2
        );
        this.achScrollHint.node.setPosition(0, -264, 0);
        this.achScrollHint.node.active = false;
    }

    private setAchievementScroll(nextY: number): void {
        this.achScrollY = Math.max(0, Math.min(this.achMaxScroll, nextY));
        this.achListContainer.setPosition(0, this.achScrollY, 0);
        this.redrawAchievementScrollbar();
    }

    private redrawAchievementScrollbar(): void {
        if (!this.achScrollbarGfx) return;
        this.achScrollbarGfx.clear();
        if (this.achMaxScroll <= 0) {
            if (this.achScrollHint) this.achScrollHint.node.active = false;
            return;
        }
        const trackH = 380;
        const viewH = 396;
        const totalH = viewH + this.achMaxScroll;
        const thumbH = Math.max(46, (viewH / totalH) * trackH);
        const ratio = this.achScrollY / this.achMaxScroll;
        const topY = trackH * 0.5;
        const thumbTopY = topY - ratio * (trackH - thumbH);

        this.achScrollbarGfx.fillColor = new Color(32, 46, 72, 190);
        this.achScrollbarGfx.roundRect(-3, -trackH * 0.5, 6, trackH, 3);
        this.achScrollbarGfx.fill();

        this.achScrollbarGfx.fillColor = new Color(118, 224, 255, 235);
        this.achScrollbarGfx.roundRect(-3, thumbTopY - thumbH, 6, thumbH, 3);
        this.achScrollbarGfx.fill();

        if (this.achScrollHint) {
            this.achScrollHint.node.active = this.achScrollY < this.achMaxScroll - 8;
        }
    }

    private openAchievementsPopup(): void {
        this.assets.playSfx('sfx_click', 0.8);
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
        this.achievementsPopup.active = true;
        this.achScrollY = 0;
        this.rebuildAchievementsList();
    }

    private rebuildAchievementsList(): void {
        this.achCoinsLabel.string = `${this.totalCoins}`;
        this.achTabButtons.forEach((entry, cat) => {
            const active = cat === this.activeAchTab;
            entry.bg.clear();
            entry.bg.fillColor = active ? new Color(56, 118, 206, 255) : new Color(34, 46, 70, 235);
            entry.bg.strokeColor = active ? new Color(128, 236, 255, 255) : new Color(76, 102, 142, 255);
            entry.bg.lineWidth = active ? 3 : 2;
            entry.bg.roundRect(-110, -21, 220, 42, 6);
            entry.bg.fill();
            entry.bg.stroke();
            entry.label.color = active ? new Color(255, 242, 128, 255) : new Color(196, 214, 236, 255);
            entry.dot.active = this.getClaimableAchievementCountByCategory(cat) > 0;
        });

        this.achListContainer.removeAllChildren();
        const list = ACHIEVEMENT_DEFS.filter((d) => d.category === this.activeAchTab);
        const curVal = this.getAchievementProgress(this.activeAchTab);
        const viewH = 396;
        const rowStep = 66;
        const topPadding = 36;
        const startY = viewH * 0.5 - topPadding;
        const contentH = topPadding + list.length * rowStep + 14;
        this.achMaxScroll = Math.max(0, contentH - viewH);
        this.achScrollY = Math.max(0, Math.min(this.achMaxScroll, this.achScrollY));
        this.achListContainer.setPosition(0, this.achScrollY, 0);
        this.redrawAchievementScrollbar();

        list.forEach((def, idx) => {
            const y = startY - idx * rowStep;
            const unlocked = this.unlockedAchievements.has(def.id) || curVal >= def.target;
            if (unlocked && !this.unlockedAchievements.has(def.id)) {
                this.unlockedAchievements.add(def.id);
            }
            const claimed = this.claimedAchievements.has(def.id);

            const row = new Node(`AchRow_${def.id}`);
            row.layer = Layers.Enum.UI_2D;
            row.parent = this.achListContainer;
            row.addComponent(UITransform).setContentSize(760, 60);
            row.setPosition(0, y, 0);

            const g = row.addComponent(Graphics);
            g.fillColor = unlocked && !claimed ? new Color(54, 58, 42, 240) : new Color(34, 46, 70, 235);
            g.strokeColor = unlocked && !claimed ? new Color(255, 214, 68, 255) : new Color(72, 102, 146, 255);
            g.lineWidth = 2;
            g.roundRect(-380, -29, 760, 58, 6);
            g.fill();
            g.stroke();

            const icon = this.assets.createSpriteNode('AchIcon', def.icon, row, 40, 40);
            icon.setPosition(-342, 0, 0);

            const shownCur = Math.min(curVal, def.target);
            const progStr = def.category === 'distance' ? `${shownCur}m / ${def.target}m` : `${shownCur} / ${def.target}`;

            const nameLbl = this.createLabel('AchName', `${def.name}   (${progStr})`, 19, new Color(255, 255, 255, 255), row, true, 2);
            nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nameLbl.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
            nameLbl.node.setPosition(-306, 11, 0);

            const descLbl = this.createLabel('AchDesc', `${def.desc}  |  奖励 ${def.rewardCoins} 金币`, 15, new Color(180, 206, 234, 255), row, false, 2);
            descLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            descLbl.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
            descLbl.node.setPosition(-306, -12, 0);

            let btnText = '未达成';
            let btnFill = new Color(72, 78, 96, 255);
            let btnBorder = new Color(120, 130, 152, 255);
            if (claimed) {
                btnText = '已领取';
                btnFill = new Color(36, 136, 78, 255);
                btnBorder = new Color(110, 244, 154, 255);
            } else if (unlocked) {
                btnText = `领取 +${def.rewardCoins}`;
                btnFill = new Color(224, 148, 24, 255);
                btnBorder = new Color(255, 236, 98, 255);
            }

            const actBtn = new Node('AchClaimBtn');
            actBtn.layer = Layers.Enum.UI_2D;
            actBtn.parent = row;
            actBtn.addComponent(UITransform).setContentSize(148, 42);
            actBtn.setPosition(286, 0, 0);
            const bg = actBtn.addComponent(Graphics);
            bg.fillColor = btnFill;
            bg.strokeColor = btnBorder;
            bg.lineWidth = 2;
            bg.roundRect(-74, -21, 148, 42, 6);
            bg.fill();
            bg.stroke();
            this.createLabel('AchClaimTxt', btnText, 18, new Color(255, 255, 255, 255), actBtn, true, 2);

            if (unlocked && !claimed) {
                this.bindButton(actBtn, () => this.claimAchievement(def));
            }
        });
    }

    private claimAchievement(def: AchievementDef): void {
        if (!this.unlockedAchievements.has(def.id) || this.claimedAchievements.has(def.id)) return;
        this.claimedAchievements.add(def.id);
        this.totalCoins += def.rewardCoins;
        this.assets.playSfx('sfx_coin', 0.95);
        this.saveData();
        this.refreshTitleCoins();
        this.rebuildAchievementsList();
    }

    // ------------------------------------------------------------------
    // UI: POST-DEATH ICONIC LUCKY SLOT MACHINE (PURE SYMBOLS, NO TEXT!)
    // ------------------------------------------------------------------
    private buildSlotOverlay(): void {
        this.slotOverlay = this.makeContainer('SlotOverlay', this.overlayLayer);
        this.addBackdropDim(this.slotOverlay, 178);

        const panel = this.assets.createSpriteNode('SlotPanel', 'ui_panel', this.slotOverlay, 660, 440);
        panel.setPosition(0, 0, 0);

        const title = this.createLabel('SlotTitle', '🎰  幸 运 老 虎 机  🎰', 34, new Color(255, 224, 72, 255), this.slotOverlay, true);
        title.node.setPosition(0, 168, 0);

        this.slotTokenLabel = this.createLabel('SlotTokens', '幸运代币 × 0', 24, new Color(118, 242, 255, 255), this.slotOverlay, true);
        this.slotTokenLabel.node.setPosition(0, 120, 0);

        // 3 Cel-Shaded Iconic Slot Reels (crisp illustrated sprites, zero text!)
        this.slotReelNodes = [];
        this.slotReelFrames = [];
        this.slotReelSprites = [];
        const reelXs = [-176, 0, 176];
        for (let i = 0; i < 3; i++) {
            const reel = new Node(`SlotReel_${i}`);
            reel.layer = Layers.Enum.UI_2D;
            reel.parent = this.slotOverlay;
            reel.addComponent(UITransform).setContentSize(150, 138);
            reel.setPosition(reelXs[i], 14, 0);

            const frameGfx = reel.addComponent(Graphics);
            this.drawReelFrame(frameGfx, false);

            const symNode = this.assets.createSpriteNode(`ReelSym_${i}`, 'slot_icon_question', reel, 104, 104);
            const symSp = symNode.getComponent(Sprite)!;

            this.slotReelNodes.push(reel);
            this.slotReelFrames.push(frameGfx);
            this.slotReelSprites.push(symSp);
        }

        // Compact visual icon legend row showcasing sample prizes (pure illustrated icons, zero text!)
        const legendIds: SlotPrizeId[] = [
            'revive',
            'bomb_small',
            'bomb_big',
            'bomb_nuke',
            'coins_100',
            'coins_500',
            'coins_1000',
            'extra_token',
            'head_start',
        ];
        legendIds.forEach((pid, idx) => {
            const badge = this.assets.createSpriteNode(`SlotLegend_${pid}`, `slot_icon_${pid}`, this.slotOverlay, 44, 44);
            badge.setPosition(-248 + idx * 62, -90, 0);
        });

        // Spin Lever Button (right)
        this.slotSpinBtn = new Node('SlotSpinBtn');
        this.slotSpinBtn.layer = Layers.Enum.UI_2D;
        this.slotSpinBtn.parent = this.slotOverlay;
        this.slotSpinBtn.addComponent(UITransform).setContentSize(210, 64);
        this.slotSpinBtn.setPosition(112, -160, 0);
        const sbg = this.slotSpinBtn.addComponent(Graphics);
        sbg.fillColor = new Color(218, 134, 24, 255);
        sbg.strokeColor = new Color(255, 236, 98, 255);
        sbg.lineWidth = 3;
        sbg.roundRect(-105, -32, 210, 64, 8);
        sbg.fill();
        sbg.stroke();
        this.createLabel('SlotSpinTxt', '开始抽奖', 25, new Color(255, 255, 255, 255), this.slotSpinBtn, true);
        this.bindButton(this.slotSpinBtn, () => this.startSlotSpin());

        // Skip Button (left)
        this.slotSkipBtn = new Node('SlotSkipBtn');
        this.slotSkipBtn.layer = Layers.Enum.UI_2D;
        this.slotSkipBtn.parent = this.slotOverlay;
        this.slotSkipBtn.addComponent(UITransform).setContentSize(172, 58);
        this.slotSkipBtn.setPosition(-128, -160, 0);
        const kbg = this.slotSkipBtn.addComponent(Graphics);
        kbg.fillColor = new Color(54, 72, 108, 255);
        kbg.strokeColor = new Color(138, 180, 228, 255);
        kbg.lineWidth = 3;
        kbg.roundRect(-86, -29, 172, 58, 8);
        kbg.fill();
        kbg.stroke();
        this.createLabel('SlotSkipTxt', '跳过结算', 24, new Color(255, 255, 255, 255), this.slotSkipBtn, true);
        this.bindButton(this.slotSkipBtn, () => {
            if (this.slotSpinning) return;
            this.assets.playSfx('sfx_click', 0.7);
            this.finalizeGameOver();
        });
    }

    private drawReelFrame(g: Graphics, highlight: boolean): void {
        g.clear();
        g.fillColor = highlight ? new Color(36, 48, 76, 255) : new Color(20, 28, 46, 255);
        g.strokeColor = highlight ? new Color(255, 244, 118, 255) : new Color(255, 206, 68, 255);
        g.lineWidth = highlight ? 5 : 4;
        g.roundRect(-75, -69, 150, 138, 10);
        g.fill();
        g.stroke();
    }

    /** Updates a slot reel Sprite with its unified cel-shaded illustrated icon (no text!). */
    private setSlotSymbol(sp: Sprite, symbol: SlotPrizeId | 'question'): void {
        const frame = this.assets.getFrame(`slot_icon_${symbol}`);
        if (frame) {
            sp.spriteFrame = frame;
        }
    }

    private refreshSlotUi(): void {
        this.slotTokenLabel.string = `幸运代币 × ${this.runTokens}`;
        this.slotSpinBtn.active = this.runTokens > 0 && !this.slotSpinning && this.slotAutoAdvanceTimer <= 0;
        this.slotSkipBtn.active = !this.slotSpinning && !this.slotWillRevive && this.slotPendingBomb === 'none';
    }

    private startSlotSpin(): void {
        if (this.state !== 'slot' || this.slotSpinning || this.runTokens <= 0 || this.slotAutoAdvanceTimer > 0) return;

        this.runTokens -= 1;
        this.slotSpinning = true;
        this.slotSpinElapsed = 0;
        this.slotReelTickTimer = 0;
        this.slotReelStopped = [false, false, false];
        this.slotWillRevive = false;
        this.slotPendingBomb = 'none';
        this.slotWinPulseTimer = 0;

        for (let i = 0; i < 3; i++) {
            this.slotReelNodes[i].setScale(1, 1, 1);
            this.drawReelFrame(this.slotReelFrames[i], false);
        }

        // Balanced weighted probabilities across all 11 exciting slot rewards!
        const canRevive = this.revivesUsedThisRun < GameConfig.MAX_REVIVES_PER_RUN;
        const r = Math.random();
        if (canRevive && r < 0.13) {
            this.slotPendingPrize = 'revive';
        } else if (r < 0.25) {
            this.slotPendingPrize = 'bomb_small';
        } else if (r < 0.34) {
            this.slotPendingPrize = 'bomb_big';
        } else if (r < 0.40) {
            this.slotPendingPrize = 'bomb_nuke';
        } else if (r < 0.53) {
            this.slotPendingPrize = 'coins_100';
        } else if (r < 0.64) {
            this.slotPendingPrize = 'coins_300';
        } else if (r < 0.72) {
            this.slotPendingPrize = 'coins_500';
        } else if (r < 0.77) {
            this.slotPendingPrize = 'coins_1000';
        } else if (r < 0.85) {
            this.slotPendingPrize = 'extra_token';
        } else if (r < 0.93) {
            this.slotPendingPrize = 'double_coins';
        } else {
            this.slotPendingPrize = 'head_start';
        }

        this.assets.playSfx('sfx_click', 0.85);
        this.refreshSlotUi();
    }

    private updateSlotMachine(dt: number): void {
        if (this.slotWinPulseTimer > 0) {
            this.slotWinPulseTimer = Math.max(0, this.slotWinPulseTimer - dt);
            const sc = 1 + 0.14 * Math.sin(this.slotWinPulseTimer * 18);
            for (const rn of this.slotReelNodes) {
                rn.setScale(sc, sc, 1);
            }
        }

        if (this.slotAutoAdvanceTimer > 0) {
            this.slotAutoAdvanceTimer -= dt;
            if (this.slotAutoAdvanceTimer <= 0) {
                for (const rn of this.slotReelNodes) rn.setScale(1, 1, 1);
                if (this.slotWillRevive) {
                    this.reviveHeroInRun();
                } else if (this.slotPendingBomb !== 'none') {
                    const kind = this.slotPendingBomb;
                    this.slotPendingBomb = 'none';
                    this.startBombLaunchSequence(kind);
                } else if (this.runTokens <= 0) {
                    this.finalizeGameOver();
                } else {
                    this.refreshSlotUi();
                }
            }
            return;
        }

        if (!this.slotSpinning) return;

        this.slotSpinElapsed += dt;
        this.slotReelTickTimer -= dt;
        const stopTimes = [0.75, 1.2, 1.65];

        if (this.slotReelTickTimer <= 0) {
            this.slotReelTickTimer = 0.07;
            for (let i = 0; i < 3; i++) {
                if (!this.slotReelStopped[i]) {
                    const randId = SLOT_PRIZE_IDS[Math.floor(Math.random() * SLOT_PRIZE_IDS.length)];
                    this.setSlotSymbol(this.slotReelSprites[i], randId);
                }
            }
            this.assets.playSfx('sfx_click', 0.25);
        }

        for (let i = 0; i < 3; i++) {
            if (!this.slotReelStopped[i] && this.slotSpinElapsed >= stopTimes[i]) {
                this.slotReelStopped[i] = true;
                this.drawReelFrame(this.slotReelFrames[i], true);
                this.setSlotSymbol(this.slotReelSprites[i], this.slotPendingPrize);
                this.slotReelNodes[i].setScale(1.12, 1.12, 1);
                this.assets.playSfx('sfx_coin', 0.6);
            }
        }

        if (this.slotReelStopped[0] && this.slotReelStopped[1] && this.slotReelStopped[2]) {
            this.slotSpinning = false;
            this.applySlotPrize(this.slotPendingPrize);
        }
    }

    private applySlotPrize(prize: SlotPrizeId): void {
        this.assets.playSfx('sfx_jet_rainbow', 0.7);
        this.slotWinPulseTimer = 0.65;
        this.slotWillRevive = false;
        this.slotPendingBomb = 'none';

        if (prize === 'revive') {
            this.slotWillRevive = true;
            this.slotAutoAdvanceTimer = 0.9;
        } else if (prize === 'bomb_small') {
            this.slotPendingBomb = 'small';
            this.slotAutoAdvanceTimer = 0.78;
        } else if (prize === 'bomb_big') {
            this.slotPendingBomb = 'big';
            this.slotAutoAdvanceTimer = 0.78;
        } else if (prize === 'bomb_nuke') {
            this.slotPendingBomb = 'nuke';
            this.slotAutoAdvanceTimer = 0.85;
        } else if (prize === 'coins_100') {
            this.runCoins += 100;
            this.assets.playSfx('sfx_coin_rush', 0.65);
            this.slotAutoAdvanceTimer = this.runTokens > 0 ? 0.68 : 1.05;
        } else if (prize === 'coins_300') {
            this.runCoins += 300;
            this.assets.playSfx('sfx_coin_rush', 0.72);
            this.slotAutoAdvanceTimer = this.runTokens > 0 ? 0.68 : 1.05;
        } else if (prize === 'coins_500') {
            this.runCoins += 500;
            this.assets.playSfx('sfx_coin_rush', 0.78);
            this.slotAutoAdvanceTimer = this.runTokens > 0 ? 0.68 : 1.05;
        } else if (prize === 'coins_1000') {
            this.runCoins += 1000;
            this.assets.playSfx('sfx_coin_rush', 0.88);
            this.slotAutoAdvanceTimer = this.runTokens > 0 ? 0.78 : 1.15;
        } else if (prize === 'extra_token') {
            this.runTokens += 1;
            this.assets.playSfx('sfx_coin', 0.85);
            this.slotAutoAdvanceTimer = 0.68;
        } else if (prize === 'double_coins') {
            this.runCoins = Math.max(20, this.runCoins * 2);
            this.assets.playSfx('sfx_coin_rush', 0.75);
            this.slotAutoAdvanceTimer = this.runTokens > 0 ? 0.68 : 1.05;
        } else {
            this.consumables.head_start += 1;
            this.saveData();
            this.slotAutoAdvanceTimer = this.runTokens > 0 ? 0.68 : 1.05;
        }
        this.refreshHud();
        this.refreshSlotUi();
    }

    private closePopups(): void {
        this.assets.playSfx('sfx_click', 0.7);
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
        this.achievementsPopup.active = false;
        this.refreshTitleCoins();
    }

    // ------------------------------------------------------------------
    // UI: PAUSE & GAME OVER OVERLAYS
    // ------------------------------------------------------------------
    private buildPauseOverlay(): void {
        this.pauseOverlay = this.makeContainer('PauseOverlay', this.overlayLayer);
        this.addBackdropDim(this.pauseOverlay, 150);

        const panel = this.assets.createSpriteNode('PausePanel', 'ui_panel', this.pauseOverlay, 480, 320);
        panel.setPosition(0, 0, 0);

        const lbl = this.createLabel('PauseTitle', '游戏暂停', 42, new Color(255, 232, 82, 255), this.pauseOverlay, true);
        lbl.node.setPosition(0, 92, 0);

        const resumeBtn = this.assets.createSpriteNode('ResumeBtn', 'ui_btn_play', this.pauseOverlay, 210, 72);
        resumeBtn.setPosition(0, 0, 0);
        this.bindButton(resumeBtn, () => this.togglePause());

        const homeLbl = this.createLabel('HomeTxt', '返回主界面', 22, new Color(180, 214, 244, 255), this.pauseOverlay, true);
        homeLbl.node.setPosition(0, -92, 0);
        this.bindButton(homeLbl.node, () => {
            this.assets.playSfx('sfx_click', 0.7);
            this.enterTitle();
        });
    }

    private buildGameOverOverlay(): void {
        this.gameOverOverlay = this.makeContainer('GameOverOverlay', this.overlayLayer);
        this.addBackdropDim(this.gameOverOverlay, 160);

        const panel = this.assets.createSpriteNode('GoPanel', 'ui_panel', this.gameOverOverlay, 640, 440);
        panel.setPosition(0, 0, 0);

        const title = this.createLabel('GoTitle', '任务结束', 46, new Color(246, 86, 86, 255), this.gameOverOverlay, true);
        title.node.setPosition(0, 154, 0);

        this.goNewBestLabel = this.createLabel('NewBest', '★ 打破最高记录! ★', 26, new Color(255, 232, 82, 255), this.gameOverOverlay, true);
        this.goNewBestLabel.node.setPosition(0, 102, 0);

        this.goStatsLabel = this.createLabel('GoStats', '', 24, new Color(240, 246, 255, 255), this.gameOverOverlay, false);
        this.goStatsLabel.lineHeight = 36;
        this.goStatsLabel.node.setPosition(0, 4, 0);

        // Retry button (right) + Home button (left)
        const retryBtn = this.assets.createSpriteNode('RetryBtn', 'ui_btn_retry', this.gameOverOverlay, 220, 76);
        retryBtn.setPosition(115, -138, 0);
        this.bindButton(retryBtn, () => this.startNewRunWithBreach());

        const homeBtn = new Node('GoHomeBtn');
        homeBtn.layer = Layers.Enum.UI_2D;
        homeBtn.parent = this.gameOverOverlay;
        homeBtn.addComponent(UITransform).setContentSize(180, 68);
        homeBtn.setPosition(-125, -138, 0);
        const hbg = homeBtn.addComponent(Graphics);
        hbg.fillColor = new Color(46, 102, 182, 255);
        hbg.strokeColor = new Color(118, 228, 255, 255);
        hbg.lineWidth = 3;
        hbg.roundRect(-90, -34, 180, 68, 6);
        hbg.fill();
        hbg.stroke();
        this.createLabel('GoHomeTxt', '返回主界面', 24, new Color(255, 255, 255, 255), homeBtn, true);
        this.bindButton(homeBtn, () => {
            this.assets.playSfx('sfx_click', 0.7);
            this.enterTitle();
        });
    }

    private refreshHud(force = false): void {
        const dist = Math.floor(this.distanceMeters);
        const best = Math.max(this.bestDistance, dist);
        if (force || dist !== this.lastHudDist) {
            this.lastHudDist = dist;
            const s = String(dist);
            const pad = s.length < 4 ? ('0000' + s).slice(-4) : s;
            this.distLabel.string = `${pad}m`;
        }
        if (force || best !== this.lastHudBest) {
            this.lastHudBest = best;
            this.bestLabel.string = `BEST ${best}m`;
        }
        if (force || this.runCoins !== this.lastHudCoins) {
            this.lastHudCoins = this.runCoins;
            this.coinLabel.string = `${this.runCoins}`;
        }
        if (force || this.runTokens !== this.lastHudTokens) {
            this.lastHudTokens = this.runTokens;
            this.tokenLabel.string = `🎰 代币 ${this.runTokens}`;
        }

        const buffs: string[] = [];
        if (this.state === 'dying') {
            const slideGain = Math.max(0, Math.floor(this.distanceMeters - this.deathSlideStartDist));
            buffs.push(`💥 惯性滑行 +${slideGain}m`);
        } else if (this.state === 'bomb_launch') {
            const tag = this.bombKind === 'nuke' ? '☢ 核爆冲天' : this.bombKind === 'big' ? '💥 大炸弹爆冲' : '💣 小炸弹爆冲';
            buffs.push(`${tag} ${Math.ceil(this.bombRemainingDist)}m`);
        } else {
            if (this.headStartRemaining > 0) buffs.push(`🚀 超级冲刺 ${Math.ceil(this.headStartRemaining)}m`);
            if (this.greenDashRemaining > 0) buffs.push(`🌪 风遁冲刺 ${Math.ceil(this.greenDashRemaining)}m`);
            if (this.hero.vehicle !== 'none') {
                buffs.push(`${VEHICLE_META[this.hero.vehicle].hudHint} ${Math.ceil(this.hero.vehicleTimer)}s`);
            }
            if (this.hero.hasShield) buffs.push(`🛡 护盾 ${Math.ceil(this.hero.shieldTimer)}s`);
            if (this.hero.timeStopTimer > 0) buffs.push(`⏱ 时停 ${Math.ceil(this.hero.timeStopTimer)}s`);
            if (this.hero.coinRushTimer > 0) buffs.push(`💰 丰收 ${Math.ceil(this.hero.coinRushTimer)}s`);
            if (this.hasAutoReviveChip) buffs.push('🧪 复活芯片');
            if (this.hero.magnetTimer > 0) buffs.push(`🧲 磁铁 ${Math.ceil(this.hero.magnetTimer)}s`);
        }
        const buffText = buffs.join('   ');
        if (force || buffText !== this.lastHudBuff) {
            this.lastHudBuff = buffText;
            this.buffLabel.string = buffText;
        }
    }

    private triggerShake(duration: number, intensity: number): void {
        this.shakeTimer = Math.max(this.shakeTimer, duration);
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    }

    // ------------------------------------------------------------------
    // VISUAL JUICE: SCREEN FLASH & POOLED FLOATING TEXTS
    // ------------------------------------------------------------------
    private buildFlashOverlay(): void {
        this.flashNode = this.makeContainer('ScreenFlash', this.overlayLayer);
        this.flashGfx = this.flashNode.addComponent(Graphics);
        this.flashOpacity = this.flashNode.addComponent(UIOpacity);
        this.flashOpacity.opacity = 0;
        this.flashNode.active = false;
    }

    private redrawFlashRect(w: number, h: number): void {
        if (!this.flashGfx) return;
        this.flashGfx.clear();
        this.flashGfx.fillColor = this.flashColor;
        this.flashGfx.rect(-w * 0.5, -h * 0.5, w, h);
        this.flashGfx.fill();
    }

    private triggerFlash(color: Color, maxAlpha: number, duration: number): void {
        if (!this.flashNode) return;
        this.flashColor = color;
        this.flashMaxAlpha = maxAlpha;
        this.flashDuration = Math.max(0.05, duration);
        this.flashTimer = this.flashDuration;
        const coverW = Math.max(2400, this.vp.width + 400);
        const coverH = Math.max(1200, this.vp.height + 400);
        this.redrawFlashRect(coverW, coverH);
        this.flashOpacity.opacity = maxAlpha;
        this.flashNode.active = true;
    }

    private updateFlash(dt: number): void {
        if (this.flashTimer <= 0 || !this.flashNode) return;
        this.flashTimer = Math.max(0, this.flashTimer - dt);
        const ratio = this.flashTimer / this.flashDuration;
        this.flashOpacity.opacity = Math.floor(this.flashMaxAlpha * ratio * ratio);
        if (this.flashTimer <= 0) {
            this.flashNode.active = false;
        }
    }

    private spawnFloatingText(
        x: number,
        y: number,
        text: string,
        color: Color,
        fontSize: number,
        riseSpeed: number,
        duration: number,
        popScale = 1.2
    ): void {
        let node: Node | null = null;
        while (this.floatingTextPool.length > 0) {
            const candidate = this.floatingTextPool.pop()!;
            if (candidate && candidate.isValid) {
                node = candidate;
                break;
            }
        }
        let label: Label;
        let opacity: UIOpacity;
        if (node) {
            node.parent = this.fxLayer;
            node.active = true;
            label = node.getComponent(Label)!;
            opacity = node.getComponent(UIOpacity)!;
        } else {
            label = this.createLabel('FloatText', text, fontSize, color, this.fxLayer, true, 3);
            node = label.node;
            opacity = node.addComponent(UIOpacity);
        }

        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = fontSize + 10;
        label.color = color;
        opacity.opacity = 255;
        node.setPosition(x, y, 0);
        node.setScale(popScale, popScale, 1);

        this.floatingTexts.push({
            node,
            label,
            opacity,
            vy: riseSpeed,
            life: 0,
            maxLife: duration,
            popScale,
        });
    }

    private updateFloatingTexts(dt: number): void {
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const f = this.floatingTexts[i];
            f.life += dt;
            const ratio = Math.min(1, f.life / f.maxLife);
            const ny = f.node.position.y + f.vy * (1 - ratio * 0.45) * dt;
            f.node.setPosition(f.node.position.x, ny, 0);

            // Elastic pop-in from popScale -> 1.0 during first 20% of life
            const scale = ratio < 0.2 ? f.popScale - (f.popScale - 1) * (ratio / 0.2) : 1.0;
            f.node.setScale(scale, scale, 1);

            // Smooth fade-out during final 40% of life
            if (ratio > 0.6) {
                f.opacity.opacity = Math.floor(255 * (1 - (ratio - 0.6) / 0.4));
            }

            if (f.life >= f.maxLife) {
                this.releaseFloatingText(f.node);
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    private releaseFloatingText(node: Node): void {
        if (!node || !node.isValid) return;
        if (this.floatingTextPool.length < 32) {
            node.active = false;
            node.removeFromParent();
            this.floatingTextPool.push(node);
        } else {
            node.destroy();
        }
    }

    private clearFloatingTexts(): void {
        for (const f of this.floatingTexts) {
            this.releaseFloatingText(f.node);
        }
        this.floatingTexts = [];
    }

    // ------------------------------------------------------------------
    // HELPERS & OFFLINE SAVE
    // ------------------------------------------------------------------
    private bindButton(node: Node, onClick: () => void): void {
        node.on(Node.EventType.TOUCH_START, (ev: EventTouch) => {
            ev.propagationStopped = true;
            node.setScale(0.92, 0.92, 1);
        });
        node.on(Node.EventType.TOUCH_END, (ev: EventTouch) => {
            ev.propagationStopped = true;
            node.setScale(1, 1, 1);
            onClick();
        });
        node.on(Node.EventType.TOUCH_CANCEL, (ev: EventTouch) => {
            ev.propagationStopped = true;
            node.setScale(1, 1, 1);
        });
    }

    private makeContainer(name: string, parent: Node): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        n.addComponent(UITransform).setContentSize(GameConfig.DESIGN_W, GameConfig.DESIGN_H);
        return n;
    }

    private addBackdropDim(parent: Node, alpha: number): void {
        const dim = this.makeContainer('Dim', parent);
        const coverW = Math.max(2400, this.vp.width + 400);
        const coverH = Math.max(1200, this.vp.height + 400);
        dim.getComponent(UITransform)!.setContentSize(coverW, coverH);
        const g = dim.addComponent(Graphics);
        g.fillColor = new Color(10, 14, 24, alpha);
        g.rect(-coverW * 0.5, -coverH * 0.5, coverW, coverH);
        g.fill();
        dim.on(Node.EventType.TOUCH_START, (ev: EventTouch) => {
            ev.propagationStopped = true;
        });
        dim.on(Node.EventType.TOUCH_END, (ev: EventTouch) => {
            ev.propagationStopped = true;
        });
        this.backdropDims.push({ node: dim, alpha });
    }

    private createLabel(
        name: string,
        text: string,
        fontSize: number,
        color: Color,
        parent: Node,
        bold: boolean,
        outlineWidth = 3
    ): Label {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.parent = parent;
        n.addComponent(UITransform);
        const lbl = n.addComponent(Label);
        lbl.string = text;
        lbl.fontSize = fontSize;
        lbl.lineHeight = fontSize + 10;
        lbl.color = color;
        lbl.isBold = bold;
        lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        lbl.verticalAlign = Label.VerticalAlign.CENTER;
        const outline = n.addComponent(LabelOutline);
        outline.color = new Color(16, 20, 32, 255);
        outline.width = outlineWidth;
        return lbl;
    }

    private loadSaveData(): void {
        try {
            const best = sys.localStorage.getItem(GameConfig.KEY_BEST_DIST);
            const coins = sys.localStorage.getItem(GameConfig.KEY_TOTAL_COINS);
            const sfx = sys.localStorage.getItem(GameConfig.KEY_SFX_ENABLED);
            const bgm = sys.localStorage.getItem(GameConfig.KEY_BGM_ENABLED);
            const haptic = sys.localStorage.getItem(GameConfig.KEY_HAPTIC_ENABLED);
            const ownedRaw = sys.localStorage.getItem(GameConfig.KEY_OWNED_ITEMS);
            const bulletRaw = sys.localStorage.getItem(GameConfig.KEY_EQUIP_BULLET);
            const skinRaw = sys.localStorage.getItem(GameConfig.KEY_EQUIP_HERO_SKIN);
            const upgradesRaw = sys.localStorage.getItem(GameConfig.KEY_UPGRADES);
            const consumablesRaw = sys.localStorage.getItem(GameConfig.KEY_CONSUMABLES);

            this.bestDistance = best ? parseInt(best, 10) || 0 : 0;
            this.totalCoins = coins ? parseInt(coins, 10) || 0 : 0;
            this.sfxEnabled = sfx === null ? true : sfx !== '0';
            this.bgmEnabled = bgm === null ? true : bgm !== '0';
            this.hapticEnabled = haptic === null ? true : haptic !== '0';

            if (ownedRaw) {
                const arr = JSON.parse(ownedRaw);
                if (Array.isArray(arr)) {
                    this.ownedItems = new Set<string>(['bullet_classic', 'skin_classic', ...arr]);
                }
            }
            if (
                bulletRaw === 'classic' ||
                bulletRaw === 'plasma' ||
                bulletRaw === 'rainbow' ||
                bulletRaw === 'magma'
            ) {
                this.equippedBullet = bulletRaw;
            }
            if (skinRaw === 'classic' || skinRaw === 'deepseek' || skinRaw === 'qwen') {
                this.equippedSkin = skinRaw;
            }
            if (upgradesRaw) {
                const parsed = JSON.parse(upgradesRaw);
                if (parsed && typeof parsed === 'object') {
                    this.upgrades = {
                        shield: Math.max(0, Math.min(5, Number(parsed.shield) || 0)),
                        magnet: Math.max(0, Math.min(5, Number(parsed.magnet) || 0)),
                        luck: Math.max(0, Math.min(5, Number(parsed.luck) || 0)),
                        greed: Math.max(0, Math.min(5, Number(parsed.greed) || 0)),
                    };
                }
            }
            // Backward compatibility: migrate legacy perk_shield / perk_magnet ownership to Lv.1
            if (this.ownedItems.has('perk_shield') && this.upgrades.shield < 1) {
                this.upgrades.shield = 1;
            }
            if (this.ownedItems.has('perk_magnet') && this.upgrades.magnet < 1) {
                this.upgrades.magnet = 1;
            }
            if (consumablesRaw) {
                const parsed = JSON.parse(consumablesRaw);
                if (parsed && typeof parsed === 'object') {
                    this.consumables = {
                        head_start: Math.max(0, Number(parsed.head_start) || 0),
                        bonus_token: Math.max(0, Number(parsed.bonus_token) || 0),
                        auto_revive: Math.max(0, Number(parsed.auto_revive) || 0),
                    };
                }
            }
            const achRaw = sys.localStorage.getItem(GameConfig.KEY_ACHIEVEMENTS);
            if (achRaw) {
                const parsed = JSON.parse(achRaw);
                if (parsed && typeof parsed === 'object') {
                    this.totalScientistsHit = Math.max(0, Number(parsed.scientists) || 0);
                    this.totalTokensCollected = Math.max(0, Number(parsed.tokens) || 0);
                    if (Array.isArray(parsed.unlocked)) {
                        this.unlockedAchievements = new Set<string>(parsed.unlocked);
                    }
                    if (Array.isArray(parsed.claimed)) {
                        this.claimedAchievements = new Set<string>(parsed.claimed);
                    }
                }
            }
            // Retroactively unlock distance achievements if player already holds a high bestDistance
            this.checkAchievements('distance', true);
            this.checkAchievements('scientist', true);
            this.checkAchievements('token', true);
        } catch {
            this.bestDistance = 0;
            this.totalCoins = 0;
        }
    }

    private saveData(): void {
        try {
            sys.localStorage.setItem(GameConfig.KEY_BEST_DIST, String(this.bestDistance));
            sys.localStorage.setItem(GameConfig.KEY_TOTAL_COINS, String(this.totalCoins));
            sys.localStorage.setItem(GameConfig.KEY_SFX_ENABLED, this.sfxEnabled ? '1' : '0');
            sys.localStorage.setItem(GameConfig.KEY_BGM_ENABLED, this.bgmEnabled ? '1' : '0');
            sys.localStorage.setItem(GameConfig.KEY_HAPTIC_ENABLED, this.hapticEnabled ? '1' : '0');
            sys.localStorage.setItem(GameConfig.KEY_OWNED_ITEMS, JSON.stringify(Array.from(this.ownedItems)));
            sys.localStorage.setItem(GameConfig.KEY_EQUIP_BULLET, this.equippedBullet);
            sys.localStorage.setItem(GameConfig.KEY_EQUIP_HERO_SKIN, this.equippedSkin);
            sys.localStorage.setItem(GameConfig.KEY_UPGRADES, JSON.stringify(this.upgrades));
            sys.localStorage.setItem(GameConfig.KEY_CONSUMABLES, JSON.stringify(this.consumables));
            sys.localStorage.setItem(
                GameConfig.KEY_ACHIEVEMENTS,
                JSON.stringify({
                    scientists: this.totalScientistsHit,
                    tokens: this.totalTokensCollected,
                    unlocked: Array.from(this.unlockedAchievements),
                    claimed: Array.from(this.claimedAchievements),
                })
            );
        } catch {
            // ignore storage errors
        }
    }
}
