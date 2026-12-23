import dotenv from 'dotenv';

dotenv.config();

const useSqlAuth = Boolean(process.env.DB_USER);
const sqlModule = useSqlAuth
  ? await import('mssql')
  : await import('mssql/msnodesqlv8.js');

export const sql = sqlModule.default || sqlModule;

let poolPromise = null;

function buildConfig() {
  const server = process.env.DB_SERVER || '.\\SQLEXPRESS';
  const database = process.env.DB_NAME || 'EVO_Laundry';
  const requestTimeout = Number(process.env.DB_REQUEST_TIMEOUT || 30000);
  const connectionTimeout = Number(process.env.DB_CONNECTION_TIMEOUT || 15000);
  const poolConfig = {
    max: 10,
    min: 2,
    idleTimeoutMillis: 300000,
  };

  if (useSqlAuth) {
    return {
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      server,
      database,
      requestTimeout,
      connectionTimeout,
      validateConnection: false,
      options: {
        encrypt: process.env.DB_ENCRYPT === 'true',
        trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
      },
      pool: poolConfig,
    };
  }

  const driver = process.env.DB_DRIVER || 'ODBC Driver 18 for SQL Server';
  const rawConnStr = process.env.DB_CONNECTION_STRING;
  const connectionString = rawConnStr
    ? /Database=[^;]+/i.test(rawConnStr)
      ? rawConnStr.replace(/Database=[^;]+/i, `Database=${database}`)
      : `${rawConnStr.replace(/;?$/, ';')}Database=${database};`
    : `Driver={${driver}};Server=${server};Database=${database};Trusted_Connection=Yes;TrustServerCertificate=Yes;`;

  return {
    connectionString,
    driver: 'msnodesqlv8',
    requestTimeout,
    connectionTimeout,
    validateConnection: false,
    pool: poolConfig,
  };
}

export async function getPool() {
  if (!poolPromise) {
    const config = buildConfig();
    const pool = new sql.ConnectionPool(config);
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

export async function queryWithSessionContext(pool, maNhanVien, querySql, configureRequest = null) {
  const req = pool.request();
  req.input('__SessionMaNV', sql.VarChar(20), maNhanVien ?? null);
  configureRequest?.(req);

  return req.query(`
    BEGIN TRY
      EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @__SessionMaNV;
      ${querySql};
      EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
    END TRY
    BEGIN CATCH
      EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
      THROW;
    END CATCH;
  `);
}

export async function warmUpPool() {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS Ok');
  } catch (err) {
    console.warn('Database pool warm-up skipped/failed:', err?.message || err);
  }
}

export async function closePool() {
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
  }
}
