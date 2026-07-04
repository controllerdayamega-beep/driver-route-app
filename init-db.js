const sqlite3 = require("sqlite3").verbose();

const db = new sqlite3.Database("database.db");

db.serialize(() => {

    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            nama TEXT
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS trips (
            id INTEGER PRIMARY KEY AUTOINCREMENT,

            user_id INTEGER,

            tanggal DATETIME DEFAULT CURRENT_TIMESTAMP,

            plat_kendaraan TEXT NOT NULL,

            status_perjalanan TEXT NOT NULL,

            tujuan_perjalanan TEXT NOT NULL,

            keterangan TEXT,

            latitude REAL NOT NULL,

            longitude REAL NOT NULL,

            resi_file TEXT
        )
    `);

});

console.log("Database created");