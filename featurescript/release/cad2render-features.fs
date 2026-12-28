FeatureScript 3132;
// cad2render features 1.0.0: Render Material and Render Check, custom features for Onshape.
// Render Material sets what a part is made of. Render Check finds parts that have no render material.
//
// https://github.com/MrVanLoo/cad2render
// MIT License, Copyright (c) 2026 Mr. Van Loo. Full text: LICENSE in that repository.
//
// BUILT by featurescript/tools/bundle_fs.py. Don't edit this file: change the sources it names, then rebuild.
import(path : "onshape/std/common.fs", version : "3132.0");

// =====================================================================================================
// From featurescript/src/generated/RenderKitMaterials.fs
// =====================================================================================================

export const RENDER_KIT_SCHEMA_VERSION = 1;
export const RENDER_KIT_MATERIALS_SHA256 = "9dc8f932478c4250be4771e02ac890fcdd51fc6e3605b941548f75b4d2cc77b7";

/** Render material families, in library order. */
export enum RenderFamily
{
    annotation { "Name" : "Aluminum, machined" }
    AL_MACHINED,
    annotation { "Name" : "Aluminum, anodized" }
    AL_ANODIZED,
    annotation { "Name" : "Steel, machined" }
    STEEL,
    annotation { "Name" : "Stainless steel" }
    STAINLESS,
    annotation { "Name" : "Brass" }
    BRASS,
    annotation { "Name" : "Painted or powder-coated metal" }
    METAL_PAINTED,
    annotation { "Name" : "Plastic, glossy (ABS, injection molded)" }
    PLASTIC_GLOSS,
    annotation { "Name" : "PLA, 3D-printed" }
    PLASTIC_MATTE,
    annotation { "Name" : "PETG, 3D-printed" }
    PETG_PRINTED,
    annotation { "Name" : "TPU, 3D-printed" }
    TPU_PRINTED,
    annotation { "Name" : "Plastic, satin" }
    PLASTIC_SATIN,
    annotation { "Name" : "Rubber" }
    RUBBER,
    annotation { "Name" : "Acrylic, laser-cut" }
    ACRYLIC,
    annotation { "Name" : "Polycarbonate sheet" }
    POLYCARB,
    annotation { "Name" : "Birch plywood" }
    PLYWOOD_BIRCH,
    annotation { "Name" : "MDF" }
    MDF,
    annotation { "Name" : "Walnut" }
    WOOD_WALNUT,
    annotation { "Name" : "Maple" }
    WOOD_MAPLE,
    annotation { "Name" : "Birch, solid" }
    WOOD_BIRCH,
    annotation { "Name" : "Balsa" }
    WOOD_BALSA,
    annotation { "Name" : "Basswood" }
    WOOD_BASSWOOD,
    annotation { "Name" : "Pine" }
    WOOD_PINE,
    annotation { "Name" : "Light (emissive)" }
    LIGHT
}

/** Shared tint set print_colors. */
export enum PrintColor
{
    annotation { "Name" : "White" }
    WHITE,
    annotation { "Name" : "Black" }
    BLACK,
    annotation { "Name" : "Gray" }
    GRAY,
    annotation { "Name" : "Red" }
    RED,
    annotation { "Name" : "Orange" }
    ORANGE,
    annotation { "Name" : "Yellow" }
    YELLOW,
    annotation { "Name" : "Green" }
    GREEN,
    annotation { "Name" : "Blue" }
    BLUE,
    annotation { "Name" : "Purple" }
    PURPLE
}

/** Tints for al_anodized. */
export enum AnodizedColor
{
    annotation { "Name" : "Clear" }
    CLEAR,
    annotation { "Name" : "Black" }
    BLACK,
    annotation { "Name" : "Red" }
    RED,
    annotation { "Name" : "Blue" }
    BLUE,
    annotation { "Name" : "Gold" }
    GOLD,
    annotation { "Name" : "Purple" }
    PURPLE,
    annotation { "Name" : "Green" }
    GREEN
}

/** Tints for metal_painted. */
export enum PaintColor
{
    annotation { "Name" : "Black" }
    BLACK,
    annotation { "Name" : "White" }
    WHITE,
    annotation { "Name" : "Gray" }
    GRAY,
    annotation { "Name" : "Red" }
    RED,
    annotation { "Name" : "Blue" }
    BLUE,
    annotation { "Name" : "Yellow" }
    YELLOW,
    annotation { "Name" : "Orange" }
    ORANGE,
    annotation { "Name" : "Green" }
    GREEN
}

/** Tints for plastic_gloss. */
export enum GlossColor
{
    annotation { "Name" : "White" }
    WHITE,
    annotation { "Name" : "Black" }
    BLACK,
    annotation { "Name" : "Gray" }
    GRAY,
    annotation { "Name" : "Red" }
    RED,
    annotation { "Name" : "Orange" }
    ORANGE,
    annotation { "Name" : "Yellow" }
    YELLOW,
    annotation { "Name" : "Green" }
    GREEN,
    annotation { "Name" : "Blue" }
    BLUE,
    annotation { "Name" : "Purple" }
    PURPLE
}

/** Tints for rubber. */
export enum RubberColor
{
    annotation { "Name" : "Black" }
    BLACK,
    annotation { "Name" : "Gray" }
    GRAY
}

/** Tints for acrylic. */
export enum AcrylicColor
{
    annotation { "Name" : "Clear" }
    CLEAR,
    annotation { "Name" : "Smoke" }
    SMOKE,
    annotation { "Name" : "Red" }
    RED,
    annotation { "Name" : "Blue" }
    BLUE,
    annotation { "Name" : "Green" }
    GREEN,
    annotation { "Name" : "Orange" }
    ORANGE
}

/** Tints for light. */
export enum LightColor
{
    annotation { "Name" : "Warm white" }
    WARM_WHITE,
    annotation { "Name" : "Cool white" }
    COOL_WHITE,
    annotation { "Name" : "Red" }
    RED,
    annotation { "Name" : "Green" }
    GREEN,
    annotation { "Name" : "Blue" }
    BLUE,
    annotation { "Name" : "Amber" }
    AMBER
}

/** Levels for light. */
export enum LightBrightness
{
    annotation { "Name" : "Low" }
    LOW,
    annotation { "Name" : "Medium" }
    MEDIUM,
    annotation { "Name" : "High" }
    HIGH
}

/**
 * Family facts Render Material needs. tintEnum and levelEnum name the enum shown for the family;
 * tintParam and levelParam name the Render Material parameter that holds it ("" when none).
 */
export const RENDER_FAMILIES = {
        RenderFamily.AL_MACHINED : {
            "id" : "al_machined",
            "label" : "Aluminum, machined",
            "materialName" : "Aluminum 6061",
            "density" : 2.7 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.AL_ANODIZED : {
            "id" : "al_anodized",
            "label" : "Aluminum, anodized",
            "materialName" : "Aluminum 6061",
            "density" : 2.7 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "AnodizedColor",
            "tintParam" : "anodizedColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.STEEL : {
            "id" : "steel",
            "label" : "Steel, machined",
            "materialName" : "Steel 1018",
            "density" : 7.87 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.STAINLESS : {
            "id" : "stainless",
            "label" : "Stainless steel",
            "materialName" : "Stainless Steel 304",
            "density" : 8.0 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.BRASS : {
            "id" : "brass",
            "label" : "Brass",
            "materialName" : "Brass",
            "density" : 8.5 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.METAL_PAINTED : {
            "id" : "metal_painted",
            "label" : "Painted or powder-coated metal",
            "materialName" : "Steel 1018",
            "density" : 7.87 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "PaintColor",
            "tintParam" : "paintColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.PLASTIC_GLOSS : {
            "id" : "plastic_gloss",
            "label" : "Plastic, glossy (ABS, injection molded)",
            "materialName" : "ABS",
            "density" : 1.05 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "GlossColor",
            "tintParam" : "glossColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.PLASTIC_MATTE : {
            "id" : "plastic_matte",
            "label" : "PLA, 3D-printed",
            "materialName" : "PLA",
            "density" : 1.24 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "PrintColor",
            "tintParam" : "printColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.PETG_PRINTED : {
            "id" : "petg_printed",
            "label" : "PETG, 3D-printed",
            "materialName" : "PETG",
            "density" : 1.27 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "PrintColor",
            "tintParam" : "printColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.TPU_PRINTED : {
            "id" : "tpu_printed",
            "label" : "TPU, 3D-printed",
            "materialName" : "TPU",
            "density" : 1.21 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "PrintColor",
            "tintParam" : "printColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.PLASTIC_SATIN : {
            "id" : "plastic_satin",
            "label" : "Plastic, satin",
            "materialName" : "ABS",
            "density" : 1.05 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : true,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.RUBBER : {
            "id" : "rubber",
            "label" : "Rubber",
            "materialName" : "Rubber",
            "density" : 1.2 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "RubberColor",
            "tintParam" : "rubberColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.ACRYLIC : {
            "id" : "acrylic",
            "label" : "Acrylic, laser-cut",
            "materialName" : "Acrylic",
            "density" : 1.18 * gram / centimeter ^ 3,
            "alpha" : 0.5,
            "transmissive" : true,
            "usesPartColor" : false,
            "tintEnum" : "AcrylicColor",
            "tintParam" : "acrylicColor",
            "fixedTint" : "",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.POLYCARB : {
            "id" : "polycarb",
            "label" : "Polycarbonate sheet",
            "materialName" : "Polycarbonate",
            "density" : 1.2 * gram / centimeter ^ 3,
            "alpha" : 0.5,
            "transmissive" : true,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "clear",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.PLYWOOD_BIRCH : {
            "id" : "plywood_birch",
            "label" : "Birch plywood",
            "materialName" : "Birch plywood",
            "density" : 0.68 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.MDF : {
            "id" : "mdf",
            "label" : "MDF",
            "materialName" : "MDF",
            "density" : 0.75 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.WOOD_WALNUT : {
            "id" : "wood_walnut",
            "label" : "Walnut",
            "materialName" : "Walnut",
            "density" : 0.61 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.WOOD_MAPLE : {
            "id" : "wood_maple",
            "label" : "Maple",
            "materialName" : "Maple",
            "density" : 0.7 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.WOOD_BIRCH : {
            "id" : "wood_birch",
            "label" : "Birch, solid",
            "materialName" : "Birch",
            "density" : 0.66 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.WOOD_BALSA : {
            "id" : "wood_balsa",
            "label" : "Balsa",
            "materialName" : "Balsa",
            "density" : 0.16 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.WOOD_BASSWOOD : {
            "id" : "wood_basswood",
            "label" : "Basswood",
            "materialName" : "Basswood",
            "density" : 0.42 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.WOOD_PINE : {
            "id" : "wood_pine",
            "label" : "Pine",
            "materialName" : "Pine",
            "density" : 0.5 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "",
            "tintParam" : "",
            "fixedTint" : "natural",
            "levelEnum" : "",
            "levelParam" : ""
        },
        RenderFamily.LIGHT : {
            "id" : "light",
            "label" : "Light (emissive)",
            "materialName" : "Polycarbonate",
            "density" : 1.2 * gram / centimeter ^ 3,
            "alpha" : 1.0,
            "transmissive" : false,
            "usesPartColor" : false,
            "tintEnum" : "LightColor",
            "tintParam" : "lightColor",
            "fixedTint" : "",
            "levelEnum" : "LightBrightness",
            "levelParam" : "lightBrightness"
        }
    };

/**
 * Conditional tint and level parameters for Render Material. Call it from the precondition after
 * definition.family. Each enum gets one parameter, shown only for the families that use it.
 */
// CONFIRMED in Onshape 2026-12-09 (std 3132): annotated parameters inside an exported predicate called from a precondition.
export predicate renderTintParameters(definition is map)
{
    if (definition.family == RenderFamily.AL_ANODIZED)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.anodizedColor is AnodizedColor;
    }
    if (definition.family == RenderFamily.METAL_PAINTED)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.paintColor is PaintColor;
    }
    if (definition.family == RenderFamily.PLASTIC_GLOSS)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.glossColor is GlossColor;
    }
    if (definition.family == RenderFamily.PLASTIC_MATTE || definition.family == RenderFamily.PETG_PRINTED || definition.family == RenderFamily.TPU_PRINTED)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.printColor is PrintColor;
    }
    if (definition.family == RenderFamily.RUBBER)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.rubberColor is RubberColor;
    }
    if (definition.family == RenderFamily.ACRYLIC)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.acrylicColor is AcrylicColor;
    }
    if (definition.family == RenderFamily.LIGHT)
    {
        annotation { "Name" : "Color", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.lightColor is LightColor;
    }
    if (definition.family == RenderFamily.LIGHT)
    {
        annotation { "Name" : "Brightness", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.lightBrightness is LightBrightness;
    }
}

/** Tint and level enum values to their library ids. */
export const RENDER_TINT_IDS = {
        PrintColor.WHITE : "white",
        PrintColor.BLACK : "black",
        PrintColor.GRAY : "gray",
        PrintColor.RED : "red",
        PrintColor.ORANGE : "orange",
        PrintColor.YELLOW : "yellow",
        PrintColor.GREEN : "green",
        PrintColor.BLUE : "blue",
        PrintColor.PURPLE : "purple",
        AnodizedColor.CLEAR : "clear",
        AnodizedColor.BLACK : "black",
        AnodizedColor.RED : "red",
        AnodizedColor.BLUE : "blue",
        AnodizedColor.GOLD : "gold",
        AnodizedColor.PURPLE : "purple",
        AnodizedColor.GREEN : "green",
        PaintColor.BLACK : "black",
        PaintColor.WHITE : "white",
        PaintColor.GRAY : "gray",
        PaintColor.RED : "red",
        PaintColor.BLUE : "blue",
        PaintColor.YELLOW : "yellow",
        PaintColor.ORANGE : "orange",
        PaintColor.GREEN : "green",
        GlossColor.WHITE : "white",
        GlossColor.BLACK : "black",
        GlossColor.GRAY : "gray",
        GlossColor.RED : "red",
        GlossColor.ORANGE : "orange",
        GlossColor.YELLOW : "yellow",
        GlossColor.GREEN : "green",
        GlossColor.BLUE : "blue",
        GlossColor.PURPLE : "purple",
        RubberColor.BLACK : "black",
        RubberColor.GRAY : "gray",
        AcrylicColor.CLEAR : "clear",
        AcrylicColor.SMOKE : "smoke",
        AcrylicColor.RED : "red",
        AcrylicColor.BLUE : "blue",
        AcrylicColor.GREEN : "green",
        AcrylicColor.ORANGE : "orange",
        LightColor.WARM_WHITE : "warm_white",
        LightColor.COOL_WHITE : "cool_white",
        LightColor.RED : "red",
        LightColor.GREEN : "green",
        LightColor.BLUE : "blue",
        LightColor.AMBER : "amber",
        LightBrightness.LOW : "low",
        LightBrightness.MEDIUM : "medium",
        LightBrightness.HIGH : "high"
    };

/** Palette colors as 8-bit sRGB, keyed "family.tint" or "family.tint.level". */
export const RENDER_PALETTE = {
        "al_machined.natural" : [196, 199, 203],
        "al_anodized.clear" : [182, 186, 191],
        "al_anodized.black" : [38, 38, 42],
        "al_anodized.red" : [168, 34, 41],
        "al_anodized.blue" : [36, 72, 160],
        "al_anodized.gold" : [196, 152, 60],
        "al_anodized.purple" : [104, 52, 140],
        "al_anodized.green" : [40, 124, 72],
        "steel.natural" : [140, 142, 146],
        "stainless.natural" : [172, 174, 178],
        "brass.natural" : [200, 164, 84],
        "metal_painted.black" : [30, 30, 32],
        "metal_painted.white" : [232, 232, 228],
        "metal_painted.gray" : [120, 122, 126],
        "metal_painted.red" : [178, 36, 36],
        "metal_painted.blue" : [30, 70, 150],
        "metal_painted.yellow" : [230, 180, 30],
        "metal_painted.orange" : [220, 100, 30],
        "metal_painted.green" : [40, 120, 60],
        "plastic_gloss.white" : [236, 236, 233],
        "plastic_gloss.black" : [25, 28, 30],
        "plastic_gloss.gray" : [128, 130, 132],
        "plastic_gloss.red" : [196, 30, 36],
        "plastic_gloss.orange" : [232, 108, 28],
        "plastic_gloss.yellow" : [240, 196, 32],
        "plastic_gloss.green" : [40, 150, 70],
        "plastic_gloss.blue" : [30, 90, 190],
        "plastic_gloss.purple" : [110, 60, 160],
        "plastic_matte.white" : [240, 241, 236],
        "plastic_matte.black" : [34, 34, 37],
        "plastic_matte.gray" : [140, 142, 141],
        "plastic_matte.red" : [200, 40, 40],
        "plastic_matte.orange" : [240, 120, 30],
        "plastic_matte.yellow" : [244, 206, 40],
        "plastic_matte.green" : [50, 160, 80],
        "plastic_matte.blue" : [40, 100, 200],
        "plastic_matte.purple" : [120, 70, 170],
        "petg_printed.white" : [241, 236, 236],
        "petg_printed.black" : [34, 35, 32],
        "petg_printed.gray" : [135, 142, 144],
        "petg_printed.red" : [195, 40, 40],
        "petg_printed.orange" : [235, 120, 30],
        "petg_printed.yellow" : [239, 206, 40],
        "petg_printed.green" : [45, 160, 80],
        "petg_printed.blue" : [35, 100, 200],
        "petg_printed.purple" : [115, 70, 170],
        "tpu_printed.white" : [236, 236, 238],
        "tpu_printed.black" : [35, 30, 32],
        "tpu_printed.gray" : [140, 137, 144],
        "tpu_printed.red" : [200, 35, 40],
        "tpu_printed.orange" : [240, 115, 30],
        "tpu_printed.yellow" : [244, 201, 40],
        "tpu_printed.green" : [50, 155, 80],
        "tpu_printed.blue" : [40, 95, 200],
        "tpu_printed.purple" : [120, 65, 170],
        "rubber.black" : [29, 32, 37],
        "rubber.gray" : [96, 98, 100],
        "acrylic.clear" : [230, 234, 236],
        "acrylic.smoke" : [80, 82, 86],
        "acrylic.red" : [200, 30, 41],
        "acrylic.blue" : [40, 90, 200],
        "acrylic.green" : [40, 170, 90],
        "acrylic.orange" : [240, 120, 25],
        "polycarb.clear" : [224, 230, 232],
        "plywood_birch.natural" : [214, 184, 140],
        "mdf.natural" : [176, 140, 100],
        "wood_walnut.natural" : [92, 62, 44],
        "wood_maple.natural" : [226, 200, 160],
        "wood_birch.natural" : [222, 196, 150],
        "wood_balsa.natural" : [236, 222, 190],
        "wood_basswood.natural" : [230, 212, 176],
        "wood_pine.natural" : [220, 180, 120],
        "light.warm_white.low" : [250, 214, 170],
        "light.warm_white.medium" : [245, 214, 170],
        "light.warm_white.high" : [250, 209, 170],
        "light.cool_white.low" : [220, 232, 250],
        "light.cool_white.medium" : [215, 232, 250],
        "light.cool_white.high" : [220, 227, 250],
        "light.red.low" : [230, 40, 40],
        "light.red.medium" : [225, 40, 40],
        "light.red.high" : [230, 35, 40],
        "light.green.low" : [40, 220, 80],
        "light.green.medium" : [35, 220, 80],
        "light.green.high" : [40, 215, 80],
        "light.blue.low" : [50, 90, 240],
        "light.blue.medium" : [45, 90, 240],
        "light.blue.high" : [50, 85, 240],
        "light.amber.low" : [250, 170, 30],
        "light.amber.medium" : [245, 170, 30],
        "light.amber.high" : [250, 165, 30]
    };

/**
 * Display names for feature names, keyed like RENDER_PALETTE ("family.tint[.level]"), plus the bare
 * family id for families that keep the part's own color. Example: "Aluminum, anodized red".
 */
export const RENDER_DISPLAY_NAMES = {
        "al_machined.natural" : "Aluminum, machined",
        "al_anodized.clear" : "Aluminum, anodized clear",
        "al_anodized.black" : "Aluminum, anodized black",
        "al_anodized.red" : "Aluminum, anodized red",
        "al_anodized.blue" : "Aluminum, anodized blue",
        "al_anodized.gold" : "Aluminum, anodized gold",
        "al_anodized.purple" : "Aluminum, anodized purple",
        "al_anodized.green" : "Aluminum, anodized green",
        "steel.natural" : "Steel, machined",
        "stainless.natural" : "Stainless steel",
        "brass.natural" : "Brass",
        "metal_painted.black" : "Painted or powder-coated metal black",
        "metal_painted.white" : "Painted or powder-coated metal white",
        "metal_painted.gray" : "Painted or powder-coated metal gray",
        "metal_painted.red" : "Painted or powder-coated metal red",
        "metal_painted.blue" : "Painted or powder-coated metal blue",
        "metal_painted.yellow" : "Painted or powder-coated metal yellow",
        "metal_painted.orange" : "Painted or powder-coated metal orange",
        "metal_painted.green" : "Painted or powder-coated metal green",
        "plastic_gloss.white" : "Plastic, glossy (ABS, injection molded) white",
        "plastic_gloss.black" : "Plastic, glossy (ABS, injection molded) black",
        "plastic_gloss.gray" : "Plastic, glossy (ABS, injection molded) gray",
        "plastic_gloss.red" : "Plastic, glossy (ABS, injection molded) red",
        "plastic_gloss.orange" : "Plastic, glossy (ABS, injection molded) orange",
        "plastic_gloss.yellow" : "Plastic, glossy (ABS, injection molded) yellow",
        "plastic_gloss.green" : "Plastic, glossy (ABS, injection molded) green",
        "plastic_gloss.blue" : "Plastic, glossy (ABS, injection molded) blue",
        "plastic_gloss.purple" : "Plastic, glossy (ABS, injection molded) purple",
        "plastic_matte.white" : "PLA, 3D-printed white",
        "plastic_matte.black" : "PLA, 3D-printed black",
        "plastic_matte.gray" : "PLA, 3D-printed gray",
        "plastic_matte.red" : "PLA, 3D-printed red",
        "plastic_matte.orange" : "PLA, 3D-printed orange",
        "plastic_matte.yellow" : "PLA, 3D-printed yellow",
        "plastic_matte.green" : "PLA, 3D-printed green",
        "plastic_matte.blue" : "PLA, 3D-printed blue",
        "plastic_matte.purple" : "PLA, 3D-printed purple",
        "petg_printed.white" : "PETG, 3D-printed white",
        "petg_printed.black" : "PETG, 3D-printed black",
        "petg_printed.gray" : "PETG, 3D-printed gray",
        "petg_printed.red" : "PETG, 3D-printed red",
        "petg_printed.orange" : "PETG, 3D-printed orange",
        "petg_printed.yellow" : "PETG, 3D-printed yellow",
        "petg_printed.green" : "PETG, 3D-printed green",
        "petg_printed.blue" : "PETG, 3D-printed blue",
        "petg_printed.purple" : "PETG, 3D-printed purple",
        "tpu_printed.white" : "TPU, 3D-printed white",
        "tpu_printed.black" : "TPU, 3D-printed black",
        "tpu_printed.gray" : "TPU, 3D-printed gray",
        "tpu_printed.red" : "TPU, 3D-printed red",
        "tpu_printed.orange" : "TPU, 3D-printed orange",
        "tpu_printed.yellow" : "TPU, 3D-printed yellow",
        "tpu_printed.green" : "TPU, 3D-printed green",
        "tpu_printed.blue" : "TPU, 3D-printed blue",
        "tpu_printed.purple" : "TPU, 3D-printed purple",
        "plastic_satin" : "Plastic, satin",
        "rubber.black" : "Rubber black",
        "rubber.gray" : "Rubber gray",
        "acrylic.clear" : "Acrylic, laser-cut clear",
        "acrylic.smoke" : "Acrylic, laser-cut smoke",
        "acrylic.red" : "Acrylic, laser-cut red",
        "acrylic.blue" : "Acrylic, laser-cut blue",
        "acrylic.green" : "Acrylic, laser-cut green",
        "acrylic.orange" : "Acrylic, laser-cut orange",
        "polycarb.clear" : "Polycarbonate sheet",
        "plywood_birch.natural" : "Birch plywood",
        "mdf.natural" : "MDF",
        "wood_walnut.natural" : "Walnut",
        "wood_maple.natural" : "Maple",
        "wood_birch.natural" : "Birch, solid",
        "wood_balsa.natural" : "Balsa",
        "wood_basswood.natural" : "Basswood",
        "wood_pine.natural" : "Pine",
        "light.warm_white.low" : "Light (emissive) warm white, low",
        "light.warm_white.medium" : "Light (emissive) warm white, medium",
        "light.warm_white.high" : "Light (emissive) warm white, high",
        "light.cool_white.low" : "Light (emissive) cool white, low",
        "light.cool_white.medium" : "Light (emissive) cool white, medium",
        "light.cool_white.high" : "Light (emissive) cool white, high",
        "light.red.low" : "Light (emissive) red, low",
        "light.red.medium" : "Light (emissive) red, medium",
        "light.red.high" : "Light (emissive) red, high",
        "light.green.low" : "Light (emissive) green, low",
        "light.green.medium" : "Light (emissive) green, medium",
        "light.green.high" : "Light (emissive) green, high",
        "light.blue.low" : "Light (emissive) blue, low",
        "light.blue.medium" : "Light (emissive) blue, medium",
        "light.blue.high" : "Light (emissive) blue, high",
        "light.amber.low" : "Light (emissive) amber, low",
        "light.amber.medium" : "Light (emissive) amber, medium",
        "light.amber.high" : "Light (emissive) amber, high"
    };

/**
 * One row per family in library order, one swatch per tint (times level), for SwatchBoard.fs.
 * Each swatch's definition holds the Render Material parameters that pick it; add "parts".
 */
export const RENDER_SWATCH_ROWS = [
        {
            "family" : "al_machined",
            "label" : "Aluminum, machined",
            "swatches" : [
                { "key" : "al_machined.natural", "definition" : { "family" : RenderFamily.AL_MACHINED } }
            ]
        },
        {
            "family" : "al_anodized",
            "label" : "Aluminum, anodized",
            "swatches" : [
                { "key" : "al_anodized.clear", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.CLEAR } },
                { "key" : "al_anodized.black", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.BLACK } },
                { "key" : "al_anodized.red", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.RED } },
                { "key" : "al_anodized.blue", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.BLUE } },
                { "key" : "al_anodized.gold", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.GOLD } },
                { "key" : "al_anodized.purple", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.PURPLE } },
                { "key" : "al_anodized.green", "definition" : { "family" : RenderFamily.AL_ANODIZED, "anodizedColor" : AnodizedColor.GREEN } }
            ]
        },
        {
            "family" : "steel",
            "label" : "Steel, machined",
            "swatches" : [
                { "key" : "steel.natural", "definition" : { "family" : RenderFamily.STEEL } }
            ]
        },
        {
            "family" : "stainless",
            "label" : "Stainless steel",
            "swatches" : [
                { "key" : "stainless.natural", "definition" : { "family" : RenderFamily.STAINLESS } }
            ]
        },
        {
            "family" : "brass",
            "label" : "Brass",
            "swatches" : [
                { "key" : "brass.natural", "definition" : { "family" : RenderFamily.BRASS } }
            ]
        },
        {
            "family" : "metal_painted",
            "label" : "Painted or powder-coated metal",
            "swatches" : [
                { "key" : "metal_painted.black", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.BLACK } },
                { "key" : "metal_painted.white", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.WHITE } },
                { "key" : "metal_painted.gray", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.GRAY } },
                { "key" : "metal_painted.red", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.RED } },
                { "key" : "metal_painted.blue", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.BLUE } },
                { "key" : "metal_painted.yellow", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.YELLOW } },
                { "key" : "metal_painted.orange", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.ORANGE } },
                { "key" : "metal_painted.green", "definition" : { "family" : RenderFamily.METAL_PAINTED, "paintColor" : PaintColor.GREEN } }
            ]
        },
        {
            "family" : "plastic_gloss",
            "label" : "Plastic, glossy (ABS, injection molded)",
            "swatches" : [
                { "key" : "plastic_gloss.white", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.WHITE } },
                { "key" : "plastic_gloss.black", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.BLACK } },
                { "key" : "plastic_gloss.gray", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.GRAY } },
                { "key" : "plastic_gloss.red", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.RED } },
                { "key" : "plastic_gloss.orange", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.ORANGE } },
                { "key" : "plastic_gloss.yellow", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.YELLOW } },
                { "key" : "plastic_gloss.green", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.GREEN } },
                { "key" : "plastic_gloss.blue", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.BLUE } },
                { "key" : "plastic_gloss.purple", "definition" : { "family" : RenderFamily.PLASTIC_GLOSS, "glossColor" : GlossColor.PURPLE } }
            ]
        },
        {
            "family" : "plastic_matte",
            "label" : "PLA, 3D-printed",
            "swatches" : [
                { "key" : "plastic_matte.white", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.WHITE } },
                { "key" : "plastic_matte.black", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.BLACK } },
                { "key" : "plastic_matte.gray", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.GRAY } },
                { "key" : "plastic_matte.red", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.RED } },
                { "key" : "plastic_matte.orange", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.ORANGE } },
                { "key" : "plastic_matte.yellow", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.YELLOW } },
                { "key" : "plastic_matte.green", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.GREEN } },
                { "key" : "plastic_matte.blue", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.BLUE } },
                { "key" : "plastic_matte.purple", "definition" : { "family" : RenderFamily.PLASTIC_MATTE, "printColor" : PrintColor.PURPLE } }
            ]
        },
        {
            "family" : "petg_printed",
            "label" : "PETG, 3D-printed",
            "swatches" : [
                { "key" : "petg_printed.white", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.WHITE } },
                { "key" : "petg_printed.black", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.BLACK } },
                { "key" : "petg_printed.gray", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.GRAY } },
                { "key" : "petg_printed.red", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.RED } },
                { "key" : "petg_printed.orange", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.ORANGE } },
                { "key" : "petg_printed.yellow", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.YELLOW } },
                { "key" : "petg_printed.green", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.GREEN } },
                { "key" : "petg_printed.blue", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.BLUE } },
                { "key" : "petg_printed.purple", "definition" : { "family" : RenderFamily.PETG_PRINTED, "printColor" : PrintColor.PURPLE } }
            ]
        },
        {
            "family" : "tpu_printed",
            "label" : "TPU, 3D-printed",
            "swatches" : [
                { "key" : "tpu_printed.white", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.WHITE } },
                { "key" : "tpu_printed.black", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.BLACK } },
                { "key" : "tpu_printed.gray", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.GRAY } },
                { "key" : "tpu_printed.red", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.RED } },
                { "key" : "tpu_printed.orange", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.ORANGE } },
                { "key" : "tpu_printed.yellow", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.YELLOW } },
                { "key" : "tpu_printed.green", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.GREEN } },
                { "key" : "tpu_printed.blue", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.BLUE } },
                { "key" : "tpu_printed.purple", "definition" : { "family" : RenderFamily.TPU_PRINTED, "printColor" : PrintColor.PURPLE } }
            ]
        },
        {
            "family" : "plastic_satin",
            "label" : "Plastic, satin",
            "swatches" : [
                { "key" : "plastic_satin", "definition" : { "family" : RenderFamily.PLASTIC_SATIN } }
            ]
        },
        {
            "family" : "rubber",
            "label" : "Rubber",
            "swatches" : [
                { "key" : "rubber.black", "definition" : { "family" : RenderFamily.RUBBER, "rubberColor" : RubberColor.BLACK } },
                { "key" : "rubber.gray", "definition" : { "family" : RenderFamily.RUBBER, "rubberColor" : RubberColor.GRAY } }
            ]
        },
        {
            "family" : "acrylic",
            "label" : "Acrylic, laser-cut",
            "swatches" : [
                { "key" : "acrylic.clear", "definition" : { "family" : RenderFamily.ACRYLIC, "acrylicColor" : AcrylicColor.CLEAR } },
                { "key" : "acrylic.smoke", "definition" : { "family" : RenderFamily.ACRYLIC, "acrylicColor" : AcrylicColor.SMOKE } },
                { "key" : "acrylic.red", "definition" : { "family" : RenderFamily.ACRYLIC, "acrylicColor" : AcrylicColor.RED } },
                { "key" : "acrylic.blue", "definition" : { "family" : RenderFamily.ACRYLIC, "acrylicColor" : AcrylicColor.BLUE } },
                { "key" : "acrylic.green", "definition" : { "family" : RenderFamily.ACRYLIC, "acrylicColor" : AcrylicColor.GREEN } },
                { "key" : "acrylic.orange", "definition" : { "family" : RenderFamily.ACRYLIC, "acrylicColor" : AcrylicColor.ORANGE } }
            ]
        },
        {
            "family" : "polycarb",
            "label" : "Polycarbonate sheet",
            "swatches" : [
                { "key" : "polycarb.clear", "definition" : { "family" : RenderFamily.POLYCARB } }
            ]
        },
        {
            "family" : "plywood_birch",
            "label" : "Birch plywood",
            "swatches" : [
                { "key" : "plywood_birch.natural", "definition" : { "family" : RenderFamily.PLYWOOD_BIRCH } }
            ]
        },
        {
            "family" : "mdf",
            "label" : "MDF",
            "swatches" : [
                { "key" : "mdf.natural", "definition" : { "family" : RenderFamily.MDF } }
            ]
        },
        {
            "family" : "wood_walnut",
            "label" : "Walnut",
            "swatches" : [
                { "key" : "wood_walnut.natural", "definition" : { "family" : RenderFamily.WOOD_WALNUT } }
            ]
        },
        {
            "family" : "wood_maple",
            "label" : "Maple",
            "swatches" : [
                { "key" : "wood_maple.natural", "definition" : { "family" : RenderFamily.WOOD_MAPLE } }
            ]
        },
        {
            "family" : "wood_birch",
            "label" : "Birch, solid",
            "swatches" : [
                { "key" : "wood_birch.natural", "definition" : { "family" : RenderFamily.WOOD_BIRCH } }
            ]
        },
        {
            "family" : "wood_balsa",
            "label" : "Balsa",
            "swatches" : [
                { "key" : "wood_balsa.natural", "definition" : { "family" : RenderFamily.WOOD_BALSA } }
            ]
        },
        {
            "family" : "wood_basswood",
            "label" : "Basswood",
            "swatches" : [
                { "key" : "wood_basswood.natural", "definition" : { "family" : RenderFamily.WOOD_BASSWOOD } }
            ]
        },
        {
            "family" : "wood_pine",
            "label" : "Pine",
            "swatches" : [
                { "key" : "wood_pine.natural", "definition" : { "family" : RenderFamily.WOOD_PINE } }
            ]
        },
        {
            "family" : "light",
            "label" : "Light (emissive)",
            "swatches" : [
                { "key" : "light.warm_white.low", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.WARM_WHITE, "lightBrightness" : LightBrightness.LOW } },
                { "key" : "light.warm_white.medium", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.WARM_WHITE, "lightBrightness" : LightBrightness.MEDIUM } },
                { "key" : "light.warm_white.high", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.WARM_WHITE, "lightBrightness" : LightBrightness.HIGH } },
                { "key" : "light.cool_white.low", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.COOL_WHITE, "lightBrightness" : LightBrightness.LOW } },
                { "key" : "light.cool_white.medium", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.COOL_WHITE, "lightBrightness" : LightBrightness.MEDIUM } },
                { "key" : "light.cool_white.high", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.COOL_WHITE, "lightBrightness" : LightBrightness.HIGH } },
                { "key" : "light.red.low", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.RED, "lightBrightness" : LightBrightness.LOW } },
                { "key" : "light.red.medium", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.RED, "lightBrightness" : LightBrightness.MEDIUM } },
                { "key" : "light.red.high", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.RED, "lightBrightness" : LightBrightness.HIGH } },
                { "key" : "light.green.low", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.GREEN, "lightBrightness" : LightBrightness.LOW } },
                { "key" : "light.green.medium", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.GREEN, "lightBrightness" : LightBrightness.MEDIUM } },
                { "key" : "light.green.high", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.GREEN, "lightBrightness" : LightBrightness.HIGH } },
                { "key" : "light.blue.low", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.BLUE, "lightBrightness" : LightBrightness.LOW } },
                { "key" : "light.blue.medium", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.BLUE, "lightBrightness" : LightBrightness.MEDIUM } },
                { "key" : "light.blue.high", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.BLUE, "lightBrightness" : LightBrightness.HIGH } },
                { "key" : "light.amber.low", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.AMBER, "lightBrightness" : LightBrightness.LOW } },
                { "key" : "light.amber.medium", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.AMBER, "lightBrightness" : LightBrightness.MEDIUM } },
                { "key" : "light.amber.high", "definition" : { "family" : RenderFamily.LIGHT, "lightColor" : LightColor.AMBER, "lightBrightness" : LightBrightness.HIGH } }
            ]
        }
    ];

// =====================================================================================================
// From featurescript/src/RenderMaterial.fs
// =====================================================================================================

/** Name of the attribute Render Material puts on every part it touches. */
export const RENDER_KIT_ATTRIBUTE = "renderKit";

/**
 * Render Material. Sets the exact palette color, optionally the Onshape material, and a
 * `renderKit` attribute on each selected part. A later Render Material on the same part wins.
 */
// VERIFY: "#rkName" refers to a computed parameter set with setFeatureComputedParameter. Old forum
// threads say string values may show in quotes; if so, try "Render: #family" plus a numeric #rkCount.
annotation { "Feature Type Name" : "Render Material",
        "Feature Name Template" : "Render: #rkName",
        "Feature Type Description" : "Tags parts with a render material: exact palette color, Onshape material, and a render tag." }
export const renderMaterial = defineFeature(function(context is Context, id is Id, definition is map)
    precondition
    {
        // CONFIRMED 2026-12-09: compiles. VERIFY (in the UI): only solid parts can be picked.
        annotation { "Name" : "Parts", "Filter" : EntityType.BODY && BodyType.SOLID }
        definition.parts is Query;

        annotation { "Name" : "Material", "UIHint" : UIHint.REMEMBER_PREVIOUS_VALUE }
        definition.family is RenderFamily;

        // Generated: one Color enum per family (and Brightness for Light), shown only for that family.
        renderTintParameters(definition);

        annotation { "Name" : "Set Onshape material", "Default" : true }
        definition.setMaterial is boolean;
    }
    {
        const result = applyRenderMaterial(context, definition);
        const count = result.count;
        const noun = count == 1 ? " part)" : " parts)";
        // CONFIRMED 2026-12-09: setFeatureComputedParameter with a string value runs without error.
    // VERIFY (in the UI): it feeds "#rkName" in the feature list name.
        setFeatureComputedParameter(context, id, {
                    "name" : "rkName",
                    "value" : result.choice.displayName ~ " (" ~ toString(count) ~ noun
                });
    }, { "setMaterial" : true });

/**
 * Resolves Render Material parameters to library ids and values.
 * Returns { familyId, tintId, levelId, key, displayName, rgb, alpha, materialName, density, usesPartColor }.
 * tintId, levelId, and rgb are undefined when they don't apply. key is the RENDER_PALETTE key, or the
 * bare family id for a family that keeps the part's own color.
 */
export function renderChoice(definition is map) returns map
{
    const fam = RENDER_FAMILIES[definition.family];
    if (fam == undefined)
        throw regenError("Pick a material.", ["family"]);

    if (fam.usesPartColor)
    {
        return {
                "familyId" : fam.id,
                "tintId" : undefined,
                "levelId" : undefined,
                "key" : fam.id,
                "displayName" : RENDER_DISPLAY_NAMES[fam.id],
                "rgb" : undefined,
                "alpha" : fam.alpha,
                "materialName" : fam.materialName,
                "density" : fam.density,
                "usesPartColor" : true
            };
    }

    var tintId = fam.fixedTint;
    if (fam.tintParam != "")
    {
        tintId = RENDER_TINT_IDS[definition[fam.tintParam]];
        if (tintId == undefined)
            throw regenError("Pick a color.", [fam.tintParam]);
    }
    var key = fam.id ~ "." ~ tintId;

    var levelId = undefined;
    if (fam.levelParam != "")
    {
        levelId = RENDER_TINT_IDS[definition[fam.levelParam]];
        if (levelId == undefined)
            throw regenError("Pick a brightness.", [fam.levelParam]);
        key = key ~ "." ~ levelId;
    }

    const rgb = RENDER_PALETTE[key];
    if (rgb == undefined)
        throw regenError("Render Kit library has no palette color for " ~ key ~ ". Regenerate RenderKitMaterials.");

    return {
            "familyId" : fam.id,
            "tintId" : tintId,
            "levelId" : levelId,
            "key" : key,
            "displayName" : RENDER_DISPLAY_NAMES[key],
            "rgb" : rgb,
            "alpha" : fam.alpha,
            "materialName" : fam.materialName,
            "density" : fam.density,
            "usesPartColor" : false
        };
}

/** The palette color of a choice as an Onshape Color. Alpha is 0.5 for transmission families. */
export function renderChoiceColor(choice is map) returns Color
{
    // Onshape colors are 0..1. The palette is 8-bit sRGB, so divide by 255.
    // CONFIRMED 2026-12-09: getProperty reads back the exact 8-bit color; alpha 0.5 is stored as 127/255.
    // VERIFY: a GLB export of a Render Material part carries the same 8-bit value (S2 showed it for
    // hand-set colors).
    return color(choice.rgb[0] / 255, choice.rgb[1] / 255, choice.rgb[2] / 255, choice.alpha);
}

/**
 * The work of Render Material, without the feature wrapper, so the dev fixture features can call it.
 * definition: { parts is Query, family is RenderFamily, <tint/level params>, setMaterial is boolean }.
 * Returns { choice, count }. Throws if no solid part is selected.
 */
export function applyRenderMaterial(context is Context, definition is map) returns map
{
    const choice = renderChoice(definition);

    // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): qEntityFilter + qBodyType keep the solid parts; an empty selection throws.
    const parts = qBodyType(qEntityFilter(definition.parts, EntityType.BODY), BodyType.SOLID);
    const count = size(evaluateQuery(context, parts));
    if (count == 0)
        throw regenError("Select at least one part.", ["parts"]);

    // 1. Appearance: the exact palette color. Families that keep the part's color leave it alone.
    if (!choice.usesPartColor)
    {
        // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): setProperty with PropertyType.APPEARANCE and a Color.
        // Spike S3: a hand-set appearance in the Parts list may override this; Render Check flags that.
        setProperty(context, {
                    "entities" : parts,
                    "propertyType" : PropertyType.APPEARANCE,
                    "value" : renderChoiceColor(choice)
                });
    }

    // 2. Onshape material, so mass properties are right. Density is ValueWithUnits (g/cm^3).
    if (definition.setMaterial != false)
    {
        // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): material(name, density) and PropertyType.MATERIAL (Brass reads back 8500 kg/m^3).
        // The names are unverified guesses until spike S5 (materials.json "verified": false).
        setProperty(context, {
                    "entities" : parts,
                    "propertyType" : PropertyType.MATERIAL,
                    "value" : material(choice.materialName, choice.density)
                });
    }

    // 3. The render tag. Setting an attribute by name replaces an earlier one with that name, so a
    // later Render Material wins. undefined map values (tint/level for some families) are dropped.
    // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): setAttribute with "name" replaces; a part tagged twice has one attribute.
    setAttribute(context, {
                "entities" : parts,
                "name" : RENDER_KIT_ATTRIBUTE,
                "attribute" : {
                    "schemaVersion" : RENDER_KIT_SCHEMA_VERSION,
                    "family" : choice.familyId,
                    "tint" : choice.tintId,
                    "level" : choice.levelId,
                    "key" : choice.key
                }
            });

    return { "choice" : choice, "count" : count };
}

// =====================================================================================================
// From featurescript/src/RenderCheck.fs
// =====================================================================================================

/**
 * Render Check. Counts solid parts with no `renderKit` tag, reports "4 of 17 parts have no render
 * material" as a warning, and highlights those parts while the feature dialog is open.
 * It sees only parts that exist at its place in the feature list, so keep it at the end.
 */
annotation { "Feature Type Name" : "Render Check",
        "Feature Type Description" : "Finds parts that have no Render Material yet." }
export const renderCheck = defineFeature(function(context is Context, id is Id, definition is map)
    precondition
    {
        // Off by default until spikes S3 and S5 confirm the mismatch check can work. See below.
        annotation { "Name" : "Also check for changed colors (experimental)", "Default" : false }
        definition.checkColors is boolean;
    }
    {
        runRenderCheck(context, id, definition.checkColors == true);
    }, { "checkColors" : false });

/**
 * The check itself, shared with Render Request. Reports through the feature `id` and returns
 * { total, untagged, mismatched } counts. mismatched is undefined when the color check is off.
 */
export function runRenderCheck(context is Context, id is Id, checkColors is boolean) returns map
{
    // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): qAllSolidBodies() counts plain solid parts.
    // VERIFY: whether it also returns mesh or in-context bodies (not tested).
    // If it also returns mesh or in-context bodies students can't tag, switch to qAllModifiableSolidBodies().
    const allParts = qAllSolidBodies();
    const tagged = qHasAttribute(allParts, RENDER_KIT_ATTRIBUTE);
    const untagged = qSubtraction(allParts, tagged);

    const total = size(evaluateQuery(context, allParts));
    const missing = size(evaluateQuery(context, untagged));

    if (total == 0)
    {
        reportFeatureInfo(context, id, "No parts yet. Render Check looks at parts above it in the feature list.");
        return { "total" : 0, "untagged" : 0, "mismatched" : undefined };
    }

    if (missing > 0)
    {
        // VERIFY: addDebugEntities shows only while the feature dialog is open, like debug().
        addDebugEntities(context, untagged, DebugColor.RED);
        reportFeatureWarning(context, id, toString(missing) ~ " of " ~ toString(total) ~ " parts have no render material");
    }

    var mismatched = undefined;
    if (checkColors)
    {
        mismatched = checkPaletteMismatches(context, tagged);
        if (size(mismatched) > 0)
        {
            // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): DebugColor.MAGENTA exists.
            addDebugEntities(context, qUnion(mismatched), DebugColor.MAGENTA);
            reportFeatureWarning(context, id, toString(size(mismatched)) ~ " tagged parts no longer show their render color. " ~
                        "Reset the part's appearance in the Parts list, or run Render Material again.");
        }
    }

    if (missing == 0 && (mismatched == undefined || size(mismatched) == 0))
        reportFeatureInfo(context, id, "All " ~ toString(total) ~ " parts have a render material.");

    return { "total" : total, "untagged" : missing, "mismatched" : mismatched == undefined ? undefined : size(mismatched) };
}

// =====================================================================================================
// EXPERIMENTAL: palette mismatch check. DEPENDS ON SPIKES S3 AND S5. Off by default.
//
// S3 asks whether a hand-set appearance (Parts list > Appearance) overrides the color a feature set.
// Forum reports say a manual appearance wins over FeatureScript's setProperty, which is exactly the case
// this flags. S5 asks whether getProperty can read APPEARANCE back during regeneration. If it can't, or
// it returns the feature-set color instead of the displayed one, this check can never fire and should
// be removed (and the checkbox with it). Tolerance matches the resolver: +/-2 per 8-bit channel.
// =====================================================================================================

/** Tagged parts whose current appearance is not their palette color. Returns an array of part queries. */
export function checkPaletteMismatches(context is Context, tagged is Query) returns array
{
    var out = [];
    for (var part in evaluateQuery(context, tagged))
    {
        // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): getAttribute returns the map setAttribute stored.
        const tag = getAttribute(context, { "entity" : part, "name" : RENDER_KIT_ATTRIBUTE });
        if (tag == undefined || tag.key == undefined)
            continue;
        const expected = RENDER_PALETTE[tag.key];
        if (expected == undefined)
            continue; // plastic_satin keeps the part's own color, or the tag is from an older library
        // CONFIRMED in Onshape 2026-12-09 (std 3132, MCP paste test): getProperty reads APPEARANCE as { red, green, blue, alpha } in 0..1,
        // and it sees a later feature's setProperty. VERIFY (S3): whether it sees a Parts-list appearance.
        const current = try silent(getProperty(context, { "entity" : part, "propertyType" : PropertyType.APPEARANCE }));
        if (current == undefined)
            continue;
        const actual = [round(current.red * 255), round(current.green * 255), round(current.blue * 255)];
        for (var i = 0; i < 3; i += 1)
        {
            if (abs(actual[i] - expected[i]) > 2)
            {
                out = append(out, part);
                break;
            }
        }
    }
    return out;
}
