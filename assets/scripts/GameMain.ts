import {
    _decorator,
    Color,
    Component,
    EventKeyboard,
    EventTouch,
    Graphics,
    Input,
    input,
    KeyCode,
    Label,
    LabelOutline,
    Layers,
    Node,
    Sprite,
    sys,
    UIOpacity,
    UITransform,
} from 'cc';
import { AssetBank } from './AssetBank';
import { BulletStyle, GameConfig, SHOP_ITEMS, ShopItemDef } from './GameConfig';
import { HazardKind, HeroController } from './HeroController';
import { ObstacleSpawner } from './ObstacleSpawner';
import { ParallaxBg } from './ParallaxBg';

const { ccclass } = _decorator;

type GameState = 'loading' | 'title' | 'intro' | 'playing' | 'paused' | 'gameover';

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
    private coinLabel!: Label;
    private buffLabel!: Label;
    private pauseBtn!: Node;

    // Title UI (live-lab overlay: title + pulse prompt + top-right Settings/Shop + bottom-right Coins)
    private titleUi!: Node;
    private titlePromptOpacity!: UIOpacity;
    private titleCoinLabel!: Label;
    private titlePulseTimer = 0;

    // Popups & Overlays
    private settingsPopup!: Node;
    private sfxToggleLabel!: Label;
    private settingsStatsLabel!: Label;

    private shopPopup!: Node;
    private shopCoinsLabel!: Label;
    private shopListContainer!: Node;

    private pauseOverlay!: Node;
    private gameOverOverlay!: Node;
    private goStatsLabel!: Label;
    private goNewBestLabel!: Label;

    // Run stats & persistent save data
    private scrollSpeed = 0;
    private distanceMeters = 0;
    private runCoins = 0;
    private bestDistance = 0;
    private totalCoins = 0;
    private sfxEnabled = true;
    private ownedItems: Set<string> = new Set(['bullet_classic']);
    private equippedBullet: BulletStyle = 'classic';

    // Input & screen shake
    private touchHeld = false;
    private keyHeld = false;
    private shakeTimer = 0;
    private shakeIntensity = 0;
    private gameOverDelay = 0;

    onLoad(): void {
        this.loadSaveData();

        const ui = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
        ui.setContentSize(GameConfig.DESIGN_W, GameConfig.DESIGN_H);

        this.assets.initAudio(this.node);
        this.assets.setSfxEnabled(this.sfxEnabled);
        this.assets
            .loadAll()
            .then(() => this.setupGame())
            .catch((err) => console.error('[GameMain] Asset init failed:', err));
    }

    onDestroy(): void {
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }

    private setupGame(): void {
        // World containers inside shakeable root
        this.gameRoot = this.makeContainer('GameRoot', this.node);
        this.bgLayer = this.makeContainer('BgLayer', this.gameRoot);
        this.worldLayer = this.makeContainer('WorldLayer', this.gameRoot);
        this.fxLayer = this.makeContainer('FxLayer', this.gameRoot);

        // Full-screen touch catcher (covers ultra-wide 20:9 / foldable phones edge-to-edge)
        const inputCatcher = this.makeContainer('TouchInput', this.node);
        inputCatcher.getComponent(UITransform)!.setContentSize(2400, 1200);
        inputCatcher.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        inputCatcher.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        inputCatcher.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        this.uiLayer = this.makeContainer('UiLayer', this.node);
        this.overlayLayer = this.makeContainer('OverlayLayer', this.node);

        // Core gameplay subsystems
        this.parallax = new ParallaxBg(this.bgLayer, this.assets);
        this.hero = new HeroController(this.worldLayer, this.fxLayer, this.assets);
        this.hero.bulletStyle = this.equippedBullet;

        // Left laboratory reinforced bulkhead wall (sits between ceiling y=296 and floor y=-280 -> height 576, center y=8)
        this.wallNode = this.assets.createSpriteNode('LabBulkheadWall', 'lab_wall_intact', this.worldLayer, 160, 576);
        this.wallSprite = this.wallNode.getComponent(Sprite)!;
        this.wallNode.setPosition(-475, 8, 0);

        this.spawner = new ObstacleSpawner(this.worldLayer, this.fxLayer, this.assets, {
            onCoinCollected: () => {
                this.runCoins += 1;
                this.refreshHud();
            },
            onPowerupCollected: (kind) => {
                if (kind === 'shield') {
                    this.hero.activateShield();
                } else {
                    this.hero.activateMagnet();
                }
                this.refreshHud();
            },
            onHeroHazardHit: (hazard: HazardKind) => {
                const res = this.hero.tryHit(hazard);
                if (res === 'ignored') return;
                const died = res === 'died';
                this.triggerShake(died ? 0.36 : 0.22, died ? 15 : 9);
                if (died) {
                    this.enterGameOver();
                }
                this.refreshHud();
            },
        });

        this.buildHud();
        this.buildTitleUi();
        this.buildSettingsPopup();
        this.buildShopPopup();
        this.buildPauseOverlay();
        this.buildGameOverOverlay();

        // Keyboard controls for PC browser testing
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);

        this.enterTitle();
    }

    // ------------------------------------------------------------------
    // STATE TRANSITIONS
    // ------------------------------------------------------------------
    private enterTitle(): void {
        this.state = 'title';
        this.scrollSpeed = 0;
        this.distanceMeters = 0;
        this.runCoins = 0;
        this.touchHeld = false;
        this.keyHeld = false;
        this.shakeTimer = 0;
        this.gameRoot.setPosition(0, 0, 0);

        this.clearDebris();
        this.parallax.reset(true); // Live lab with strolling scientists!
        this.spawner.reset();
        this.hero.bulletStyle = this.equippedBullet;
        this.hero.hideBehindWall();

        // Restore intact left laboratory wall
        const intactSf = this.assets.getFrame('lab_wall_intact');
        if (intactSf) this.wallSprite.spriteFrame = intactSf;
        this.wallNode.setPosition(-475, 8, 0);
        this.wallNode.active = true;
        this.wallVisible = true;

        // Show Title UI (live lab view), hide Gameplay HUD & popups
        this.hudGroup.active = false;
        this.titleUi.active = true;
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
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
        this.scrollSpeed = 120;

        // Hide title UI, show HUD cleanly
        this.titleUi.active = false;
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
        this.hudGroup.active = true;
        this.pauseBtn.active = true;

        // Swap intact wall -> blown-open jagged wall!
        const brokenSf = this.assets.getFrame('lab_wall_broken');
        if (brokenSf) this.wallSprite.spriteFrame = brokenSf;

        // Dramatic wall-breach soundscape:
        // 1. Loud deep bomb blast immediately!
        this.assets.playSfx('sfx_wall_bomb', 1.0);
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

        this.triggerShake(0.48, 19);
        this.spawner.spawnExplosion(-440, -140);
        this.spawner.spawnExplosion(-420, -40);
        this.spawner.spawnExplosion(-455, -210);
        this.spawnWallDebris(-445, -135);

        // Scientists panic and flee!
        this.parallax.triggerLabPanic();

        // Hero bursts through the wall!
        this.hero.reset();
        this.hero.bulletStyle = this.equippedBullet;
        this.applyShopPerks();
        this.hero.startBreachEntrance();

        this.refreshHud();
    }

    /** Quick restart from Pause or Game Over (also plays the exhilarating wall breach!). */
    private startNewRunWithBreach(): void {
        this.assets.playSfx('sfx_click', 0.7);
        this.enterTitle();
        this.triggerWallBreachIntro();
    }

    private applyShopPerks(): void {
        if (this.ownedItems.has('perk_shield')) {
            this.hero.activateShield();
        }
        if (this.ownedItems.has('perk_magnet')) {
            this.hero.activateMagnet();
        }
    }

    private togglePause(): void {
        if (this.state === 'playing') {
            this.assets.playSfx('sfx_click', 0.7);
            this.state = 'paused';
            this.pauseOverlay.active = true;
        } else if (this.state === 'paused') {
            this.assets.playSfx('sfx_click', 0.7);
            this.state = 'playing';
            this.pauseOverlay.active = false;
        }
    }

    private enterGameOver(): void {
        this.state = 'gameover';
        this.gameOverDelay = 0.65;
        this.touchHeld = false;
        this.keyHeld = false;
        this.pauseBtn.active = false;

        const finalDist = Math.floor(this.distanceMeters);
        const isNewBest = finalDist > this.bestDistance;
        if (isNewBest) {
            this.bestDistance = finalDist;
        }
        this.totalCoins += this.runCoins;
        this.saveData();

        this.goNewBestLabel.node.active = isNewBest;
        this.goStatsLabel.string =
            `本次飞行距离:  ${finalDist} m\n` +
            `本次收集金币:  ${this.runCoins}\n` +
            `历史最高记录:  ${this.bestDistance} m\n` +
            `累计拥有金币:  ${this.totalCoins}`;
    }

    // ------------------------------------------------------------------
    // MAIN LOOP
    // ------------------------------------------------------------------
    update(rawDt: number): void {
        if (this.state === 'loading' || this.state === 'paused') return;
        const dt = Math.min(rawDt, 0.05);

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
                this.parallax.tryShootScientist(bx, by)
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
                // Seamlessly hand off to active gameplay!
                this.state = 'playing';
                this.hero.setThrust(this.touchHeld || this.keyHeld);
            }
            return;
        }

        // 3. Game Over tumble (zappers remain intact in place while scrolling to a stop!)
        if (this.state === 'gameover') {
            this.scrollSpeed = Math.max(0, this.scrollSpeed - 520 * dt);
            this.scrollWallOut(dt);
            this.parallax.update(dt, this.scrollSpeed, false, false);
            this.hero.update(dt, this.scrollSpeed, false, (bx, by) => this.parallax.tryShootScientist(bx, by));
            this.spawner.update(dt, this.scrollSpeed, this.distanceMeters, this.hero.getHitCircle(), true, false, false);
            if (this.gameOverDelay > 0) {
                this.gameOverDelay -= dt;
                if (this.gameOverDelay <= 0) {
                    this.gameOverOverlay.active = true;
                }
            }
            return;
        }

        // 4. Active Gameplay
        this.scrollSpeed = Math.min(GameConfig.MAX_SPEED, this.scrollSpeed + GameConfig.SPEED_RAMP_PER_SEC * dt);
        this.distanceMeters += (this.scrollSpeed * dt) / GameConfig.PIXELS_PER_METER;
        this.scrollWallOut(dt);

        const thrusting = this.touchHeld || this.keyHeld;
        this.hero.setThrust(thrusting);

        this.parallax.update(dt, this.scrollSpeed, thrusting, true);
        this.hero.update(dt, this.scrollSpeed, true, (bx, by) => this.parallax.tryShootScientist(bx, by));
        this.spawner.update(
            dt,
            this.scrollSpeed,
            this.distanceMeters,
            this.hero.getHitCircle(),
            this.hero.isDead,
            this.hero.magnetTimer > 0
        );

        this.refreshHud();
    }

    private scrollWallOut(dt: number): void {
        if (!this.wallVisible) return;
        const wx = this.wallNode.position.x - this.scrollSpeed * dt;
        this.wallNode.setPosition(wx, this.wallNode.position.y, 0);
        if (wx < -GameConfig.HALF_W - 220) {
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
            const size = 28 + Math.floor(Math.random() * 26);
            const node = this.assets.createSpriteNode('WallDebris', frame, this.fxLayer, size, size);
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

            if (d.life >= d.maxLife || nx < -GameConfig.HALF_W - 140) {
                d.node.destroy();
                this.debrisList.splice(i, 1);
            }
        }
    }

    private clearDebris(): void {
        for (const d of this.debrisList) d.node.destroy();
        this.debrisList = [];
    }

    // ------------------------------------------------------------------
    // INPUT HANDLERS (TAP ANYWHERE TO BREACH WALL!)
    // ------------------------------------------------------------------
    private isModalPopupOpen(): boolean {
        return this.settingsPopup.active || this.shopPopup.active;
    }

    private onTouchStart(): void {
        if (this.state === 'title') {
            if (!this.isModalPopupOpen()) {
                this.touchHeld = true;
                this.triggerWallBreachIntro();
            }
            return;
        }
        if (this.state === 'intro' || this.state === 'playing') {
            this.touchHeld = true;
        }
    }

    private onTouchEnd(): void {
        this.touchHeld = false;
    }

    private onKeyDown(e: EventKeyboard): void {
        if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.ARROW_UP || e.keyCode === KeyCode.KEY_W) {
            if (this.state === 'title' && !this.isModalPopupOpen()) {
                this.keyHeld = true;
                this.triggerWallBreachIntro();
            } else if (this.state === 'gameover' && this.gameOverOverlay.active) {
                this.startNewRunWithBreach();
            } else if (this.state === 'intro' || this.state === 'playing') {
                this.keyHeld = true;
            }
        } else if (e.keyCode === KeyCode.KEY_P || e.keyCode === KeyCode.ESCAPE) {
            if (this.settingsPopup.active) {
                this.closePopups();
            } else if (this.shopPopup.active) {
                this.closePopups();
            } else if (this.state === 'playing' || this.state === 'paused') {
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

        const coinIcon = this.assets.createSpriteNode('HudCoinIcon', 'coin_0', this.hudGroup, 32, 32);
        coinIcon.setPosition(-GameConfig.HALF_W + 44, GameConfig.HALF_H - 102, 0);

        this.coinLabel = this.createLabel('CoinLabel', '0', 26, new Color(255, 232, 82, 255), this.hudGroup, true);
        this.coinLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.coinLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.coinLabel.node.setPosition(-GameConfig.HALF_W + 68, GameConfig.HALF_H - 102, 0);

        this.buffLabel = this.createLabel('BuffLabel', '', 22, new Color(72, 238, 255, 255), this.hudGroup, true);
        this.buffLabel.node.setPosition(0, GameConfig.HALF_H - 36, 0);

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

        // TOP-RIGHT: Two buttons — Shop (left) & Settings (right)
        const shopBtn = this.assets.createSpriteNode('TitleShopBtn', 'ui_btn_shop', this.titleUi, 68, 68);
        shopBtn.setPosition(GameConfig.HALF_W - 148, GameConfig.HALF_H - 54, 0);
        this.bindButton(shopBtn, () => this.openShopPopup());
        const shopCap = this.createLabel('ShopCap', '商店', 18, new Color(255, 236, 128, 255), this.titleUi, true, 3);
        shopCap.node.setPosition(GameConfig.HALF_W - 148, GameConfig.HALF_H - 102, 0);

        const setBtn = this.assets.createSpriteNode('TitleSettingsBtn', 'ui_btn_settings', this.titleUi, 68, 68);
        setBtn.setPosition(GameConfig.HALF_W - 58, GameConfig.HALF_H - 54, 0);
        this.bindButton(setBtn, () => this.openSettingsPopup());
        const setCap = this.createLabel('SetCap', '设置', 18, new Color(172, 224, 255, 255), this.titleUi, true, 3);
        setCap.node.setPosition(GameConfig.HALF_W - 58, GameConfig.HALF_H - 102, 0);

        // BOTTOM-RIGHT: Current total coins badge!
        const coinBadge = new Node('TitleCoinBadge');
        coinBadge.layer = Layers.Enum.UI_2D;
        coinBadge.parent = this.titleUi;
        coinBadge.addComponent(UITransform).setContentSize(210, 56);
        coinBadge.setPosition(GameConfig.HALF_W - 128, -GameConfig.HALF_H + 46, 0);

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
    }

    // ------------------------------------------------------------------
    // UI: SETTINGS POPUP
    // ------------------------------------------------------------------
    private buildSettingsPopup(): void {
        this.settingsPopup = this.makeContainer('SettingsPopup', this.overlayLayer);
        this.addBackdropDim(this.settingsPopup, 165);

        const panel = this.assets.createSpriteNode('SettingsPanel', 'ui_panel', this.settingsPopup, 560, 390);
        panel.setPosition(0, 0, 0);

        const header = this.createLabel('SettingsTitle', '游 戏 设 置', 38, new Color(118, 242, 255, 255), this.settingsPopup, true);
        header.node.setPosition(0, 140, 0);

        const closeBtn = this.assets.createSpriteNode('SettingsClose', 'ui_btn_close', this.settingsPopup, 54, 54);
        closeBtn.setPosition(235, 148, 0);
        this.bindButton(closeBtn, () => this.closePopups());

        // SFX Toggle Button Row
        const sfxBtnNode = new Node('SfxToggleBtn');
        sfxBtnNode.layer = Layers.Enum.UI_2D;
        sfxBtnNode.parent = this.settingsPopup;
        sfxBtnNode.addComponent(UITransform).setContentSize(340, 58);
        sfxBtnNode.setPosition(0, 50, 0);
        const bg = sfxBtnNode.addComponent(Graphics);
        bg.fillColor = new Color(40, 62, 102, 255);
        bg.strokeColor = new Color(110, 220, 255, 255);
        bg.lineWidth = 3;
        bg.roundRect(-170, -29, 340, 58, 6);
        bg.fill();
        bg.stroke();

        this.sfxToggleLabel = this.createLabel('SfxToggleText', '音效开关：开启', 24, new Color(255, 255, 255, 255), sfxBtnNode, true);
        this.bindButton(sfxBtnNode, () => {
            this.sfxEnabled = !this.sfxEnabled;
            this.assets.setSfxEnabled(this.sfxEnabled);
            this.saveData();
            this.refreshSettingsUi();
            if (this.sfxEnabled) this.assets.playSfx('sfx_click', 0.8);
        });

        this.settingsStatsLabel = this.createLabel('SettingsStats', '', 21, new Color(224, 234, 248, 255), this.settingsPopup, false);
        this.settingsStatsLabel.lineHeight = 34;
        this.settingsStatsLabel.node.setPosition(0, -68, 0);
    }

    private openSettingsPopup(): void {
        this.assets.playSfx('sfx_click', 0.8);
        this.shopPopup.active = false;
        this.settingsPopup.active = true;
        this.refreshSettingsUi();
    }

    private refreshSettingsUi(): void {
        this.sfxToggleLabel.string = this.sfxEnabled ? '🔊 游戏音效：已开启（点击关闭）' : '🔇 游戏音效：已关闭（点击开启）';
        this.settingsStatsLabel.string =
            `历史最高飞行距离：${this.bestDistance} m\n` +
            `当前累计金币：${this.totalCoins}\n` +
            `操作方式：按住屏幕喷气上升并向下扫射，松开下落`;
    }

    // ------------------------------------------------------------------
    // UI: SHOP POPUP (FULLY WORKING!)
    // ------------------------------------------------------------------
    private buildShopPopup(): void {
        this.shopPopup = this.makeContainer('ShopPopup', this.overlayLayer);
        this.addBackdropDim(this.shopPopup, 170);

        const panel = this.assets.createSpriteNode('ShopPanel', 'ui_panel', this.shopPopup, 780, 540);
        panel.setPosition(0, 0, 0);

        const header = this.createLabel('ShopTitle', '实 验 室 商 店', 38, new Color(255, 232, 82, 255), this.shopPopup, true);
        header.node.setPosition(-120, 222, 0);

        const coinIcon = this.assets.createSpriteNode('ShopCoinIcon', 'coin_0', this.shopPopup, 32, 32);
        coinIcon.setPosition(120, 222, 0);
        this.shopCoinsLabel = this.createLabel('ShopCoins', '0', 28, new Color(255, 232, 82, 255), this.shopPopup, true);
        this.shopCoinsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.shopCoinsLabel.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this.shopCoinsLabel.node.setPosition(144, 222, 0);

        const closeBtn = this.assets.createSpriteNode('ShopClose', 'ui_btn_close', this.shopPopup, 54, 54);
        closeBtn.setPosition(344, 224, 0);
        this.bindButton(closeBtn, () => this.closePopups());

        this.shopListContainer = this.makeContainer('ShopList', this.shopPopup);
    }

    private openShopPopup(): void {
        this.assets.playSfx('sfx_click', 0.8);
        this.settingsPopup.active = false;
        this.shopPopup.active = true;
        this.rebuildShopList();
    }

    private rebuildShopList(): void {
        this.shopCoinsLabel.string = `${this.totalCoins}`;
        this.shopListContainer.removeAllChildren();

        const startY = 142;
        const rowStep = 82;

        SHOP_ITEMS.forEach((item: ShopItemDef, idx: number) => {
            const y = startY - idx * rowStep;
            const row = new Node(`ShopRow_${item.id}`);
            row.layer = Layers.Enum.UI_2D;
            row.parent = this.shopListContainer;
            row.addComponent(UITransform).setContentSize(700, 70);
            row.setPosition(0, y, 0);

            // Row card background
            const g = row.addComponent(Graphics);
            g.fillColor = new Color(34, 46, 70, 235);
            g.strokeColor = new Color(72, 102, 146, 255);
            g.lineWidth = 2;
            g.roundRect(-350, -34, 700, 68, 6);
            g.fill();
            g.stroke();

            // Icon
            const icon = this.assets.createSpriteNode('ItemIcon', item.icon, row, 44, 44);
            icon.setPosition(-310, 0, 0);

            // Name & description
            const nameLbl = this.createLabel('ItemName', item.name, 22, new Color(255, 255, 255, 255), row, true, 2);
            nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nameLbl.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
            nameLbl.node.setPosition(-272, 13, 0);

            const descLbl = this.createLabel('ItemDesc', item.desc, 16, new Color(176, 200, 228, 255), row, false, 2);
            descLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            descLbl.node.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
            descLbl.node.setPosition(-272, -14, 0);

            // Action button on right
            const owned = this.ownedItems.has(item.id);
            const equipped = item.category === 'bullet' && item.bulletStyle === this.equippedBullet;

            let btnText = `${item.price} 金币`;
            let btnFill = new Color(214, 142, 24, 255);
            let btnBorder = new Color(255, 232, 92, 255);

            if (equipped) {
                btnText = '已装备';
                btnFill = new Color(36, 136, 78, 255);
                btnBorder = new Color(110, 244, 154, 255);
            } else if (owned && item.category === 'bullet') {
                btnText = '装备';
                btnFill = new Color(46, 108, 192, 255);
                btnBorder = new Color(110, 224, 255, 255);
            } else if (owned && item.category === 'perk') {
                btnText = '已生效';
                btnFill = new Color(36, 136, 78, 255);
                btnBorder = new Color(110, 244, 154, 255);
            } else if (this.totalCoins < item.price) {
                btnFill = new Color(76, 82, 98, 255);
                btnBorder = new Color(126, 136, 156, 255);
            }

            const actBtn = new Node('ActBtn');
            actBtn.layer = Layers.Enum.UI_2D;
            actBtn.parent = row;
            actBtn.addComponent(UITransform).setContentSize(134, 46);
            actBtn.setPosition(265, 0, 0);
            const bg = actBtn.addComponent(Graphics);
            bg.fillColor = btnFill;
            bg.strokeColor = btnBorder;
            bg.lineWidth = 2;
            bg.roundRect(-67, -23, 134, 46, 6);
            bg.fill();
            bg.stroke();

            this.createLabel('ActTxt', btnText, 19, new Color(255, 255, 255, 255), actBtn, true, 2);

            this.bindButton(actBtn, () => this.onShopItemClick(item));
        });
    }

    private onShopItemClick(item: ShopItemDef): void {
        const owned = this.ownedItems.has(item.id);
        if (owned) {
            if (item.category === 'bullet' && item.bulletStyle) {
                this.equippedBullet = item.bulletStyle;
                this.hero.bulletStyle = this.equippedBullet;
                this.assets.playSfx('sfx_click', 0.8);
                this.saveData();
                this.rebuildShopList();
            }
            return;
        }
        if (this.totalCoins >= item.price) {
            this.totalCoins -= item.price;
            this.ownedItems.add(item.id);
            if (item.category === 'bullet' && item.bulletStyle) {
                this.equippedBullet = item.bulletStyle;
                this.hero.bulletStyle = this.equippedBullet;
            }
            this.assets.playSfx('sfx_coin', 0.95);
            this.saveData();
            this.refreshTitleCoins();
            this.rebuildShopList();
        } else {
            this.assets.playSfx('sfx_hit', 0.4);
        }
    }

    private closePopups(): void {
        this.assets.playSfx('sfx_click', 0.7);
        this.settingsPopup.active = false;
        this.shopPopup.active = false;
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

        const panel = this.assets.createSpriteNode('GoPanel', 'ui_panel', this.gameOverOverlay, 600, 440);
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

    private refreshHud(): void {
        const dist = Math.floor(this.distanceMeters);
        const s = String(dist);
        const pad = s.length < 4 ? ('0000' + s).slice(-4) : s;
        this.distLabel.string = `${pad}m`;
        this.bestLabel.string = `BEST ${Math.max(this.bestDistance, dist)}m`;
        this.coinLabel.string = `${this.runCoins}`;

        const buffs: string[] = [];
        if (this.hero.hasShield) buffs.push('🛡 护盾已激活');
        if (this.hero.magnetTimer > 0) buffs.push(`🧲 吸金磁铁 ${Math.ceil(this.hero.magnetTimer)}s`);
        this.buffLabel.string = buffs.join('   ');
    }

    private triggerShake(duration: number, intensity: number): void {
        this.shakeTimer = Math.max(this.shakeTimer, duration);
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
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
        dim.getComponent(UITransform)!.setContentSize(2400, 1200);
        const g = dim.addComponent(Graphics);
        g.fillColor = new Color(10, 14, 24, alpha);
        g.rect(-1200, -600, 2400, 1200);
        g.fill();
        dim.on(Node.EventType.TOUCH_START, (ev: EventTouch) => {
            ev.propagationStopped = true;
        });
        dim.on(Node.EventType.TOUCH_END, (ev: EventTouch) => {
            ev.propagationStopped = true;
        });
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
            const ownedRaw = sys.localStorage.getItem(GameConfig.KEY_OWNED_ITEMS);
            const bulletRaw = sys.localStorage.getItem(GameConfig.KEY_EQUIP_BULLET);

            this.bestDistance = best ? parseInt(best, 10) || 0 : 0;
            this.totalCoins = coins ? parseInt(coins, 10) || 0 : 0;
            this.sfxEnabled = sfx === null ? true : sfx !== '0';

            if (ownedRaw) {
                const arr = JSON.parse(ownedRaw);
                if (Array.isArray(arr)) {
                    this.ownedItems = new Set<string>(['bullet_classic', ...arr]);
                }
            }
            if (bulletRaw === 'classic' || bulletRaw === 'plasma' || bulletRaw === 'rainbow') {
                this.equippedBullet = bulletRaw;
            }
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
            sys.localStorage.setItem(GameConfig.KEY_OWNED_ITEMS, JSON.stringify(Array.from(this.ownedItems)));
            sys.localStorage.setItem(GameConfig.KEY_EQUIP_BULLET, this.equippedBullet);
        } catch {
            // ignore storage errors
        }
    }
}
