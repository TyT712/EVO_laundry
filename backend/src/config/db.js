import dotenv from 'dotenv';

dotenv.config();

const useSqlAuth = Boolean(process.env.DB_USER);
const sqlModule = useSqlAuth
  ? await import('mssql')
  : await import('mssql/msnodesqlv8.js');

export const sql = sqlModule.default || sqlModule;

let poolPromise = null;

export const ROLE_MAP = Object.freeze({
  'Chủ tiệm': 'Role_ChuTiem',
  'Nhân viên tại quầy': 'Role_NhanVienQuay',
  'Nhân viên giao hàng': 'Role_NhanVienGiaoHang',
  'Khách hàng': 'Role_KhachHang',
});

const FALLBACK_ODBC_DRIVERS = [
  'ODBC Driver 18 for SQL Server',
  'ODBC Driver 17 for SQL Server',
  'SQL Server',
];

function buildConfig(driverOverride = null) {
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

  const driver = driverOverride || process.env.DB_DRIVER || FALLBACK_ODBC_DRIVERS[0];
  const rawConnStr = driverOverride ? null : process.env.DB_CONNECTION_STRING;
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

function isMissingOdbcDriverError(err) {
  const msg = String(err?.message || err?.originalError?.message || '');
  return /IM002|Data source name not found|no default driver specified/i.test(msg);
}

async function connectPoolWithDriverFallback(poolOptions) {
  const connect = async (driver) => {
    const config = buildConfig(driver);
    if (poolOptions) config.pool = { ...config.pool, ...poolOptions };
    return new sql.ConnectionPool(config).connect();
  };
  try {
    return await connect(null);
  } catch (firstErr) {
    if (useSqlAuth || !isMissingOdbcDriverError(firstErr)) {
      throw firstErr;
    }
    let lastErr = firstErr;
    for (const driver of FALLBACK_ODBC_DRIVERS) {
      try {
        const connected = await connect(driver);
        console.warn(`[DB] Đã tự động chuyển sang driver "${driver}".`);
        return connected;
      } catch (err) {
        lastErr = err;
        if (!isMissingOdbcDriverError(err)) throw err;
      }
    }
    throw lastErr;
  }
}

export async function getPool() {
  if (!poolPromise) {
    poolPromise = connectPoolWithDriverFallback().catch((err) => {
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

export async function withDbRoleContext({ role, maNhanVien, soDienThoai }, callback) {
  if (!Object.hasOwn(ROLE_MAP, role)) throw new TypeError('Vai trò cơ sở dữ liệu không hợp lệ.');
  const dbUser = ROLE_MAP[role].replace(/^Role_/, 'App_');
  const enforceRole = process.env.DB_ENFORCE_SQL_ROLE === 'true';

  if (!enforceRole) {
    const sharedPool = await getPool();
    const scopedDb = {
      request() {
        const req = sharedPool.request();
        const origQuery = req.query.bind(req);
        req.query = (sqlText) => {
          req.input('__CtxMaNV', sql.VarChar(20), maNhanVien ?? null);
          req.input('__CtxSDT', sql.VarChar(15), soDienThoai ?? null);
          return origQuery(`
            SET NOCOUNT ON;
            EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @__CtxMaNV;
            EXEC sys.sp_set_session_context @key = N'SoDienThoai', @value = @__CtxSDT;
            ${sqlText}
            EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
            EXEC sys.sp_set_session_context @key = N'SoDienThoai', @value = NULL;
          `);
        };
        return req;
      },
    };
    return callback(scopedDb);
  }

  // An SQL error can roll back the transaction and release the connection. Keep
  // this session isolated so it cannot return to the shared application pool.
  const pool = await connectPoolWithDriverFallback({ min: 0, max: 1 });
  const transaction = pool.transaction();
  let aborted = false;
  let started = false;
  let commitAttempted = false;
  let failure;
  transaction.on('rollback', () => { aborted = true; });
  try {
    await transaction.begin();
    started = true;
    await transaction.request()
      .input('MaNhanVien', sql.VarChar(20), maNhanVien ?? null)
      .input('SoDienThoai', sql.VarChar(15), soDienThoai ?? null)
      .query(`
        EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = @MaNhanVien;
        EXEC sys.sp_set_session_context @key = N'SoDienThoai', @value = @SoDienThoai;
      `);
    if (enforceRole) await transaction.request().batch(`EXECUTE AS USER = N'${dbUser}';`);
    return await callback(transaction);
  } catch (err) {
    failure = err;
    throw err;
  } finally {
    try {
      if (started) {
        try {
          await (aborted ? pool : transaction).request().batch(`
            ${enforceRole ? `IF USER_NAME() = N'${dbUser}' REVERT;` : ''}
            EXEC sys.sp_set_session_context @key = N'MaNhanVien', @value = NULL;
            EXEC sys.sp_set_session_context @key = N'SoDienThoai', @value = NULL;
          `);
          if (!failure) {
            if (aborted) throw new Error('Giao dịch SQL đã bị hủy.');
            commitAttempted = true;
            await transaction.commit();
          }
        } finally {
          if (!aborted && !commitAttempted) {
            await transaction.rollback().catch((err) => {
              // msnodesqlv8 can retain the connection after a server-side rollback.
              if (!failure) throw err;
            });
          }
        }
      }
    } catch (cleanupError) {
      if (!failure) throw cleanupError;
      console.error('[DB] Không thể dọn ngữ cảnh phiên SQL.', cleanupError.code);
    } finally {
      await pool.close();
    }
  }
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
