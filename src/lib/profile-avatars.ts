export const profilePortraits = (['portrait-1', 'portrait-2', 'portrait-3', 'portrait-4', 'portrait-5', 'portrait-6'] as const)
  .map((id) => ({ id, src: `/avatars/cartoon/${id}.webp` }));

export function profilePortraitUrl(seed: string | null | undefined) {
  return profilePortraits.find((portrait) => portrait.id === seed)?.src;
}
