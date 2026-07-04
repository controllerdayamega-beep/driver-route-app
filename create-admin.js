const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcrypt");

const db = new sqlite3.Database("database.db");

async function createAdmin() {

    const passwordHash =
        await bcrypt.hash(
            "admin123",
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
            "Administrator",
            "admin",
            passwordHash,
            "admin"
        ],
        function(err) {

            if (err) {

                console.log(err.message);

            } else {

                console.log(
                    "Admin berhasil dibuat"
                );

            }

            db.close();

        }
    );

}

createAdmin();