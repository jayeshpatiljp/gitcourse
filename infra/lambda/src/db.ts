import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { Pool } from "pg";

const sm = new SecretsManagerClient({});
let poolPromise: Promise<Pool> | null = null;

interface DbSecret {
  username: string;
  password: string;
  host?: string;
  port?: number;
  dbname?: string;
}

export async function getPool(): Promise<Pool> {
  if (!poolPromise) {
    poolPromise = (async () => {
      const secretArn = process.env.DATABASE_SECRET_ARN;
      const host = process.env.DATABASE_HOST;
      const dbName = process.env.DATABASE_NAME ?? "global_knowledge_arena";
      if (!secretArn || !host) {
        throw new Error("DATABASE_SECRET_ARN and DATABASE_HOST must be set");
      }
      const res = await sm.send(new GetSecretValueCommand({ SecretId: secretArn }));
      if (!res.SecretString) {
        throw new Error("Database secret string is empty");
      }
      const secret = JSON.parse(res.SecretString) as DbSecret;
      return new Pool({
        host,
        port: secret.port ?? 5432,
        database: secret.dbname ?? dbName,
        user: secret.username,
        password: secret.password,
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        ssl: { rejectUnauthorized: false },
      });
    })();
  }
  return poolPromise;
}
