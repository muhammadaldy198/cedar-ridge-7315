// FIRELINE sortie plan: three winds, three decisions.
// Each sortie names its goal and the wind vector the fire rides; the
// wingman budget and home count stay constant so the wind is the lesson.
export const SORTIES = [
  { title: 'Sortie 1 — Hold the west line', goal: 'Scoop the lake, drop on the burning edge', wind: [0.85, -0.3] },
  { title: 'Sortie 2 — Village in the wind shift', goal: 'Wind veers southeast; homes first', wind: [0.95, 0.55] },
  { title: 'Sortie 3 — Gale run', goal: 'Gale front; call the wingman wisely', wind: [1.35, -0.5] },
];
export const WINGMAN_BUDGET = 4;
export const HOMES_AT_STAKE = 14;
