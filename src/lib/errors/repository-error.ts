export class RepositoryEntityNotFoundError extends Error {
  constructor(entityName: string, id: string) {
    super(`${entityName} not found: ${id}`);
    this.name = "RepositoryEntityNotFoundError";
  }
}
