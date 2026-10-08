import type { User } from "@/features/profile/types";

export interface UserRepository {
  getById(id: string): Promise<User | null>;
  getByUsername(username: string): Promise<User | null>;
}
