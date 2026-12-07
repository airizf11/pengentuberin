import { LAYERS, type Character, type CharacterDef, type HairLayer, type LayerName, type StrandDef } from './types';

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });

/**
 * Loads a character folder:
 *   character.json, layers/{body,back_hair,face,bangs}.png, layers/tips.json (optional)
 */
export async function loadCharacter(baseUrl = './character'): Promise<Character> {
  const v = Date.now(); // cache-bust so OBS always picks up rebuilt layers
  const res = await fetch(`${baseUrl}/character.json?v=${v}`);
  if (!res.ok) throw new Error(`No character found at ${baseUrl}/character.json`);
  const def = (await res.json()) as CharacterDef;

  const entries = await Promise.all(
    LAYERS.map(async (name) => [name, await loadImage(`${baseUrl}/layers/${name}.png?v=${v}`)] as const),
  );
  const layers = Object.fromEntries(entries) as Record<LayerName, HTMLImageElement>;

  let tips: Record<HairLayer, StrandDef[]> = { back_hair: [], bangs: [] };
  try {
    const t = await (await fetch(`${baseUrl}/layers/tips.json?v=${v}`)).json();
    tips = { back_hair: t.back ?? [], bangs: t.bangs ?? [] };
  } catch {
    console.warn('[character] no tips.json — per-strand hair physics disabled');
  }
  return { def, layers, tips };
}
