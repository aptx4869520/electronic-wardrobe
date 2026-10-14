export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("Database is not configured");
    this.name = "DatabaseNotConfiguredError";
  }
}

export class DatabaseDataIntegrityError extends Error {
  constructor(message = "Database records violate the application ownership contract") {
    super(message);
    this.name = "DatabaseDataIntegrityError";
  }
}
