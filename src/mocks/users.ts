import type { User } from "@/features/profile/types";

export const mockUsers = [
  {
    id: "user_cielo",
    username: "cielo",
    displayName: "Cielo Yu",
    bio: "Quiet silhouettes, sharp structure, and pieces worth wearing again.",
    avatarUrl: "/mock/users/cielo.webp",
  },
] as const satisfies readonly User[];
