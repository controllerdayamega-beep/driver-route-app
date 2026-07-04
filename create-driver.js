const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcrypt");

const db = new sqlite3.Database("database.db");

async function createDriver() {

    const passwordHash =
        await bcrypt.hash(
            "driver123",
            10
        );

    db.run(
        `
        INSERT INTO users (
            nama,
            username,
            password,
            role
        )
        VALUES (?, ?, ?, ?)
        `,
        [
            "Budi Driver",
            "budi",
            passwordHash,
            "driver"
        ]
    );

}

createDriver();