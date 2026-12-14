import { Account, Client, Functions, Storage, TablesDB, Teams } from 'appwrite';
import { environment } from '../../environments/environment';

const client = new Client()
  .setEndpoint(environment.appwriteEndpoint)
  .setProject(environment.appwriteProjectId);

export const account = new Account(client);
export const teams = new Teams(client);
export const functions = new Functions(client);
export const tablesDB = new TablesDB(client);
export const storage = new Storage(client);
