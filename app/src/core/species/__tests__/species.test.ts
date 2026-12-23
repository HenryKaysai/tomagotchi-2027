import { describe, expect, it } from "vitest";
import {
  DEFAULT_TENTACLE_NODES_PER_STRAND,
  DEFAULT_TENTACLE_SEGMENT_LENGTH,
  DEFAULT_TENTACLE_STRAND_COUNT,
  getSpeciesDefaultName,
  getSpeciesDefinition,
  getSpeciesPalette,
  hasColorVariant,
  isValidSpecies,
  listSpeciesDefinitions,
  ORDERED_SPECIES,
  resolveColorVariant,
  SPECIES_DEFINITIONS,
  SpeciesCatalog,
  TentacleChainSimulation,
} from "../index.ts";

describe("SpeciesCatalog definitions and palettes", () => {
  it("defines all twelve species with 10 color variants each", () => {
    const definitions = listSpeciesDefinitions();
    expect(definitions).toBe(ORDERED_SPECIES);
    expect(definitions.map((item) => item.id)).toEqual([
      "axolotl",
      "stingray",
      "jellyfish",
      "frog",
      "fish",
      "pufferfish",
      "turtle",
      "octopus",
      "seahorse",
      "penguin",
      "otter",
      "whale",
    ]);

    for (const def of definitions) {
      expect(def.colorVariants.length).toBe(10);
      expect(hasColorVariant(def.id, def.defaultColorVariant)).toBe(true);
      expect(def.displayNamePtBr.trim().length).toBeGreaterThan(0);
      expect(def.exclusiveBehaviorLabelPtBr.trim().length).toBeGreaterThan(0);

      for (const variant of def.colorVariants) {
        expect(variant.id.trim().length).toBeGreaterThan(0);
        expect(variant.swatchHex.startsWith("#")).toBe(true);
        expect(variant.palette.body.length).toBeGreaterThan(0);
        expect(variant.palette.outline.length).toBeGreaterThan(0);
      }
    }

    expect(SPECIES_DEFINITIONS.axolotl.colorVariants.length).toBe(10);
    for (const def of definitions) {
      const ids = def.colorVariants.map((variant) => variant.id);
      const labels = def.colorVariants.map((variant) => variant.labelPtBr);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(labels).size).toBe(labels.length);
    }
    expect(getSpeciesDefaultName("axolotl")).toBe("Axolote");
    expect(getSpeciesDefaultName("stingray")).toBe("Arraia");
    expect(getSpeciesDefaultName("jellyfish")).toBe("Água-viva");
  });

  it("validates species ids and resolves color variants with safe fallback", () => {
    expect(isValidSpecies("axolotl")).toBe(true);
    expect(isValidSpecies("stingray")).toBe(true);
    expect(isValidSpecies("jellyfish")).toBe(true);
    expect(isValidSpecies("shark")).toBe(false);
    expect(isValidSpecies("whale")).toBe(true);
    expect(isValidSpecies("toString")).toBe(false);
    expect(isValidSpecies(42)).toBe(false);

    expect(getSpeciesDefinition("unknown").id).toBe("axolotl");

    expect(resolveColorVariant("axolotl", "  LAVENDER ").id).toBe("lavender");
    expect(resolveColorVariant("stingray", "coral").id).toBe("coral");
    expect(resolveColorVariant("stingray", "pink").id).toBe("ocean");
    expect(resolveColorVariant("jellyfish", "nonexistent").id).toBe("bioluminescent");

    expect(getSpeciesPalette("jellyfish", "amethyst")).toEqual(
      resolveColorVariant("jellyfish", "amethyst").palette,
    );
  });
});

describe("SpeciesCatalog active pet uniqueness and switching (UC-03.01, RN-04)", () => {
  it("always maintains exactly 1 active pet across species switches and preserves position", () => {
    const catalog = new SpeciesCatalog({
      initialSpecies: "axolotl",
      initialColorVariant: "pink",
      initialPosition: { x: 420, y: 260 },
    });

    expect(catalog.getActivePets()).toHaveLength(1);
    expect(catalog.getActivePet().species).toBe("axolotl");
    expect(catalog.getActivePet().colorVariant).toBe("pink");
    expect(catalog.getActivePet().position).toEqual({ x: 420, y: 260 });

    const toStingray = catalog.switchSpecies("stingray");
    expect(toStingray.activeCount).toBe(1);
    expect(toStingray.previousSpecies).toBe("axolotl");
    expect(toStingray.species).toBe("stingray");
    expect(toStingray.colorVariant).toBe("ocean");
    expect(toStingray.colorFallbackApplied).toBe(true);
    expect(catalog.getActivePets()).toHaveLength(1);
    expect(catalog.getActivePet().position).toEqual({ x: 420, y: 260 });

    const toJellyfish = catalog.switchSpecies("jellyfish", "amethyst");
    expect(toJellyfish.activeCount).toBe(1);
    expect(toJellyfish.species).toBe("jellyfish");
    expect(toJellyfish.colorVariant).toBe("amethyst");
    expect(toJellyfish.colorFallbackApplied).toBe(false);
    expect(catalog.getActivePets()).toHaveLength(1);
    expect(catalog.getActivePet().species).toBe("jellyfish");
    expect(catalog.getActivePet().position).toEqual({ x: 420, y: 260 });

    const backToAxolotl = catalog.switchSpecies("axolotl", "invalid_color");
    expect(backToAxolotl.species).toBe("axolotl");
    expect(backToAxolotl.colorVariant).toBe("pink");
    expect(backToAxolotl.colorFallbackApplied).toBe(true);
    expect(catalog.getActivePets()).toHaveLength(1);
  });

  it("validates color updates on the active species with safe fallback", () => {
    const catalog = new SpeciesCatalog({
      initialSpecies: "stingray",
      initialColorVariant: "ocean",
    });

    const valid = catalog.setColorVariant("midnight");
    expect(valid.colorVariant).toBe("midnight");
    expect(valid.fallbackApplied).toBe(false);

    const invalid = catalog.setColorVariant("pink");
    expect(invalid.colorVariant).toBe("ocean");
    expect(invalid.fallbackApplied).toBe(true);
  });
});

describe("SpeciesCatalog exclusive species behaviors (RF-011)", () => {
  it("triggers axolotl yawn and edge cling exclusive behaviors", () => {
    const catalog = new SpeciesCatalog({
      initialSpecies: "axolotl",
      rng: () => 0.5,
    });

    const yawn = catalog.triggerExclusiveBehavior("autonomous");
    expect(yawn.kind).toBe("yawn");
    catalog.step(yawn.durationMs * 0.5);
    expect(catalog.getExclusiveRenderParams().yawnIntensity).toBeGreaterThan(0.8);

    catalog.step(yawn.durationMs);
    expect(catalog.getActivePet().exclusiveBehavior.kind).toBe("idle");

    const cling = catalog.triggerExclusiveBehavior("edge_cling");
    expect(cling.kind).toBe("edge_cling");
    catalog.step(cling.durationMs * 0.5);
    expect(catalog.getExclusiveRenderParams().edgeClingIntensity).toBeGreaterThan(0.8);

    catalog.resetBehavior();
    catalog.step(16, { allowAutonomous: true, motionState: "edge_peek" });
    expect(catalog.getActivePet().exclusiveBehavior.kind).toBe("edge_cling");
  });

  it("triggers stingray broad glide, pirouette on pet, and rapid spin on poke", () => {
    const catalog = new SpeciesCatalog({
      initialSpecies: "stingray",
      rng: () => 0.5,
    });

    const glide = catalog.triggerExclusiveBehavior("autonomous");
    expect(glide.kind).toBe("broad_glide");
    catalog.step(glide.durationMs * 0.5);
    expect(catalog.getExclusiveRenderParams().glideIntensity).toBeGreaterThan(0.8);

    const pirouette = catalog.triggerExclusiveBehavior("pet");
    expect(pirouette.kind).toBe("pirouette");
    catalog.step(pirouette.durationMs * 0.5);
    const midPirouetteSpin = catalog.getExclusiveRenderParams().spinAngleRad;
    expect(midPirouetteSpin).toBeGreaterThan(2.5);
    expect(midPirouetteSpin).toBeLessThan(3.8);

    const rapidSpin = catalog.triggerExclusiveBehavior("poke");
    expect(rapidSpin.kind).toBe("rapid_spin");
    catalog.step(rapidSpin.durationMs * 0.5);
    const midRapidSpin = catalog.getExclusiveRenderParams().spinAngleRad;
    expect(midRapidSpin).toBeGreaterThan(midPirouetteSpin * 2);
  });

  it("triggers jellyfish bell pulse, intense touch bioluminescence, and poke mini shock", () => {
    const catalog = new SpeciesCatalog({
      initialSpecies: "jellyfish",
      rng: () => 0.5,
    });

    const bellPulse = catalog.triggerExclusiveBehavior("autonomous");
    expect(bellPulse.kind).toBe("bell_pulse");
    catalog.step(bellPulse.durationMs * 0.5);
    const ambientGlow = catalog.getExclusiveRenderParams().bioluminescenceIntensity;
    expect(ambientGlow).toBeGreaterThan(0.2);

    const touchPulse = catalog.triggerExclusiveBehavior("pet");
    expect(touchPulse.kind).toBe("bioluminescent_pulse");
    catalog.step(touchPulse.durationMs * 0.2);
    const touchGlow = catalog.getExclusiveRenderParams().bioluminescenceIntensity;
    expect(touchGlow).toBeGreaterThan(ambientGlow);
    expect(touchGlow).toBeGreaterThan(0.8);

    const shock = catalog.triggerExclusiveBehavior("poke");
    expect(shock.kind).toBe("mini_shock");
    catalog.step(shock.durationMs * 0.2);
    expect(catalog.getExclusiveRenderParams().shockIntensity).toBeGreaterThan(0.8);
  });

  it("names the frog Perereco and triggers croak on pet/autonomous and a big hop on poke", () => {
    expect(SPECIES_DEFINITIONS.frog.displayNamePtBr).toBe("Sapinho");
    expect(getSpeciesDefaultName("frog")).toBe("Perereco");
    expect(isValidSpecies("frog")).toBe(true);

    const catalog = new SpeciesCatalog({ initialSpecies: "frog", rng: () => 0.5 });
    expect(catalog.getActiveColorVariant()).toBe("leaf");

    const croak = catalog.triggerExclusiveBehavior("pet");
    expect(croak.kind).toBe("croak");
    catalog.step(croak.durationMs * 0.5);
    expect(catalog.getExclusiveRenderParams().croakIntensity).toBeGreaterThan(0.8);
    expect(catalog.getExclusiveRenderParams().hopIntensity).toBe(0);

    expect(catalog.triggerExclusiveBehavior("autonomous").kind).toBe("croak");

    const hop = catalog.triggerExclusiveBehavior("poke");
    expect(hop.kind).toBe("big_hop");
    catalog.step(hop.durationMs * 0.5);
    expect(catalog.getExclusiveRenderParams().hopIntensity).toBeGreaterThan(0.8);
    expect(catalog.getExclusiveRenderParams().croakIntensity).toBe(0);
  });

  it("ignores non-positive deltaMs cleanly during step", () => {
    const catalog = new SpeciesCatalog({ initialSpecies: "stingray" });
    catalog.triggerExclusiveBehavior("pet");
    const before = catalog.getActivePet().exclusiveBehavior;
    catalog.step(0);
    catalog.step(-50);
    catalog.step(Number.NaN);
    expect(catalog.getActivePet().exclusiveBehavior).toEqual(before);
  });
});

describe("TentacleChainSimulation physics", () => {
  it("keeps jellyfish tentacle nodes finite, connected, and responsive to movement and shock", () => {
    const sim = new TentacleChainSimulation();
    sim.reset({ x: 300, y: 200 });

    const initial = sim.getStrands();
    expect(initial).toHaveLength(DEFAULT_TENTACLE_STRAND_COUNT);
    for (const strand of initial) {
      expect(strand.nodes).toHaveLength(DEFAULT_TENTACLE_NODES_PER_STRAND);
    }

    const moved = sim.step({
      anchor: { x: 360, y: 220 },
      tilt: 0.2,
      pulsePhase: 1.5,
      shockIntensity: 0.9,
      deltaMs: 120,
    });

    for (const strand of moved) {
      for (let i = 0; i < strand.nodes.length; i++) {
        const node = strand.nodes[i];
        expect(node).toBeDefined();
        if (!node) continue;
        expect(Number.isFinite(node.x)).toBe(true);
        expect(Number.isFinite(node.y)).toBe(true);
        if (i > 0) {
          const prev = strand.nodes[i - 1];
          if (prev) {
            const dist = Math.hypot(node.x - prev.x, node.y - prev.y);
            expect(dist).toBeLessThan(DEFAULT_TENTACLE_SEGMENT_LENGTH * 3);
          }
        }
      }
    }
  });
});

describe("Newer species (fish, pufferfish, turtle, octopus, seahorse, penguin, otter, whale)", () => {
  const NEWER = [
    ["fish", "Beto", "fin_flare"],
    ["pufferfish", "Bolota", "puff_up"],
    ["turtle", "Tuca", "shell_hide"],
    ["octopus", "Polvilho", "ink_puff"],
    ["seahorse", "Pipoca", "tail_curl"],
    ["penguin", "Picolé", "flipper_flap"],
    ["otter", "Tita", "float_back"],
    ["whale", "Jubinha", "spout"],
  ] as const;

  it("have a default name and run their exclusive move on any trigger", () => {
    for (const [species, name, kind] of NEWER) {
      expect(getSpeciesDefaultName(species)).toBe(name);
      const catalog = new SpeciesCatalog({ initialSpecies: species, rng: () => 0.5 });
      expect(catalog.getActiveColorVariant()).toBe(
        SPECIES_DEFINITIONS[species].defaultColorVariant,
      );
      for (const trigger of ["pet", "poke", "autonomous"] as const) {
        const move = catalog.triggerExclusiveBehavior(trigger);
        expect(move.kind).toBe(kind);
        catalog.step(move.durationMs * 0.5);
        const params = catalog.getExclusiveRenderParams();
        expect(params.specialIntensity).toBeGreaterThan(0.8);
        expect(params.hopIntensity).toBe(0);
        catalog.step(move.durationMs);
        expect(catalog.getExclusiveRenderParams().specialIntensity).toBe(0);
      }
    }
  });
});
