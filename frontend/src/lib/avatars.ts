export type AvatarOption = {
  url: string;
  label: string;
};

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  { url: "/avatars/avatar-1.jpg", label: "Scholar" },
  { url: "/avatars/avatar-2.jpg", label: "Innovator" },
  { url: "/avatars/avatar-3.jpg", label: "Builder" },
];

export function isPresetAvatar(url: string | null | undefined): boolean {
  return Boolean(url && AVATAR_OPTIONS.some((option) => option.url === url));
}

export function pickRandomAvatar(): string {
  const index = Math.floor(Math.random() * AVATAR_OPTIONS.length);
  return AVATAR_OPTIONS[index].url;
}
