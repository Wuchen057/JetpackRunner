import { sys, view } from 'cc';

export type BulletStyle = 'classic' | 'plasma' | 'rainbow' | 'magma';
export type HeroSkinId = 'classic' | 'deepseek' | 'qwen';
export type VehicleType = 'none' | 'gravity' | 'mech' | 'boots' | 'bike' | 'truck' | 'dragon';
export type PowerupKind = 'shield' | 'magnet' | 'timestop' | 'coinrush' | 'dash';
export type SlotPrizeId =
    | 'revive'
    | 'double_coins'
    | 'head_start'
    | 'bomb_small'
    | 'bomb_big'
    | 'bomb_nuke'
    | 'coins_100'
    | 'coins_300'
    | 'coins_500'
    | 'coins_1000'
    | 'extra_token';
export type UpgradeId = 'shield' | 'magnet' | 'luck' | 'greed';
export type ConsumableId = 'head_start' | 'bonus_token' | 'auto_revive';

export interface HeroSkinDef {
    id: string;
    skinId: HeroSkinId;
    name: string;
    desc: string;
    price: number;
    icon: string;
}

export interface ViewportMetrics {
    width: number;
    height: number;
    halfW: number;
    halfH: number;
    safeLeft: number;
    safeRight: number;
    safeTop: number;
    safeBottom: number;
}

export interface ShopItemDef {
    id: string;
    name: string;
    desc: string;
    price: number;
    category: 'bullet';
    bulletStyle: BulletStyle;
    icon: string;
}

export interface UpgradeDef {
    id: UpgradeId;
    name: string;
    icon: string;
    maxLevel: number;
    prices: number[];
    descByLevel: (level: number) => string;
}

export interface ConsumableDef {
    id: ConsumableId;
    name: string;
    desc: string;
    price: number;
    icon: string;
}

export type AchievementCategory = 'distance' | 'scientist' | 'token';

export interface AchievementDef {
    id: string;
    category: AchievementCategory;
    name: string;
    desc: string;
    target: number;
    rewardCoins: number;
    icon: string;
}

export interface LabSectorDef {
    name: string;
    farFrame: string;
    midFrame: string;
    floorFrame: string;
}

export const VEHICLE_META: Record<Exclude<VehicleType, 'none'>, { name: string; hudHint: string; color: [number, number, number] }> = {
    gravity: {
        name: '重力反转服',
        hudHint: '⚡ 重力服(轻点反转)',
        color: [186, 128, 255],
    },
    mech: {
        name: '重型机甲',
        hudHint: '🤖 重型机甲(喷射重炮)',
        color: [255, 166, 72],
    },
    boots: {
        name: '弹跳飞靴',
        hudHint: '🦘 弹跳飞靴(点击跳跃)',
        color: [96, 250, 178],
    },
    bike: {
        name: '凶猛机车',
        hudHint: '🏍 凶猛机车(接地点击跳跃)',
        color: [255, 86, 76],
    },
    truck: {
        name: '怪兽卡车',
        hudHint: '🚛 怪兽卡车(接地点击跳跃)',
        color: [74, 232, 168],
    },
    dragon: {
        name: '无敌飞龙',
        hudHint: '🐉 无敌飞龙(按住上升/松开下降)',
        color: [255, 206, 72],
    },
};

export const LAB_SECTORS: LabSectorDef[] = [
    {
        name: '核心实验室',
        farFrame: 'bg_far_lab',
        midFrame: 'bg_mid_pipes',
        floorFrame: 'bg_floor_ceiling',
    },
    {
        name: '植物培养实验室',
        farFrame: 'bg_far_botany',
        midFrame: 'bg_mid_botany',
        floorFrame: 'bg_floor_botany',
    },
    {
        name: '地下矿洞',
        farFrame: 'bg_far_mine',
        midFrame: 'bg_mid_mine',
        floorFrame: 'bg_floor_mine',
    },
    {
        name: '沙漠场景实验室',
        farFrame: 'bg_far_desert',
        midFrame: 'bg_mid_desert',
        floorFrame: 'bg_floor_desert',
    },
    {
        name: '海岛场景实验室',
        farFrame: 'bg_far_island',
        midFrame: 'bg_mid_island',
        floorFrame: 'bg_floor_island',
    },
    {
        name: '海底场景实验室',
        farFrame: 'bg_far_ocean',
        midFrame: 'bg_mid_ocean',
        floorFrame: 'bg_floor_ocean',
    },
    {
        name: '实验室仓库',
        farFrame: 'bg_far_warehouse',
        midFrame: 'bg_mid_warehouse',
        floorFrame: 'bg_floor_warehouse',
    },
    {
        name: '聚变反应堆',
        farFrame: 'bg_far_reactor',
        midFrame: 'bg_mid_reactor',
        floorFrame: 'bg_floor_reactor',
    },
    {
        name: '极寒低温库',
        farFrame: 'bg_far_cryo',
        midFrame: 'bg_mid_cryo',
        floorFrame: 'bg_floor_cryo',
    },
    {
        name: '深空观测廊',
        farFrame: 'bg_far_space',
        midFrame: 'bg_mid_space',
        floorFrame: 'bg_floor_space',
    },
];

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
    // Distance milestones (1km, 2km, 4km, 8km, 16km, 32km)
    { id: 'dist_1k', category: 'distance', name: '千米先驱', desc: '单局飞行距离首次达到 1km', target: 1000, rewardCoins: 150, icon: 'flame_0' },
    { id: 'dist_2k', category: 'distance', name: '超音速逃亡', desc: '单局飞行距离首次达到 2km', target: 2000, rewardCoins: 260, icon: 'flame_0' },
    { id: 'dist_4k', category: 'distance', name: '实验室传说', desc: '单局飞行距离首次达到 4km', target: 4000, rewardCoins: 420, icon: 'flame_1' },
    { id: 'dist_8k', category: 'distance', name: '穿梭奇点', desc: '单局飞行距离首次达到 8km', target: 8000, rewardCoins: 750, icon: 'flame_1' },
    { id: 'dist_16k', category: 'distance', name: '星际越狱王', desc: '单局飞行距离首次达到 16km', target: 16000, rewardCoins: 1400, icon: 'powerup_shield' },
    { id: 'dist_32k', category: 'distance', name: '喷气之神', desc: '单局飞行距离首次达到 32km', target: 32000, rewardCoins: 2800, icon: 'powerup_shield' },

    // Cumulative scientist knockdowns (1, 10, 30, 50, 100)
    { id: 'sci_1', category: 'scientist', name: '初试锋芒', desc: '累计击倒 1 名科学家', target: 1, rewardCoins: 50, icon: 'scientist_down' },
    { id: 'sci_10', category: 'scientist', name: '实验室麻烦精', desc: '累计击倒 10 名科学家', target: 10, rewardCoins: 120, icon: 'scientist_down' },
    { id: 'sci_30', category: 'scientist', name: '科学克星', desc: '累计击倒 30 名科学家', target: 30, rewardCoins: 260, icon: 'scientist_down' },
    { id: 'sci_50', category: 'scientist', name: '混乱制造者', desc: '累计击倒 50 名科学家', target: 50, rewardCoins: 480, icon: 'scientist_down' },
    { id: 'sci_100', category: 'scientist', name: '科研终结者', desc: '累计击倒 100 名科学家', target: 100, rewardCoins: 950, icon: 'scientist_down' },
    { id: 'sci_300', category: 'scientist', name: '实验室噩梦', desc: '累计击倒 300 名科学家', target: 300, rewardCoins: 1600, icon: 'scientist_down' },
    { id: 'sci_600', category: 'scientist', name: '科研克星', desc: '累计击倒 600 名科学家', target: 600, rewardCoins: 2400, icon: 'scientist_down' },
    { id: 'sci_1000', category: 'scientist', name: '千人斩', desc: '累计击倒 1000 名科学家', target: 1000, rewardCoins: 3600, icon: 'scientist_down' },
    { id: 'sci_2000', category: 'scientist', name: '秩序粉碎者', desc: '累计击倒 2000 名科学家', target: 2000, rewardCoins: 5500, icon: 'scientist_down' },
    { id: 'sci_5000', category: 'scientist', name: '传奇破坏王', desc: '累计击倒 5000 名科学家', target: 5000, rewardCoins: 9000, icon: 'scientist_down' },
    { id: 'sci_10000', category: 'scientist', name: '万名终结者', desc: '累计击倒 10000 名科学家', target: 10000, rewardCoins: 15000, icon: 'scientist_down' },

    // Cumulative lucky spin tokens collected (1, 10, 30, 50, 100)
    { id: 'tok_1', category: 'token', name: '初尝好运', desc: '累计获取 1 枚幸运代币', target: 1, rewardCoins: 60, icon: 'coin_0' },
    { id: 'tok_10', category: 'token', name: '幸运常客', desc: '累计获取 10 枚幸运代币', target: 10, rewardCoins: 180, icon: 'coin_0' },
    { id: 'tok_30', category: 'token', name: '天选之子', desc: '累计获取 30 枚幸运代币', target: 30, rewardCoins: 380, icon: 'coin_0' },
    { id: 'tok_50', category: 'token', name: '赌场大亨', desc: '累计获取 50 枚幸运代币', target: 50, rewardCoins: 680, icon: 'coin_0' },
    { id: 'tok_100', category: 'token', name: '欧皇降临', desc: '累计获取 100 枚幸运代币', target: 100, rewardCoins: 1350, icon: 'coin_0' },
];

export const HERO_SKIN_ITEMS: HeroSkinDef[] = [
    {
        id: 'skin_classic',
        skinId: 'classic',
        name: '喷气特工（高清重制）',
        desc: '经典护目镜西装特工，全面高清重绘，自带热血冒险气场',
        price: 0,
        icon: 'hero_run_0',
    },
    {
        id: 'skin_deepseek',
        skinId: 'deepseek',
        name: 'DeepSeek 大肥鱼 Q版',
        desc: '蓝发鲸鱼耳女仆装与俏皮鲸尾，呆毛飘逸灵动穿梭实验室',
        price: 0,
        icon: 'hero_ds_run_0',
    },
    {
        id: 'skin_qwen',
        skinId: 'qwen',
        name: '千问 Q版',
        desc: '蓝紫贝雷帽与国风广袖裙装，佩戴千问徽章优雅御空飞行',
        price: 0,
        icon: 'hero_qw_run_0',
    },
];

export const SHOP_ITEMS: ShopItemDef[] = [
    {
        id: 'bullet_classic',
        name: '经典机枪喷气',
        desc: '高清黄金机枪弹幕与黄铜抛壳，高射速火光四溅',
        price: 0,
        category: 'bullet',
        bulletStyle: 'classic',
        icon: 'jet_classic_bullet_0',
    },
    {
        id: 'bullet_plasma',
        name: '等离子蓝焰弹',
        desc: '高能电弧青蓝等离子光枪，附带离子脉冲与电击特效',
        price: 0,
        category: 'bullet',
        bulletStyle: 'plasma',
        icon: 'jet_plasma_bullet_0',
    },
    {
        id: 'bullet_rainbow',
        name: '炫彩霓虹弹幕',
        desc: '五彩棱镜霓虹星芒射线，附带闪耀晶芒与合成器音效',
        price: 0,
        category: 'bullet',
        bulletStyle: 'rainbow',
        icon: 'jet_rainbow_bullet_0',
    },
    {
        id: 'bullet_magma',
        name: '烈焰熔岩弹',
        desc: '炽热重型火山熔岩火球，伴随轰鸣喷焰与岩浆飞溅',
        price: 0,
        category: 'bullet',
        bulletStyle: 'magma',
        icon: 'jet_magma_bullet_0',
    },
];

export const UPGRADE_DEFS: UpgradeDef[] = [
    {
        id: 'shield',
        name: '护盾核心',
        icon: 'powerup_shield',
        maxLevel: 5,
        prices: [0, 0, 0, 0, 0],
        descByLevel: (lv) =>
            lv <= 0
                ? 'Lv.1解锁开局自带护盾；满级破盾无敌高达 2.6 秒'
                : `已解锁开局护盾 | 破盾无敌 ${(1.4 + (lv - 1) * 0.3).toFixed(1)}s`,
    },
    {
        id: 'magnet',
        name: '超导磁铁',
        icon: 'powerup_magnet',
        maxLevel: 5,
        prices: [0, 0, 0, 0, 0],
        descByLevel: (lv) =>
            lv <= 0
                ? 'Lv.1解锁开局磁铁(20s)；满级持续 28s 且半径 400px'
                : `开局磁铁 ${20 + (lv - 1) * 2}s | 吸附半径 ${280 + (lv - 1) * 30}px`,
    },
    {
        id: 'luck',
        name: '推进增压',
        icon: 'vehicle_box',
        maxLevel: 5,
        prices: [0, 0, 0, 0, 0],
        descByLevel: (lv) =>
            lv <= 0
                ? '提升护盾/磁铁道具刷新率，并加快开局超级冲刺速度'
                : `道具刷新 +${lv * 10}% | 冲刺速度 +${lv * 60}px/s`,
    },
    {
        id: 'greed',
        name: '金币增幅',
        icon: 'coin_0',
        maxLevel: 5,
        prices: [0, 0, 0, 0, 0],
        descByLevel: (lv) =>
            lv <= 0
                ? '提升阵型 PERFECT 全清奖金与结算金币额外分成'
                : `PERFECT 奖金 +${10 + lv * 4} | 结算金币 +${lv * 10}%`,
    },
];

export const CONSUMABLE_DEFS: ConsumableDef[] = [
    {
        id: 'head_start',
        name: '超级冲刺芯片',
        desc: '下局破墙后自动无敌极速冲刺 400m（可按屏幕调整高度）',
        price: 0,
        icon: 'flame_0',
    },
    {
        id: 'bonus_token',
        name: '幸运代币包',
        desc: '下局开局自带 +1 枚幸运代币，结算必抽老虎机',
        price: 0,
        icon: 'coin_0',
    },
    {
        id: 'auto_revive',
        name: '紧急复活芯片',
        desc: '下局遭遇致命撞击时自动触发 1 次爆破复活并清屏',
        price: 0,
        icon: 'powerup_shield',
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
    HERO_MIN_Y: -222, // feet resting cleanly on yellow hazard floor
    HERO_MAX_Y: 242,  // head cleanly under ceiling girder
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

    // Powerup & vehicle durations (20s for shield, magnet, timestop & all vehicles; 10s for coinrush!)
    SHIELD_DURATION: 20.0,
    VEHICLE_DURATION: 20.0,
    MAGNET_DURATION: 20.0,
    TIMESTOP_DURATION: 20.0,
    COINRUSH_DURATION: 10.0,
    GREEN_DASH_DIST: 200,
    GREEN_DASH_SPEED: 1360,
    FAST_VEHICLE_SPEED_MULT: 1.2,  // 1.2x speed multiplier for Bike, Monster Truck & Flying Dragon!
    MAGNET_RADIUS: 280,
    INVULN_AFTER_SHIELD: 1.4,
    PERFECT_WAVE_BONUS: 10,
    SECTOR_DISTANCE_STEP: 1000, // Switch redrawn background every 1km
    VEHICLE_FIRST_DIST: 25,     // First vehicle box appears right after opening breach for instant playtesting!
    VEHICLE_INTERVAL_DIST: 180, // Subsequent vehicle boxes every 180m when on foot
    TOKEN_FIRST_DIST: 1000,     // First spin token at 1km
    TOKEN_INTERVAL_DIST: 500,   // Then every 500m
    TIMESTOP_UNLOCK_DIST: 2000, // Time-Stop Chip unlocks after 2km
    HEAD_START_BASE_DIST: 400,  // Next-run head start distance = 400m
    HEAD_START_SPEED: 1380,
    MAX_REVIVES_PER_RUN: 2,

    // Local storage keys (persisted offline on HarmonyOS & Web)
    KEY_BEST_DIST: 'jetpack_runner_best_dist_v1',
    KEY_TOTAL_COINS: 'jetpack_runner_total_coins_v1',
    KEY_SFX_ENABLED: 'jetpack_runner_sfx_v1',
    KEY_BGM_ENABLED: 'jetpack_runner_bgm_v1',
    KEY_HAPTIC_ENABLED: 'jetpack_runner_haptic_v1',
    KEY_OWNED_ITEMS: 'jetpack_runner_owned_v1',
    KEY_EQUIP_BULLET: 'jetpack_runner_bullet_v1',
    KEY_EQUIP_HERO_SKIN: 'jetpack_runner_skin_v1',
    KEY_UPGRADES: 'jetpack_runner_upgrades_v1',
    KEY_CONSUMABLES: 'jetpack_runner_consumables_v1',
    KEY_ACHIEVEMENTS: 'jetpack_runner_achievements_v1',
};

/**
 * Computes current visible viewport dimensions and safe-area insets in design-space coordinates.
 * Handles 16:9 standard displays, 20:9/21:9 ultra-wide HarmonyOS phones, and foldable devices.
 */
export function computeViewportMetrics(): ViewportMetrics {
    const vis = view.getVisibleSize();
    const width = vis && vis.width > 0 ? vis.width : GameConfig.DESIGN_W;
    const height = vis && vis.height > 0 ? vis.height : GameConfig.DESIGN_H;

    let safeLeft = 0;
    let safeRight = 0;
    let safeTop = 0;
    let safeBottom = 0;

    try {
        const safe = sys.getSafeAreaRect();
        if (safe && safe.width > 0 && safe.height > 0) {
            const maxInsetX = width * 0.2;
            const maxInsetY = height * 0.2;
            safeLeft = Math.max(0, Math.min(maxInsetX, safe.x));
            safeRight = Math.max(0, Math.min(maxInsetX, width - (safe.x + safe.width)));
            safeBottom = Math.max(0, Math.min(maxInsetY, safe.y));
            safeTop = Math.max(0, Math.min(maxInsetY, height - (safe.y + safe.height)));
        }
    } catch {
        // Fallback to zero safe-area insets on platforms where safe area is unavailable
    }

    return {
        width,
        height,
        halfW: width * 0.5,
        halfH: height * 0.5,
        safeLeft,
        safeRight,
        safeTop,
        safeBottom,
    };
}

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
