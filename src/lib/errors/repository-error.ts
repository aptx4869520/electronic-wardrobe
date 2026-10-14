export class RepositoryEntityNotFoundError extends Error {
  constructor(entityName: string, id: string) {
    super(`${entityName} not found: ${id}`);
    this.name = "RepositoryEntityNotFoundError";
  }
}

// Input that the data store rejects (blank required text, unknown category, bad cursor).
export class RepositoryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepositoryValidationError";
  }
}

// A valid request that conflicts with existing data, e.g. deleting a garment still used by an outfit.
export class RepositoryConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepositoryConflictError";
  }
}
