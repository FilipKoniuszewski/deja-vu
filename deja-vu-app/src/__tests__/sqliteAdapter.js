export function adapter(db) {
  return {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, ...args) => db.run(sql, ...args),
    getAllAsync: async (sql, ...args) => db.query(sql).all(...args),
  };
}
