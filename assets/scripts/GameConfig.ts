export type BulletStyle = 'classic' | 'plasma' | 'rainbow';

export interface ShopItemDef {
    id: string;
    name: string;
    desc: string;
    price: number;
    category: 'bullet' | 'perk';
    bulletStyle?: BulletStyle;
    icon: string;
}

export const SHOP_ITEMS: ShopItemDef[] = [
    {
        id: 'bullet_classic',
        name: '经典机枪喷气',
        desc: '原味黄橙机枪弹幕，高射速火光四溅',
        price: 0,
        category: 'bullet',
        bulletStyle: 'classic',
        icon: 'bullet',
    },
    {
        id: 'bullet_plasma',
        name: '等离子蓝焰弹',
        desc: '科幻青蓝色高能等离子束，打击感拉满',
        price: 120,
        category: 'bullet',
        bulletStyle: 'plasma',
        icon: 'powerup_shield',
    },
    {
        id: 'bullet_rainbow',
        name: '炫彩霓虹弹幕',
        desc: '发射彩虹粒子流，实验室最靓的仔',
        price: 260,
        category: 'bullet',
        bulletStyle: 'rainbow',
        icon: 'coin_0',
    },
    {
        id: 'perk_shield',
        name: '开局能量护盾',
        desc: '解锁后每局破墙开局自动装备护盾（免死1次）',
        price: 180,
        category: 'perk',
        icon: 'powerup_shield',
    },
    {
        id: 'perk_magnet',
        name: '开局吸金磁铁',
        desc: '解锁后每局开局自带 10 秒强力吸金磁铁',
        price: 220,
        category: 'perk',
        icon: 'powerup_magnet',
    },
];

export const GameConfig = {
    // Design resolution (16:9 landscape)
    DESIGN_W: 1280,
    DESIGN_H: 720,
    HALF_W: 640,
    HALF_H: 360,

    // Vertical playable corridor (matches bg_floor_ceiling.png: top 64px, bottom 80px)
    FLOOR_Y: -280,
    CEILING_Y: 296,

    // Hero positioning & hitbox
    HERO_X: -360,
    HERO_HALF_H: 50,
    HERO_MIN_Y: -228, // feet resting cleanly on yellow hazard floor
    HERO_MAX_Y: 246,  // head cleanly under ceiling girder
    HERO_HIT_RADIUS: 25, // forgiving arcade hitbox around torso

    // Classic Jetpack Joyride tuned physics
    GRAVITY: -2150,
    THRUST_ACCEL: 4400, // net upward accel = +2250 px/s^2
    MAX_RISE_SPEED: 660,
    MAX_FALL_SPEED: -760,

    // Progression & speed curve
    BASE_SPEED: 380,
    MAX_SPEED: 820,
    SPEED_RAMP_PER_SEC: 4.8,
    PIXELS_PER_METER: 42,

    // Powerup durations
    MAGNET_DURATION: 10.0,
    MAGNET_RADIUS: 280,
    INVULN_AFTER_SHIELD: 1.4,

    // Local storage keys (persisted offline on HarmonyOS & Web)
    KEY_BEST_DIST: 'jetpack_runner_best_dist_v1',
    KEY_TOTAL_COINS: 'jetpack_runner_total_coins_v1',
    KEY_SFX_ENABLED: 'jetpack_runner_sfx_v1',
    KEY_OWNED_ITEMS: 'jetpack_runner_owned_v1',
    KEY_EQUIP_BULLET: 'jetpack_runner_bullet_v1',
};

/**
 * Coin formation templates: arrays of [col, row] offsets (grid cell = 50px).
 */
export const COIN_PATTERNS: Array<Array<[number, number]>> = [
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]],
    [
        [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
        [0, 1], [1, 1], [2, 1], [3, 1], [4, 1],
    ],
    [
        [0, 0], [1, 1], [2, 2], [3, 2], [4, 1], [5, 0], [6, -1], [7, -1], [8, 0],
    ],
    [
        [0, 2], [1, 1], [2, 0], [1, -1], [0, -2],
        [2, 2], [3, 1], [4, 0], [3, -1], [2, -2],
    ],
    [
        [2, 2],
        [1, 1], [2, 1], [3, 1],
        [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
        [1, -1], [2, -1], [3, -1],
        [2, -2],
    ],
    [
        [0, -2], [1, -2],
        [2, -1], [3, -1],
        [4, 0], [5, 0],
        [6, 1], [7, 1],
    ],
];
