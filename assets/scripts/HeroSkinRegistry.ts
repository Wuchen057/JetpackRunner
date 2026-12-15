import { SpriteFrame } from 'cc';
import { GameConfig, HeroSkinId, VehicleType } from './GameConfig';

export interface FrameLookup {
    getFrame(name: string): SpriteFrame | null;
}

export type ActiveVehicleType = Exclude<VehicleType, 'none'>;

/**
 * Unified physical, visual & VFX mount specification for every hero state/vehicle.
 * Single Source of Truth replacing scattered magic numbers across HeroController.
 */
export interface VehicleRenderSpec {
    width: number;
    height: number;
    xOffset: number;
    floorOffsetY: number;
    ceilOffsetY: number;
    hitOffsetX: number;
    hitOffsetY: number;
    hitRadius: number;
    shieldCenterX: number;
    shieldCenterY: number;
    shieldRadius: number;
    windConeX: number;
    windConeY: number;
    magnetX: number;
    magnetY: number;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleRenderSpec> = {
    none: {
        width: 128,
        height: 128,
        xOffset: 0,
        floorOffsetY: GameConfig.HERO_MIN_Y - GameConfig.FLOOR_Y,
        ceilOffsetY: GameConfig.CEILING_Y - GameConfig.HERO_MAX_Y,
        hitOffsetX: 2,
        hitOffsetY: -2,
        hitRadius: GameConfig.HERO_HIT_RADIUS,
        shieldCenterX: 0,
        shieldCenterY: 0,
        shieldRadius: 76,
        windConeX: 34,
        windConeY: 0,
        magnetX: 24,
        magnetY: -8,
    },
    gravity: {
        width: 128,
        height: 128,
        xOffset: 0,
        floorOffsetY: GameConfig.HERO_MIN_Y - GameConfig.FLOOR_Y,
        ceilOffsetY: GameConfig.CEILING_Y - GameConfig.HERO_MAX_Y,
        hitOffsetX: 2,
        hitOffsetY: -2,
        hitRadius: GameConfig.HERO_HIT_RADIUS,
        shieldCenterX: 0,
        shieldCenterY: 0,
        shieldRadius: 78,
        windConeX: 34,
        windConeY: 0,
        magnetX: 24,
        magnetY: -8,
    },
    boots: {
        width: 128,
        height: 128,
        xOffset: 0,
        floorOffsetY: GameConfig.HERO_MIN_Y - GameConfig.FLOOR_Y,
        ceilOffsetY: GameConfig.CEILING_Y - GameConfig.HERO_MAX_Y,
        hitOffsetX: 2,
        hitOffsetY: -2,
        hitRadius: GameConfig.HERO_HIT_RADIUS,
        shieldCenterX: 0,
        shieldCenterY: 0,
        shieldRadius: 78,
        windConeX: 34,
        windConeY: 0,
        magnetX: 24,
        magnetY: -8,
    },
    mech: {
        width: 160,
        height: 160,
        xOffset: 0,
        floorOffsetY: 76,
        ceilOffsetY: 72,
        hitOffsetX: 2,
        hitOffsetY: -2,
        hitRadius: GameConfig.HERO_HIT_RADIUS + 6,
        shieldCenterX: 0,
        shieldCenterY: 0,
        shieldRadius: 104,
        windConeX: 46,
        windConeY: 0,
        magnetX: 52,
        magnetY: -2,
    },
    bike: {
        width: 216,
        height: 162,
        xOffset: 0,
        floorOffsetY: 62,
        ceilOffsetY: 64,
        hitOffsetX: 2,
        hitOffsetY: -2,
        hitRadius: GameConfig.HERO_HIT_RADIUS + 4,
        shieldCenterX: 0,
        shieldCenterY: 0,
        shieldRadius: 104,
        windConeX: 52,
        windConeY: 0,
        magnetX: 52,
        magnetY: -6,
    },
    truck: {
        width: 212,
        height: 160,
        xOffset: 0,
        floorOffsetY: 70,
        ceilOffsetY: 70,
        hitOffsetX: 2,
        hitOffsetY: -2,
        hitRadius: GameConfig.HERO_HIT_RADIUS + 6,
        shieldCenterX: 0,
        shieldCenterY: 0,
        shieldRadius: 104,
        windConeX: 54,
        windConeY: 0,
        magnetX: 52,
        magnetY: -6,
    },
    dragon: {
        width: 464,
        height: 148,
        xOffset: -24,
        floorOffsetY: 66,
        ceilOffsetY: 62,
        hitOffsetX: 138,
        hitOffsetY: 12,
        hitRadius: GameConfig.HERO_HIT_RADIUS + 8,
        shieldCenterX: 144,
        shieldCenterY: 24,
        shieldRadius: 88,
        windConeX: 174,
        windConeY: 18,
        magnetX: 188,
        magnetY: 40,
    },
};

/**
 * Central manifest of per-skin dedicated integrated vehicle driving art.
 * Spread directly into AssetBank's SPRITE_MANIFEST.
 * As each Stage B/C AI-illustrated skin+vehicle batch is approved and generated,
 * add its keys here (e.g. skin_deepseek_bike_0: 'art/sprites/skin_deepseek_bike_0')
 * and HeroController will automatically switch to the integrated art with ZERO code edits!
 */
export const SKIN_VEHICLE_MANIFEST: Record<string, string> = {
    // Classic 初始主角 — Full 5-Vehicle Integrated Studio Driving Art (from art/characters)
    skin_classic_mech_walk_0: 'art/sprites/skin_classic_mech_walk_0',
    skin_classic_mech_walk_1: 'art/sprites/skin_classic_mech_walk_1',
    skin_classic_mech_fly_0: 'art/sprites/skin_classic_mech_fly_0',
    skin_classic_mech_fly_1: 'art/sprites/skin_classic_mech_fly_1',
    skin_classic_grav_run_0: 'art/sprites/skin_classic_grav_run_0',
    skin_classic_grav_run_1: 'art/sprites/skin_classic_grav_run_1',
    skin_classic_grav_flip_0: 'art/sprites/skin_classic_grav_flip_0',
    skin_classic_grav_flip_1: 'art/sprites/skin_classic_grav_flip_1',
    skin_classic_bike_0: 'art/sprites/skin_classic_bike_0',
    skin_classic_bike_1: 'art/sprites/skin_classic_bike_1',
    skin_classic_bike_jump: 'art/sprites/skin_classic_bike_jump',
    skin_classic_truck_0: 'art/sprites/skin_classic_truck_0',
    skin_classic_truck_1: 'art/sprites/skin_classic_truck_1',
    skin_classic_truck_jump: 'art/sprites/skin_classic_truck_jump',
    skin_classic_dragon_0: 'art/sprites/skin_classic_dragon_0',
    skin_classic_dragon_1: 'art/sprites/skin_classic_dragon_1',
    // DeepSeek 大肥鱼 — Integrated High-Detail AI Sci-Fi Vehicle Driving Art (Stage B Batch 1)
    skin_deepseek_mech_walk_0: 'art/sprites/skin_deepseek_mech_walk_0',
    skin_deepseek_mech_walk_1: 'art/sprites/skin_deepseek_mech_walk_1',
    skin_deepseek_mech_fly_0: 'art/sprites/skin_deepseek_mech_fly_0',
    skin_deepseek_mech_fly_1: 'art/sprites/skin_deepseek_mech_fly_1',
    skin_deepseek_grav_run_0: 'art/sprites/skin_deepseek_grav_run_0',
    skin_deepseek_grav_run_1: 'art/sprites/skin_deepseek_grav_run_1',
    skin_deepseek_grav_flip_0: 'art/sprites/skin_deepseek_grav_flip_0',
    skin_deepseek_grav_flip_1: 'art/sprites/skin_deepseek_grav_flip_1',
    skin_deepseek_bike_0: 'art/sprites/skin_deepseek_bike_0',
    skin_deepseek_bike_1: 'art/sprites/skin_deepseek_bike_1',
    skin_deepseek_bike_jump: 'art/sprites/skin_deepseek_bike_jump',
};

/** Resolved SpriteFrame set for a single Hero Skin (base poses + all 6 bound vehicles). */
export interface HeroSkinBundle {
    skinId: HeroSkinId;
    run: SpriteFrame[];
    fly: SpriteFrame[];
    fall: SpriteFrame | null;
    hit: SpriteFrame | null;
    down: SpriteFrame | null;
    vehicles: {
        mech: {
            walk: SpriteFrame[];
            fly: SpriteFrame[];
            integrated: boolean;
        };
        gravity: {
            run: SpriteFrame[];
            flip: SpriteFrame[];
            integrated: boolean;
        };
        boots: {
            run: SpriteFrame[];
            jump: SpriteFrame | null;
            integrated: boolean;
        };
        bike: {
            drive: SpriteFrame[];
            jump: SpriteFrame | null;
            integrated: boolean;
        };
        truck: {
            drive: SpriteFrame[];
            jump: SpriteFrame | null;
            integrated: boolean;
        };
        dragon: {
            fly: SpriteFrame[];
            integrated: boolean;
        };
    };
}

interface HeroSkinBasePrefix {
    basePrefix: string;
    vehiclePrefix: string;
}

export const HERO_SKIN_PREFIXES: Record<HeroSkinId, HeroSkinBasePrefix> = {
    classic: { basePrefix: 'hero', vehiclePrefix: 'skin_classic' },
    deepseek: { basePrefix: 'hero_ds', vehiclePrefix: 'skin_deepseek' },
    qwen: { basePrefix: 'hero_qw', vehiclePrefix: 'skin_qwen' },
};

function loadFrameList(assets: FrameLookup, keys: string[]): SpriteFrame[] {
    const out: SpriteFrame[] = [];
    for (const k of keys) {
        const f = assets.getFrame(k);
        if (f) out.push(f);
    }
    return out;
}

/**
 * Atomically resolves ONE complete HeroSkinBundle (base poses + all 6 bound vehicles).
 * Dedicated per-skin integrated vehicle frames (`skin_<id>_<vehicle>_*`) take priority
 * automatically when registered in SKIN_VEHICLE_MANIFEST; otherwise cleanly falls back
 * so the game remains 100% playable with zero crashes or missing-asset warnings.
 */
export function resolveHeroSkinBundle(skinId: HeroSkinId, assets: FrameLookup): HeroSkinBundle {
    const { basePrefix, vehiclePrefix } = HERO_SKIN_PREFIXES[skinId] ?? HERO_SKIN_PREFIXES.classic;

    const run = loadFrameList(assets, [`${basePrefix}_run_0`, `${basePrefix}_run_1`, `${basePrefix}_run_2`, `${basePrefix}_run_3`]);
    const fly = loadFrameList(assets, [`${basePrefix}_fly_0`, `${basePrefix}_fly_1`]);
    const fall = assets.getFrame(`${basePrefix}_fall`);
    const hit = assets.getFrame(`${basePrefix}_hit`);
    const down = assets.getFrame(`${basePrefix}_down`);

    // 1. Heavy Mech (dedicated per-skin cockpit art -> fallback to shared mech_*)
    const dedMechWalk = loadFrameList(assets, [`${vehiclePrefix}_mech_walk_0`, `${vehiclePrefix}_mech_walk_1`]);
    const dedMechFly = loadFrameList(assets, [`${vehiclePrefix}_mech_fly_0`, `${vehiclePrefix}_mech_fly_1`]);
    const mechIntegrated = dedMechWalk.length > 0 && dedMechFly.length > 0;
    const mechWalk = mechIntegrated ? dedMechWalk : loadFrameList(assets, ['mech_walk_0', 'mech_walk_1']);
    const mechFly = mechIntegrated ? dedMechFly : loadFrameList(assets, ['mech_fly_0', 'mech_fly_1']);

    // 2. Gravity Suit (dedicated per-skin exosuit -> fallback to shared grav_*)
    const dedGravRun = loadFrameList(assets, [`${vehiclePrefix}_grav_run_0`, `${vehiclePrefix}_grav_run_1`]);
    const dedGravFlip = loadFrameList(assets, [`${vehiclePrefix}_grav_flip_0`, `${vehiclePrefix}_grav_flip_1`]);
    const gravIntegrated = dedGravRun.length > 0 && dedGravFlip.length > 0;
    const gravRun = gravIntegrated ? dedGravRun : loadFrameList(assets, ['grav_run_0', 'grav_run_1']);
    const gravFlip = gravIntegrated ? dedGravFlip : loadFrameList(assets, ['grav_flip_0', 'grav_flip_1']);

    // 3. Spring Boots (dedicated per-skin wearing sci-fi boots -> fallback to base hero + legacy boots overlay)
    const dedBootsRun = loadFrameList(assets, [`${vehiclePrefix}_boots_run_0`, `${vehiclePrefix}_boots_run_1`]);
    const dedBootsJump = assets.getFrame(`${vehiclePrefix}_boots_jump`);
    const bootsIntegrated = dedBootsRun.length > 0 || dedBootsJump !== null;
    const bootsRun = bootsIntegrated ? (dedBootsRun.length > 0 ? dedBootsRun : [dedBootsJump!]) : fly.length > 0 ? fly : run;
    const bootsJump = bootsIntegrated ? dedBootsJump ?? dedBootsRun[0] : fly[0] ?? run[0] ?? null;

    // 4. Fierce Harley Bike (dedicated per-skin riding bike -> fallback to shared veh_bike_*)
    const dedBikeDrive = loadFrameList(assets, [`${vehiclePrefix}_bike_0`, `${vehiclePrefix}_bike_1`]);
    const dedBikeJump = assets.getFrame(`${vehiclePrefix}_bike_jump`);
    const bikeIntegrated = dedBikeDrive.length > 0;
    const bikeDrive = bikeIntegrated ? dedBikeDrive : loadFrameList(assets, ['veh_bike_0', 'veh_bike_1']);
    const bikeJump = bikeIntegrated ? dedBikeJump ?? dedBikeDrive[0] : assets.getFrame('veh_bike_jump');

    // 5. Cthulhu Monster Truck (dedicated per-skin driving truck -> fallback to shared veh_truck_*)
    const dedTruckDrive = loadFrameList(assets, [`${vehiclePrefix}_truck_0`, `${vehiclePrefix}_truck_1`]);
    const dedTruckJump = assets.getFrame(`${vehiclePrefix}_truck_jump`);
    const truckIntegrated = dedTruckDrive.length > 0;
    const truckDrive = truckIntegrated ? dedTruckDrive : loadFrameList(assets, ['veh_truck_0', 'veh_truck_1']);
    const truckJump = truckIntegrated ? dedTruckJump ?? dedTruckDrive[0] : assets.getFrame('veh_truck_jump');

    // 6. Double-Length Flying Dragon (dedicated per-skin riding dragon -> fallback to shared veh_dragon_*)
    const dedDragonFly = loadFrameList(assets, [`${vehiclePrefix}_dragon_0`, `${vehiclePrefix}_dragon_1`]);
    const dragonIntegrated = dedDragonFly.length > 0;
    const dragonFly = dragonIntegrated ? dedDragonFly : loadFrameList(assets, ['veh_dragon_0', 'veh_dragon_1']);

    return {
        skinId,
        run,
        fly,
        fall,
        hit,
        down,
        vehicles: {
            mech: { walk: mechWalk, fly: mechFly, integrated: mechIntegrated },
            gravity: { run: gravRun, flip: gravFlip, integrated: gravIntegrated },
            boots: { run: bootsRun, jump: bootsJump, integrated: bootsIntegrated },
            bike: { drive: bikeDrive, jump: bikeJump, integrated: bikeIntegrated },
            truck: { drive: truckDrive, jump: truckJump, integrated: truckIntegrated },
            dragon: { fly: dragonFly, integrated: dragonIntegrated },
        },
    };
}
