import { SpriteFrame } from 'cc';
import { GameConfig, HeroSkinId, VehicleType } from './GameConfig';

export interface FrameLookup {
    getFrame(name: string): SpriteFrame | null;
}

export type ActiveVehicleType = Exclude<VehicleType, 'none'>;

/**
 * Unified physical, visual & VFX mount specification for every hero state/vehicle.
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
        width: 140,
        height: 140,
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
        width: 164,
        height: 164,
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
        floorOffsetY: 66,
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

function buildSkinKeys(
    base: string,
    veh: string,
    runCount: number,
    gravCeilCount: number,
    hasDragon: boolean
): Record<string, string> {
    const map: Record<string, string> = {};
    const add = (k: string) => {
        map[k] = `art/sprites/${k}`;
    };

    // Base hero multi-frame animations
    for (let i = 0; i < runCount; i++) add(`${base}_run_${i}`);
    for (let i = 0; i < 4; i++) add(`${base}_fly_${i}`);
    for (let i = 0; i < 2; i++) add(`${base}_fall_${i}`);
    for (let i = 0; i < 2; i++) add(`${base}_hit_${i}`);
    for (let i = 0; i < 2; i++) add(`${base}_blast_${i}`);
    for (let i = 0; i < 2; i++) add(`${base}_down_${i}`);
    add(`${base}_idle`);
    add(`${base}_breach`);
    add(`${base}_celebrate`);

    // Powerup integrated animations (Handheld Magnet + Supersonic Dash)
    for (let i = 0; i < 6; i++) add(`${base}_mag_run_${i}`);
    for (let i = 0; i < 4; i++) add(`${base}_mag_fly_${i}`);
    for (let i = 0; i < 2; i++) add(`${base}_mag_fall_${i}`);
    for (let i = 0; i < 4; i++) add(`${base}_dash_${i}`);

    // 6 Integrated Vehicles
    for (let i = 0; i < 3; i++) add(`${veh}_mech_walk_${i}`);
    for (let i = 0; i < 2; i++) add(`${veh}_mech_fly_${i}`);
    add(`${veh}_mech_stomp`);

    for (let i = 0; i < 4; i++) add(`${veh}_grav_run_${i}`);
    for (let i = 0; i < 2; i++) add(`${veh}_grav_flip_${i}`);
    for (let i = 0; i < gravCeilCount; i++) add(`${veh}_grav_ceil_${i}`);

    for (let i = 0; i < 2; i++) add(`${veh}_boots_run_${i}`);
    for (let i = 0; i < 2; i++) add(`${veh}_boots_charge_${i}`);
    for (let i = 0; i < 2; i++) add(`${veh}_boots_jump_${i}`);
    add(`${veh}_boots_jump`);

    for (let i = 0; i < 4; i++) add(`${veh}_bike_${i}`);
    for (let i = 0; i < 2; i++) add(`${veh}_bike_jump_${i}`);
    add(`${veh}_bike_jump`);

    for (let i = 0; i < 4; i++) add(`${veh}_truck_${i}`);
    for (let i = 0; i < 2; i++) add(`${veh}_truck_jump_${i}`);
    add(`${veh}_truck_jump`);

    if (hasDragon) {
        for (let i = 0; i < 3; i++) add(`${veh}_dragon_${i}`);
        add(`${veh}_dragon_fire`);
    }

    return map;
}

/**
 * Central manifest of ALL HD sliced hero poses, powerup poses, and per-skin integrated vehicles.
 * Spread directly into AssetBank's SPRITE_MANIFEST.
 */
export const SKIN_VEHICLE_MANIFEST: Record<string, string> = {
    ...buildSkinKeys('hero', 'skin_classic', 6, 6, true),
    ...buildSkinKeys('hero_ds', 'skin_deepseek', 4, 5, true),
    ...buildSkinKeys('hero_qw', 'skin_qwen', 6, 5, false),
};

/** Central manifest of all 3 HD Lab NPC archetypes (Professor, Intern, Technician). */
export const NPC_SPRITE_MANIFEST: Record<string, string> = (() => {
    const map: Record<string, string> = {};
    const add = (k: string) => {
        map[k] = `art/sprites/${k}`;
    };
    const specs: Array<{ id: string; panicCount: number }> = [
        { id: 'prof', panicCount: 6 },
        { id: 'intern', panicCount: 6 },
        { id: 'tech', panicCount: 6 },
    ];
    for (const s of specs) {
        for (let i = 0; i < 4; i++) add(`npc_${s.id}_walk_${i}`);
        add(`npc_${s.id}_startled`);
        for (let i = 0; i < s.panicCount; i++) add(`npc_${s.id}_panic_${i}`);
        add(`npc_${s.id}_down`);
    }
    return map;
})();

/** Resolved SpriteFrame set for a single Hero Skin (base poses, powerup poses, & all 6 bound vehicles). */
export interface HeroSkinBundle {
    skinId: HeroSkinId;
    idle: SpriteFrame | null;
    breach: SpriteFrame | null;
    celebrate: SpriteFrame | null;
    run: SpriteFrame[];
    fly: SpriteFrame[];
    fall: SpriteFrame[];
    hit: SpriteFrame[];
    blast: SpriteFrame[];
    down: SpriteFrame[];
    // Powerup integrated animations
    magRun: SpriteFrame[];
    magFly: SpriteFrame[];
    magFall: SpriteFrame[];
    dash: SpriteFrame[];
    vehicles: {
        mech: {
            walk: SpriteFrame[];
            fly: SpriteFrame[];
            stomp: SpriteFrame | null;
            integrated: boolean;
        };
        gravity: {
            run: SpriteFrame[];
            ceilRun: SpriteFrame[];
            flip: SpriteFrame[];
            integrated: boolean;
        };
        boots: {
            run: SpriteFrame[];
            charge: SpriteFrame[];
            jump: SpriteFrame[];
            integrated: boolean;
        };
        bike: {
            drive: SpriteFrame[];
            jump: SpriteFrame[];
            integrated: boolean;
        };
        truck: {
            drive: SpriteFrame[];
            jump: SpriteFrame[];
            integrated: boolean;
        };
        dragon: {
            fly: SpriteFrame[];
            fire: SpriteFrame | null;
            integrated: boolean;
        };
    };
}

interface HeroSkinBasePrefix {
    basePrefix: string;
    vehiclePrefix: string;
    runCount: number;
    gravCeilCount: number;
    pingPongRun: boolean;
}

export const HERO_SKIN_PREFIXES: Record<HeroSkinId, HeroSkinBasePrefix> = {
    classic: { basePrefix: 'hero', vehiclePrefix: 'skin_classic', runCount: 6, gravCeilCount: 6, pingPongRun: false },
    deepseek: { basePrefix: 'hero_ds', vehiclePrefix: 'skin_deepseek', runCount: 4, gravCeilCount: 5, pingPongRun: true },
    qwen: { basePrefix: 'hero_qw', vehiclePrefix: 'skin_qwen', runCount: 6, gravCeilCount: 5, pingPongRun: false },
};

function loadFrameList(assets: FrameLookup, keys: string[]): SpriteFrame[] {
    const out: SpriteFrame[] = [];
    for (const k of keys) {
        const f = assets.getFrame(k);
        if (f) out.push(f);
    }
    return out;
}

function makeRange(prefix: string, count: number): string[] {
    const out: string[] = [];
    for (let i = 0; i < count; i++) out.push(`${prefix}_${i}`);
    return out;
}

/**
 * Atomically resolves ONE complete HeroSkinBundle (HD multi-frame base poses, magnet/dash powerup poses,
 * and all 6 integrated vehicles with smooth ping-pong sequences where ideal for stride/wave fluidity).
 */
export function resolveHeroSkinBundle(skinId: HeroSkinId, assets: FrameLookup): HeroSkinBundle {
    const cfg = HERO_SKIN_PREFIXES[skinId] ?? HERO_SKIN_PREFIXES.classic;
    const { basePrefix, vehiclePrefix, runCount, gravCeilCount, pingPongRun } = cfg;

    const rawRun = loadFrameList(assets, makeRange(`${basePrefix}_run`, runCount));
    // Smooth alternating stride loop: ping-pong 4-frame sets [0,1,2,3,2,1] for zero-snap alternation!
    const run =
        pingPongRun && rawRun.length >= 4
            ? [rawRun[0], rawRun[1], rawRun[2], rawRun[3], rawRun[2], rawRun[1]]
            : rawRun;

    const fly = loadFrameList(assets, makeRange(`${basePrefix}_fly`, 4));
    const fallLoaded = loadFrameList(assets, makeRange(`${basePrefix}_fall`, 2));
    const fallSingle = assets.getFrame(`${basePrefix}_fall`);
    const fall = fallLoaded.length > 0 ? fallLoaded : fallSingle ? [fallSingle] : [];

    const hitLoaded = loadFrameList(assets, makeRange(`${basePrefix}_hit`, 2));
    const hitSingle = assets.getFrame(`${basePrefix}_hit`);
    const hit = hitLoaded.length > 0 ? hitLoaded : hitSingle ? [hitSingle] : [];

    const blast = loadFrameList(assets, makeRange(`${basePrefix}_blast`, 2));

    const downLoaded = loadFrameList(assets, makeRange(`${basePrefix}_down`, 2));
    const downSingle = assets.getFrame(`${basePrefix}_down`);
    const down = downLoaded.length > 0 ? downLoaded : downSingle ? [downSingle] : [];

    const idle = assets.getFrame(`${basePrefix}_idle`) ?? run[0] ?? null;
    const breach = assets.getFrame(`${basePrefix}_breach`) ?? fly[0] ?? null;
    const celebrate = assets.getFrame(`${basePrefix}_celebrate`) ?? null;

    // Powerup integrated animations
    const magRun = loadFrameList(assets, makeRange(`${basePrefix}_mag_run`, 6));
    const magFly = loadFrameList(assets, makeRange(`${basePrefix}_mag_fly`, 4));
    const magFall = loadFrameList(assets, makeRange(`${basePrefix}_mag_fall`, 2));
    const dash = loadFrameList(assets, makeRange(`${basePrefix}_dash`, 4));

    // 1. Heavy Mech: ping-pong [0,1,2,1] for buttery bipedal alternating footsteps!
    const rawMechWalk = loadFrameList(assets, makeRange(`${vehiclePrefix}_mech_walk`, 3));
    const dedMechWalk =
        rawMechWalk.length === 3 ? [rawMechWalk[0], rawMechWalk[1], rawMechWalk[2], rawMechWalk[1]] : rawMechWalk;
    const dedMechFly = loadFrameList(assets, makeRange(`${vehiclePrefix}_mech_fly`, 2));
    const mechStomp = assets.getFrame(`${vehiclePrefix}_mech_stomp`);
    const mechIntegrated = dedMechWalk.length > 0 && dedMechFly.length > 0;
    const mechWalk = mechIntegrated ? dedMechWalk : loadFrameList(assets, ['mech_walk_0', 'mech_walk_1']);
    const mechFly = mechIntegrated ? dedMechFly : loadFrameList(assets, ['mech_fly_0', 'mech_fly_1']);

    // 2. Gravity Suit (4-frame floor sprint + dedicated upside-down ceiling sprint + 2-frame flip)
    const dedGravRun = loadFrameList(assets, makeRange(`${vehiclePrefix}_grav_run`, 4));
    const dedGravCeil = loadFrameList(assets, makeRange(`${vehiclePrefix}_grav_ceil`, gravCeilCount));
    const dedGravFlip = loadFrameList(assets, makeRange(`${vehiclePrefix}_grav_flip`, 2));
    const gravIntegrated = dedGravRun.length > 0 && dedGravFlip.length > 0;
    const gravRun = gravIntegrated ? dedGravRun : loadFrameList(assets, ['grav_run_0', 'grav_run_1']);
    const gravFlip = gravIntegrated ? dedGravFlip : loadFrameList(assets, ['grav_flip_0', 'grav_flip_1']);

    // 3. Spring Boots (2-frame run + 2-frame spring compress charge + 2-frame explosive jump!)
    const dedBootsRun = loadFrameList(assets, makeRange(`${vehiclePrefix}_boots_run`, 2));
    const dedBootsCharge = loadFrameList(assets, makeRange(`${vehiclePrefix}_boots_charge`, 2));
    const dedBootsJump = loadFrameList(assets, makeRange(`${vehiclePrefix}_boots_jump`, 2));
    const bootsIntegrated = dedBootsRun.length > 0 && dedBootsJump.length > 0;
    const bootsRun = bootsIntegrated ? dedBootsRun : fly.length > 0 ? fly : run;
    const bootsJump = bootsIntegrated ? dedBootsJump : fly.length > 0 ? [fly[0]] : [];

    // 4. Fierce Harley Bike (4-frame roaring drive + 2-frame wheelie jump)
    const dedBikeDrive = loadFrameList(assets, makeRange(`${vehiclePrefix}_bike`, 4));
    const dedBikeJump = loadFrameList(assets, makeRange(`${vehiclePrefix}_bike_jump`, 2));
    const bikeIntegrated = dedBikeDrive.length > 0;
    const bikeDrive = bikeIntegrated ? dedBikeDrive : loadFrameList(assets, ['veh_bike_0', 'veh_bike_1']);
    const bikeJumpFallback = assets.getFrame('veh_bike_jump');
    const bikeJump = bikeIntegrated
        ? dedBikeJump.length > 0
            ? dedBikeJump
            : [dedBikeDrive[0]]
        : bikeJumpFallback
        ? [bikeJumpFallback]
        : [];

    // 5. Monster Truck (4-frame bouncing drive + 2-frame leap)
    const dedTruckDrive = loadFrameList(assets, makeRange(`${vehiclePrefix}_truck`, 4));
    const dedTruckJump = loadFrameList(assets, makeRange(`${vehiclePrefix}_truck_jump`, 2));
    const truckIntegrated = dedTruckDrive.length > 0;
    const truckDrive = truckIntegrated ? dedTruckDrive : loadFrameList(assets, ['veh_truck_0', 'veh_truck_1']);
    const truckJumpFallback = assets.getFrame('veh_truck_jump');
    const truckJump = truckIntegrated
        ? dedTruckJump.length > 0
            ? dedTruckJump
            : [dedTruckDrive[0]]
        : truckJumpFallback
        ? [truckJumpFallback]
        : [];

    // 6. Flying Dragon (ping-pong [0,1,2,1] S-wave flight + fire-breath pose!)
    const rawDragonFly = loadFrameList(assets, makeRange(`${vehiclePrefix}_dragon`, 3));
    const dedDragonFly =
        rawDragonFly.length === 3
            ? [rawDragonFly[0], rawDragonFly[1], rawDragonFly[2], rawDragonFly[1]]
            : rawDragonFly;
    const dragonFire = assets.getFrame(`${vehiclePrefix}_dragon_fire`);
    const dragonIntegrated = dedDragonFly.length > 0;
    const dragonFly = dragonIntegrated ? dedDragonFly : loadFrameList(assets, ['veh_dragon_0', 'veh_dragon_1']);

    return {
        skinId,
        idle,
        breach,
        celebrate,
        run,
        fly,
        fall,
        hit,
        blast,
        down,
        magRun,
        magFly,
        magFall,
        dash,
        vehicles: {
            mech: { walk: mechWalk, fly: mechFly, stomp: mechStomp, integrated: mechIntegrated },
            gravity: { run: gravRun, ceilRun: dedGravCeil, flip: gravFlip, integrated: gravIntegrated },
            boots: { run: bootsRun, charge: dedBootsCharge, jump: bootsJump, integrated: bootsIntegrated },
            bike: { drive: bikeDrive, jump: bikeJump, integrated: bikeIntegrated },
            truck: { drive: truckDrive, jump: truckJump, integrated: truckIntegrated },
            dragon: { fly: dragonFly, fire: dragonFire, integrated: dragonIntegrated },
        },
    };
}
