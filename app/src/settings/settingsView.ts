import { MOVEMENT_MODE_PROFILES, type PetMotionState } from "../core/motion/index.ts";
import { getSpeciesDefinition, resolveColorVariant } from "../core/species/index.ts";
import {
  type ChaosLevel,
  DEFAULT_ALWAYS_ON_TOP,
  DEFAULT_BUBBLE_OPACITY_PERCENT,
  DEFAULT_BUBBLE_SIZE_PERCENT,
  DEFAULT_DISPLAY_TARGET,
  DEFAULT_MOVEMENT_MODE,
  DEFAULT_PET_SIZE_PERCENT,
  MAX_BUBBLE_OPACITY_PERCENT,
  MAX_BUBBLE_SIZE_PERCENT,
  MAX_PET_SIZE_PERCENT,
  MAX_TEXT_FIELD_LENGTH,
  MIN_BUBBLE_OPACITY_PERCENT,
  MIN_BUBBLE_SIZE_PERCENT,
  MIN_PET_SIZE_PERCENT,
  type MovementMode,
  type PetSpecies,
} from "../core/storage/petProfile.ts";
import { renderPet } from "../render/petRenderer.ts";
import { CHAOS_LEVEL_OPTIONS, type SettingsSnapshot } from "./settingsController.ts";

export interface SettingsViewCallbacks {
  onSelectSpecies: (species: PetSpecies) => void;
  onSelectColorVariant: (colorVariant: string) => void;
  onCommitName: (rawName: string) => void;
  onSelectChaosLevel: (chaosLevel: ChaosLevel) => void;
  onSelectDisplayTarget: (displayTarget: string) => void;
  onToggleAlwaysOnTop: (enabled: boolean) => void;
  onChangeBubbleSize: (percent: number) => void;
  onChangeBubbleOpacity: (percent: number) => void;
  onSelectMovementMode: (movementMode: MovementMode) => void;
  onChangePetSize: (percent: number) => void;
  onToggleAutostart: (enabled: boolean) => void;
}

const PREVIEW_CANVAS_SIZE = 92;

export class SettingsView {
  private readonly callbacks: SettingsViewCallbacks;
  private readonly root: HTMLElement;

  private readonly previewCanvas: HTMLCanvasElement;
  private readonly previewTitle: HTMLElement;
  private readonly previewSubtitle: HTMLElement;
  private readonly speciesButtons = new Map<PetSpecies, HTMLButtonElement>();
  private readonly colorGrid: HTMLDivElement;
  private readonly colorLabel: HTMLSpanElement;
  private readonly nameInput: HTMLInputElement;
  private readonly nameHint: HTMLDivElement;
  private readonly chaosButtons = new Map<ChaosLevel, HTMLButtonElement>();
  private readonly displayGrid: HTMLDivElement;
  private readonly alwaysOnTopCheckbox: HTMLInputElement;
  private readonly alwaysOnTopSwitchTrack: HTMLSpanElement;
  private readonly alwaysOnTopSwitchThumb: HTMLSpanElement;
  private readonly autostartCheckbox: HTMLInputElement;
  private readonly autostartSwitchTrack: HTMLSpanElement;
  private readonly autostartSwitchThumb: HTMLSpanElement;
  private readonly autostartErrorBox: HTMLDivElement;
  private readonly bubbleSizeSlider: HTMLInputElement;
  private readonly bubbleSizeValue: HTMLSpanElement;
  private readonly bubbleOpacitySlider: HTMLInputElement;
  private readonly bubbleOpacityValue: HTMLSpanElement;
  private readonly movementButtons = new Map<MovementMode, HTMLButtonElement>();
  private readonly petSizeSlider: HTMLInputElement;
  private readonly petSizeValue: HTMLSpanElement;

  private latestSnapshot: SettingsSnapshot | null = null;
  private nameDebounceTimer: number | null = null;
  private previewAnimFrame = 0;
  private previewStartMs = performance.now();

  constructor(root: HTMLElement, callbacks: SettingsViewCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = "";
    const card = document.createElement("section");
    Object.assign(card.style, {
      background: "rgba(30, 41, 59, 0.92)",
      border: "1px solid rgba(148, 163, 184, 0.24)",
      borderRadius: "18px",
      padding: "18px",
      boxShadow: "0 18px 42px rgba(2, 6, 23, 0.45)",
      display: "flex",
      flexDirection: "column",
      gap: "16px",
    });

    // Header + Live Preview
    const header = document.createElement("header");
    Object.assign(header.style, {
      display: "flex",
      alignItems: "center",
      gap: "14px",
      paddingBottom: "12px",
      borderBottom: "1px solid rgba(148, 163, 184, 0.16)",
    });

    this.previewCanvas = document.createElement("canvas");
    this.previewCanvas.width = PREVIEW_CANVAS_SIZE;
    this.previewCanvas.height = PREVIEW_CANVAS_SIZE;
    Object.assign(this.previewCanvas.style, {
      width: `${PREVIEW_CANVAS_SIZE}px`,
      height: `${PREVIEW_CANVAS_SIZE}px`,
      borderRadius: "14px",
      background:
        "radial-gradient(circle at 50% 45%, rgba(56, 189, 248, 0.22), rgba(15, 23, 42, 0.88))",
      border: "1px solid rgba(148, 163, 184, 0.22)",
      flexShrink: "0",
    });

    const headerMeta = document.createElement("div");
    Object.assign(headerMeta.style, {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      minWidth: "0",
    });

    const heading = document.createElement("h1");
    heading.textContent = "Configurações do Pet";
    Object.assign(heading.style, {
      margin: "0",
      fontSize: "17px",
      fontWeight: "700",
      color: "#f8fafc",
    });

    this.previewTitle = document.createElement("div");
    Object.assign(this.previewTitle.style, {
      fontSize: "14px",
      fontWeight: "600",
      color: "#f9a8d4",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    });

    this.previewSubtitle = document.createElement("div");
    Object.assign(this.previewSubtitle.style, {
      fontSize: "12px",
      color: "#94a3b8",
    });

    headerMeta.append(heading, this.previewTitle, this.previewSubtitle);
    header.append(this.previewCanvas, headerMeta);
    card.appendChild(header);

    // 1. Species selector
    const speciesSection = this.createSection("Espécie");
    const speciesGrid = document.createElement("div");
    Object.assign(speciesGrid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(2, 1fr)",
      gap: "8px",
    });

    const speciesMeta: ReadonlyArray<{ id: PetSpecies; label: string; tag: string }> = [
      { id: "axolotl", label: "Axolote", tag: "Bocejo e borda" },
      { id: "stingray", label: "Arraia", tag: "Planar e pirueta" },
      { id: "jellyfish", label: "Água-viva", tag: "Brilho e pulso" },
      { id: "frog", label: "Sapinho", tag: "Pulão e coaxar" },
      { id: "fish", label: "Peixinho", tag: "Véu e exibição" },
      { id: "pufferfish", label: "Baiacu", tag: "Inflar e espinhos" },
      { id: "turtle", label: "Tartaruga", tag: "Casco e calma" },
      { id: "octopus", label: "Polvinho", tag: "Tentáculos e tinta" },
      { id: "seahorse", label: "Cavalo-marinho", tag: "Rabinho e dança" },
      { id: "penguin", label: "Pinguim", tag: "Torpedo e asinhas" },
      { id: "otter", label: "Lontra", tag: "Boiar e conchinha" },
      { id: "whale", label: "Baleinha", tag: "Esguicho e calma" },
    ];

    for (const item of speciesMeta) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.species = item.id;
      Object.assign(btn.style, {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "4px",
        padding: "10px 6px",
        borderRadius: "12px",
        border: "1px solid rgba(148, 163, 184, 0.22)",
        background: "rgba(15, 23, 42, 0.55)",
        color: "#f8fafc",
        cursor: "pointer",
        textAlign: "center",
      });

      const nameEl = document.createElement("span");
      nameEl.textContent = item.label;
      Object.assign(nameEl.style, { fontWeight: "600", fontSize: "13px" });

      const tagEl = document.createElement("span");
      tagEl.textContent = item.tag;
      Object.assign(tagEl.style, { fontSize: "11px", color: "#94a3b8" });

      btn.append(nameEl, tagEl);
      btn.addEventListener("click", () => {
        this.callbacks.onSelectSpecies(item.id);
      });
      this.speciesButtons.set(item.id, btn);
      speciesGrid.appendChild(btn);
    }
    speciesSection.appendChild(speciesGrid);
    card.appendChild(speciesSection);

    // 2. Color variant circles
    const colorSection = this.createSection("Variação de cor");
    const colorHeaderRow = document.createElement("div");
    Object.assign(colorHeaderRow.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
    });

    this.colorGrid = document.createElement("div");
    this.colorGrid.setAttribute("role", "radiogroup");
    this.colorGrid.setAttribute("aria-label", "Variações de cor do pet");
    // 10 colours per pet: two tidy rows of five
    Object.assign(this.colorGrid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(5, 28px)",
      alignItems: "center",
      gap: "10px",
    });

    this.colorLabel = document.createElement("span");
    Object.assign(this.colorLabel.style, {
      fontSize: "12px",
      color: "#cbd5e1",
      fontWeight: "500",
    });

    colorHeaderRow.append(this.colorGrid, this.colorLabel);
    colorSection.appendChild(colorHeaderRow);
    card.appendChild(colorSection);

    // 3. Pet name
    const nameSection = this.createSection("Nome do pet", "pet-name-input");
    this.nameInput = document.createElement("input");
    this.nameInput.id = "pet-name-input";
    this.nameInput.type = "text";
    this.nameInput.maxLength = MAX_TEXT_FIELD_LENGTH;
    this.nameInput.placeholder = "Ex.: Axolote";
    Object.assign(this.nameInput.style, {
      width: "100%",
      padding: "9px 12px",
      borderRadius: "10px",
      border: "1px solid rgba(148, 163, 184, 0.3)",
      background: "rgba(15, 23, 42, 0.75)",
      color: "#f8fafc",
      fontSize: "14px",
      outline: "none",
    });

    this.nameHint = document.createElement("div");
    this.nameHint.textContent = "Se ficar vazio, aplica o nome padrão da espécie.";
    Object.assign(this.nameHint.style, {
      fontSize: "11px",
      color: "#94a3b8",
    });

    this.nameInput.addEventListener("input", () => {
      this.clearNameDebounce();
      if (this.nameInput.value.trim().length === 0) {
        return;
      }
      this.nameDebounceTimer = window.setTimeout(() => {
        this.nameDebounceTimer = null;
        this.callbacks.onCommitName(this.nameInput.value);
      }, 280);
    });

    this.nameInput.addEventListener("blur", () => {
      this.flushNameInput(true);
    });

    this.nameInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        this.flushNameInput(true);
        this.nameInput.blur();
      }
    });

    nameSection.append(this.nameInput, this.nameHint);
    card.appendChild(nameSection);

    // 4. Chaos level selector
    const chaosSection = this.createSection("Nível de Caos");
    const chaosGrid = document.createElement("div");
    Object.assign(chaosGrid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: "8px",
    });

    for (const option of CHAOS_LEVEL_OPTIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.chaos = option.level;
      btn.title = option.descriptionPtBr;
      Object.assign(btn.style, {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "2px",
        padding: "8px 6px",
        borderRadius: "10px",
        border: "1px solid rgba(148, 163, 184, 0.22)",
        background: "rgba(15, 23, 42, 0.55)",
        color: "#f8fafc",
        cursor: "pointer",
      });

      const labelEl = document.createElement("span");
      labelEl.textContent = option.labelPtBr;
      Object.assign(labelEl.style, { fontWeight: "600", fontSize: "13px" });

      const descEl = document.createElement("span");
      descEl.textContent = option.descriptionPtBr;
      Object.assign(descEl.style, { fontSize: "10px", color: "#94a3b8", textAlign: "center" });

      btn.append(labelEl, descEl);
      btn.addEventListener("click", () => {
        this.callbacks.onSelectChaosLevel(option.level);
      });
      this.chaosButtons.set(option.level, btn);
      chaosGrid.appendChild(btn);
    }
    chaosSection.appendChild(chaosGrid);
    card.appendChild(chaosSection);

    // 4b. Display / monitor selector
    const displaySection = this.createSection("Tela de exibição");
    this.displayGrid = document.createElement("div");
    this.displayGrid.setAttribute("role", "radiogroup");
    this.displayGrid.setAttribute("aria-label", "Tela de exibição do pet");
    Object.assign(this.displayGrid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(2, 1fr)",
      gap: "8px",
    });
    displaySection.appendChild(this.displayGrid);
    card.appendChild(displaySection);

    // 4c. Movement mode (most to least intrusive) and pet size
    const movementSection = this.createSection("Movimento na tela");
    const movementHint = document.createElement("div");
    movementHint.textContent = "Do que mais atrapalha ao que menos atrapalha.";
    Object.assign(movementHint.style, { fontSize: "11px", color: "#94a3b8" });
    const movementList = document.createElement("div");
    movementList.setAttribute("role", "radiogroup");
    movementList.setAttribute("aria-label", "Modo de movimento do pet");
    Object.assign(movementList.style, {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
    });
    MOVEMENT_MODE_PROFILES.forEach((option, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.movementMode = option.mode;
      btn.setAttribute("role", "radio");
      Object.assign(btn.style, {
        display: "grid",
        gridTemplateColumns: "26px 1fr",
        alignItems: "center",
        gap: "8px",
        padding: "8px 10px",
        borderRadius: "10px",
        border: "1px solid rgba(148, 163, 184, 0.22)",
        background: "rgba(15, 23, 42, 0.55)",
        color: "#f8fafc",
        cursor: "pointer",
        textAlign: "left",
      });
      // Little "intensity" meter: more dots = gets in the way more
      const meter = document.createElement("span");
      meter.textContent = "●".repeat(MOVEMENT_MODE_PROFILES.length - index);
      meter.setAttribute("aria-hidden", "true");
      Object.assign(meter.style, {
        fontSize: "6px",
        letterSpacing: "1px",
        color: "#f472b6",
        lineHeight: "1",
        wordBreak: "break-all",
      });
      const textWrap = document.createElement("span");
      Object.assign(textWrap.style, { display: "flex", flexDirection: "column", gap: "1px" });
      const labelEl = document.createElement("span");
      labelEl.textContent = option.labelPtBr;
      Object.assign(labelEl.style, { fontWeight: "600", fontSize: "13px" });
      const descEl = document.createElement("span");
      descEl.textContent = option.descriptionPtBr;
      Object.assign(descEl.style, { fontSize: "11px", color: "#94a3b8" });
      textWrap.append(labelEl, descEl);
      btn.append(meter, textWrap);
      btn.addEventListener("click", () => {
        this.callbacks.onSelectMovementMode(option.mode);
      });
      this.movementButtons.set(option.mode, btn);
      movementList.appendChild(btn);
    });
    const petSizeRow = this.createSliderRow(
      "Tamanho",
      MIN_PET_SIZE_PERCENT,
      MAX_PET_SIZE_PERCENT,
      (percent) => this.callbacks.onChangePetSize(percent),
      "Tamanho do pet",
      10,
    );
    this.petSizeSlider = petSizeRow.slider;
    this.petSizeValue = petSizeRow.value;
    movementSection.append(movementHint, movementList);
    card.appendChild(movementSection);
    const petSizeSection = this.createSection("Tamanho do pet");
    petSizeSection.appendChild(petSizeRow.row);
    card.appendChild(petSizeSection);

    // 5. System switches (Always on top + Autostart)
    // Bubbles section
    const bubbleSection = this.createSection("Bolhas na tela");
    const sizeRow = this.createSliderRow(
      "Tamanho",
      MIN_BUBBLE_SIZE_PERCENT,
      MAX_BUBBLE_SIZE_PERCENT,
      (percent) => this.callbacks.onChangeBubbleSize(percent),
      "Tamanho das bolhas",
    );
    this.bubbleSizeSlider = sizeRow.slider;
    this.bubbleSizeValue = sizeRow.value;
    const opacityRow = this.createSliderRow(
      "Opacidade",
      MIN_BUBBLE_OPACITY_PERCENT,
      MAX_BUBBLE_OPACITY_PERCENT,
      (percent) => this.callbacks.onChangeBubbleOpacity(percent),
      "Opacidade das bolhas",
    );
    this.bubbleOpacitySlider = opacityRow.slider;
    this.bubbleOpacityValue = opacityRow.value;
    bubbleSection.append(sizeRow.row, opacityRow.row);
    card.appendChild(bubbleSection);

    const systemSection = this.createSection("Sistema");

    const alwaysOnTopRow = document.createElement("label");
    Object.assign(alwaysOnTopRow.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      padding: "10px 12px",
      borderRadius: "12px",
      background: "rgba(15, 23, 42, 0.55)",
      border: "1px solid rgba(148, 163, 184, 0.2)",
      cursor: "pointer",
    });

    const onTopTextWrap = document.createElement("div");
    Object.assign(onTopTextWrap.style, {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    });

    const onTopTitle = document.createElement("span");
    onTopTitle.textContent = "Sempre por cima das janelas";
    Object.assign(onTopTitle.style, { fontWeight: "600", fontSize: "13px", color: "#f8fafc" });

    const onTopDesc = document.createElement("span");
    onTopDesc.textContent = "Mantém o pet visível na frente dos outros aplicativos.";
    Object.assign(onTopDesc.style, { fontSize: "11px", color: "#94a3b8" });

    onTopTextWrap.append(onTopTitle, onTopDesc);

    this.alwaysOnTopCheckbox = document.createElement("input");
    this.alwaysOnTopCheckbox.type = "checkbox";
    this.alwaysOnTopCheckbox.setAttribute("role", "switch");
    this.alwaysOnTopCheckbox.setAttribute("aria-label", "Sempre por cima das janelas");
    Object.assign(this.alwaysOnTopCheckbox.style, {
      position: "absolute",
      opacity: "0",
      width: "1px",
      height: "1px",
      pointerEvents: "none",
    });

    this.alwaysOnTopSwitchTrack = document.createElement("span");
    Object.assign(this.alwaysOnTopSwitchTrack.style, {
      position: "relative",
      width: "42px",
      height: "24px",
      borderRadius: "999px",
      background: "#ec4899",
      transition: "background 0.16s ease",
      flexShrink: "0",
    });

    this.alwaysOnTopSwitchThumb = document.createElement("span");
    Object.assign(this.alwaysOnTopSwitchThumb.style, {
      position: "absolute",
      top: "3px",
      left: "3px",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "#f8fafc",
      transition: "transform 0.16s ease",
    });

    this.alwaysOnTopSwitchTrack.appendChild(this.alwaysOnTopSwitchThumb);
    alwaysOnTopRow.append(onTopTextWrap, this.alwaysOnTopCheckbox, this.alwaysOnTopSwitchTrack);

    this.alwaysOnTopCheckbox.addEventListener("change", () => {
      this.callbacks.onToggleAlwaysOnTop(this.alwaysOnTopCheckbox.checked);
    });

    const switchRow = document.createElement("label");
    Object.assign(switchRow.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      padding: "10px 12px",
      borderRadius: "12px",
      background: "rgba(15, 23, 42, 0.55)",
      border: "1px solid rgba(148, 163, 184, 0.2)",
      cursor: "pointer",
    });

    const switchTextWrap = document.createElement("div");
    Object.assign(switchTextWrap.style, {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    });

    const switchTitle = document.createElement("span");
    switchTitle.textContent = "Iniciar com o sistema";
    Object.assign(switchTitle.style, { fontWeight: "600", fontSize: "13px", color: "#f8fafc" });

    const switchDesc = document.createElement("span");
    switchDesc.textContent = "Abre o pet automaticamente ao iniciar a sessão.";
    Object.assign(switchDesc.style, { fontSize: "11px", color: "#94a3b8" });

    switchTextWrap.append(switchTitle, switchDesc);

    this.autostartCheckbox = document.createElement("input");
    this.autostartCheckbox.type = "checkbox";
    this.autostartCheckbox.setAttribute("role", "switch");
    this.autostartCheckbox.setAttribute("aria-label", "Iniciar com o sistema");
    Object.assign(this.autostartCheckbox.style, {
      position: "absolute",
      opacity: "0",
      width: "1px",
      height: "1px",
      pointerEvents: "none",
    });

    this.autostartSwitchTrack = document.createElement("span");
    Object.assign(this.autostartSwitchTrack.style, {
      position: "relative",
      width: "42px",
      height: "24px",
      borderRadius: "999px",
      background: "#475569",
      transition: "background 0.16s ease",
      flexShrink: "0",
    });

    this.autostartSwitchThumb = document.createElement("span");
    Object.assign(this.autostartSwitchThumb.style, {
      position: "absolute",
      top: "3px",
      left: "3px",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "#f8fafc",
      transition: "transform 0.16s ease",
    });

    this.autostartSwitchTrack.appendChild(this.autostartSwitchThumb);
    switchRow.append(switchTextWrap, this.autostartCheckbox, this.autostartSwitchTrack);

    this.autostartCheckbox.addEventListener("change", () => {
      this.callbacks.onToggleAutostart(this.autostartCheckbox.checked);
    });

    this.autostartErrorBox = document.createElement("div");
    this.autostartErrorBox.setAttribute("role", "alert");
    Object.assign(this.autostartErrorBox.style, {
      display: "none",
      padding: "8px 10px",
      borderRadius: "10px",
      background: "rgba(239, 68, 68, 0.14)",
      border: "1px solid rgba(248, 113, 113, 0.45)",
      color: "#fecaca",
      fontSize: "12px",
    });

    systemSection.append(alwaysOnTopRow, switchRow, this.autostartErrorBox);
    card.appendChild(systemSection);

    this.root.appendChild(card);
    this.startPreviewLoop();
  }

  private createSliderRow(
    labelText: string,
    min: number,
    max: number,
    onCommit: (percent: number) => void,
    ariaLabel: string,
    step = 5,
  ): { row: HTMLLabelElement; slider: HTMLInputElement; value: HTMLSpanElement } {
    const row = document.createElement("label");
    Object.assign(row.style, {
      display: "grid",
      gridTemplateColumns: "72px 1fr 44px",
      alignItems: "center",
      gap: "10px",
      fontSize: "13px",
      color: "#e2e8f0",
    });
    const label = document.createElement("span");
    label.textContent = labelText;
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(step);
    slider.setAttribute("aria-label", ariaLabel);
    Object.assign(slider.style, { width: "100%", accentColor: "#ec4899", cursor: "pointer" });
    const value = document.createElement("span");
    Object.assign(value.style, { textAlign: "right", color: "#94a3b8", fontSize: "12px" });
    // Live label while dragging, persist only when released
    slider.addEventListener("input", () => {
      value.textContent = `${slider.value}%`;
    });
    slider.addEventListener("change", () => {
      onCommit(Number(slider.value));
    });
    row.append(label, slider, value);
    return { row, slider, value };
  }

  private createSection(titleText: string, htmlFor?: string): HTMLDivElement {
    const section = document.createElement("div");
    Object.assign(section.style, {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
    });

    const label = document.createElement(htmlFor ? "label" : "div");
    if (htmlFor && label instanceof HTMLLabelElement) {
      label.htmlFor = htmlFor;
    }
    label.textContent = titleText;
    Object.assign(label.style, {
      fontSize: "11px",
      fontWeight: "700",
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "#94a3b8",
    });

    section.appendChild(label);
    return section;
  }

  private clearNameDebounce(): void {
    if (this.nameDebounceTimer !== null) {
      window.clearTimeout(this.nameDebounceTimer);
      this.nameDebounceTimer = null;
    }
  }

  flushNameInput(forceEmptyFallback = false): void {
    this.clearNameDebounce();
    const raw = this.nameInput.value;
    if (raw.trim().length > 0 || forceEmptyFallback) {
      this.callbacks.onCommitName(raw);
    }
  }

  update(snapshot: SettingsSnapshot): void {
    this.latestSnapshot = snapshot;
    const { profile, autostartError } = snapshot;
    const definition = getSpeciesDefinition(profile.species);
    const activeVariant = resolveColorVariant(profile.species, profile.colorVariant);

    this.previewTitle.textContent = `${profile.name} (${definition.displayNamePtBr})`;
    this.previewSubtitle.textContent = `Cor ${activeVariant.labelPtBr} · ${definition.exclusiveBehaviorLabelPtBr}`;

    // Species buttons
    for (const [species, button] of this.speciesButtons) {
      const selected = species === profile.species;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.style.borderColor = selected ? "#f472b6" : "rgba(148, 163, 184, 0.22)";
      button.style.background = selected ? "rgba(244, 114, 182, 0.18)" : "rgba(15, 23, 42, 0.55)";
    }

    // Color swatch circles
    this.colorGrid.innerHTML = "";
    for (const variant of definition.colorVariants) {
      const selected = variant.id === activeVariant.id;
      const swatchBtn = document.createElement("button");
      swatchBtn.type = "button";
      swatchBtn.setAttribute("role", "radio");
      swatchBtn.setAttribute("aria-checked", selected ? "true" : "false");
      swatchBtn.setAttribute("aria-label", variant.labelPtBr);
      swatchBtn.title = variant.labelPtBr;
      Object.assign(swatchBtn.style, {
        width: "28px",
        height: "28px",
        borderRadius: "50%",
        background: variant.swatchHex,
        border: selected ? "2px solid #ffffff" : "2px solid rgba(255, 255, 255, 0.25)",
        boxShadow: selected ? "0 0 0 2px #f472b6" : "none",
        cursor: "pointer",
        padding: "0",
      });
      swatchBtn.addEventListener("click", () => {
        this.callbacks.onSelectColorVariant(variant.id);
      });
      this.colorGrid.appendChild(swatchBtn);
    }
    this.colorLabel.textContent = activeVariant.labelPtBr;

    // Pet name input (don't overwrite while actively editing non-empty value)
    this.nameInput.placeholder = `Padrão: ${definition.defaultNamePtBr}`;
    if (document.activeElement !== this.nameInput) {
      this.nameInput.value = profile.name;
    }

    // Chaos buttons
    for (const [level, button] of this.chaosButtons) {
      const selected = level === profile.chaosLevel;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      button.style.borderColor = selected ? "#f472b6" : "rgba(148, 163, 184, 0.22)";
      button.style.background = selected ? "rgba(244, 114, 182, 0.18)" : "rgba(15, 23, 42, 0.55)";
    }

    // Display target buttons
    const activeDisplay = profile.displayTarget ?? DEFAULT_DISPLAY_TARGET;
    const hasExactDisplay = snapshot.displayOptions.some((opt) => opt.id === activeDisplay);
    const resolvedDisplay = hasExactDisplay ? activeDisplay : DEFAULT_DISPLAY_TARGET;

    this.displayGrid.innerHTML = "";
    for (const option of snapshot.displayOptions) {
      const selected = option.id === resolvedDisplay;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.displayTarget = option.id;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", selected ? "true" : "false");
      Object.assign(btn.style, {
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: "2px",
        padding: "8px 10px",
        borderRadius: "10px",
        border: selected ? "1px solid #f472b6" : "1px solid rgba(148, 163, 184, 0.22)",
        background: selected ? "rgba(244, 114, 182, 0.18)" : "rgba(15, 23, 42, 0.55)",
        color: "#f8fafc",
        cursor: "pointer",
        textAlign: "left",
        minWidth: "0",
      });

      const titleEl = document.createElement("span");
      titleEl.textContent = option.labelPtBr;
      Object.assign(titleEl.style, {
        fontWeight: "600",
        fontSize: "12px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        width: "100%",
      });

      const descEl = document.createElement("span");
      descEl.textContent = option.descriptionPtBr;
      Object.assign(descEl.style, {
        fontSize: "10px",
        color: "#94a3b8",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        width: "100%",
      });

      btn.append(titleEl, descEl);
      btn.addEventListener("click", () => {
        this.callbacks.onSelectDisplayTarget(option.id);
      });
      this.displayGrid.appendChild(btn);
    }

    // Bubble sliders (skip while the user is dragging one)
    const bubbleSize = profile.bubbleSizePercent ?? DEFAULT_BUBBLE_SIZE_PERCENT;
    const bubbleOpacity = profile.bubbleOpacityPercent ?? DEFAULT_BUBBLE_OPACITY_PERCENT;
    if (document.activeElement !== this.bubbleSizeSlider) {
      this.bubbleSizeSlider.value = String(bubbleSize);
      this.bubbleSizeValue.textContent = `${bubbleSize}%`;
    }
    if (document.activeElement !== this.bubbleOpacitySlider) {
      this.bubbleOpacitySlider.value = String(bubbleOpacity);
      this.bubbleOpacityValue.textContent = `${bubbleOpacity}%`;
    }

    // Movement mode buttons and pet size slider
    const activeMode = profile.movementMode ?? DEFAULT_MOVEMENT_MODE;
    for (const [mode, button] of this.movementButtons) {
      const selected = mode === activeMode;
      button.setAttribute("aria-checked", selected ? "true" : "false");
      button.style.borderColor = selected ? "#f472b6" : "rgba(148, 163, 184, 0.22)";
      button.style.background = selected ? "rgba(244, 114, 182, 0.18)" : "rgba(15, 23, 42, 0.55)";
    }
    const petSize = profile.petSizePercent ?? DEFAULT_PET_SIZE_PERCENT;
    if (document.activeElement !== this.petSizeSlider) {
      this.petSizeSlider.value = String(petSize);
      this.petSizeValue.textContent = `${petSize}%`;
    }

    // Always on top switch
    const alwaysOnTop = profile.alwaysOnTop ?? DEFAULT_ALWAYS_ON_TOP;
    this.alwaysOnTopCheckbox.checked = alwaysOnTop;
    this.alwaysOnTopSwitchTrack.style.background = alwaysOnTop ? "#ec4899" : "#475569";
    this.alwaysOnTopSwitchThumb.style.transform = alwaysOnTop
      ? "translateX(18px)"
      : "translateX(0px)";

    // Autostart switch
    this.autostartCheckbox.checked = profile.autostart;
    this.autostartSwitchTrack.style.background = profile.autostart ? "#ec4899" : "#475569";
    this.autostartSwitchThumb.style.transform = profile.autostart
      ? "translateX(18px)"
      : "translateX(0px)";

    if (autostartError) {
      this.autostartErrorBox.textContent = autostartError;
      this.autostartErrorBox.style.display = "block";
    } else {
      this.autostartErrorBox.textContent = "";
      this.autostartErrorBox.style.display = "none";
    }
  }

  private renderPreviewFrame(nowMs: number): void {
    const ctx = this.previewCanvas.getContext("2d");
    if (!ctx || !this.latestSnapshot) {
      return;
    }

    const timeSeconds = (nowMs - this.previewStartMs) / 1000;
    const { profile } = this.latestSnapshot;
    const center = PREVIEW_CANVAS_SIZE / 2;

    ctx.clearRect(0, 0, PREVIEW_CANVAS_SIZE, PREVIEW_CANVAS_SIZE);

    const motionState: PetMotionState = {
      x: center,
      y: center + Math.sin(timeSeconds * 2.2) * 2.5,
      vx: 0,
      vy: 0,
      facing: 1,
      tilt: Math.sin(timeSeconds * 1.4) * 0.05,
      state: "floating",
      target: null,
      phase: timeSeconds * 2.4,
      speed: 0,
    };

    renderPet(ctx, profile.species, motionState, {
      colorVariant: profile.colorVariant,
      timeSeconds,
      expression: "happy",
      scale: 0.72,
    });
  }

  private startPreviewLoop(): void {
    const tick = (nowMs: number): void => {
      this.renderPreviewFrame(nowMs);
      this.previewAnimFrame = window.requestAnimationFrame(tick);
    };
    this.previewAnimFrame = window.requestAnimationFrame(tick);
  }

  dispose(): void {
    this.clearNameDebounce();
    if (this.previewAnimFrame !== 0) {
      window.cancelAnimationFrame(this.previewAnimFrame);
      this.previewAnimFrame = 0;
    }
  }
}
