const sqlite3 = require("sqlite3").verbose();

const db = new sqlite3.Database("database.db");

db.run(`
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nama TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL
)
`, (err) => {

    if (err) {
        console.log(err.message);
    } else {
        console.log("Tabel users berhasil dibuat");
    }

    db.close();

});