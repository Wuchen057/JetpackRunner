import {
    AudioClip,
    AudioSource,
    Layers,
    Node,
    resources,
    Sprite,
    SpriteFrame,
    Texture2D,
    UITransform,
} from 'cc';

const SPRITE_MANIFEST: Record<string, string> = {
    // Parallax backgrounds
    bg_far_lab: 'art/backgrounds/bg_far_lab',
    bg_mid_pipes: 'art/backgrounds/bg_mid_pipes',
    bg_floor_ceiling: 'art/backgrounds/bg_floor_ceiling',
    // Hero
    hero_run_0: 'art/sprites/hero_run_0',
    hero_run_1: 'art/sprites/hero_run_1',
    hero_run_2: 'art/sprites/hero_run_2',
    hero_run_3: 'art/sprites/hero_run_3',
    hero_fly_0: 'art/sprites/hero_fly_0',
    hero_fly_1: 'art/sprites/hero_fly_1',
    hero_fall: 'art/sprites/hero_fall',
    hero_hit: 'art/sprites/hero_hit',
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
    vehicle_box: 'art/sprites/vehicle_box',
    bullet: 'art/sprites/bullet',
    flame_0: 'art/sprites/flame_0',
    flame_1: 'art/sprites/flame_1',
    spark_0: 'art/sprites/spark_0',
    spark_1: 'art/sprites/spark_1',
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
    ui_btn_close: 'art/ui/ui_btn_close',
    ui_panel: 'art/ui/ui_panel',
};

const AUDIO_NAMES: string[] = [
    'sfx_click',
    'sfx_coin',
    'sfx_debris_fall',
    'sfx_electric_zap',
    'sfx_explosion',
    'sfx_gun_fire',
    'sfx_hit',
    'sfx_jet_plasma',
    'sfx_jet_rainbow',
    'sfx_laser',
    'sfx_missile_launch',
    'sfx_missile_warn',
    'sfx_scientist_scream',
    'sfx_shell_ding',
    'sfx_spark_plasma',
    'sfx_wall_bomb',
];

/**
 * Loads all SpriteFrames and AudioClips by explicit path under assets/resources/.
 */
export class AssetBank {
    private frames: Map<string, SpriteFrame> = new Map();
    private clips: Map<string, AudioClip> = new Map();
    private sfxSource: AudioSource | null = null;
    public sfxEnabled = true;
    public ready = false;

    public initAudio(hostNode: Node): void {
        const sfxNode = new Node('SfxAudio');
        sfxNode.parent = hostNode;
        this.sfxSource = sfxNode.addComponent(AudioSource);
        this.sfxSource.playOnAwake = false;
    }

    public setSfxEnabled(enabled: boolean): void {
        this.sfxEnabled = enabled;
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
                        sf.texture.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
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

    public playSfx(name: string, volume = 0.7): void {
        if (!this.sfxEnabled || !this.sfxSource) return;
        const clip = this.clips.get(name);
        if (clip) {
            this.sfxSource.playOneShot(clip, volume);
        }
    }
}
