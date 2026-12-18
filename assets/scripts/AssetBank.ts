import {
    AudioClip,
    AudioSource,
    Color,
    Layers,
    Node,
    resources,
    Sprite,
    SpriteFrame,
    Texture2D,
    UITransform,
} from 'cc';
import { NPC_SPRITE_MANIFEST, SKIN_VEHICLE_MANIFEST } from './HeroSkinRegistry';

const SPRITE_MANIFEST: Record<string, string> = {
    // Parallax backgrounds (10 fully redrawn pixel-art scenes, switching every 1km)
    bg_far_lab: 'art/backgrounds/bg_far_lab',
    bg_mid_pipes: 'art/backgrounds/bg_mid_pipes',
    bg_floor_ceiling: 'art/backgrounds/bg_floor_ceiling',
    bg_far_botany: 'art/backgrounds/bg_far_botany',
    bg_mid_botany: 'art/backgrounds/bg_mid_botany',
    bg_floor_botany: 'art/backgrounds/bg_floor_botany',
    bg_far_mine: 'art/backgrounds/bg_far_mine',
    bg_mid_mine: 'art/backgrounds/bg_mid_mine',
    bg_floor_mine: 'art/backgrounds/bg_floor_mine',
    bg_far_desert: 'art/backgrounds/bg_far_desert',
    bg_mid_desert: 'art/backgrounds/bg_mid_desert',
    bg_floor_desert: 'art/backgrounds/bg_floor_desert',
    bg_far_island: 'art/backgrounds/bg_far_island',
    bg_mid_island: 'art/backgrounds/bg_mid_island',
    bg_floor_island: 'art/backgrounds/bg_floor_island',
    bg_far_ocean: 'art/backgrounds/bg_far_ocean',
    bg_mid_ocean: 'art/backgrounds/bg_mid_ocean',
    bg_floor_ocean: 'art/backgrounds/bg_floor_ocean',
    bg_far_warehouse: 'art/backgrounds/bg_far_warehouse',
    bg_mid_warehouse: 'art/backgrounds/bg_mid_warehouse',
    bg_floor_warehouse: 'art/backgrounds/bg_floor_warehouse',
    bg_far_reactor: 'art/backgrounds/bg_far_reactor',
    bg_mid_reactor: 'art/backgrounds/bg_mid_reactor',
    bg_floor_reactor: 'art/backgrounds/bg_floor_reactor',
    bg_far_cryo: 'art/backgrounds/bg_far_cryo',
    bg_mid_cryo: 'art/backgrounds/bg_mid_cryo',
    bg_floor_cryo: 'art/backgrounds/bg_floor_cryo',
    bg_far_space: 'art/backgrounds/bg_far_space',
    bg_mid_space: 'art/backgrounds/bg_mid_space',
    bg_floor_space: 'art/backgrounds/bg_floor_space',
    // Hero & Handheld Magnet
    hero_run_0: 'art/sprites/hero_run_0',
    hero_run_1: 'art/sprites/hero_run_1',
    hero_run_2: 'art/sprites/hero_run_2',
    hero_run_3: 'art/sprites/hero_run_3',
    hero_fly_0: 'art/sprites/hero_fly_0',
    hero_fly_1: 'art/sprites/hero_fly_1',
    hero_fall: 'art/sprites/hero_fall',
    hero_hit: 'art/sprites/hero_hit',
    hero_down: 'art/sprites/hero_down',
    hand_magnet_0: 'art/sprites/hand_magnet_0',
    hand_magnet_1: 'art/sprites/hand_magnet_1',
    // Shop Hero Skins: DeepSeek Q-Chibi & Qwen Q-Chibi
    hero_ds_run_0: 'art/sprites/hero_ds_run_0',
    hero_ds_run_1: 'art/sprites/hero_ds_run_1',
    hero_ds_run_2: 'art/sprites/hero_ds_run_2',
    hero_ds_run_3: 'art/sprites/hero_ds_run_3',
    hero_ds_fly_0: 'art/sprites/hero_ds_fly_0',
    hero_ds_fly_1: 'art/sprites/hero_ds_fly_1',
    hero_ds_fall: 'art/sprites/hero_ds_fall',
    hero_ds_hit: 'art/sprites/hero_ds_hit',
    hero_ds_down: 'art/sprites/hero_ds_down',
    hero_qw_run_0: 'art/sprites/hero_qw_run_0',
    hero_qw_run_1: 'art/sprites/hero_qw_run_1',
    hero_qw_run_2: 'art/sprites/hero_qw_run_2',
    hero_qw_run_3: 'art/sprites/hero_qw_run_3',
    hero_qw_fly_0: 'art/sprites/hero_qw_fly_0',
    hero_qw_fly_1: 'art/sprites/hero_qw_fly_1',
    hero_qw_fall: 'art/sprites/hero_qw_fall',
    hero_qw_hit: 'art/sprites/hero_qw_hit',
    hero_qw_down: 'art/sprites/hero_qw_down',
    // Dedicated per-skin HD poses, powerup poses & integrated vehicle art (auto-registered from HeroSkinRegistry)
    ...SKIN_VEHICLE_MANIFEST,
    // 3 HD Lab NPC archetypes (Professor, Intern, Technician)
    ...NPC_SPRITE_MANIFEST,
    // Legacy/shared fallback vehicle frames (used only while a skin's integrated AI art is pending)
    mech_walk_0: 'art/sprites/mech_walk_0',
    mech_walk_1: 'art/sprites/mech_walk_1',
    mech_fly_0: 'art/sprites/mech_fly_0',
    mech_fly_1: 'art/sprites/mech_fly_1',
    grav_run_0: 'art/sprites/grav_run_0',
    grav_run_1: 'art/sprites/grav_run_1',
    grav_flip_0: 'art/sprites/grav_flip_0',
    grav_flip_1: 'art/sprites/grav_flip_1',
    veh_bike_0: 'art/sprites/veh_bike_0',
    veh_bike_1: 'art/sprites/veh_bike_1',
    veh_bike_jump: 'art/sprites/veh_bike_jump',
    veh_truck_0: 'art/sprites/veh_truck_0',
    veh_truck_1: 'art/sprites/veh_truck_1',
    veh_truck_jump: 'art/sprites/veh_truck_jump',
    veh_dragon_0: 'art/sprites/veh_dragon_0',
    veh_dragon_1: 'art/sprites/veh_dragon_1',
    // NPC: calm walk, panic run, KO down
    scientist_walk_0: 'art/sprites/scientist_walk_0',
    scientist_walk_1: 'art/sprites/scientist_walk_1',
    scientist_walk_2: 'art/sprites/scientist_walk_2',
    scientist_walk_3: 'art/sprites/scientist_walk_3',
    scientist_run_0: 'art/sprites/scientist_run_0',
    scientist_run_1: 'art/sprites/scientist_run_1',
    scientist_down: 'art/sprites/scientist_down',
    // Obstacles & Intro Wall
    lab_wall_intact: 'art/sprites/lab_wall_intact',
    lab_wall_broken: 'art/sprites/lab_wall_broken',
    zapper_0: 'art/sprites/zapper_0',
    zapper_1: 'art/sprites/zapper_1',
    missile_0: 'art/sprites/missile_0',
    missile_1: 'art/sprites/missile_1',
    warning_alert: 'art/sprites/warning_alert',
    warning_lock: 'art/sprites/warning_lock',
    laser_emitter: 'art/sprites/laser_emitter',
    laser_beam_warn: 'art/sprites/laser_beam_warn',
    laser_beam_active: 'art/sprites/laser_beam_active',
    // Items & FX
    coin_0: 'art/sprites/coin_0',
    coin_1: 'art/sprites/coin_1',
    coin_2: 'art/sprites/coin_2',
    coin_3: 'art/sprites/coin_3',
    powerup_shield: 'art/sprites/powerup_shield',
    powerup_magnet: 'art/sprites/powerup_magnet',
    powerup_timestop: 'art/sprites/powerup_timestop',
    powerup_coinrush: 'art/sprites/powerup_coinrush',
    powerup_dash: 'art/sprites/powerup_dash',
    vehicle_box: 'art/sprites/vehicle_box',
    spin_token: 'art/sprites/spin_token',
    slot_icon_question: 'art/sprites/slot_icon_question',
    slot_icon_revive: 'art/sprites/slot_icon_revive',
    slot_icon_double_coins: 'art/sprites/slot_icon_double_coins',
    slot_icon_head_start: 'art/sprites/slot_icon_head_start',
    slot_icon_bomb_small: 'art/sprites/slot_icon_bomb_small',
    slot_icon_bomb_big: 'art/sprites/slot_icon_bomb_big',
    slot_icon_bomb_nuke: 'art/sprites/slot_icon_bomb_nuke',
    slot_icon_coins_100: 'art/sprites/slot_icon_coins_100',
    slot_icon_coins_300: 'art/sprites/slot_icon_coins_300',
    slot_icon_coins_500: 'art/sprites/slot_icon_coins_500',
    slot_icon_coins_1000: 'art/sprites/slot_icon_coins_1000',
    slot_icon_extra_token: 'art/sprites/slot_icon_extra_token',
    slot_bomb_small: 'art/sprites/slot_bomb_small',
    slot_bomb_big: 'art/sprites/slot_bomb_big',
    slot_bomb_nuke: 'art/sprites/slot_bomb_nuke',
    fx_mushroom_cloud: 'art/sprites/fx_mushroom_cloud',
    fx_wind_cone_0: 'art/sprites/fx_wind_cone_0',
    fx_wind_cone_1: 'art/sprites/fx_wind_cone_1',
    fx_wind_cone_2: 'art/sprites/fx_wind_cone_2',
    fx_wind_cone_3: 'art/sprites/fx_wind_cone_3',
    fx_wind_ring: 'art/sprites/fx_wind_ring',
    fx_wind_ring_0: 'art/sprites/fx_wind_ring_0',
    fx_wind_ring_1: 'art/sprites/fx_wind_ring_1',
    fx_wind_streak: 'art/sprites/fx_wind_streak',
    fx_wind_streak_0: 'art/sprites/fx_wind_streak_0',
    fx_wind_streak_1: 'art/sprites/fx_wind_streak_1',
    bullet: 'art/sprites/bullet',
    flame_0: 'art/sprites/flame_0',
    flame_1: 'art/sprites/flame_1',
    spark_0: 'art/sprites/spark_0',
    spark_1: 'art/sprites/spark_1',
    // High-res shop jetpack FX sprites (Classic / Plasma / Rainbow / Magma)
    jet_classic_bullet_0: 'art/sprites/jet_classic_bullet_0',
    jet_classic_bullet_1: 'art/sprites/jet_classic_bullet_1',
    jet_classic_muzzle_0: 'art/sprites/jet_classic_muzzle_0',
    jet_classic_muzzle_1: 'art/sprites/jet_classic_muzzle_1',
    jet_classic_spark_0: 'art/sprites/jet_classic_spark_0',
    jet_classic_spark_1: 'art/sprites/jet_classic_spark_1',
    jet_classic_shell: 'art/sprites/jet_classic_shell',
    jet_plasma_bullet_0: 'art/sprites/jet_plasma_bullet_0',
    jet_plasma_bullet_1: 'art/sprites/jet_plasma_bullet_1',
    jet_plasma_muzzle_0: 'art/sprites/jet_plasma_muzzle_0',
    jet_plasma_muzzle_1: 'art/sprites/jet_plasma_muzzle_1',
    jet_plasma_spark_0: 'art/sprites/jet_plasma_spark_0',
    jet_plasma_spark_1: 'art/sprites/jet_plasma_spark_1',
    jet_rainbow_bullet_0: 'art/sprites/jet_rainbow_bullet_0',
    jet_rainbow_bullet_1: 'art/sprites/jet_rainbow_bullet_1',
    jet_rainbow_muzzle_0: 'art/sprites/jet_rainbow_muzzle_0',
    jet_rainbow_muzzle_1: 'art/sprites/jet_rainbow_muzzle_1',
    jet_rainbow_spark_0: 'art/sprites/jet_rainbow_spark_0',
    jet_rainbow_spark_1: 'art/sprites/jet_rainbow_spark_1',
    jet_magma_bullet_0: 'art/sprites/jet_magma_bullet_0',
    jet_magma_bullet_1: 'art/sprites/jet_magma_bullet_1',
    jet_magma_muzzle_0: 'art/sprites/jet_magma_muzzle_0',
    jet_magma_muzzle_1: 'art/sprites/jet_magma_muzzle_1',
    jet_magma_spark_0: 'art/sprites/jet_magma_spark_0',
    jet_magma_spark_1: 'art/sprites/jet_magma_spark_1',
    wall_debris_0: 'art/sprites/wall_debris_0',
    wall_debris_1: 'art/sprites/wall_debris_1',
    wall_debris_2: 'art/sprites/wall_debris_2',
    explosion_0: 'art/sprites/explosion_0',
    explosion_1: 'art/sprites/explosion_1',
    explosion_2: 'art/sprites/explosion_2',
    explosion_3: 'art/sprites/explosion_3',
    // UI
    ui_btn_play: 'art/ui/ui_btn_play',
    ui_btn_retry: 'art/ui/ui_btn_retry',
    ui_btn_pause: 'art/ui/ui_btn_pause',
    ui_btn_settings: 'art/ui/ui_btn_settings',
    ui_btn_shop: 'art/ui/ui_btn_shop',
    ui_btn_trophy: 'art/ui/ui_btn_trophy',
    ui_btn_close: 'art/ui/ui_btn_close',
    ui_panel: 'art/ui/ui_panel',
};

const AUDIO_NAMES: string[] = [
    'bgm_lab_run',
    'sfx_click',
    'sfx_coin',
    'sfx_coin_rush',
    'sfx_debris_fall',
    'sfx_electric_zap',
    'sfx_explosion',
    'sfx_green_dash',
    'sfx_green_dash_loop',
    'sfx_gun_fire',
    'sfx_hit',
    'sfx_jet_magma',
    'sfx_jet_plasma',
    'sfx_jet_rainbow',
    'sfx_laser',
    'sfx_mech_cannon',
    'sfx_mech_impact',
    'sfx_mech_thruster',
    'sfx_missile_launch',
    'sfx_missile_warn',
    'sfx_nuke_blast',
    'sfx_scientist_scream',
    'sfx_shell_ding',
    'sfx_spark_magma',
    'sfx_spark_plasma',
    'sfx_spark_rainbow',
    'sfx_spring_boing',
    'sfx_time_slow',
    'sfx_veh_bike_loop',
    'sfx_veh_bike_rev',
    'sfx_veh_dragon_roar',
    'sfx_veh_truck_roar',
    'sfx_wall_bomb',
];

/**
 * Loads all SpriteFrames and AudioClips by explicit path under assets/resources/.
 */
export class AssetBank {
    private frames: Map<string, SpriteFrame> = new Map();
    private clips: Map<string, AudioClip> = new Map();
    private nodePools: Map<string, Node[]> = new Map();
    private sfxSource: AudioSource | null = null;
    private bgmSource: AudioSource | null = null;
    private currentBgmName = '';
    private bgmWanted = false;
    private bgmTargetVolume = 0.34;
    public sfxEnabled = true;
    public bgmEnabled = true;
    public ready = false;

    public initAudio(hostNode: Node): void {
        const sfxNode = new Node('SfxAudio');
        sfxNode.parent = hostNode;
        this.sfxSource = sfxNode.addComponent(AudioSource);
        this.sfxSource.playOnAwake = false;

        const bgmNode = new Node('BgmAudio');
        bgmNode.parent = hostNode;
        this.bgmSource = bgmNode.addComponent(AudioSource);
        this.bgmSource.playOnAwake = false;
        this.bgmSource.loop = true;
        this.bgmSource.volume = this.bgmTargetVolume;
    }

    public setSfxEnabled(enabled: boolean): void {
        this.sfxEnabled = enabled;
    }

    public setBgmEnabled(enabled: boolean): void {
        this.bgmEnabled = enabled;
        if (!this.bgmSource) return;
        if (!enabled) {
            if (this.bgmSource.playing) {
                this.bgmSource.pause();
            }
        } else if (this.bgmWanted && this.currentBgmName) {
            this.playBgm(this.currentBgmName, this.bgmTargetVolume);
        }
    }

    public playBgm(name = 'bgm_lab_run', volume = 0.34): void {
        this.currentBgmName = name;
        this.bgmTargetVolume = volume;
        this.bgmWanted = true;
        if (!this.bgmEnabled || !this.bgmSource) return;
        const clip = this.clips.get(name);
        if (!clip) return;
        if (this.bgmSource.clip !== clip) {
            this.bgmSource.stop();
            this.bgmSource.clip = clip;
        }
        this.bgmSource.loop = true;
        this.bgmSource.volume = volume;
        if (!this.bgmSource.playing) {
            this.bgmSource.play();
        }
    }

    public pauseBgm(): void {
        if (this.bgmSource && this.bgmSource.playing) {
            this.bgmSource.pause();
        }
    }

    public resumeBgm(): void {
        if (!this.bgmEnabled || !this.bgmWanted || !this.bgmSource) return;
        if (this.bgmSource.clip && !this.bgmSource.playing) {
            this.bgmSource.volume = this.bgmTargetVolume;
            this.bgmSource.play();
        } else if (this.currentBgmName) {
            this.playBgm(this.currentBgmName, this.bgmTargetVolume);
        }
    }

    public stopBgm(): void {
        this.bgmWanted = false;
        if (this.bgmSource) {
            this.bgmSource.stop();
        }
    }

    public loadAll(): Promise<void> {
        const spritePromises = Object.keys(SPRITE_MANIFEST).map((key) => {
            const path = `${SPRITE_MANIFEST[key]}/spriteFrame`;
            return new Promise<void>((resolve) => {
                resources.load(path, SpriteFrame, (err, sf) => {
                    if (err || !sf) {
                        console.error(`[AssetBank] Failed to load sprite ${path}:`, err);
                        resolve();
                        return;
                    }
                    sf.packable = false;
                    if (sf.texture && sf.texture instanceof Texture2D) {
                        // Use silky-smooth LINEAR filtering for HD illustrated sprites/backgrounds (>=160px),
                        // while keeping small retro pixel icons razor-sharp with NEAREST!
                        const isHdArt =
                            sf.texture.width >= 160 ||
                            sf.texture.height >= 160 ||
                            key.indexOf('hero') === 0 ||
                            key.indexOf('skin_') === 0 ||
                            key.indexOf('npc_') === 0 ||
                            key.indexOf('scientist_') === 0 ||
                            key.indexOf('fx_wind_') === 0 ||
                            key.indexOf('wall_debris_') === 0;
                        const flt = isHdArt ? Texture2D.Filter.LINEAR : Texture2D.Filter.NEAREST;
                        sf.texture.setFilters(flt, flt);
                    }
                    this.frames.set(key, sf);
                    resolve();
                });
            });
        });

        const audioPromises = AUDIO_NAMES.map((name) => {
            const path = `audio/${name}`;
            return new Promise<void>((resolve) => {
                resources.load(path, AudioClip, (err, clip) => {
                    if (err || !clip) {
                        console.warn(`[AssetBank] Audio load warning ${path}:`, err);
                        resolve();
                        return;
                    }
                    this.clips.set(name, clip);
                    resolve();
                });
            });
        });

        return Promise.all([...spritePromises, ...audioPromises]).then(() => {
            this.ready = true;
            console.log(
                `[AssetBank] Ready: ${this.frames.size}/${Object.keys(SPRITE_MANIFEST).length} sprites, ` +
                `${this.clips.size}/${AUDIO_NAMES.length} audio clips.`
            );
        });
    }

    public getFrame(name: string): SpriteFrame | null {
        return this.frames.get(name) ?? null;
    }

    public createSpriteNode(
        nodeName: string,
        frameName: string,
        parent: Node,
        width?: number,
        height?: number
    ): Node {
        const node = new Node(nodeName);
        node.layer = Layers.Enum.UI_2D;
        node.parent = parent;
        const ui = node.addComponent(UITransform);
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.trim = false;
        const sf = this.getFrame(frameName);
        if (sf) {
            sp.spriteFrame = sf;
            const orig = sf.originalSize;
            ui.setContentSize(width ?? orig.width, height ?? orig.height);
        } else {
            ui.setContentSize(width ?? 64, height ?? 64);
        }
        return node;
    }

    public acquireSpriteNode(
        poolKey: string,
        nodeName: string,
        frameName: string,
        parent: Node,
        width?: number,
        height?: number
    ): Node {
        const pool = this.nodePools.get(poolKey);
        while (pool && pool.length > 0) {
            const recycled = pool.pop()!;
            if (!recycled || !recycled.isValid) continue;
            recycled.name = nodeName;
            recycled.parent = parent;
            recycled.active = true;
            recycled.setScale(1, 1, 1);
            recycled.setRotationFromEuler(0, 0, 0);
            const ui = recycled.getComponent(UITransform) ?? recycled.addComponent(UITransform);
            const sp = recycled.getComponent(Sprite) ?? recycled.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.trim = false;
            sp.color = Color.WHITE;
            const sf = this.getFrame(frameName);
            if (sf) {
                sp.spriteFrame = sf;
                const orig = sf.originalSize;
                ui.setContentSize(width ?? orig.width, height ?? orig.height);
            } else {
                ui.setContentSize(width ?? 64, height ?? 64);
            }
            return recycled;
        }
        return this.createSpriteNode(nodeName, frameName, parent, width, height);
    }

    public releaseSpriteNode(poolKey: string, node: Node | null | undefined, maxPoolSize = 128): void {
        if (!node || !node.isValid) return;
        let pool = this.nodePools.get(poolKey);
        if (!pool) {
            pool = [];
            this.nodePools.set(poolKey, pool);
        }
        if (pool.length < maxPoolSize) {
            node.active = false;
            node.removeFromParent();
            pool.push(node);
        } else {
            node.destroy();
        }
    }

    public clearPools(): void {
        this.nodePools.forEach((pool) => {
            for (const n of pool) {
                if (n && n.isValid) n.destroy();
            }
        });
        this.nodePools.clear();
    }

    public playSfx(name: string, volume = 0.7): void {
        if (!this.sfxEnabled || !this.sfxSource) return;
        const clip = this.clips.get(name);
        if (clip) {
            this.sfxSource.playOneShot(clip, volume);
        }
    }
}
