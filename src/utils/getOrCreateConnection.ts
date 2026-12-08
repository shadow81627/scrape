import {
  AppConnection,
  AppDatabase,
  createDatabase,
  getDbFile,
} from '../db/data-source';

let connection: AppConnection | undefined;

export default function getOrCreateConnection(): AppDatabase {
  if (!connection) {
    connection = createDatabase(getDbFile());
  }
  return connection.db;
}

export function closeConnection(): void {
  connection?.sqlite.close();
  connection = undefined;
}
