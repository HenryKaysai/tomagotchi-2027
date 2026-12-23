import type { MotionPoint } from "../motion/index.ts";
import type { PetSpecies } from "../storage/petProfile.ts";
import type {
  ActiveExclusiveBehavior,
  ActiveExclusiveBehaviorKind,
  ActivePetSlot,
  ColorVariantUpdateResult,
  ExclusiveBehaviorTrigger,
  ExclusiveRenderParams,
  SpeciesCatalogOptions,
  SpeciesColorPalette,
  SpeciesColorVariant,
  SpeciesDefinition,
  SpeciesStepContext,
  SpeciesSwitchResult,
} from "./types.ts";

const AXOLOTL_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "pink",
  labelPtBr: "Rosa Clássico",
  swatchHex: "#f9a8d4",
  palette: Object.freeze({
    body: "#f9a8d4",
    bodyShade: "#f472b6",
    belly: "#fff1f7",
    fin: "rgba(244, 114, 182, 0.52)",
    accent: "#ec4899",
    accentTip: "#e11d48",
    glow: "rgba(244, 114, 182, 0.28)",
    outline: "#9d174d",
    cheek: "rgba(244, 63, 94, 0.5)",
    eye: "#1e1b2e",
  }),
});

const STINGRAY_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "ocean",
  labelPtBr: "Azul Oceano",
  swatchHex: "#38bdf8",
  palette: Object.freeze({
    body: "#38bdf8",
    bodyShade: "#0369a1",
    belly: "#f0f9ff",
    fin: "rgba(56, 189, 248, 0.42)",
    accent: "#e0f2fe",
    accentTip: "#075985",
    glow: "rgba(125, 211, 252, 0.34)",
    outline: "#0c4a6e",
    cheek: "rgba(244, 114, 182, 0.32)",
    eye: "#0f172a",
  }),
});

const JELLYFISH_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "bioluminescent",
  labelPtBr: "Bioluminescente",
  swatchHex: "#22d3ee",
  palette: Object.freeze({
    body: "rgba(103, 232, 249, 0.78)",
    bodyShade: "rgba(6, 182, 212, 0.9)",
    belly: "rgba(236, 254, 255, 0.82)",
    fin: "rgba(165, 243, 252, 0.65)",
    accent: "#06b6d4",
    accentTip: "#a5f3fc",
    glow: "rgba(34, 211, 238, 0.56)",
    outline: "#155e75",
    cheek: "rgba(244, 114, 182, 0.34)",
    eye: "#083344",
  }),
});

const FROG_DEFAULT_VARIANT: SpeciesColorVariant = Object.freeze({
  id: "leaf",
  labelPtBr: "Verde Folha",
  swatchHex: "#4ade80",
  palette: Object.freeze({
    body: "#4ade80",
    bodyShade: "#15803d",
    belly: "#fefce8",
    fin: "rgba(74, 222, 128, 0.5)",
    accent: "#166534",
    accentTip: "#facc15",
    glow: "rgba(134, 239, 172, 0.3)",
    outline: "#14532d",
    cheek: "rgba(236, 72, 153, 0.62)",
    eye: "#0f172a",
  }),
});

export const SPECIES_DEFINITIONS: Readonly<Record<PetSpecies, SpeciesDefinition>> = Object.freeze({
  axolotl: Object.freeze({
    id: "axolotl",
    displayNamePtBr: "Axolote",
    defaultNamePtBr: "Axolote",
    descriptionPtBr: "Fofo e curioso, adora bocejar e grudar nas bordas da tela.",
    exclusiveBehaviorId: "yawn_and_edge_cling",
    exclusiveBehaviorLabelPtBr: "Bocejo e grudar na borda",
    defaultColorVariant: "pink",
    colorVariants: Object.freeze([
      AXOLOTL_DEFAULT_VARIANT,
      Object.freeze({
        id: "lavender",
        labelPtBr: "Lavanda",
        swatchHex: "#c4b5fd",
        palette: Object.freeze({
          body: "#d8b4fe",
          bodyShade: "#c084fc",
          belly: "#faf5ff",
          fin: "rgba(167, 139, 250, 0.52)",
          accent: "#a855f7",
          accentTip: "#7c3aed",
          glow: "rgba(167, 139, 250, 0.28)",
          outline: "#5b21b6",
          cheek: "rgba(236, 72, 153, 0.28)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "golden",
        labelPtBr: "Dourado",
        swatchHex: "#fcd34d",
        palette: Object.freeze({
          body: "#fcd34d",
          bodyShade: "#fbbf24",
          belly: "#fffbeb",
          fin: "rgba(251, 191, 36, 0.52)",
          accent: "#f59e0b",
          accentTip: "#ea580c",
          glow: "rgba(251, 191, 36, 0.28)",
          outline: "#92400e",
          cheek: "rgba(249, 115, 22, 0.3)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mint",
        labelPtBr: "Menta",
        swatchHex: "#6ee7b7",
        palette: Object.freeze({
          body: "#6ee7b7",
          bodyShade: "#34d399",
          belly: "#ecfdf5",
          fin: "rgba(52, 211, 153, 0.5)",
          accent: "#10b981",
          accentTip: "#047857",
          glow: "rgba(52, 211, 153, 0.28)",
          outline: "#065f46",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "leucistic",
        labelPtBr: "Leucístico",
        swatchHex: "#fdf2f8",
        palette: Object.freeze({
          body: "#fdf2f8",
          bodyShade: "#fbcfe8",
          belly: "#ffffff",
          fin: "rgba(251, 207, 232, 0.52)",
          accent: "#f43f5e",
          accentTip: "#be123c",
          glow: "rgba(251, 207, 232, 0.28)",
          outline: "#9f1239",
          cheek: "rgba(244, 63, 94, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "wild",
        labelPtBr: "Selvagem",
        swatchHex: "#a3a36b",
        palette: Object.freeze({
          body: "#a3a36b",
          bodyShade: "#6b6b3a",
          belly: "#ecebd0",
          fin: "rgba(107, 107, 58, 0.52)",
          accent: "#7c6f3a",
          accentTip: "#4d4320",
          glow: "rgba(107, 107, 58, 0.28)",
          outline: "#3f3a1c",
          cheek: "rgba(217, 119, 6, 0.3)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "melanoid",
        labelPtBr: "Melanóide",
        swatchHex: "#57534e",
        palette: Object.freeze({
          body: "#57534e",
          bodyShade: "#292524",
          belly: "#a8a29e",
          fin: "rgba(41, 37, 36, 0.52)",
          accent: "#44403c",
          accentTip: "#1c1917",
          glow: "rgba(41, 37, 36, 0.28)",
          outline: "#0c0a09",
          cheek: "rgba(244, 114, 182, 0.3)",
          eye: "#0c0a09",
        }),
      }),
      Object.freeze({
        id: "copper",
        labelPtBr: "Cobre",
        swatchHex: "#fdba74",
        palette: Object.freeze({
          body: "#fdba74",
          bodyShade: "#ea580c",
          belly: "#fff7ed",
          fin: "rgba(234, 88, 12, 0.52)",
          accent: "#f97316",
          accentTip: "#c2410c",
          glow: "rgba(234, 88, 12, 0.28)",
          outline: "#7c2d12",
          cheek: "rgba(239, 68, 68, 0.3)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sky",
        labelPtBr: "Azul Céu",
        swatchHex: "#93c5fd",
        palette: Object.freeze({
          body: "#93c5fd",
          bodyShade: "#60a5fa",
          belly: "#eff6ff",
          fin: "rgba(96, 165, 250, 0.52)",
          accent: "#3b82f6",
          accentTip: "#1d4ed8",
          glow: "rgba(96, 165, 250, 0.28)",
          outline: "#1e3a8a",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "peach",
        labelPtBr: "Pêssego",
        swatchHex: "#fecdd3",
        palette: Object.freeze({
          body: "#fecdd3",
          bodyShade: "#fda4af",
          belly: "#fff1f2",
          fin: "rgba(253, 164, 175, 0.52)",
          accent: "#fb7185",
          accentTip: "#e11d48",
          glow: "rgba(253, 164, 175, 0.28)",
          outline: "#9f1239",
          cheek: "rgba(244, 63, 94, 0.38)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  stingray: Object.freeze({
    id: "stingray",
    displayNamePtBr: "Arraia",
    defaultNamePtBr: "Arraia",
    descriptionPtBr: "Elegante e brincalhona, plana com asas fluidas e faz piruetas.",
    exclusiveBehaviorId: "broad_glide_pirouette",
    exclusiveBehaviorLabelPtBr: "Planar amplo e pirueta",
    defaultColorVariant: "ocean",
    colorVariants: Object.freeze([
      STINGRAY_DEFAULT_VARIANT,
      Object.freeze({
        id: "coral",
        labelPtBr: "Coral Suave",
        swatchHex: "#fb7185",
        palette: Object.freeze({
          body: "#fb7185",
          bodyShade: "#be123c",
          belly: "#fff1f2",
          fin: "rgba(251, 113, 133, 0.42)",
          accent: "#ffe4e6",
          accentTip: "#9f1239",
          glow: "rgba(253, 164, 175, 0.34)",
          outline: "#881337",
          cheek: "rgba(244, 63, 94, 0.34)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "midnight",
        labelPtBr: "Manta Noturna",
        swatchHex: "#818cf8",
        palette: Object.freeze({
          body: "#818cf8",
          bodyShade: "#3730a3",
          belly: "#eef2ff",
          fin: "rgba(129, 140, 248, 0.42)",
          accent: "#e0e7ff",
          accentTip: "#312e81",
          glow: "rgba(165, 180, 252, 0.34)",
          outline: "#312e81",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sand",
        labelPtBr: "Areia",
        swatchHex: "#d6c4a0",
        palette: Object.freeze({
          body: "#d6c4a0",
          bodyShade: "#8b7355",
          belly: "#fdfaf3",
          fin: "rgba(214, 196, 160, 0.42)",
          accent: "#fff7e6",
          accentTip: "#5c4a32",
          glow: "rgba(231, 216, 184, 0.34)",
          outline: "#4a3b28",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "emerald",
        labelPtBr: "Esmeralda",
        swatchHex: "#34d399",
        palette: Object.freeze({
          body: "#34d399",
          bodyShade: "#047857",
          belly: "#ecfdf5",
          fin: "rgba(52, 211, 153, 0.42)",
          accent: "#d1fae5",
          accentTip: "#065f46",
          glow: "rgba(110, 231, 183, 0.34)",
          outline: "#064e3b",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "sunset",
        labelPtBr: "Pôr do Sol",
        swatchHex: "#fb923c",
        palette: Object.freeze({
          body: "#fb923c",
          bodyShade: "#c2410c",
          belly: "#fff7ed",
          fin: "rgba(251, 146, 60, 0.42)",
          accent: "#ffedd5",
          accentTip: "#9a3412",
          glow: "rgba(253, 186, 116, 0.34)",
          outline: "#7c2d12",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "lilac",
        labelPtBr: "Lilás",
        swatchHex: "#c4b5fd",
        palette: Object.freeze({
          body: "#c4b5fd",
          bodyShade: "#7c3aed",
          belly: "#f5f3ff",
          fin: "rgba(196, 181, 253, 0.42)",
          accent: "#ede9fe",
          accentTip: "#5b21b6",
          glow: "rgba(221, 214, 254, 0.34)",
          outline: "#4c1d95",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "graphite",
        labelPtBr: "Grafite",
        swatchHex: "#64748b",
        palette: Object.freeze({
          body: "#64748b",
          bodyShade: "#1e293b",
          belly: "#f1f5f9",
          fin: "rgba(100, 116, 139, 0.42)",
          accent: "#e2e8f0",
          accentTip: "#0f172a",
          glow: "rgba(148, 163, 184, 0.34)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "golden",
        labelPtBr: "Dourada",
        swatchHex: "#facc15",
        palette: Object.freeze({
          body: "#facc15",
          bodyShade: "#a16207",
          belly: "#fefce8",
          fin: "rgba(250, 204, 21, 0.42)",
          accent: "#fef9c3",
          accentTip: "#854d0e",
          glow: "rgba(253, 224, 71, 0.34)",
          outline: "#713f12",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "aqua",
        labelPtBr: "Água-marinha",
        swatchHex: "#2dd4bf",
        palette: Object.freeze({
          body: "#2dd4bf",
          bodyShade: "#0f766e",
          belly: "#f0fdfa",
          fin: "rgba(45, 212, 191, 0.42)",
          accent: "#ccfbf1",
          accentTip: "#115e59",
          glow: "rgba(94, 234, 212, 0.34)",
          outline: "#134e4a",
          cheek: "rgba(244, 114, 182, 0.32)",
          eye: "#0f172a",
        }),
      }),
    ]),
  }),
  jellyfish: Object.freeze({
    id: "jellyfish",
    displayNamePtBr: "Água-viva",
    defaultNamePtBr: "Água-viva",
    descriptionPtBr: "Luminosa e serena, pulsa a cúpula e brilha intensamente ao toque.",
    exclusiveBehaviorId: "bioluminescent_pulse",
    exclusiveBehaviorLabelPtBr: "Pulso bioluminescente",
    defaultColorVariant: "bioluminescent",
    colorVariants: Object.freeze([
      JELLYFISH_DEFAULT_VARIANT,
      Object.freeze({
        id: "amethyst",
        labelPtBr: "Ametista",
        swatchHex: "#c084fc",
        palette: Object.freeze({
          body: "rgba(216, 180, 254, 0.78)",
          bodyShade: "rgba(192, 132, 252, 0.88)",
          belly: "rgba(250, 245, 255, 0.82)",
          fin: "rgba(233, 213, 255, 0.65)",
          accent: "#c084fc",
          accentTip: "#f5d0fe",
          glow: "rgba(192, 132, 252, 0.56)",
          outline: "#581c87",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#2e1065",
        }),
      }),
      Object.freeze({
        id: "rose",
        labelPtBr: "Quartzo Rosa",
        swatchHex: "#f472b6",
        palette: Object.freeze({
          body: "rgba(249, 168, 212, 0.78)",
          bodyShade: "rgba(244, 114, 182, 0.88)",
          belly: "rgba(253, 242, 248, 0.84)",
          fin: "rgba(251, 207, 232, 0.65)",
          accent: "#f472b6",
          accentTip: "#fde68a",
          glow: "rgba(244, 114, 182, 0.56)",
          outline: "#831843",
          cheek: "rgba(244, 63, 94, 0.32)",
          eye: "#500724",
        }),
      }),
      Object.freeze({
        id: "moon",
        labelPtBr: "Lua Perolada",
        swatchHex: "#e2e8f0",
        palette: Object.freeze({
          body: "rgba(241, 245, 249, 0.78)",
          bodyShade: "rgba(203, 213, 225, 0.88)",
          belly: "rgba(255, 255, 255, 0.82)",
          fin: "rgba(248, 250, 252, 0.65)",
          accent: "#cbd5e1",
          accentTip: "#f0abfc",
          glow: "rgba(203, 213, 225, 0.56)",
          outline: "#475569",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#1e293b",
        }),
      }),
      Object.freeze({
        id: "aurora",
        labelPtBr: "Aurora",
        swatchHex: "#4ade80",
        palette: Object.freeze({
          body: "rgba(134, 239, 172, 0.78)",
          bodyShade: "rgba(34, 197, 94, 0.88)",
          belly: "rgba(240, 253, 244, 0.82)",
          fin: "rgba(187, 247, 208, 0.65)",
          accent: "#22c55e",
          accentTip: "#a5f3fc",
          glow: "rgba(34, 197, 94, 0.56)",
          outline: "#14532d",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#052e16",
        }),
      }),
      Object.freeze({
        id: "amber",
        labelPtBr: "Âmbar",
        swatchHex: "#fbbf24",
        palette: Object.freeze({
          body: "rgba(253, 230, 138, 0.78)",
          bodyShade: "rgba(245, 158, 11, 0.88)",
          belly: "rgba(255, 251, 235, 0.82)",
          fin: "rgba(254, 243, 199, 0.65)",
          accent: "#f59e0b",
          accentTip: "#fda4af",
          glow: "rgba(245, 158, 11, 0.56)",
          outline: "#78350f",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#451a03",
        }),
      }),
      Object.freeze({
        id: "sapphire",
        labelPtBr: "Safira",
        swatchHex: "#3b82f6",
        palette: Object.freeze({
          body: "rgba(147, 197, 253, 0.78)",
          bodyShade: "rgba(59, 130, 246, 0.88)",
          belly: "rgba(239, 246, 255, 0.82)",
          fin: "rgba(191, 219, 254, 0.65)",
          accent: "#3b82f6",
          accentTip: "#c4b5fd",
          glow: "rgba(59, 130, 246, 0.56)",
          outline: "#1e3a8a",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#172554",
        }),
      }),
      Object.freeze({
        id: "ruby",
        labelPtBr: "Rubi",
        swatchHex: "#f43f5e",
        palette: Object.freeze({
          body: "rgba(253, 164, 175, 0.78)",
          bodyShade: "rgba(244, 63, 94, 0.88)",
          belly: "rgba(255, 241, 242, 0.82)",
          fin: "rgba(254, 205, 211, 0.65)",
          accent: "#f43f5e",
          accentTip: "#fde68a",
          glow: "rgba(244, 63, 94, 0.56)",
          outline: "#881337",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#4c0519",
        }),
      }),
      Object.freeze({
        id: "lime",
        labelPtBr: "Limão Neon",
        swatchHex: "#a3e635",
        palette: Object.freeze({
          body: "rgba(217, 249, 157, 0.78)",
          bodyShade: "rgba(132, 204, 22, 0.88)",
          belly: "rgba(247, 254, 231, 0.82)",
          fin: "rgba(236, 252, 203, 0.65)",
          accent: "#84cc16",
          accentTip: "#67e8f9",
          glow: "rgba(132, 204, 22, 0.56)",
          outline: "#365314",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#1a2e05",
        }),
      }),
      Object.freeze({
        id: "sunset",
        labelPtBr: "Crepúsculo",
        swatchHex: "#fb923c",
        palette: Object.freeze({
          body: "rgba(253, 186, 116, 0.78)",
          bodyShade: "rgba(249, 115, 22, 0.88)",
          belly: "rgba(255, 247, 237, 0.82)",
          fin: "rgba(254, 215, 170, 0.65)",
          accent: "#f97316",
          accentTip: "#f0abfc",
          glow: "rgba(249, 115, 22, 0.56)",
          outline: "#7c2d12",
          cheek: "rgba(244, 114, 182, 0.34)",
          eye: "#431407",
        }),
      }),
    ]),
  }),
  frog: Object.freeze({
    id: "frog",
    displayNamePtBr: "Sapinho",
    defaultNamePtBr: "Perereco",
    descriptionPtBr:
      "Nadador e tagarela, nada de peito batendo as pernas e infla o papo para coaxar.",
    exclusiveBehaviorId: "hop_and_croak",
    exclusiveBehaviorLabelPtBr: "Pulão e coaxar",
    defaultColorVariant: "leaf",
    colorVariants: Object.freeze([
      FROG_DEFAULT_VARIANT,
      Object.freeze({
        id: "dart",
        labelPtBr: "Azul Dardo",
        swatchHex: "#38bdf8",
        palette: Object.freeze({
          body: "#38bdf8",
          bodyShade: "#1d4ed8",
          belly: "#e0f2fe",
          fin: "rgba(56, 189, 248, 0.5)",
          accent: "#0f172a",
          accentTip: "#facc15",
          glow: "rgba(125, 211, 252, 0.3)",
          outline: "#0c4a6e",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "tangerine",
        labelPtBr: "Tangerina",
        swatchHex: "#fb923c",
        palette: Object.freeze({
          body: "#fb923c",
          bodyShade: "#c2410c",
          belly: "#fff7ed",
          fin: "rgba(251, 146, 60, 0.5)",
          accent: "#7c2d12",
          accentTip: "#fde047",
          glow: "rgba(253, 186, 116, 0.3)",
          outline: "#7c2d12",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#1c1917",
        }),
      }),
      Object.freeze({
        id: "lime",
        labelPtBr: "Limão",
        swatchHex: "#a3e635",
        palette: Object.freeze({
          body: "#a3e635",
          bodyShade: "#4d7c0f",
          belly: "#f7fee7",
          fin: "rgba(163, 230, 53, 0.5)",
          accent: "#365314",
          accentTip: "#fde047",
          glow: "rgba(163, 230, 53, 0.3)",
          outline: "#1a2e05",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "strawberry",
        labelPtBr: "Morango",
        swatchHex: "#ef4444",
        palette: Object.freeze({
          body: "#ef4444",
          bodyShade: "#991b1b",
          belly: "#fef2f2",
          fin: "rgba(239, 68, 68, 0.5)",
          accent: "#1e3a8a",
          accentTip: "#facc15",
          glow: "rgba(239, 68, 68, 0.3)",
          outline: "#450a0a",
          cheek: "rgba(251, 191, 36, 0.5)",
          eye: "#1c1917",
        }),
      }),
      Object.freeze({
        id: "golden",
        labelPtBr: "Dourado",
        swatchHex: "#fbbf24",
        palette: Object.freeze({
          body: "#fbbf24",
          bodyShade: "#b45309",
          belly: "#fffbeb",
          fin: "rgba(251, 191, 36, 0.5)",
          accent: "#78350f",
          accentTip: "#fef08a",
          glow: "rgba(251, 191, 36, 0.3)",
          outline: "#451a03",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "violet",
        labelPtBr: "Violeta",
        swatchHex: "#a78bfa",
        palette: Object.freeze({
          body: "#a78bfa",
          bodyShade: "#6d28d9",
          belly: "#f5f3ff",
          fin: "rgba(167, 139, 250, 0.5)",
          accent: "#2e1065",
          accentTip: "#fde047",
          glow: "rgba(167, 139, 250, 0.3)",
          outline: "#2e1065",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "cocoa",
        labelPtBr: "Cacau",
        swatchHex: "#a16207",
        palette: Object.freeze({
          body: "#a16207",
          bodyShade: "#713f12",
          belly: "#fef3c7",
          fin: "rgba(161, 98, 7, 0.5)",
          accent: "#422006",
          accentTip: "#fbbf24",
          glow: "rgba(161, 98, 7, 0.3)",
          outline: "#422006",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#1c1917",
        }),
      }),
      Object.freeze({
        id: "turquoise",
        labelPtBr: "Turquesa",
        swatchHex: "#2dd4bf",
        palette: Object.freeze({
          body: "#2dd4bf",
          bodyShade: "#0f766e",
          belly: "#f0fdfa",
          fin: "rgba(45, 212, 191, 0.5)",
          accent: "#042f2e",
          accentTip: "#fde047",
          glow: "rgba(45, 212, 191, 0.3)",
          outline: "#134e4a",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#0f172a",
        }),
      }),
      Object.freeze({
        id: "bubblegum",
        labelPtBr: "Chiclete",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#db2777",
          belly: "#fdf2f8",
          fin: "rgba(249, 168, 212, 0.5)",
          accent: "#831843",
          accentTip: "#fde047",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#831843",
          cheek: "rgba(236, 72, 153, 0.62)",
          eye: "#0f172a",
        }),
      }),
    ]),
  }),
  fish: Object.freeze({
    id: "fish",
    displayNamePtBr: "Peixinho",
    defaultNamePtBr: "Beto",
    descriptionPtBr: "Vaidoso e elegante, abre o véu das nadadeiras para se exibir.",
    exclusiveBehaviorId: "fin_flare",
    exclusiveBehaviorLabelPtBr: "Abrir as nadadeiras",
    defaultColorVariant: "royal",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "royal",
        labelPtBr: "Azul Real",
        swatchHex: "#3b82f6",
        palette: Object.freeze({
          body: "#3b82f6",
          bodyShade: "#295bac",
          belly: "#dce8fd",
          fin: "rgba(168, 85, 247, 0.55)",
          accent: "#a855f7",
          accentTip: "#7e40b9",
          glow: "rgba(59, 130, 246, 0.3)",
          outline: "#16315d",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "ruby",
        labelPtBr: "Vermelho Rubi",
        swatchHex: "#ef4444",
        palette: Object.freeze({
          body: "#ef4444",
          bodyShade: "#a73030",
          belly: "#fcdddd",
          fin: "rgba(249, 115, 22, 0.55)",
          accent: "#f97316",
          accentTip: "#bb5610",
          glow: "rgba(239, 68, 68, 0.3)",
          outline: "#5b1a1a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "goldie",
        labelPtBr: "Dourado",
        swatchHex: "#f59e0b",
        palette: Object.freeze({
          body: "#f59e0b",
          bodyShade: "#ac6f08",
          belly: "#fdeed3",
          fin: "rgba(253, 224, 71, 0.55)",
          accent: "#fde047",
          accentTip: "#bea835",
          glow: "rgba(245, 158, 11, 0.3)",
          outline: "#5d3c04",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "koi",
        labelPtBr: "Koi",
        swatchHex: "#fff7ed",
        palette: Object.freeze({
          body: "#fff7ed",
          bodyShade: "#b2ada6",
          belly: "#fffefc",
          fin: "rgba(249, 115, 22, 0.55)",
          accent: "#f97316",
          accentTip: "#bb5610",
          glow: "rgba(255, 247, 237, 0.3)",
          outline: "#615e5a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "galaxy",
        labelPtBr: "Galáxia",
        swatchHex: "#6366f1",
        palette: Object.freeze({
          body: "#6366f1",
          bodyShade: "#4547a9",
          belly: "#e3e3fc",
          fin: "rgba(34, 211, 238, 0.55)",
          accent: "#22d3ee",
          accentTip: "#1a9eb2",
          glow: "rgba(99, 102, 241, 0.3)",
          outline: "#26275c",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "emerald",
        labelPtBr: "Esmeralda",
        swatchHex: "#10b981",
        palette: Object.freeze({
          body: "#10b981",
          bodyShade: "#0b825a",
          belly: "#d4f2e8",
          fin: "rgba(163, 230, 53, 0.55)",
          accent: "#a3e635",
          accentTip: "#7aac28",
          glow: "rgba(16, 185, 129, 0.3)",
          outline: "#064631",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "candy",
        labelPtBr: "Algodão-doce",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#feeff7",
          fin: "rgba(147, 197, 253, 0.55)",
          accent: "#93c5fd",
          accentTip: "#6e94be",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "orchid",
        labelPtBr: "Orquídea Negra",
        swatchHex: "#334155",
        palette: Object.freeze({
          body: "#334155",
          bodyShade: "#242e3c",
          belly: "#dadde0",
          fin: "rgba(192, 132, 252, 0.55)",
          accent: "#c084fc",
          accentTip: "#9063bd",
          glow: "rgba(51, 65, 85, 0.3)",
          outline: "#131920",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "platinum",
        labelPtBr: "Platina",
        swatchHex: "#f1f5f9",
        palette: Object.freeze({
          body: "#f1f5f9",
          bodyShade: "#a9acae",
          belly: "#fcfdfe",
          fin: "rgba(186, 230, 253, 0.55)",
          accent: "#bae6fd",
          accentTip: "#8cacbe",
          glow: "rgba(241, 245, 249, 0.3)",
          outline: "#5c5d5f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sunset",
        labelPtBr: "Pôr do Sol",
        swatchHex: "#fb923c",
        palette: Object.freeze({
          body: "#fb923c",
          bodyShade: "#b0662a",
          belly: "#feebdc",
          fin: "rgba(244, 63, 94, 0.55)",
          accent: "#f43f5e",
          accentTip: "#b72f46",
          glow: "rgba(251, 146, 60, 0.3)",
          outline: "#5f3717",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  pufferfish: Object.freeze({
    id: "pufferfish",
    displayNamePtBr: "Baiacu",
    defaultNamePtBr: "Bolota",
    descriptionPtBr:
      "Bochechudo e dramático, infla feito uma bolinha de espinhos quando se assusta.",
    exclusiveBehaviorId: "puff_up",
    exclusiveBehaviorLabelPtBr: "Inflar de espinhos",
    defaultColorVariant: "sand",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "sand",
        labelPtBr: "Areia",
        swatchHex: "#e7d3a1",
        palette: Object.freeze({
          body: "#e7d3a1",
          bodyShade: "#a29471",
          belly: "#fbf7ee",
          fin: "rgba(231, 211, 161, 0.55)",
          accent: "#8b6b3d",
          accentTip: "#68502e",
          glow: "rgba(231, 211, 161, 0.3)",
          outline: "#58503d",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lemon",
        labelPtBr: "Limão",
        swatchHex: "#fde047",
        palette: Object.freeze({
          body: "#fde047",
          bodyShade: "#b19d32",
          belly: "#fff9de",
          fin: "rgba(253, 224, 71, 0.55)",
          accent: "#65a30d",
          accentTip: "#4c7a0a",
          glow: "rgba(253, 224, 71, 0.3)",
          outline: "#60551b",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sky",
        labelPtBr: "Céu",
        swatchHex: "#7dd3fc",
        palette: Object.freeze({
          body: "#7dd3fc",
          bodyShade: "#5894b0",
          belly: "#e8f7fe",
          fin: "rgba(125, 211, 252, 0.55)",
          accent: "#0369a1",
          accentTip: "#024f79",
          glow: "rgba(125, 211, 252, 0.3)",
          outline: "#305060",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "peach",
        labelPtBr: "Pêssego",
        swatchHex: "#fdba74",
        palette: Object.freeze({
          body: "#fdba74",
          bodyShade: "#b18251",
          belly: "#fff3e6",
          fin: "rgba(253, 186, 116, 0.55)",
          accent: "#c2410c",
          accentTip: "#923109",
          glow: "rgba(253, 186, 116, 0.3)",
          outline: "#60472c",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mint",
        labelPtBr: "Menta",
        swatchHex: "#6ee7b7",
        palette: Object.freeze({
          body: "#6ee7b7",
          bodyShade: "#4da280",
          belly: "#e5fbf2",
          fin: "rgba(110, 231, 183, 0.55)",
          accent: "#047857",
          accentTip: "#035a41",
          glow: "rgba(110, 231, 183, 0.3)",
          outline: "#2a5846",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lilac",
        labelPtBr: "Lilás",
        swatchHex: "#c4b5fd",
        palette: Object.freeze({
          body: "#c4b5fd",
          bodyShade: "#897fb1",
          belly: "#f4f2ff",
          fin: "rgba(196, 181, 253, 0.55)",
          accent: "#6d28d9",
          accentTip: "#521ea3",
          glow: "rgba(196, 181, 253, 0.3)",
          outline: "#4a4560",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "pink",
        labelPtBr: "Rosinha",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#feeff7",
          fin: "rgba(249, 168, 212, 0.55)",
          accent: "#be185d",
          accentTip: "#8e1246",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "spotted",
        labelPtBr: "Pintado",
        swatchHex: "#d6d3d1",
        palette: Object.freeze({
          body: "#d6d3d1",
          bodyShade: "#969492",
          belly: "#f8f7f7",
          fin: "rgba(214, 211, 209, 0.55)",
          accent: "#292524",
          accentTip: "#1f1c1b",
          glow: "rgba(214, 211, 209, 0.3)",
          outline: "#51504f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "coral",
        labelPtBr: "Coral",
        swatchHex: "#fb7185",
        palette: Object.freeze({
          body: "#fb7185",
          bodyShade: "#b04f5d",
          belly: "#fee5e9",
          fin: "rgba(251, 113, 133, 0.55)",
          accent: "#9f1239",
          accentTip: "#770e2b",
          glow: "rgba(251, 113, 133, 0.3)",
          outline: "#5f2b33",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "night",
        labelPtBr: "Noturno",
        swatchHex: "#475569",
        palette: Object.freeze({
          body: "#475569",
          bodyShade: "#323c4a",
          belly: "#dee0e4",
          fin: "rgba(71, 85, 105, 0.55)",
          accent: "#facc15",
          accentTip: "#bc9910",
          glow: "rgba(71, 85, 105, 0.3)",
          outline: "#1b2028",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  turtle: Object.freeze({
    id: "turtle",
    displayNamePtBr: "Tartaruga",
    defaultNamePtBr: "Tuca",
    descriptionPtBr: "Tranquila e sábia, rema devagar e se esconde no casco quando fica tímida.",
    exclusiveBehaviorId: "shell_hide",
    exclusiveBehaviorLabelPtBr: "Esconder no casco",
    defaultColorVariant: "green",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "green",
        labelPtBr: "Verde Mar",
        swatchHex: "#86efac",
        palette: Object.freeze({
          body: "#86efac",
          bodyShade: "#5ea778",
          belly: "#e9fcf0",
          fin: "rgba(134, 239, 172, 0.55)",
          accent: "#15803d",
          accentTip: "#10602e",
          glow: "rgba(134, 239, 172, 0.3)",
          outline: "#335b41",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "hawksbill",
        labelPtBr: "Pente",
        swatchHex: "#fcd34d",
        palette: Object.freeze({
          body: "#fcd34d",
          bodyShade: "#b09436",
          belly: "#fef7df",
          fin: "rgba(252, 211, 77, 0.55)",
          accent: "#92400e",
          accentTip: "#6e300a",
          glow: "rgba(252, 211, 77, 0.3)",
          outline: "#60501d",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "olive",
        labelPtBr: "Oliva",
        swatchHex: "#bef264",
        palette: Object.freeze({
          body: "#bef264",
          bodyShade: "#85a946",
          belly: "#f3fde3",
          fin: "rgba(190, 242, 100, 0.55)",
          accent: "#4d7c0f",
          accentTip: "#3a5d0b",
          glow: "rgba(190, 242, 100, 0.3)",
          outline: "#485c26",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "leather",
        labelPtBr: "Couro",
        swatchHex: "#94a3b8",
        palette: Object.freeze({
          body: "#94a3b8",
          bodyShade: "#687281",
          belly: "#eceef2",
          fin: "rgba(148, 163, 184, 0.55)",
          accent: "#1e293b",
          accentTip: "#161f2c",
          glow: "rgba(148, 163, 184, 0.3)",
          outline: "#383e46",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "coral",
        labelPtBr: "Coral",
        swatchHex: "#fda4af",
        palette: Object.freeze({
          body: "#fda4af",
          bodyShade: "#b1737a",
          belly: "#ffeff1",
          fin: "rgba(253, 164, 175, 0.55)",
          accent: "#be123c",
          accentTip: "#8e0e2d",
          glow: "rgba(253, 164, 175, 0.3)",
          outline: "#603e42",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "ocean",
        labelPtBr: "Oceano",
        swatchHex: "#93c5fd",
        palette: Object.freeze({
          body: "#93c5fd",
          bodyShade: "#678ab1",
          belly: "#ecf5ff",
          fin: "rgba(147, 197, 253, 0.55)",
          accent: "#1d4ed8",
          accentTip: "#163aa2",
          glow: "rgba(147, 197, 253, 0.3)",
          outline: "#384b60",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mint",
        labelPtBr: "Menta",
        swatchHex: "#a7f3d0",
        palette: Object.freeze({
          body: "#a7f3d0",
          bodyShade: "#75aa92",
          belly: "#effdf7",
          fin: "rgba(167, 243, 208, 0.55)",
          accent: "#0f766e",
          accentTip: "#0b5852",
          glow: "rgba(167, 243, 208, 0.3)",
          outline: "#3f5c4f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lavender",
        labelPtBr: "Lavanda",
        swatchHex: "#ddd6fe",
        palette: Object.freeze({
          body: "#ddd6fe",
          bodyShade: "#9b96b2",
          belly: "#f9f8ff",
          fin: "rgba(221, 214, 254, 0.55)",
          accent: "#6d28d9",
          accentTip: "#521ea3",
          glow: "rgba(221, 214, 254, 0.3)",
          outline: "#545161",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sunny",
        labelPtBr: "Ensolarada",
        swatchHex: "#fde68a",
        palette: Object.freeze({
          body: "#fde68a",
          bodyShade: "#b1a161",
          belly: "#fffaea",
          fin: "rgba(253, 230, 138, 0.55)",
          accent: "#d97706",
          accentTip: "#a35904",
          glow: "rgba(253, 230, 138, 0.3)",
          outline: "#605734",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "choco",
        labelPtBr: "Chocolate",
        swatchHex: "#d6b896",
        palette: Object.freeze({
          body: "#d6b896",
          bodyShade: "#968169",
          belly: "#f8f2ec",
          fin: "rgba(214, 184, 150, 0.55)",
          accent: "#57341d",
          accentTip: "#412716",
          glow: "rgba(214, 184, 150, 0.3)",
          outline: "#514639",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  octopus: Object.freeze({
    id: "octopus",
    displayNamePtBr: "Polvinho",
    defaultNamePtBr: "Polvilho",
    descriptionPtBr:
      "Curioso e travesso, explora tudo com os tentáculos e solta tinta quando se assusta.",
    exclusiveBehaviorId: "ink_puff",
    exclusiveBehaviorLabelPtBr: "Nuvem de tinta",
    defaultColorVariant: "coral",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "coral",
        labelPtBr: "Coral",
        swatchHex: "#fb7185",
        palette: Object.freeze({
          body: "#fb7185",
          bodyShade: "#b04f5d",
          belly: "#fecdd3",
          fin: "rgba(251, 113, 133, 0.55)",
          accent: "#fecdd3",
          accentTip: "#be9a9e",
          glow: "rgba(251, 113, 133, 0.3)",
          outline: "#5f2b33",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "purple",
        labelPtBr: "Roxinho",
        swatchHex: "#a78bfa",
        palette: Object.freeze({
          body: "#a78bfa",
          bodyShade: "#7561af",
          belly: "#ede9fe",
          fin: "rgba(167, 139, 250, 0.55)",
          accent: "#ede9fe",
          accentTip: "#b2afbe",
          glow: "rgba(167, 139, 250, 0.3)",
          outline: "#3f355f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "orange",
        labelPtBr: "Laranja",
        swatchHex: "#fb923c",
        palette: Object.freeze({
          body: "#fb923c",
          bodyShade: "#b0662a",
          belly: "#ffedd5",
          fin: "rgba(251, 146, 60, 0.55)",
          accent: "#ffedd5",
          accentTip: "#bfb2a0",
          glow: "rgba(251, 146, 60, 0.3)",
          outline: "#5f3717",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "ringed",
        labelPtBr: "Anel Azul",
        swatchHex: "#fde68a",
        palette: Object.freeze({
          body: "#fde68a",
          bodyShade: "#b1a161",
          belly: "#2563eb",
          fin: "rgba(253, 230, 138, 0.55)",
          accent: "#2563eb",
          accentTip: "#1c4ab0",
          glow: "rgba(253, 230, 138, 0.3)",
          outline: "#605734",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "pink",
        labelPtBr: "Chiclete",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#fdf2f8",
          fin: "rgba(249, 168, 212, 0.55)",
          accent: "#fdf2f8",
          accentTip: "#beb6ba",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "teal",
        labelPtBr: "Turquesa",
        swatchHex: "#2dd4bf",
        palette: Object.freeze({
          body: "#2dd4bf",
          bodyShade: "#209486",
          belly: "#ccfbf1",
          fin: "rgba(45, 212, 191, 0.55)",
          accent: "#ccfbf1",
          accentTip: "#99bcb5",
          glow: "rgba(45, 212, 191, 0.3)",
          outline: "#115149",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "red",
        labelPtBr: "Vermelho",
        swatchHex: "#ef4444",
        palette: Object.freeze({
          body: "#ef4444",
          bodyShade: "#a73030",
          belly: "#fee2e2",
          fin: "rgba(239, 68, 68, 0.55)",
          accent: "#fee2e2",
          accentTip: "#beaaaa",
          glow: "rgba(239, 68, 68, 0.3)",
          outline: "#5b1a1a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "ghost",
        labelPtBr: "Fantasminha",
        swatchHex: "#e2e8f0",
        palette: Object.freeze({
          body: "#e2e8f0",
          bodyShade: "#9ea2a8",
          belly: "#ffffff",
          fin: "rgba(226, 232, 240, 0.55)",
          accent: "#ffffff",
          accentTip: "#bfbfbf",
          glow: "rgba(226, 232, 240, 0.3)",
          outline: "#56585b",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mimic",
        labelPtBr: "Mímico",
        swatchHex: "#d6b896",
        palette: Object.freeze({
          body: "#d6b896",
          bodyShade: "#968169",
          belly: "#78350f",
          fin: "rgba(214, 184, 150, 0.55)",
          accent: "#78350f",
          accentTip: "#5a280b",
          glow: "rgba(214, 184, 150, 0.3)",
          outline: "#514639",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "galaxy",
        labelPtBr: "Galáxia",
        swatchHex: "#6366f1",
        palette: Object.freeze({
          body: "#6366f1",
          bodyShade: "#4547a9",
          belly: "#c7d2fe",
          fin: "rgba(99, 102, 241, 0.55)",
          accent: "#c7d2fe",
          accentTip: "#959ebe",
          glow: "rgba(99, 102, 241, 0.3)",
          outline: "#26275c",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  seahorse: Object.freeze({
    id: "seahorse",
    displayNamePtBr: "Cavalo-marinho",
    defaultNamePtBr: "Pipoca",
    descriptionPtBr:
      "Delicado e sonhador, nada em pé vibrando a nadadeira e enrola o rabinho para dançar.",
    exclusiveBehaviorId: "tail_curl",
    exclusiveBehaviorLabelPtBr: "Enrolar o rabinho",
    defaultColorVariant: "yellow",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "yellow",
        labelPtBr: "Amarelo",
        swatchHex: "#facc15",
        palette: Object.freeze({
          body: "#facc15",
          bodyShade: "#af8f0f",
          belly: "#fef6d5",
          fin: "rgba(234, 88, 12, 0.55)",
          accent: "#ea580c",
          accentTip: "#b04209",
          glow: "rgba(250, 204, 21, 0.3)",
          outline: "#5f4e08",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "orange",
        labelPtBr: "Laranja",
        swatchHex: "#fb923c",
        palette: Object.freeze({
          body: "#fb923c",
          bodyShade: "#b0662a",
          belly: "#feebdc",
          fin: "rgba(154, 52, 18, 0.55)",
          accent: "#9a3412",
          accentTip: "#74270e",
          glow: "rgba(251, 146, 60, 0.3)",
          outline: "#5f3717",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "pink",
        labelPtBr: "Rosa",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#feeff7",
          fin: "rgba(190, 24, 93, 0.55)",
          accent: "#be185d",
          accentTip: "#8e1246",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lavender",
        labelPtBr: "Lavanda",
        swatchHex: "#c4b5fd",
        palette: Object.freeze({
          body: "#c4b5fd",
          bodyShade: "#897fb1",
          belly: "#f4f2ff",
          fin: "rgba(109, 40, 217, 0.55)",
          accent: "#6d28d9",
          accentTip: "#521ea3",
          glow: "rgba(196, 181, 253, 0.3)",
          outline: "#4a4560",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "teal",
        labelPtBr: "Turquesa",
        swatchHex: "#2dd4bf",
        palette: Object.freeze({
          body: "#2dd4bf",
          bodyShade: "#209486",
          belly: "#d9f7f3",
          fin: "rgba(15, 118, 110, 0.55)",
          accent: "#0f766e",
          accentTip: "#0b5852",
          glow: "rgba(45, 212, 191, 0.3)",
          outline: "#115149",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "red",
        labelPtBr: "Vermelho",
        swatchHex: "#ef4444",
        palette: Object.freeze({
          body: "#ef4444",
          bodyShade: "#a73030",
          belly: "#fcdddd",
          fin: "rgba(127, 29, 29, 0.55)",
          accent: "#7f1d1d",
          accentTip: "#5f1616",
          glow: "rgba(239, 68, 68, 0.3)",
          outline: "#5b1a1a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "pearl",
        labelPtBr: "Pérola",
        swatchHex: "#f5f5f4",
        palette: Object.freeze({
          body: "#f5f5f4",
          bodyShade: "#acacab",
          belly: "#fdfdfd",
          fin: "rgba(168, 162, 158, 0.55)",
          accent: "#a8a29e",
          accentTip: "#7e7a76",
          glow: "rgba(245, 245, 244, 0.3)",
          outline: "#5d5d5d",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "blue",
        labelPtBr: "Azul",
        swatchHex: "#60a5fa",
        palette: Object.freeze({
          body: "#60a5fa",
          bodyShade: "#4374af",
          belly: "#e2effe",
          fin: "rgba(30, 58, 138, 0.55)",
          accent: "#1e3a8a",
          accentTip: "#162c68",
          glow: "rgba(96, 165, 250, 0.3)",
          outline: "#243f5f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lime",
        labelPtBr: "Lima",
        swatchHex: "#a3e635",
        palette: Object.freeze({
          body: "#a3e635",
          bodyShade: "#72a125",
          belly: "#eefadb",
          fin: "rgba(63, 98, 18, 0.55)",
          accent: "#3f6212",
          accentTip: "#2f4a0e",
          glow: "rgba(163, 230, 53, 0.3)",
          outline: "#3e5714",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "caramel",
        labelPtBr: "Caramelo",
        swatchHex: "#d4a373",
        palette: Object.freeze({
          body: "#d4a373",
          bodyShade: "#947250",
          belly: "#f7eee6",
          fin: "rgba(124, 74, 30, 0.55)",
          accent: "#7c4a1e",
          accentTip: "#5d3816",
          glow: "rgba(212, 163, 115, 0.3)",
          outline: "#513e2c",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  penguin: Object.freeze({
    id: "penguin",
    displayNamePtBr: "Pinguim",
    defaultNamePtBr: "Picolé",
    descriptionPtBr: "Animado e desengonçado, nada feito um torpedo e bate as asinhas de alegria.",
    exclusiveBehaviorId: "flipper_flap",
    exclusiveBehaviorLabelPtBr: "Bater as asinhas",
    defaultColorVariant: "classic",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "classic",
        labelPtBr: "Clássico",
        swatchHex: "#1e293b",
        palette: Object.freeze({
          body: "#1e293b",
          bodyShade: "#151d29",
          belly: "#f8fafc",
          fin: "rgba(30, 41, 59, 0.55)",
          accent: "#f59e0b",
          accentTip: "#b87608",
          glow: "rgba(30, 41, 59, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "fairy",
        labelPtBr: "Azulzinho",
        swatchHex: "#60a5fa",
        palette: Object.freeze({
          body: "#60a5fa",
          bodyShade: "#4374af",
          belly: "#f8fafc",
          fin: "rgba(96, 165, 250, 0.55)",
          accent: "#fb923c",
          accentTip: "#bc6e2d",
          glow: "rgba(96, 165, 250, 0.3)",
          outline: "#243f5f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "emperor",
        labelPtBr: "Imperador",
        swatchHex: "#334155",
        palette: Object.freeze({
          body: "#334155",
          bodyShade: "#242e3c",
          belly: "#f8fafc",
          fin: "rgba(51, 65, 85, 0.55)",
          accent: "#facc15",
          accentTip: "#bc9910",
          glow: "rgba(51, 65, 85, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "rockhopper",
        labelPtBr: "Topetudo",
        swatchHex: "#27272a",
        palette: Object.freeze({
          body: "#27272a",
          bodyShade: "#1b1b1d",
          belly: "#f8fafc",
          fin: "rgba(39, 39, 42, 0.55)",
          accent: "#ef4444",
          accentTip: "#b33333",
          glow: "rgba(39, 39, 42, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "pink",
        labelPtBr: "Rosinha",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#f8fafc",
          fin: "rgba(249, 168, 212, 0.55)",
          accent: "#fb7185",
          accentTip: "#bc5564",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mint",
        labelPtBr: "Menta",
        swatchHex: "#5eead4",
        palette: Object.freeze({
          body: "#5eead4",
          bodyShade: "#42a494",
          belly: "#f8fafc",
          fin: "rgba(94, 234, 212, 0.55)",
          accent: "#f97316",
          accentTip: "#bb5610",
          glow: "rgba(94, 234, 212, 0.3)",
          outline: "#245951",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lilac",
        labelPtBr: "Lilás",
        swatchHex: "#a78bfa",
        palette: Object.freeze({
          body: "#a78bfa",
          bodyShade: "#7561af",
          belly: "#f8fafc",
          fin: "rgba(167, 139, 250, 0.55)",
          accent: "#facc15",
          accentTip: "#bc9910",
          glow: "rgba(167, 139, 250, 0.3)",
          outline: "#3f355f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "chick",
        labelPtBr: "Filhote",
        swatchHex: "#a8a29e",
        palette: Object.freeze({
          body: "#a8a29e",
          bodyShade: "#76716f",
          belly: "#f8fafc",
          fin: "rgba(168, 162, 158, 0.55)",
          accent: "#78716c",
          accentTip: "#5a5551",
          glow: "rgba(168, 162, 158, 0.3)",
          outline: "#403e3c",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "polar",
        labelPtBr: "Noite Polar",
        swatchHex: "#312e81",
        palette: Object.freeze({
          body: "#312e81",
          bodyShade: "#22205a",
          belly: "#f8fafc",
          fin: "rgba(49, 46, 129, 0.55)",
          accent: "#38bdf8",
          accentTip: "#2a8eba",
          glow: "rgba(49, 46, 129, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "cocoa",
        labelPtBr: "Cacau",
        swatchHex: "#78350f",
        palette: Object.freeze({
          body: "#78350f",
          bodyShade: "#54250a",
          belly: "#f8fafc",
          fin: "rgba(120, 53, 15, 0.55)",
          accent: "#fbbf24",
          accentTip: "#bc8f1b",
          glow: "rgba(120, 53, 15, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  otter: Object.freeze({
    id: "otter",
    displayNamePtBr: "Lontra",
    defaultNamePtBr: "Tita",
    descriptionPtBr:
      "Brincalhona e preguiçosa, boia de barriga para cima segurando a sua conchinha.",
    exclusiveBehaviorId: "float_back",
    exclusiveBehaviorLabelPtBr: "Boiar de barriga para cima",
    defaultColorVariant: "river",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "river",
        labelPtBr: "Lontra-de-rio",
        swatchHex: "#92400e",
        palette: Object.freeze({
          body: "#92400e",
          bodyShade: "#662d0a",
          belly: "#fde68a",
          fin: "rgba(146, 64, 14, 0.55)",
          accent: "#fde68a",
          accentTip: "#beac68",
          glow: "rgba(146, 64, 14, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sea",
        labelPtBr: "Lontra-marinha",
        swatchHex: "#78350f",
        palette: Object.freeze({
          body: "#78350f",
          bodyShade: "#54250a",
          belly: "#e7e5e4",
          fin: "rgba(120, 53, 15, 0.55)",
          accent: "#e7e5e4",
          accentTip: "#adacab",
          glow: "rgba(120, 53, 15, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "caramel",
        labelPtBr: "Caramelo",
        swatchHex: "#d97706",
        palette: Object.freeze({
          body: "#d97706",
          bodyShade: "#985304",
          belly: "#fef3c7",
          fin: "rgba(217, 119, 6, 0.55)",
          accent: "#fef3c7",
          accentTip: "#beb695",
          glow: "rgba(217, 119, 6, 0.3)",
          outline: "#522d02",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "cocoa",
        labelPtBr: "Cacau",
        swatchHex: "#57341d",
        palette: Object.freeze({
          body: "#57341d",
          bodyShade: "#3d2414",
          belly: "#d6b896",
          fin: "rgba(87, 52, 29, 0.55)",
          accent: "#d6b896",
          accentTip: "#a08a70",
          glow: "rgba(87, 52, 29, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "silver",
        labelPtBr: "Prateada",
        swatchHex: "#a8a29e",
        palette: Object.freeze({
          body: "#a8a29e",
          bodyShade: "#76716f",
          belly: "#f5f5f4",
          fin: "rgba(168, 162, 158, 0.55)",
          accent: "#f5f5f4",
          accentTip: "#b8b8b7",
          glow: "rgba(168, 162, 158, 0.3)",
          outline: "#403e3c",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "cream",
        labelPtBr: "Creme",
        swatchHex: "#e7d3a1",
        palette: Object.freeze({
          body: "#e7d3a1",
          bodyShade: "#a29471",
          belly: "#fffbeb",
          fin: "rgba(231, 211, 161, 0.55)",
          accent: "#fffbeb",
          accentTip: "#bfbcb0",
          glow: "rgba(231, 211, 161, 0.3)",
          outline: "#58503d",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "ginger",
        labelPtBr: "Ruivinha",
        swatchHex: "#ea580c",
        palette: Object.freeze({
          body: "#ea580c",
          bodyShade: "#a43e08",
          belly: "#fed7aa",
          fin: "rgba(234, 88, 12, 0.55)",
          accent: "#fed7aa",
          accentTip: "#bea180",
          glow: "rgba(234, 88, 12, 0.3)",
          outline: "#592105",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "blush",
        labelPtBr: "Rosada",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#fdf2f8",
          fin: "rgba(249, 168, 212, 0.55)",
          accent: "#fdf2f8",
          accentTip: "#beb6ba",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "night",
        labelPtBr: "Noturna",
        swatchHex: "#334155",
        palette: Object.freeze({
          body: "#334155",
          bodyShade: "#242e3c",
          belly: "#cbd5e1",
          fin: "rgba(51, 65, 85, 0.55)",
          accent: "#cbd5e1",
          accentTip: "#98a0a9",
          glow: "rgba(51, 65, 85, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "mint",
        labelPtBr: "Menta",
        swatchHex: "#5eead4",
        palette: Object.freeze({
          body: "#5eead4",
          bodyShade: "#42a494",
          belly: "#f0fdfa",
          fin: "rgba(94, 234, 212, 0.55)",
          accent: "#f0fdfa",
          accentTip: "#b4bebc",
          glow: "rgba(94, 234, 212, 0.3)",
          outline: "#245951",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
  whale: Object.freeze({
    id: "whale",
    displayNamePtBr: "Baleinha",
    defaultNamePtBr: "Jubinha",
    descriptionPtBr:
      "Gigante gentil em miniatura, desliza devagar e solta um esguicho de água de vez em quando.",
    exclusiveBehaviorId: "spout",
    exclusiveBehaviorLabelPtBr: "Esguicho de água",
    defaultColorVariant: "blue",
    colorVariants: Object.freeze([
      Object.freeze({
        id: "blue",
        labelPtBr: "Azul-baleia",
        swatchHex: "#3b82f6",
        palette: Object.freeze({
          body: "#3b82f6",
          bodyShade: "#295bac",
          belly: "#dbeafe",
          fin: "rgba(59, 130, 246, 0.55)",
          accent: "#dbeafe",
          accentTip: "#a4b0be",
          glow: "rgba(59, 130, 246, 0.3)",
          outline: "#16315d",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "orca",
        labelPtBr: "Orquinha",
        swatchHex: "#1e293b",
        palette: Object.freeze({
          body: "#1e293b",
          bodyShade: "#151d29",
          belly: "#ffffff",
          fin: "rgba(30, 41, 59, 0.55)",
          accent: "#ffffff",
          accentTip: "#bfbfbf",
          glow: "rgba(30, 41, 59, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "humpback",
        labelPtBr: "Jubarte",
        swatchHex: "#475569",
        palette: Object.freeze({
          body: "#475569",
          bodyShade: "#323c4a",
          belly: "#e2e8f0",
          fin: "rgba(71, 85, 105, 0.55)",
          accent: "#e2e8f0",
          accentTip: "#aaaeb4",
          glow: "rgba(71, 85, 105, 0.3)",
          outline: "#1b2028",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "beluga",
        labelPtBr: "Beluga",
        swatchHex: "#f1f5f9",
        palette: Object.freeze({
          body: "#f1f5f9",
          bodyShade: "#a9acae",
          belly: "#ffffff",
          fin: "rgba(241, 245, 249, 0.55)",
          accent: "#ffffff",
          accentTip: "#bfbfbf",
          glow: "rgba(241, 245, 249, 0.3)",
          outline: "#5c5d5f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "rosy",
        labelPtBr: "Rosinha",
        swatchHex: "#f9a8d4",
        palette: Object.freeze({
          body: "#f9a8d4",
          bodyShade: "#ae7694",
          belly: "#fdf2f8",
          fin: "rgba(249, 168, 212, 0.55)",
          accent: "#fdf2f8",
          accentTip: "#beb6ba",
          glow: "rgba(249, 168, 212, 0.3)",
          outline: "#5f4051",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "narwhal",
        labelPtBr: "Narval",
        swatchHex: "#94a3b8",
        palette: Object.freeze({
          body: "#94a3b8",
          bodyShade: "#687281",
          belly: "#f8fafc",
          fin: "rgba(148, 163, 184, 0.55)",
          accent: "#f8fafc",
          accentTip: "#babcbd",
          glow: "rgba(148, 163, 184, 0.3)",
          outline: "#383e46",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "teal",
        labelPtBr: "Turquesa",
        swatchHex: "#14b8a6",
        palette: Object.freeze({
          body: "#14b8a6",
          bodyShade: "#0e8174",
          belly: "#ccfbf1",
          fin: "rgba(20, 184, 166, 0.55)",
          accent: "#ccfbf1",
          accentTip: "#99bcb5",
          glow: "rgba(20, 184, 166, 0.3)",
          outline: "#08463f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "lilac",
        labelPtBr: "Lilás",
        swatchHex: "#a78bfa",
        palette: Object.freeze({
          body: "#a78bfa",
          bodyShade: "#7561af",
          belly: "#f5f3ff",
          fin: "rgba(167, 139, 250, 0.55)",
          accent: "#f5f3ff",
          accentTip: "#b8b6bf",
          glow: "rgba(167, 139, 250, 0.3)",
          outline: "#3f355f",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "sunny",
        labelPtBr: "Solar",
        swatchHex: "#fbbf24",
        palette: Object.freeze({
          body: "#fbbf24",
          bodyShade: "#b08619",
          belly: "#fffbeb",
          fin: "rgba(251, 191, 36, 0.55)",
          accent: "#fffbeb",
          accentTip: "#bfbcb0",
          glow: "rgba(251, 191, 36, 0.3)",
          outline: "#5f490e",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
      Object.freeze({
        id: "night",
        labelPtBr: "Noturna",
        swatchHex: "#312e81",
        palette: Object.freeze({
          body: "#312e81",
          bodyShade: "#22205a",
          belly: "#c7d2fe",
          fin: "rgba(49, 46, 129, 0.55)",
          accent: "#c7d2fe",
          accentTip: "#959ebe",
          glow: "rgba(49, 46, 129, 0.3)",
          outline: "#0f172a",
          cheek: "rgba(244, 114, 182, 0.42)",
          eye: "#1e1b2e",
        }),
      }),
    ]),
  }),
});

export const ORDERED_SPECIES: readonly SpeciesDefinition[] = Object.freeze([
  SPECIES_DEFINITIONS.axolotl,
  SPECIES_DEFINITIONS.stingray,
  SPECIES_DEFINITIONS.jellyfish,
  SPECIES_DEFINITIONS.frog,
  SPECIES_DEFINITIONS.fish,
  SPECIES_DEFINITIONS.pufferfish,
  SPECIES_DEFINITIONS.turtle,
  SPECIES_DEFINITIONS.octopus,
  SPECIES_DEFINITIONS.seahorse,
  SPECIES_DEFINITIONS.penguin,
  SPECIES_DEFINITIONS.otter,
  SPECIES_DEFINITIONS.whale,
]);

export const DEFAULT_AUTONOMOUS_EXCLUSIVE_COOLDOWN_MS = 9_500;

const BEHAVIOR_DURATIONS_MS: Readonly<Record<ActiveExclusiveBehaviorKind, number>> = {
  idle: 0,
  yawn: 1_650,
  edge_cling: 2_400,
  gill_flutter: 1_200,
  cheek_puff: 2_200,
  broad_glide: 2_500,
  pirouette: 1_050,
  rapid_spin: 1_250,
  bell_pulse: 1_350,
  bioluminescent_pulse: 1_550,
  mini_shock: 1_150,
  big_hop: 950,
  croak: 1_500,
  fin_flare: 1_600,
  puff_up: 2_200,
  shell_hide: 2_400,
  ink_puff: 1_800,
  tail_curl: 1_900,
  flipper_flap: 1_300,
  float_back: 2_600,
  spout: 1_700,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function createIdleBehavior(): ActiveExclusiveBehavior {
  return {
    kind: "idle",
    trigger: null,
    elapsedMs: 0,
    durationMs: 0,
    intensity: 0,
    progress: 0,
  };
}

function normalizeKey(value?: string | null): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidSpecies(value: unknown): value is PetSpecies {
  return typeof value === "string" && Object.hasOwn(SPECIES_DEFINITIONS, value);
}

export function getSpeciesDefinition(species: unknown): SpeciesDefinition {
  if (isValidSpecies(species)) {
    return SPECIES_DEFINITIONS[species];
  }
  return SPECIES_DEFINITIONS.axolotl;
}

export function listSpeciesDefinitions(): readonly SpeciesDefinition[] {
  return ORDERED_SPECIES;
}

export function hasColorVariant(species: PetSpecies, colorVariant?: string | null): boolean {
  const key = normalizeKey(colorVariant);
  if (!key) {
    return false;
  }
  const definition = getSpeciesDefinition(species);
  return definition.colorVariants.some((variant) => variant.id === key);
}

export function resolveColorVariant(
  species: PetSpecies,
  colorVariant?: string | null,
): SpeciesColorVariant {
  const definition = getSpeciesDefinition(species);
  const key = normalizeKey(colorVariant);
  const found = definition.colorVariants.find((variant) => variant.id === key);
  if (found) {
    return found;
  }
  const fallback = definition.colorVariants.find(
    (variant) => variant.id === definition.defaultColorVariant,
  );
  return fallback ?? definition.colorVariants[0] ?? AXOLOTL_DEFAULT_VARIANT;
}

export function getSpeciesPalette(
  species: PetSpecies,
  colorVariant?: string | null,
): SpeciesColorPalette {
  return resolveColorVariant(species, colorVariant).palette;
}

export function getSpeciesDefaultName(species: PetSpecies): string {
  return getSpeciesDefinition(species).defaultNamePtBr;
}

function mapTriggerToBehaviorKind(
  species: PetSpecies,
  trigger: ExclusiveBehaviorTrigger,
): ActiveExclusiveBehaviorKind {
  if (species === "axolotl") {
    switch (trigger) {
      case "pet":
        return "gill_flutter";
      case "poke":
        return "cheek_puff";
      case "edge_cling":
        return "edge_cling";
      case "autonomous":
        return "yawn";
    }
  }

  if (species === "stingray") {
    switch (trigger) {
      case "pet":
        return "pirouette";
      case "poke":
        return "rapid_spin";
      case "edge_cling":
      case "autonomous":
        return "broad_glide";
    }
  }

  const special = SPECIAL_BEHAVIOR_BY_SPECIES[species];
  if (special) {
    return special;
  }

  if (species === "frog") {
    switch (trigger) {
      case "pet":
      case "autonomous":
        return "croak";
      case "poke":
      case "edge_cling":
        return "big_hop";
    }
  }

  switch (trigger) {
    case "pet":
      return "bioluminescent_pulse";
    case "poke":
      return "mini_shock";
    case "edge_cling":
    case "autonomous":
      return "bell_pulse";
  }
}

/** Newer species have one exclusive move, whatever triggered it (pet, poke or on their own) */
const SPECIAL_BEHAVIOR_BY_SPECIES: Partial<Record<PetSpecies, ActiveExclusiveBehaviorKind>> = {
  fish: "fin_flare",
  pufferfish: "puff_up",
  turtle: "shell_hide",
  octopus: "ink_puff",
  seahorse: "tail_curl",
  penguin: "flipper_flap",
  otter: "float_back",
  whale: "spout",
};

const SPECIAL_BEHAVIOR_KINDS: ReadonlySet<ActiveExclusiveBehaviorKind> = new Set(
  Object.values(SPECIAL_BEHAVIOR_BY_SPECIES),
);

function computeBellCurveIntensity(progress: number): number {
  return Math.sin(clamp(progress, 0, 1) * Math.PI);
}

function computeBehaviorIntensity(kind: ActiveExclusiveBehaviorKind, progress: number): number {
  if (kind === "idle") {
    return 0;
  }
  const t = clamp(progress, 0, 1);
  if (kind === "bioluminescent_pulse" || kind === "mini_shock") {
    return t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
  }
  return computeBellCurveIntensity(t);
}

export class SpeciesCatalog {
  private readonly autonomousCooldownMs: number;
  private readonly rng: () => number;

  private activeSpecies: PetSpecies;
  private activeColorVariant: string;
  private position: MotionPoint;
  private exclusiveBehavior: ActiveExclusiveBehavior = createIdleBehavior();
  private autonomousTimerMs: number;

  constructor(options: SpeciesCatalogOptions = {}) {
    this.rng = options.rng ?? Math.random;
    const rawCooldown = options.autonomousCooldownMs ?? DEFAULT_AUTONOMOUS_EXCLUSIVE_COOLDOWN_MS;
    this.autonomousCooldownMs =
      Number.isFinite(rawCooldown) && rawCooldown > 0
        ? rawCooldown
        : DEFAULT_AUTONOMOUS_EXCLUSIVE_COOLDOWN_MS;
    this.autonomousTimerMs = this.autonomousCooldownMs * 0.6;

    this.activeSpecies = isValidSpecies(options.initialSpecies)
      ? options.initialSpecies
      : "axolotl";
    this.activeColorVariant = resolveColorVariant(
      this.activeSpecies,
      options.initialColorVariant,
    ).id;
    this.position = options.initialPosition
      ? {
          x: Number.isFinite(options.initialPosition.x) ? options.initialPosition.x : 0,
          y: Number.isFinite(options.initialPosition.y) ? options.initialPosition.y : 0,
        }
      : { x: 0, y: 0 };
  }

  getActiveSpecies(): PetSpecies {
    return this.activeSpecies;
  }

  getActiveColorVariant(): string {
    return this.activeColorVariant;
  }

  getActivePet(): ActivePetSlot {
    const definition = getSpeciesDefinition(this.activeSpecies);
    const palette = getSpeciesPalette(this.activeSpecies, this.activeColorVariant);
    return {
      species: this.activeSpecies,
      colorVariant: this.activeColorVariant,
      definition,
      palette,
      position: { ...this.position },
      exclusiveBehavior: { ...this.exclusiveBehavior },
    };
  }

  /**
   * Always returns a single active pet slot in the MVP (RN-04).
   */
  getActivePets(): readonly [ActivePetSlot] {
    return [this.getActivePet()];
  }

  setPosition(position: MotionPoint): void {
    if (Number.isFinite(position.x) && Number.isFinite(position.y)) {
      this.position = { x: position.x, y: position.y };
    }
  }

  setColorVariant(colorVariant: string): ColorVariantUpdateResult {
    const resolved = resolveColorVariant(this.activeSpecies, colorVariant);
    const normalizedInput = normalizeKey(colorVariant);
    const fallbackApplied = normalizedInput !== resolved.id;
    this.activeColorVariant = resolved.id;
    return {
      species: this.activeSpecies,
      colorVariant: resolved.id,
      fallbackApplied,
      palette: resolved.palette,
    };
  }

  switchSpecies(
    nextSpecies: PetSpecies,
    preferredColorVariant?: string | null,
    options?: { position?: MotionPoint | undefined },
  ): SpeciesSwitchResult {
    const previousSpecies = this.activeSpecies;
    const targetSpecies: PetSpecies = isValidSpecies(nextSpecies) ? nextSpecies : "axolotl";
    const candidateColor =
      preferredColorVariant !== undefined ? preferredColorVariant : this.activeColorVariant;
    const resolvedVariant = resolveColorVariant(targetSpecies, candidateColor);
    const normalizedCandidate = normalizeKey(candidateColor);
    const colorFallbackApplied =
      normalizedCandidate.length > 0 && normalizedCandidate !== resolvedVariant.id;

    this.activeSpecies = targetSpecies;
    this.activeColorVariant = resolvedVariant.id;

    if (
      options?.position &&
      Number.isFinite(options.position.x) &&
      Number.isFinite(options.position.y)
    ) {
      this.position = { x: options.position.x, y: options.position.y };
    }

    if (previousSpecies !== targetSpecies) {
      this.exclusiveBehavior = createIdleBehavior();
      this.autonomousTimerMs = this.autonomousCooldownMs * 0.45;
    }

    return {
      previousSpecies,
      species: this.activeSpecies,
      colorVariant: this.activeColorVariant,
      colorFallbackApplied,
      definition: getSpeciesDefinition(this.activeSpecies),
      activeCount: 1,
    };
  }

  triggerExclusiveBehavior(trigger: ExclusiveBehaviorTrigger): ActiveExclusiveBehavior {
    const kind = mapTriggerToBehaviorKind(this.activeSpecies, trigger);
    const durationMs = BEHAVIOR_DURATIONS_MS[kind] || 1_400;
    this.exclusiveBehavior = {
      kind,
      trigger,
      elapsedMs: 0,
      durationMs,
      intensity: 0.05,
      progress: 0,
    };
    return { ...this.exclusiveBehavior };
  }

  resetBehavior(): void {
    this.exclusiveBehavior = createIdleBehavior();
  }

  step(deltaMs: number, context: SpeciesStepContext = {}): ActiveExclusiveBehavior {
    if (context.position) {
      this.setPosition(context.position);
    }

    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      return { ...this.exclusiveBehavior };
    }

    if (this.exclusiveBehavior.kind !== "idle") {
      const nextElapsed = this.exclusiveBehavior.elapsedMs + deltaMs;
      const durationMs = Math.max(1, this.exclusiveBehavior.durationMs);
      if (nextElapsed >= durationMs) {
        this.exclusiveBehavior = createIdleBehavior();
      } else {
        const progress = clamp(nextElapsed / durationMs, 0, 1);
        this.exclusiveBehavior = {
          ...this.exclusiveBehavior,
          elapsedMs: nextElapsed,
          progress,
          intensity: computeBehaviorIntensity(this.exclusiveBehavior.kind, progress),
        };
      }
    } else if (context.allowAutonomous) {
      if (this.activeSpecies === "axolotl" && context.motionState === "edge_peek") {
        this.triggerExclusiveBehavior("edge_cling");
      } else {
        this.autonomousTimerMs -= deltaMs;
        if (this.autonomousTimerMs <= 0) {
          const jitter = 0.75 + clamp(this.rng(), 0, 1) * 0.5;
          this.autonomousTimerMs = this.autonomousCooldownMs * jitter;
          this.triggerExclusiveBehavior("autonomous");
        }
      }
    }

    return { ...this.exclusiveBehavior };
  }

  getExclusiveRenderParams(): ExclusiveRenderParams {
    const behavior = this.exclusiveBehavior;
    const progress = clamp(behavior.progress, 0, 1);
    const easedProgress = 0.5 - 0.5 * Math.cos(progress * Math.PI);

    let spinAngleRad = 0;
    if (behavior.kind === "pirouette") {
      spinAngleRad = easedProgress * Math.PI * 2;
    } else if (behavior.kind === "rapid_spin") {
      spinAngleRad = easedProgress * Math.PI * 6;
    }

    return {
      behaviorKind: behavior.kind,
      yawnIntensity: behavior.kind === "yawn" ? behavior.intensity : 0,
      edgeClingIntensity: behavior.kind === "edge_cling" ? behavior.intensity : 0,
      spinAngleRad,
      glideIntensity: behavior.kind === "broad_glide" ? behavior.intensity : 0,
      bioluminescenceIntensity:
        behavior.kind === "bioluminescent_pulse"
          ? behavior.intensity
          : behavior.kind === "bell_pulse"
            ? behavior.intensity * 0.45
            : 0,
      shockIntensity: behavior.kind === "mini_shock" ? behavior.intensity : 0,
      hopIntensity: behavior.kind === "big_hop" ? behavior.intensity : 0,
      croakIntensity: behavior.kind === "croak" ? behavior.intensity : 0,
      specialIntensity: SPECIAL_BEHAVIOR_KINDS.has(behavior.kind) ? behavior.intensity : 0,
    };
  }
}
