import type { UserRepository } from "@/features/profile/repositories/user-repository";
import type { User } from "@/features/profile/types";
import { mockUsers } from "@/mocks/users";

const cloneUser = (user: User): User => ({ ...user });

export class MockUserRepository implements UserRepository {
  private readonly records: ReadonlyMap<string, User>;

  constructor(seed: readonly User[] = mockUsers) {
    this.records = new Map(seed.map((user) => [user.id, cloneUser(user)]));
  }

  async getById(id: string): Promise<User | null> {
    const user = this.records.get(id);
    return user ? cloneUser(user) : null;
  }

  async getByUsername(username: string): Promise<User | null> {
    const normalizedUsername = username.trim().toLowerCase();
    const user = [...this.records.values()].find(
      (candidate) => candidate.username.toLowerCase() === normalizedUsername,
    );

    return user ? cloneUser(user) : null;
  }
}
