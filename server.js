const express = require("express");
const path = require("path");
const multer = require("multer");

const session = require("express-session");
const bcrypt = require("bcrypt");

const sqlite3 = require("sqlite3").verbose();

const http = require("http");
const { Server } = require("socket.io");

const app = express();

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*"
    }
});


io.on("connection", (socket) => {

    console.log("Client connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);
    });

    socket.on("driver-location", (driver) => {

    updateMarker(driver);

    });

});

app.use(
    session({
        secret: "driver-route-secret",
        resave: false,
        saveUninitialized: false,

        cookie: {
            maxAge: 1000 * 60 * 60 * 12
        }
    })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use(express.static("public"));
app.use("/uploads", express.static("uploads"));

const storage = multer.diskStorage({

    destination: function(req, file, cb) {
        cb(null, "uploads/");
    },

    filename: function(req, file, cb) {
        cb(
            null,
            Date.now() + "-" + file.originalname
        );
    }

});

const upload = multer({
    storage: storage,
    limits: {
        files: 30
    }
});

const db = new sqlite3.Database(
    "database.db",
    (err) => {

        if (err) {

            console.log(err.message);

        } else {

            console.log(
                "Connected to SQLite"
            );

        }

    }
);

function renderResi(json) {
    const list = json ? JSON.parse(json) : [];
    if (!list.length) return "-";

    return list.map(f =>
        `<a href="/uploads/${f}" target="_blank">📄 Lihat Resi</a><br>`
    ).join("");
}


app.get("/login", (req, res) => {

    res.sendFile(
        path.join(
            __dirname,
            "views",
            "login.html"
        )
    );

});

app.post("/login", (req, res) => {

    const {
        username,
        password
    } = req.body;

    db.get(
        "SELECT * FROM users WHERE username=?",
        [username],
        async (err, user) => {

            if (!user) {

                return res.send(
                    "User tidak ditemukan"
                );

            }

            const match =
                await bcrypt.compare(
                    password,
                    user.password
                );

            if (!match) {

                return res.send(
                    "Password salah"
                );

            }

            req.session.user = {

                id: user.id,
                nama: user.nama,
                role: user.role

            };

            res.redirect("/dashboard");

        }
    );

});

app.get("/users", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    db.all(
        "SELECT id,nama,username,role FROM users ORDER BY role ASC, nama ASC",
        [],
        (err, rows) => {

            if (err) {
                return res.send(err.message);
            }

            let html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Manajemen User</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
}

.container{
    max-width:1200px;
    margin:auto;
    padding:20px;
}

.card{
    background:white;
    border-radius:12px;
    padding:20px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

.header{
    display:flex;
    justify-content:space-between;
    align-items:center;
    margin-bottom:20px;
}

.btn{
    padding:10px 15px;
    border-radius:8px;
    text-decoration:none;
    color:white;
    font-weight:bold;
}

.btn-primary{
    background:#0d6efd;
}

.btn-success{
    background:#198754;
}

.btn-warning{
    background:#fd7e14;
}

.btn-danger{
    background:#dc3545;
}

.btn-secondary{
    background:#6c757d;
}

table{
    width:100%;
    border-collapse:collapse;
}

th{
    background:#0d6efd;
    color:white;
    padding:12px;
    text-align:left;
}

td{
    padding:12px;
    border-bottom:1px solid #eee;
}

.role{
    padding:5px 10px;
    border-radius:20px;
    font-size:12px;
    font-weight:bold;
}

.role-admin{
    background:#ffe5e5;
    color:#dc3545;
}

.role-supervisor{
    background:#fff3cd;
    color:#856404;
}

.role-driver{
    background:#d1e7dd;
    color:#0f5132;
}

.role-viewer{
    background:#fff3cd;
    color:#856404;
}

.actions{
    display:flex;
    gap:5px;
    flex-wrap:wrap;
}

.footer{
    margin-top:20px;
}

</style>
</head>
<body>

<div class="container">

    <div class="card">

        <div class="header">

            <h2>👥 Manajemen User</h2>

            <a
                href="/users/add"
                class="btn btn-success">
                ➕ Tambah User
            </a>

        </div>

        <table>

            <tr>
                
                <th>Nama</th>
                <th>Username</th>
                <th>Role</th>
                <th>Aksi</th>
            </tr>
`;

            rows.forEach(r => {

                let roleClass = "role-driver";

                if (r.role === "admin") {
                    roleClass = "role-admin";
                }

                if (r.role === "supervisor") {
                    roleClass = "role-supervisor";
                }

                if (r.role === "viewer") {
                roleClass = "role-viewer";
                }

                html += `
                <tr>

                    
                    <td>${r.nama}</td>

                    <td>${r.username}</td>

                    <td>
                        <span class="role ${roleClass}">
                            ${r.role.toUpperCase()}
                        </span>
                    </td>

                    <td>

                        <div class="actions">

                            <a
                                href="/users/edit/${r.id}"
                                class="btn btn-primary">
                                ✏ Edit
                            </a>

                            <a
                                href="/users/reset-password/${r.id}"
                                class="btn btn-warning">
                                🔑 Password
                            </a>

                            ${
                                r.id !== req.session.user.id
                                ? `
                                <a
                                    href="/users/delete/${r.id}"
                                    class="btn btn-danger"
                                    onclick="return confirm('Yakin ingin menghapus user ini?')">
                                    🗑 Hapus
                                </a>
                                `
                                : ""
                            }

                        </div>

                    </td>

                </tr>
                `;
            });

            html += `
        </table>

        <div class="footer">

            <a
                href="/dashboard"
                class="btn btn-secondary">
                ⬅ Kembali ke Dashboard
            </a>

        </div>

    </div>

</div>

</body>
</html>
`;

            res.send(html);

        }
    );

});

app.get("/users/add", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    res.send(`
    <!DOCTYPE html>
    <html>
    <head>
        <title>Tambah User</title>

        <style>
            body{
                font-family:Arial;
                background:#f4f6f9;
                margin:0;
                padding:20px;
            }

            .card{
                max-width:500px;
                margin:auto;
                background:white;
                padding:20px;
                border-radius:12px;
                box-shadow:0 2px 10px rgba(0,0,0,.1);
            }

            h2{
                margin-top:0;
            }

            input, select{
                width:100%;
                padding:10px;
                margin-top:5px;
                margin-bottom:15px;
                border:1px solid #ddd;
                border-radius:8px;
                box-sizing:border-box;
            }

            button{
                background:#0d6efd;
                color:white;
                border:none;
                padding:10px 15px;
                border-radius:8px;
                cursor:pointer;
            }

            a{
                text-decoration:none;
            }
        </style>

    </head>

    <body>

        <div class="card">

            <h2>➕ Tambah User</h2>

            <form method="POST" action="/users/add">

                <label>Nama</label>
                <input
                    type="text"
                    name="nama"
                    required>

                <label>Username</label>
                <input
                    type="text"
                    name="username"
                    required>

                <label>Password</label>
                <input
                    type="password"
                    name="password"
                    required>

                <label>Role</label>

                <select name="role">

                    <option value="driver">
                        Driver
                    </option>

                    <option value="viewer">
                        Viewer
                    </option>

                    <option value="admin">
                        Admin
                    </option>

                </select>

                <button type="submit">
                    Simpan
                </button>

            </form>

            <br>

            <a href="/users">
                ⬅ Kembali
            </a>

        </div>

    </body>
    </html>
    `);

});

app.get("/kendaraan", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    db.all(
    `
    SELECT * FROM kendaraan
    ORDER BY jenis ASC, plat_kendaraan ASC
    `,
    [],
    (err, rows) => {

            if (err) {
                return res.send(err.message);
            }

            let html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Master Kendaraan</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
}

.container{
    max-width:1000px;
    margin:auto;
    padding:20px;
}

.card{
    background:white;
    padding:20px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

.header{
    display:flex;
    justify-content:space-between;
    align-items:center;
    margin-bottom:20px;
}

.btn{
    padding:10px 15px;
    border-radius:8px;
    text-decoration:none;
    color:white;
    font-weight:bold;
}

.btn-success{
    background:#198754;
}

.btn-primary{
    background:#0d6efd;
}

.btn-danger{
    background:#dc3545;
}

.btn-secondary{
    background:#6c757d;
}

table{
    width:100%;
    border-collapse:collapse;
}

th{
    background:#0d6efd;
    color:white;
    padding:10px;
}

td{
    padding:10px;
    border-bottom:1px solid #eee;
}

</style>
</head>

<body>

<div class="container">

<div class="card">

<div class="header">

<h2>🚚 Master Kendaraan</h2>

<a
href="/kendaraan/add"
class="btn btn-success">
➕ Tambah Kendaraan
</a>

</div>

<table>

<tr>
    <th>ID</th>
    <th>Jenis</th>
    <th>Plat Kendaraan</th>
    <th>Keterangan</th>
    <th>Aksi</th>
</tr>
`;

            rows.forEach(r => {

                html += `
<tr>

    <td>${r.id}</td>

    <td>${r.jenis}</td>

    <td>${r.plat_kendaraan}</td>
  

    <td>${r.keterangan || ""}</td>

    <td>

        <a
        href="/kendaraan/edit/${r.id}"
        class="btn btn-primary">
        ✏ Edit
        </a>

        <a
        href="/kendaraan/delete/${r.id}"
        class="btn btn-danger"
        onclick="return confirm('Hapus kendaraan ini?')">
        🗑 Hapus
        </a>

    </td>

</tr>
`;
            });

            html += `
</table>

<br>

<a
href="/dashboard"
class="btn btn-secondary">
⬅ Kembali
</a>

</div>

</div>

</body>
</html>
`;

            res.send(html);

        }
    );

});

app.get("/kendaraan/add", (req, res) => {

    if (!req.session.user ||
        req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Tambah Kendaraan</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    padding:30px;
}

.card{
    max-width:500px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.1);
}

h2{
    margin-top:0;
}

label{
    display:block;
    margin-bottom:5px;
    font-weight:bold;
}

input,
select{
    width:100%;
    padding:10px;
    margin-bottom:15px;
    border:1px solid #ddd;
    border-radius:8px;
    box-sizing:border-box;
}

button{
    background:#0d6efd;
    color:white;
    border:none;
    padding:10px 18px;
    border-radius:8px;
    cursor:pointer;
}

button:hover{
    opacity:.9;
}

a{
    text-decoration:none;
}

</style>

</head>
<body>

<div class="card">

<h2>🚚 Tambah Kendaraan</h2>

<form method="POST" action="/kendaraan/add">

    <label>Plat Kendaraan</label>
    <input
        type="text"
        name="plat_kendaraan"
        required>

    <label>Jenis Kendaraan</label>
    <select name="jenis" required>
        <option value="mobil">🚚 Mobil</option>
        <option value="motor">🏍 Sepeda Motor</option>
    </select>

    <label>Keterangan</label>
    <input
        type="text"
        name="keterangan">

    <button type="submit">
        💾 Simpan
    </button>

</form>

<br>

<a href="/kendaraan">
⬅ Kembali
</a>

</div>

</body>
</html>
`);
});

app.post("/kendaraan/add", (req, res) => {

    const {
        plat_kendaraan,
        jenis,
        keterangan
    } = req.body;

    db.run(
        `
        INSERT INTO kendaraan
        (
            plat_kendaraan,
            jenis,
            keterangan
        )
        VALUES (?, ?, ?)
        `,
        [
            plat_kendaraan.toUpperCase(),
            jenis,
            keterangan
        ],
        function(err){

            if(err){
                return res.send(err.message);
            }

            res.redirect("/kendaraan");
        }
    );

});

app.get("/kendaraan/edit/:id", (req, res) => {

    if (!req.session.user ||
        req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    db.get(
        "SELECT * FROM kendaraan WHERE id=?",
        [req.params.id],
        (err, row) => {

            if (err) {
                return res.send(err.message);
            }

            if (!row) {
                return res.send("Data tidak ditemukan");
            }

            res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Edit Kendaraan</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    padding:30px;
}

.card{
    max-width:500px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.1);
}

h2{
    margin-top:0;
}

label{
    display:block;
    margin-bottom:5px;
    font-weight:bold;
}

input,
select{
    width:100%;
    padding:10px;
    margin-bottom:15px;
    border:1px solid #ddd;
    border-radius:8px;
    box-sizing:border-box;
}

button{
    background:#0d6efd;
    color:white;
    border:none;
    padding:10px 18px;
    border-radius:8px;
    cursor:pointer;
}

button:hover{
    opacity:.9;
}

a{
    text-decoration:none;
}

</style>

</head>
<body>

<div class="card">

<h2>✏ Edit Kendaraan</h2>

<form
method="POST"
action="/kendaraan/edit/${row.id}">

<label>Plat Kendaraan</label>

<input
type="text"
name="plat_kendaraan"
value="${row.plat_kendaraan}"
required>

<label>Jenis Kendaraan</label>

<select name="jenis" required>

    <option value="mobil"
        ${row.jenis === "mobil" ? "selected" : ""}>
        🚚 Mobil
    </option>

    <option value="motor"
        ${row.jenis === "motor" ? "selected" : ""}>
        🏍 Sepeda Motor
    </option>

</select>

<label>Keterangan</label>

<input
type="text"
name="keterangan"
value="${row.keterangan || ""}">

<button type="submit">
💾 Update
</button>

</form>

<br>

<a href="/kendaraan">
⬅ Kembali
</a>

</div>

</body>
</html>
`);
        }
    );

});

app.post("/kendaraan/edit/:id", (req, res) => {

    const {
        plat_kendaraan,
        jenis,
        keterangan
    } = req.body;

    db.run(
        `
        UPDATE kendaraan
        SET
            plat_kendaraan = ?,
            jenis = ?,
            keterangan = ?
        WHERE id = ?
        `,
        [
            plat_kendaraan.toUpperCase(),
            jenis,
            keterangan,
            req.params.id
        ],
        function(err){

            if(err){
                return res.send(err.message);
            }

            res.redirect("/kendaraan");
        }
    );

});

app.get("/kendaraan/delete/:id", (req, res) => {

    db.run(
        "DELETE FROM kendaraan WHERE id=?",
        [req.params.id],
        function(err){

            if(err){
                return res.send(err.message);
            }

            res.redirect("/kendaraan");
        }
    );

});

app.post("/users/add", async (req, res) => {

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    const {
        nama,
        username,
        password,
        role
    } = req.body;

    const hash = await bcrypt.hash(password, 10);

    db.run(
    `
    INSERT INTO users
    (
        username,
        password,
        nama,
        role
    )
    VALUES (?, ?, ?, ?)
    `,
    [
        username,
        hash,
        nama,
        role
    ],
    function(err) {

        if (err) {
            return res.send(err.message);
        }

        res.redirect("/users");
    }
);
});

app.get("/users/edit/:id", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    db.get(
        "SELECT * FROM users WHERE id=?",
        [req.params.id],
        (err, row) => {

            if (err) {
                return res.send(err.message);
            }

            if (!row) {
                return res.send("User tidak ditemukan");
            }

            res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Edit User</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
    padding:20px;
}

.card{
    max-width:600px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

h2{
    margin-top:0;
    margin-bottom:20px;
}

.form-group{
    margin-bottom:15px;
}

label{
    display:block;
    margin-bottom:5px;
    font-weight:bold;
}

input,
select{
    width:100%;
    padding:10px;
    border:1px solid #ddd;
    border-radius:8px;
    box-sizing:border-box;
}

.info{
    background:#f8f9fa;
    border-radius:8px;
    padding:10px;
    margin-bottom:20px;
}

.btn{
    display:inline-block;
    padding:10px 15px;
    border:none;
    border-radius:8px;
    text-decoration:none;
    color:white;
    cursor:pointer;
    font-weight:bold;
}

.btn-primary{
    background:#0d6efd;
}

.btn-secondary{
    background:#6c757d;
}

.actions{
    margin-top:20px;
    display:flex;
    gap:10px;
}

</style>
</head>

<body>

<div class="card">

    <h2>✏️ Edit User</h2>

    <div class="info">
        <b>ID User:</b> ${row.id}
    </div>

    <form
        method="POST"
        action="/users/edit/${row.id}">

        <div class="form-group">

            <label>Nama</label>

            <input
                type="text"
                name="nama"
                value="${row.nama || ""}"
                required>

        </div>

        <div class="form-group">

            <label>Username</label>

            <input
                type="text"
                name="username"
                value="${row.username || ""}"
                required>

        </div>

        <div class="form-group">

            <label>Role</label>

            <select name="role">

                <option
                    value="driver"
                    ${row.role === "driver" ? "selected" : ""}>
                    Driver
                </option>

                <option
                value="viewer"
                ${row.role === "viewer" ? "selected" : ""}>
                Viewer
                </option>

                <option
                    value="admin"
                    ${row.role === "admin" ? "selected" : ""}>
                    Admin
                </option>

            </select>

        </div>

        <div class="actions">

            <button
                type="submit"
                class="btn btn-primary">
                💾 Update User
            </button>

            <a
                href="/users"
                class="btn btn-secondary">
                ⬅ Kembali
            </a>

        </div>

    </form>

</div>

</body>
</html>
            `);

        }
    );

});

app.post("/users/edit/:id", (req, res) => {

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    const {
        nama,
        username,
        role
    } = req.body;

    db.run(
        `
        UPDATE users
        SET
            nama=?,
            username=?,
            role=?
        WHERE id=?
        `,
        [
            nama,
            username,
            role,
            req.params.id
        ],
        function(err){

            if(err){
                return res.send(err.message);
            }

            res.redirect("/users");
        }
    );

});

app.get("/users/reset-password/:id", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    db.get(
        "SELECT id,nama,username FROM users WHERE id=?",
        [req.params.id],
        (err, row) => {

            if (err) {
                return res.send(err.message);
            }

            if (!row) {
                return res.send("User tidak ditemukan");
            }

            res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Reset Password</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
    padding:20px;
}

.card{
    max-width:600px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

h2{
    margin-top:0;
    margin-bottom:20px;
}

.info{
    background:#fff3cd;
    color:#856404;
    padding:12px;
    border-radius:8px;
    margin-bottom:20px;
}

.form-group{
    margin-bottom:15px;
}

label{
    display:block;
    margin-bottom:5px;
    font-weight:bold;
}

input{
    width:100%;
    padding:10px;
    border:1px solid #ddd;
    border-radius:8px;
    box-sizing:border-box;
}

.btn{
    display:inline-block;
    padding:10px 15px;
    border:none;
    border-radius:8px;
    text-decoration:none;
    color:white;
    cursor:pointer;
    font-weight:bold;
}

.btn-warning{
    background:#fd7e14;
}

.btn-secondary{
    background:#6c757d;
}

.actions{
    margin-top:20px;
    display:flex;
    gap:10px;
}

.user-info{
    background:#f8f9fa;
    padding:12px;
    border-radius:8px;
    margin-bottom:20px;
}

</style>
</head>

<body>

<div class="card">

    <h2>🔑 Reset Password</h2>

    <div class="user-info">
        <b>Nama:</b> ${row.nama}<br>
        <b>Username:</b> ${row.username}
    </div>

    <div class="info">
        Password lama akan diganti dengan password baru.
    </div>

    <form
        method="POST"
        action="/users/reset-password/${row.id}">

        <div class="form-group">

            <label>Password Baru</label>

            <input
                type="password"
                name="password"
                minlength="6"
                required>

        </div>

        <div class="actions">

            <button
                type="submit"
                class="btn btn-warning"
                onclick="return confirm('Reset password user ini?')">

                🔑 Simpan Password

            </button>

            <a
                href="/users"
                class="btn btn-secondary">

                ⬅ Kembali

            </a>

        </div>

    </form>

</div>

</body>
</html>
            `);

        }
    );

});

app.post("/users/reset-password/:id", async (req, res) => {

    if (!req.session.user ||
        req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    const password = req.body.password;

    const hash = await bcrypt.hash(password, 10);

    db.run(
        `
        UPDATE users
        SET password = ?
        WHERE id = ?
        `,
        [
            hash,
            req.params.id
        ],
        function(err) {

            if (err) {
                return res.send(err.message);
            }

            res.redirect("/users");
        }
    );

});

app.get("/users/delete/:id", (req, res) => {

    if (!req.session.user ||
        req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    const userId = parseInt(req.params.id);

    if (userId === req.session.user.id) {
        return res.send(
            "Tidak bisa menghapus akun sendiri"
        );
    }

    db.get(
        "SELECT COUNT(*) as total FROM trips WHERE user_id=?",
        [userId],
        (err, row) => {

            if (err) {
                return res.send(err.message);
            }

            if (row.total > 0) {
                return res.send(
                    "User masih memiliki data perjalanan dan tidak dapat dihapus"
                );
            }

            db.run(
                "DELETE FROM users WHERE id=?",
                [userId],
                function(err) {

                    if (err) {
                        return res.send(err.message);
                    }

                    res.redirect("/users");
                }
            );

        }
    );

});

app.get("/dashboard", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const user = req.session.user;

    db.all(`
        SELECT
            u.nama,
            t.plat_kendaraan
        FROM users u
        JOIN trips t
            ON t.id = (
                SELECT id
                FROM trips
                WHERE user_id = u.id
                ORDER BY id DESC
                LIMIT 1
            )
        WHERE
            u.role = 'driver'
            AND UPPER(TRIM(t.status_perjalanan)) = 'DONE'
            AND UPPER(TRIM(t.tujuan_perjalanan)) = 'KANTOR'
        ORDER BY u.nama
    `, [], (err, drivers) => {

        if (err) {
            return res.send(err.message);
        }

        let availableHtml = "";

        drivers.forEach(d => {

            availableHtml += `
            <tr>
                <td>${d.nama}</td>
                <td>${d.plat_kendaraan}</td>
            </tr>
            `;

        });

        res.send(`

<!DOCTYPE html>
<html>

<head>

<title>Dashboard</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
}

.container{
    max-width:900px;
    margin:auto;
    padding:20px;
}

.card{
    background:white;
    padding:20px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,0.08);
    margin-bottom:20px;
}

h2{
    margin:0;
}

.menu{
    display:grid;
    grid-template-columns:repeat(2,1fr);
    gap:15px;
}

.menu a{
    display:block;
    padding:15px;
    text-align:center;
    background:#0d6efd;
    color:white;
    border-radius:10px;
    text-decoration:none;
    font-weight:bold;
}

.menu a.logout{
    background:#dc3545;
}

.menu a:hover{
    opacity:0.9;
}

table{
    width:100%;
    border-collapse:collapse;
}

th,td{
    padding:8px;
    border-bottom:1px solid #ddd;
}

</style>

</head>

<body>

<div class="container">

    <div class="card">
        <h2>👋 Selamat Datang ${user.nama}</h2>
        <p>Role: <b>${user.role}</b></p>
    </div>

    <div class="card">

        <h3>🚚 Driver Tersedia di Kantor</h3>

        <table>

            <tr>
                <th align="left">Driver</th>
                <th align="left">Kendaraan</th>
            </tr>

            ${availableHtml || `
            <tr>
                <td colspan="2">Tidak ada driver tersedia</td>
            </tr>
            `}

        </table>

    </div>

    <div class="menu">

        ${user.role === "admin" ? `
            <a href="/route-form">➕ Input Perjalanan</a>
            <a href="/trips">📋 Daftar Perjalanan</a>

            <a href="/users">
                👥 Manajemen User
            </a>

            <a href="/kendaraan">
                🚚 Master Kendaraan
            </a>

            <a href="/driver-monitor" target="_blank">
                🚚 Monitor Driver
            </a>

            <a href="/driver-tasks">
                📦 Master Tugas Driver
            </a>
        ` : ""}

        ${user.role === "driver" ? `
            <a href="/route-form">➕ Input Perjalanan</a>
            <a href="/my-trips">📋 Perjalanan Saya</a>
            <a href="/my-account">👤 Akun Saya</a>
        ` : ""}

        ${user.role === "viewer" ? `
            <a href="/trips">📋 Daftar Perjalanan</a>
            <a href="/my-account">👤 Akun Saya</a>

            <a href="/driver-tasks">
                📦 Master Tugas Driver
            </a>

            <a href="/driver-monitor">
                📍 Monitor Driver
            </a>
        ` : ""}

        <a href="/logout" class="logout">🚪 Logout</a>

    </div>

</div>

<script>
window.USER_ROLE = "${user.role}";
</script>

<script src="/js/gps.js"></script>

</body>
</html>

        `);

    });

});

app.get("/logout", (req, res) => {

    if (req.session.user) {

        const user_id = req.session.user.id;

        db.run(
            "DELETE FROM driver_location WHERE user_id = ?",
            [user_id],
            () => {

                // 🔴 STEP 2: kirim event ke map
                io.emit("driver-offline", {
                    user_id: user_id
                });

                // lanjut logout session
                req.session.destroy(() => {
                    res.redirect("/login");
                });

            }
        );

    } else {
        res.redirect("/login");
    }

});

app.get("/my-account", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    db.get(
        `
        SELECT id,nama,username,role
        FROM users
        WHERE id=?
        `,
        [req.session.user.id],
        (err,row)=>{

            if(err) return res.send(err.message);

            res.send(`
<!DOCTYPE html>
<html>
<head>
<title>Akun Saya</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    padding:20px;
}

.card{
    max-width:600px;
    margin:auto;
    background:white;
    padding:25px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

table{
    width:100%;
}

td{
    padding:8px;
}

.btn{
    display:inline-block;
    padding:10px 15px;
    border-radius:8px;
    text-decoration:none;
    color:white;
}

.primary{
    background:#0d6efd;
}

.secondary{
    background:#6c757d;
}

</style>

</head>
<body>

<div class="card">

<h2>👤 Akun Saya</h2>

<table>

<tr>
<td width="150">Nama</td>
<td>${row.nama}</td>
</tr>

<tr>
<td>Username</td>
<td>${row.username}</td>
</tr>

<tr>
<td>Role</td>
<td>${row.role.toUpperCase()}</td>
</tr>

</table>

<br>

<a
href="/my-password"
class="btn primary">

🔑 Ganti Password

</a>

<a
href="/dashboard"
class="btn secondary">

⬅ Dashboard

</a>

</div>

</body>
</html>
`);
        }
    );

});

app.get("/my-password",(req,res)=>{

    if(!req.session.user){
        return res.redirect("/login");
    }

    res.send(`

<!DOCTYPE html>
<html>
<head>
<title>Ganti Password</title>

<style>

body{
font-family:Arial;
background:#f4f6f9;
padding:20px;
}

.card{
max-width:500px;
margin:auto;
background:white;
padding:25px;
border-radius:10px;
}

input{
width:100%;
padding:10px;
margin-bottom:15px;
box-sizing:border-box;
}

button{
padding:10px 20px;
}

</style>

</head>

<body>

<div class="card">

<h2>🔑 Ganti Password</h2>

<form method="POST" action="/my-password">

<label>Password Lama</label>
<input
type="password"
name="old_password"
required>

<label>Password Baru</label>
<input
type="password"
name="new_password"
minlength="6"
required>

<button type="submit">

Simpan

</button>

</form>

</div>

</body>

</html>

`);

});

app.post("/my-password", async (req,res)=>{

    if(!req.session.user){
        return res.redirect("/login");
    }

    const {
        old_password,
        new_password
    } = req.body;

    db.get(
        "SELECT * FROM users WHERE id=?",
        [req.session.user.id],
        async(err,user)=>{

            if(err) return res.send(err.message);

            const match =
                await bcrypt.compare(
                    old_password,
                    user.password
                );

            if(!match){
                return res.send("Password lama salah.");
            }

            const hash =
                await bcrypt.hash(new_password,10);

            db.run(
                `
                UPDATE users
                SET password=?
                WHERE id=?
                `,
                [
                    hash,
                    req.session.user.id
                ],
                function(err){

                    if(err){
                        return res.send(err.message);
                    }

                    res.send("Password berhasil diubah.<br><br><a href='/dashboard'>Kembali</a>");

                }
            );

        }
    );

});

app.post("/update-location", (req, res) => {

    if (!req.session.user) {
        return res.sendStatus(401);
    }

    if (!req.body) {
        return res.status(400).json({
            error: "Body tidak terbaca"
        });
    }

    const {
        latitude,
        longitude,
        accuracy,
        speed,
        heading
    } = req.body || {};

    if (!latitude || !longitude) {
        return res.status(400).json({
            error: "Latitude/Longitude kosong"
        });
    }

    const user_id = req.session.user.id;

    const now = new Date().toISOString();

    db.run(
    `
    INSERT INTO driver_location
    (
        user_id,
        latitude,
        longitude,
        accuracy,
        speed,
        heading,
        updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)

    ON CONFLICT(user_id)

    DO UPDATE SET

        latitude=excluded.latitude,
        longitude=excluded.longitude,
        accuracy=excluded.accuracy,
        speed=excluded.speed,
        heading=excluded.heading,
        updated_at=excluded.updated_at
    `,
    [
        user_id,
        latitude,
        longitude,
        accuracy,
        speed,
        heading,
        now
    ],
    (err) => {

        if (err) {
            return res.status(500).send(err.message);
        }

        // Ambil data lengkap driver
        db.get(
            `
            SELECT
                dl.user_id,
                dl.latitude,
                dl.longitude,
                dl.updated_at,
                u.nama,
                u.role,

                (
                    SELECT t.plat_kendaraan
                    FROM trips t
                    WHERE t.user_id = dl.user_id
                    ORDER BY t.id DESC
                    LIMIT 1
                ) AS plat_kendaraan,

                (
                    SELECT t.status_perjalanan
                    FROM trips t
                    WHERE t.user_id = dl.user_id
                    ORDER BY t.id DESC
                    LIMIT 1
                ) AS status_perjalanan,

                (
                    SELECT k.jenis
                    FROM trips t
                    LEFT JOIN kendaraan k
                        ON k.plat_kendaraan = t.plat_kendaraan
                    WHERE t.user_id = dl.user_id
                    ORDER BY t.id DESC
                    LIMIT 1
                ) AS jenis

            FROM driver_location dl

            JOIN users u
                ON u.id = dl.user_id

            WHERE dl.user_id = ?
            `,
            [user_id],
            (err2, driver) => {

                if (!err2 && driver) {

                    console.log("Emit ke client:", driver.user_id);
                    // Kirim ke semua monitor yang sedang membuka halaman
                    io.emit("driver-location", driver);
                    console.log("Emit selesai");

                }

                res.json({
                    success: true
                });

            }
        );

    }
);

});

app.get("/", (req, res) => {

    if (req.session.user) {

        return res.redirect("/dashboard");

    }

    res.redirect("/login");

});

app.get("/driver-tasks", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (
        req.session.user.role !== "admin" &&
        req.session.user.role !== "viewer"
    ) {
        return res.send("Akses ditolak");
    }

    // ======================
    // TODAY
    // ======================
    const today = new Date().toLocaleDateString("sv-SE", {
        timeZone: "Asia/Jakarta"
    });

    const selectedDate = req.query.task_date || today;
    const selectedStatus = req.query.status || "all";
    const keyword = req.query.keyword || "";

    const page = parseInt(req.query.page) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;

    // ======================
    // BASE QUERY (SUDAH FIX + RESI + DRIVER)
    // ======================
    let sql = `
        SELECT 
            driver_tasks.*,

            (
            SELECT strftime('%Y-%m-%d %H:%M:%S',
            datetime(trips.created_at, '+7 hours')
            )
            FROM trips
            JOIN trip_tasks
            ON trip_tasks.trip_id = trips.id
            WHERE trip_tasks.task_id = driver_tasks.id
            ORDER BY trips.id DESC
            LIMIT 1
            ) AS trip_datetime,

            -- DRIVER NAME
            (
                SELECT users.nama
                FROM trips
                JOIN trip_tasks 
                    ON trip_tasks.trip_id = trips.id
                JOIN users 
                    ON users.id = trips.user_id
                WHERE trip_tasks.task_id = driver_tasks.id
                ORDER BY trips.id DESC
                LIMIT 1
            ) AS driver_name,

            -- RESI (SAMA SEPERTI /trips)
            (
                SELECT trips.resi_json
                FROM trips
                JOIN trip_tasks 
                    ON trip_tasks.trip_id = trips.id
                WHERE trip_tasks.task_id = driver_tasks.id
                ORDER BY trips.id DESC
                LIMIT 1
            ) AS resi_json

        FROM driver_tasks
        WHERE 1=1
    `;

    let params = [];

    // ======================
    // FILTER DATE
    // ======================
    if (selectedDate !== "all") {
        sql += ` AND DATE(task_date)=? `;
        params.push(selectedDate);
    }

    // ======================
    // FILTER STATUS
    // ======================
    if (selectedStatus !== "all") {
        sql += ` AND driver_tasks.status=? `;
        params.push(selectedStatus);
    }

    // ======================
    // SEARCH
    // ======================
    if (keyword.trim() !== "") {
        sql += `
            AND (
                so_number LIKE ?
                OR customer LIKE ?
            )
        `;
        params.push(`%${keyword}%`, `%${keyword}%`);
    }

    // ======================
    // COUNT (pagination)
    // ======================
    const countSql = `
        SELECT COUNT(*) as total
        FROM (${sql}) as t
    `;

    db.get(countSql, params, (err, countRow) => {

        if (err) return res.send(err.message);

        const totalRows = countRow.total;
        const totalPages = Math.ceil(totalRows / limit);

        // ======================
        // PRIORITY SORT + PAGINATION
        // ======================
        sql += `
            ORDER BY 
            CASE driver_tasks.status
                WHEN 'waiting_list' THEN 1
                WHEN 'otw' THEN 2
                WHEN 'done' THEN 3
                ELSE 4
            END,
            driver_tasks.id DESC
            LIMIT ? OFFSET ?
        `;

        params.push(limit, offset);

        db.all(sql, params, (err, rows) => {

            if (err) return res.send(err.message);

            let html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Master Tugas Driver</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
}

.container{
    max-width:1200px;
    margin:auto;
    padding:20px;
}

.card{
    background:white;
    padding:20px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

.header{
    display:flex;
    justify-content:space-between;
    align-items:center;
    margin-bottom:20px;
}

.btn{
    padding:8px 12px;
    border-radius:8px;
    text-decoration:none;
    color:white;
    font-weight:bold;
    display:inline-block;
}

.btn-success{background:#198754;}
.btn-primary{background:#0d6efd;}
.btn-danger{background:#dc3545;}
.btn-secondary{background:#6c757d;}

table{
    width:100%;
    border-collapse:collapse;
    table-layout:fixed;
}

th{
    background:#0d6efd;
    color:white;
    padding:10px;
}

td{
    padding:10px;
    border-bottom:1px solid #eee;
    word-wrap:break-word;
}

.action-buttons{
    display:flex;
    gap:6px;
    flex-wrap:wrap;
}

th:last-child, td:last-child{
    width:120px;
}

.pagination{
    margin-top:15px;
    display:flex;
    gap:10px;
    align-items:center;
}

table td{
    text-transform: uppercase;
}

</style>
</head>

<body>

<div class="container">

<div class="card">

<div class="header">
<h2>📦 Master Tugas Driver</h2>

${req.session.user.role === "admin" ? `
<a href="/driver-tasks/add" class="btn btn-success">➕ Tambah Tugas</a>
` : ""}

</div>

<!-- FILTER -->
<form method="GET" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:15px;">

<input type="date" name="task_date" value="${selectedDate}">

<select name="status">
    <option value="all">Semua Status</option>
    <option value="waiting_list" ${selectedStatus=="waiting_list"?"selected":""}>Waiting</option>
    <option value="otw" ${selectedStatus=="otw"?"selected":""}>OTW</option>
    <option value="done" ${selectedStatus=="done"?"selected":""}>Done</option>
</select>

<input type="text" name="keyword" placeholder="SO / Customer" value="${keyword}">

<button class="btn btn-primary">🔍 Filter</button>

<a href="/driver-tasks?task_date=${today}" class="btn btn-secondary">Hari Ini</a>
<a href="/driver-tasks?task_date=all" class="btn btn-success">Semua</a>

</form>

<table>

<tr>
<th>Tgl Tugas</th>
<th>Tgl Jalan</th>
<th>No SO</th>
<th>Customer</th>
<th>Alamat</th>
<th>Status</th>
<th>Driver</th>
<th>Resi</th>

${req.session.user.role === "admin" ? "<th>Aksi</th>" : ""}
</tr>
`;

            rows.forEach(r => {

                let statusBadge = "";
                switch (r.status) {
                    case "waiting_list":
                        statusBadge = "🟡 Waiting";
                        break;
                    case "otw":
                        statusBadge = "🚚 OTW";
                        break;
                    case "done":
                        statusBadge = "✅ Done";
                        break;
                    default:
                        statusBadge = r.status;
                }

                let rowColor = "#fff";
                if (r.status === "waiting_list") rowColor = "#f7d6dd";
                if (r.status === "otw") rowColor = "#f0efaa";
                if (r.status === "done") rowColor = "#d4eddc";
                // ======================
                // RESI RENDER (SAMA /trips)
                // ======================
                let resiHtml = "-";

                if (r.resi_json) {
                    try {
                        const resiList = JSON.parse(r.resi_json);

                        if (resiList.length > 0) {
                            resiHtml = resiList.map(f => `
                                <a href="/uploads/${f}" target="_blank">
                                    📄 Lihat Resi
                                </a><br>
                            `).join("");
                        }
                    } catch (e) {
                        resiHtml = "-";
                    }
                }

                html += `
<tr style="background:${rowColor};">

<td>${r.task_date}</td>
<td>${r.trip_datetime || "-"}</td>
<td><b>${(r.so_number || "").replace(/\s+/g, "").toUpperCase()}</b></td>
<td>${r.customer}</td>
<td>${r.address || "-"}</td>
<td>${statusBadge}</td>
<td>${r.driver_name || "-"}</td>
<td>${resiHtml}</td>

${req.session.user.role === "admin" ? `
<td>
<div class="action-buttons">

<a href="/driver-tasks/edit/${r.id}" class="btn btn-primary">✏</a>

<a href="/driver-tasks/delete/${r.id}"
class="btn btn-danger"
onclick="return confirm('Hapus tugas ini?')">
🗑
</a>

</div>
</td>
` : ""}

</tr>
`;
            });

            html += `
</table>

<div class="pagination">

${page > 1 ? `
<a class="btn btn-secondary"
href="/driver-tasks?page=${page-1}&task_date=${selectedDate}&status=${selectedStatus}&keyword=${keyword}">
⬅ Prev
</a>
` : ""}

<span>Halaman ${page} / ${totalPages}</span>

${page < totalPages ? `
<a class="btn btn-primary"
href="/driver-tasks?page=${page+1}&task_date=${selectedDate}&status=${selectedStatus}&keyword=${keyword}">
Next ➡
</a>
` : ""}

</div>

<br>

<a href="/dashboard" class="btn btn-secondary">⬅ Kembali</a>

</div>
</div>

</body>
</html>
`;

            res.send(html);
        });
    });
});

app.get("/driver-tasks/add", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (
    req.session.user.role !== "admin" &&
    req.session.user.role !== "viewer"
    ) {
    return res.send("Akses ditolak");
    }

    res.send(`

<!DOCTYPE html>
<html>

<head>

<meta charset="UTF-8">

<title>Tambah Tugas Driver</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
}

.container{
    width:700px;
    margin:40px auto;
}

.card{
    background:white;
    padding:25px;
    border-radius:10px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

label{
    display:block;
    margin-top:15px;
    margin-bottom:5px;
    font-weight:bold;
}

input,
textarea,
select{

    width:100%;
    padding:10px;
    border:1px solid #ccc;
    border-radius:6px;
    box-sizing:border-box;

}

textarea{

    resize:vertical;

}

button,
a{

    display:inline-block;
    margin-top:20px;
    padding:10px 18px;
    border:none;
    border-radius:6px;
    text-decoration:none;
    cursor:pointer;

}

.btn-save{

    background:#198754;
    color:white;

}

.btn-back{

    background:#6c757d;
    color:white;

}

</style>

</head>

<body>

<div class="container">

<div class="card">

<h2>📦 Tambah Tugas Driver</h2>

<form method="POST" action="/driver-tasks/add">

<label>No SO</label>

<input
type="text"
name="so_number"
required>

<label>Customer</label>

<input
type="text"
name="customer"
required>

<label>Alamat</label>

<textarea
name="address"
rows="4"></textarea>

<label>Note</label>

<textarea
name="note"
rows="3"></textarea>

<button
type="submit"
class="btn-save">

💾 Simpan

</button>

<a
href="/driver-tasks"
class="btn-back">

⬅ Kembali

</a>

</form>

</div>

</div>

</body>

</html>

`);

});

app.post("/driver-tasks/add", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
        return res.send("Akses ditolak");
    }

    const { so_number, customer, address, note } = req.body;

    const status = "waiting_list";

    const now = new Date(
        new Date().toLocaleString("en-US", {
            timeZone: "Asia/Jakarta"
        })
    );

    const task_date =
        `${now.getFullYear()}-${
        String(now.getMonth() + 1).padStart(2, "0")}-${
        String(now.getDate()).padStart(2, "0")} ${
        String(now.getHours()).padStart(2, "0")}:${
        String(now.getMinutes()).padStart(2, "0")}:${
        String(now.getSeconds()).padStart(2, "0")}`;

    db.run(
        `
        INSERT INTO driver_tasks
        (task_date, so_number, customer, address, note, status)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
        [task_date, so_number, customer, address, note, status],
        function (err) {
            if (err) {
                return res.send(err.message);
            }

            res.redirect("/driver-tasks");
        }
    );
});

app.get("/driver-tasks/edit/:id", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "admin") {
    return res.send("Akses ditolak");
    }

    db.get(
        "SELECT * FROM driver_tasks WHERE id = ?",
        [req.params.id],
        (err, row) => {

            if (err) {
                return res.send(err.message);
            }

            if (!row) {
                return res.send("Data tidak ditemukan");
            }

            if (row.status !== "waiting_list") {
            return res.send("Tugas ini sudah diproses dan tidak bisa diedit.");
             }

            res.send(`

<!DOCTYPE html>
<html>
<head>

<meta charset="UTF-8">

<title>Edit Tugas Driver</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
}

.container{
    width:700px;
    margin:40px auto;
}

.card{
    background:white;
    padding:25px;
    border-radius:10px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
}

label{
    display:block;
    margin-top:15px;
    font-weight:bold;
}

input,
textarea,
select{

    width:100%;
    padding:10px;
    margin-top:5px;
    border:1px solid #ccc;
    border-radius:6px;
    box-sizing:border-box;

}

button,
a{

    display:inline-block;
    margin-top:20px;
    padding:10px 18px;
    border:none;
    border-radius:6px;
    text-decoration:none;
    cursor:pointer;

}

.save{
    background:#198754;
    color:white;
}

.back{
    background:#6c757d;
    color:white;
}

</style>

</head>

<body>

<div class="container">

<div class="card">

<h2>✏ Edit Tugas Driver</h2>

<form method="POST" action="/driver-tasks/edit/${row.id}">

<label>No SO</label>
<input
type="text"
name="so_number"
value="${row.so_number}"
required>

<label>Customer</label>
<input
type="text"
name="customer"
value="${row.customer}"
required>

<label>Alamat</label>
<textarea
name="address"
rows="4">${row.address || ""}</textarea>

<label>Note</label>
<textarea
name="note"
rows="3">${row.note || ""}</textarea>

<label>Status</label>

<select name="status">

<option value="waiting_list" ${row.status=="waiting_list"?"selected":""}>Waiting List</option>

<option value="otw" ${row.status=="otw"?"selected":""}>OTW</option>

<option value="done" ${row.status=="done"?"selected":""}>Done</option>

</select>

<button
class="save"
type="submit">

💾 Update

</button>

<a
href="/driver-tasks"
class="back">

⬅ Kembali

</a>

</form>

</div>

</div>

</body>

</html>

`);

        }

    );

});

app.post("/driver-tasks/edit/:id", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const {
        so_number,
        customer,
        address,
        note,
        status
    } = req.body;

    db.run(

        `UPDATE driver_tasks
        SET
            so_number=?,
            customer=?,
            address=?,
            note=?,
            status=?
        WHERE id=?`,

        [
            so_number,
            customer,
            address,
            note,
            status,
            req.params.id
        ],

        function(err){

            if(err){
                return res.send(err.message);
            }

            res.redirect("/driver-tasks");

        }

    );

});

app.get("/driver-tasks/delete/:id", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    db.get(
        `
        SELECT status
        FROM driver_tasks
        WHERE id = ?
        `,
        [req.params.id],
        (err, row) => {

            if (err) {
                return res.send(err.message);
            }

            if (!row) {
                return res.send("Data tidak ditemukan.");
            }

            if (row.status !== "waiting_list") {
                return res.send(
                    "Tugas ini sudah diproses dan tidak dapat dihapus."
                );
            }

            db.run(
                `
                DELETE FROM driver_tasks
                WHERE id = ?
                `,
                [req.params.id],
                function(err) {

                    if (err) {
                        return res.send(err.message);
                    }

                    res.redirect("/driver-tasks");

                }
            );

        }
    );

});

app.get("/route-form", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    db.all(
    `
    SELECT *
    FROM kendaraan
    ORDER BY plat_kendaraan
    `,
    [],
    (err, kendaraan) => {

        if (err) {
            return res.send(err.message);
        }

        db.all(
        `
        SELECT *
        FROM driver_tasks
        WHERE status IN ('waiting_list','otw')
        ORDER BY so_number
        `,
        [],
            (err, tasks) => {

                if (err) {
                    return res.send(err.message);
                }

            
            let kendaraanOptions = `
                <option value="">
                    Pilih Kendaraan
                </option>
            `;

            let taskOptions = "";

            tasks.forEach(task => {

            taskOptions += `
            <div class="form-check task-item" data-status="${task.status}">

            <input
            class="form-check-input"
            type="checkbox"
            name="tasks[]"
            value="${task.id}"
               data-status="${task.status}">

            <label class="form-check-label">

            <strong>${task.so_number}</strong>
            - ${task.customer}

            </label>

    </div>
    `;

});

            kendaraan.forEach(k => {
                kendaraanOptions += `
                <option value="${k.plat_kendaraan}">
                    ${k.plat_kendaraan}
                </option>
                `;
            });

            const html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Input Perjalanan</title>

<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">

<meta name="viewport" content="width=device-width, initial-scale=1">
</head>

<body>

<div class="container mt-4">

<div class="card shadow">

<div class="card-header">
<h3>🚚 Input Perjalanan</h3>
</div>

<div class="card-body">

<form method="POST" action="/save-trip" enctype="multipart/form-data">

<div class="mb-3">

<label>Plat Kendaraan</label>

<select name="plat_kendaraan" class="form-control" required>
${kendaraanOptions}
</select>

</div>

<div class="mb-3">

<label>Status Perjalanan</label>

<select
    id="status_perjalanan"
    name="status_perjalanan"
    class="form-control">
<option value="OTW">OTW</option>
<option value="DONE">DONE</option>
</select>

<div class="mb-3">

<label>Tugas Driver</label>

<div class="border rounded p-3">

${taskOptions}

</div>

</div>

<div class="mb-3">

<label>Tujuan</label>

<input type="text" name="tujuan_perjalanan" class="form-control">

</div>

<div class="mb-3">

<label>Keterangan</label>

<textarea name="keterangan" class="form-control"></textarea>

</div>

<div class="mb-3">

<label>Upload Resi</label>

<!-- Input Kamera -->
<input
    type="file"
    id="cameraInput"
    accept="image/*"
    capture="environment"
    style="display:none;">

<!-- Input Galeri -->
<input
    type="file"
    id="galleryInput"
    accept="image/*"
    multiple
    style="display:none;">

<!-- Input yang akan dikirim ke server -->
<input
    type="file"
    id="resi"
    name="resi"
    multiple
    style="display:none;">    

<div class="mb-2">

<button
    type="button"
    id="btnCamera"
    class="btn btn-primary">

📷 Ambil Foto

</button>

<button
    type="button"
    id="btnGallery"
    class="btn btn-secondary">

🖼 Pilih Galeri

</button>

</div>

<div
    id="previewContainer"
    style="display:flex;
           gap:10px;
           flex-wrap:wrap;
           margin-top:10px;">
</div>

</div>

<hr>

<h5>📍 Lokasi GPS</h5>

<div class="mb-3">
<button type="button" class="btn btn-primary" onclick="ambilLokasi()">
📍 Ambil Lokasi
</button>
</div>

<div class="mb-3">
<label>Latitude</label>
<input type="text" id="latitude" name="latitude" class="form-control" readonly>
</div>

<div class="mb-3">
<label>Longitude</label>
<input type="text" id="longitude" name="longitude" class="form-control" readonly>
</div>

<button type="submit" class="btn btn-success">
💾 Simpan
</button>

</form>

</div>
</div>
</div>

<script>

// ======================================
// GPS
// ======================================

// watcher driver
let watchId = null;

// lokasi saat membuat trip (tetap)
let tripLat = "";
let tripLng = "";

// lokasi driver realtime
let driverLat = "";
let driverLng = "";


// ======================================
// AMBIL LOKASI TRIP (HANYA SEKALI)
// ======================================

function ambilLokasi() {

    if (!navigator.geolocation) {
        alert("Browser tidak mendukung GPS.");
        return;
    }

    navigator.geolocation.getCurrentPosition(

        function(pos) {

            tripLat = pos.coords.latitude;
            tripLng = pos.coords.longitude;

            document.getElementById("latitude").value = tripLat;
            document.getElementById("longitude").value = tripLng;

        },

        function(err) {

            alert("Gagal mengambil lokasi : " + err.message);

        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }

    );

}


// ======================================
// LIVE TRACKING DRIVER
// ======================================

function startTracking() {

    if (!navigator.geolocation) return;

    // hentikan watcher lama
    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
    }

    watchId = navigator.geolocation.watchPosition(

        function(pos) {

            driverLat = pos.coords.latitude;
            driverLng = pos.coords.longitude;

        },

        function(err) {

            console.log("GPS Error :", err.message);

        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }

    );

}


// ======================================
// KIRIM LOKASI DRIVER KE SERVER
// ======================================

setInterval(async () => {

    if (driverLat === "" || driverLng === "")
        return;

    try {

        const res = await fetch("/update-location", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                latitude: driverLat,
                longitude: driverLng

            })

        });

        if (!res.ok) {
            console.log("Update lokasi gagal");
        }

    } catch (err) {

        console.log(err);

    }

}, 5000);


// ======================================
// AUTO START
// ======================================

// isi textbox lokasi trip
ambilLokasi();

// mulai tracking driver
startTracking();

document.querySelector("form").addEventListener("submit", function(e){

    if(tripLat === "" || tripLng === ""){

        e.preventDefault();

        alert("Silakan tunggu lokasi GPS selesai diambil.");

        return;

    }

});


/* =========================
   COMPRESS FUNCTION
========================= */
function compressImage(file, quality = 0.7) {
    return new Promise((resolve) => {

        const reader = new FileReader();

        reader.onload = (e) => {

            const img = new Image();
            img.src = e.target.result;

            img.onload = () => {

                const canvas = document.createElement("canvas");
                const ctx = canvas.getContext("2d");

                const maxWidth = 1200;
                const scale = Math.min(1, maxWidth / img.width);

                canvas.width = img.width * scale;
                canvas.height = img.height * scale;

                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                canvas.toBlob((blob) => {

                    const newFile = new File(
                        [blob],
                        file.name.replace(/\.(png|jpg|jpeg)/i, ".jpg"),
                        { type: "image/jpeg" }
                    );

                    resolve(newFile);

                }, "image/jpeg", quality);
            };
        };

        reader.readAsDataURL(file);
    });
}

window.addEventListener("beforeunload", function(){

    if(watchId !== null){

        navigator.geolocation.clearWatch(watchId);

    }

});

// ======================================
// BUTTON KAMERA & GALERI
// ======================================

const btnCamera = document.getElementById("btnCamera");
const btnGallery = document.getElementById("btnGallery");

const cameraInput = document.getElementById("cameraInput");
const galleryInput = document.getElementById("galleryInput");

btnCamera.onclick = function () {

    cameraInput.click();

};

btnGallery.onclick = function () {

    galleryInput.click();

};

// ======================================
// DAFTAR SEMUA FOTO
// ======================================

let selectedFiles = [];

async function processFiles(files) {

    for (const file of files) {

        const compressed = await compressImage(file, 0.7);

        selectedFiles.push(compressed);

    }

    refreshPreview();

}

function refreshPreview() {

    const previewContainer =
        document.getElementById("previewContainer");

    previewContainer.innerHTML = "";

    selectedFiles.forEach(file => {

        const url = URL.createObjectURL(file);

        const img = document.createElement("img");

        img.src = url;

        img.style.width = "120px";
        img.style.height = "120px";
        img.style.objectFit = "cover";
        img.style.borderRadius = "10px";
        img.style.border = "1px solid #ccc";
        img.style.cursor = "pointer";

        previewContainer.appendChild(img);

    });

     // ===============================
    // Sinkronkan ke input resi
    // ===============================
    const dt = new DataTransfer();

    selectedFiles.forEach(file => {
        dt.items.add(file);
    });

    document.getElementById("resi").files = dt.files;


}

cameraInput.addEventListener("change", async function () {

    await processFiles(this.files);

});

galleryInput.addEventListener("change", async function () {

    await processFiles(this.files);

});

window.addEventListener("DOMContentLoaded", () => {

    const input = document.getElementById("resi");
    const previewContainer = document.getElementById("previewContainer");
    const modal = document.getElementById("imgModal");
    const modalImg = document.getElementById("imgModalContent");

    if (!input || !previewContainer || !modal || !modalImg) {
        console.log("Element tidak ditemukan");
        return;
    }

    input.addEventListener("change", async function () {

        previewContainer.innerHTML = "";

        const files = Array.from(this.files);
        const compressedFiles = [];

        for (let file of files) {

            const compressed = await compressImage(file, 0.7);
            compressedFiles.push(compressed);

            const url = URL.createObjectURL(compressed);

            const img = document.createElement("img");
            img.src = url;

            img.style.cursor = "pointer";
            img.style.width = "120px";
            img.style.height = "120px";
            img.style.objectFit = "cover";
            img.style.borderRadius = "10px";
            img.style.border = "1px solid #ccc";

            img.onclick = () => {
                modalImg.src = url;
                modal.style.display = "flex";
            };

            previewContainer.appendChild(img);
        }

        const dt = new DataTransfer();
        compressedFiles.forEach(f => dt.items.add(f));
        input.files = dt.files;
    });

    // klik background untuk close
    modal.addEventListener("click", () => {
        modal.style.display = "none";
    });

});

function filterTasks() {

    const status = document.getElementById("status_perjalanan").value;

    document.querySelectorAll(".task-item").forEach(item => {

        const taskStatus = item.dataset.status;
        const cb = item.querySelector("input");

        // reset pilihan
        cb.checked = false;

        if (
            (status === "OTW" && taskStatus === "waiting_list") ||
            (status === "DONE" && taskStatus === "otw")
        ) {
            item.style.display = "";
        } else {
            item.style.display = "none";
        }

    });

}

document
.getElementById("status_perjalanan")
.addEventListener("change", filterTasks);

filterTasks();


</script>

<!-- IMAGE MODAL -->
<div id="imgModal" style="
    display:none;
    position:fixed;
    top:0;
    left:0;
    width:100%;
    height:100%;
    background:rgba(0,0,0,0.8);
    justify-content:center;
    align-items:center;
    z-index:9999;
">

    <img id="imgModalContent"
         style="max-width:90%; max-height:90%; border-radius:10px;">

</div>

</body>
</html>
`;


        res.send(html);

            }   // callback tasks
        );      // db.all driver_tasks

    }           // callback kendaraan
);              // db.all kendaraan

});

app.post("/save-trip", upload.array("resi", 5), (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const {
        plat_kendaraan,
        status_perjalanan,
        tujuan_perjalanan,
        keterangan,
        latitude,
        longitude,
        tasks
    } = req.body;

    const user_id = req.session.user.id;

    const today = new Date();
    const cleanTanggal =
        `${today.getFullYear()}-${
        String(today.getMonth() + 1).padStart(2, "0")
        }-${
        String(today.getDate()).padStart(2, "0")
        }`;

    const created_at = new Date().toISOString();

    const resi_files = req.files ? req.files.map(f => f.filename) : [];
    const resi_json = JSON.stringify(resi_files);

    db.run(
        `
        INSERT INTO trips (
            tanggal,
            plat_kendaraan,
            status_perjalanan,
            tujuan_perjalanan,
            keterangan,
            latitude,
            longitude,
            resi_json,
            user_id,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
            cleanTanggal,
            plat_kendaraan,
            status_perjalanan,
            tujuan_perjalanan,
            keterangan,
            latitude,
            longitude,
            resi_json,
            user_id,
            created_at
        ],
        function(err) {

    if (err) {
        console.log(err);
        return res.send("Gagal simpan data");
    }

    const tripId = this.lastID;

    let taskStatus = null;

    if (status_perjalanan === "OTW") {
    taskStatus = "otw";
    }
    else if (status_perjalanan === "DONE") {
    taskStatus = "done";
}

    // ===========================
    // Simpan SO yang dipilih
    // ===========================

    if (!tasks) {
        return res.redirect("/trips");
    }

    const taskList = Array.isArray(tasks)
        ? tasks
        : [tasks];

    let selesai = 0;

    taskList.forEach(taskId => {

        db.run(
            `
            INSERT INTO trip_tasks
            (
                trip_id,
                task_id
            )
            VALUES (?, ?)
            `,
            [
                tripId,
                taskId
            ],
           
            function(insertErr){

    if(insertErr){
        console.log(insertErr);
    }

    db.run(
        `
        UPDATE driver_tasks
        SET status = ?
        WHERE id = ?
        `,
        [
            taskStatus,
            taskId
        ],
        function(updateErr){

            if(updateErr){
                console.log(updateErr);
            }

            selesai++;

            if(selesai === taskList.length){

                res.redirect("/trips");

            }

        }
    );

}    


        );

    });

    }
    );
});

app.get("/trips", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    const selectedUser = req.query.user || "all";
    const startDate = req.query.start_date || null;
    const endDate = req.query.end_date || null;

    const page = parseInt(req.query.page) || 1;
    const limit = 30;
    const offset = (page - 1) * limit;

    const today = new Date().toISOString().split("T")[0];

    db.all(
    `
    SELECT id, nama
    FROM users
    WHERE role = 'driver'
    ORDER BY nama
    `,
    [],
    (err, users) => {

            if (err) return res.send(err.message);

            let whereSql = ` WHERE 1=1 `;
let params = [];

if (req.session.user.role === "admin") {

    if (selectedUser !== "all") {
        whereSql += ` AND trips.user_id = ? `;
        params.push(selectedUser);
    }

    if (startDate && endDate) {
        whereSql += ` AND trips.tanggal BETWEEN ? AND ? `;
        params.push(startDate, endDate);

    } else if (startDate) {
        whereSql += ` AND trips.tanggal >= ? `;
        params.push(startDate);

    } else if (endDate) {
        whereSql += ` AND trips.tanggal <= ? `;
        params.push(endDate);

    } else {
        whereSql += ` AND trips.tanggal = ? `;
        params.push(today);
    }

}

// 🔥 VIEWER = lihat semua data (tanpa filter user & tanggal default)
else if (req.session.user.role === "viewer") {

    if (selectedUser !== "all") {
        whereSql += ` AND trips.user_id = ? `;
        params.push(selectedUser);
    }

    if (startDate && endDate) {
        whereSql += ` AND trips.tanggal BETWEEN ? AND ? `;
        params.push(startDate, endDate);
    }
}

// 🚚 DRIVER = hanya data sendiri
else if (req.session.user.role === "driver") {

    whereSql += ` AND trips.user_id = ? `;
    params.push(req.session.user.id);
}

            const countSql = `
                SELECT COUNT(*) as total
                FROM trips
                LEFT JOIN users
                ON trips.user_id = users.id
                ${whereSql}
            `;

            db.get(
                countSql,
                params,
                (err, countRow) => {

                    if (err) return res.send(err.message);

                    const totalRows = countRow.total;
                    const totalPages =
                        Math.ceil(totalRows / limit);

                    const dataSql = `
                        SELECT
                        trips.*,
                        users.nama,

                        GROUP_CONCAT(
                        '<b>' ||
                        driver_tasks.so_number ||
                        '</b> - ' ||
                        driver_tasks.customer ||
                        '<br><small>' ||
                        IFNULL(driver_tasks.address,'') ||
                        '</small>',
                        '<hr style="margin:4px 0;">'
                        ) AS so_list

                        FROM trips

                        LEFT JOIN users
                        ON trips.user_id = users.id

                        LEFT JOIN trip_tasks
                        ON trip_tasks.trip_id = trips.id

                        LEFT JOIN driver_tasks
                        ON driver_tasks.id = trip_tasks.task_id
                        ${whereSql}
                        GROUP BY trips.id
                        ORDER BY trips.id DESC
                        LIMIT ?
                        OFFSET ?
                    `;

                    const dataParams = [
                        ...params,
                        limit,
                        offset
                    ];

                    db.all(
                        dataSql,
                        dataParams,
                        (err, rows) => {

                            if (err)
                                return res.send(err.message);

                            let html = `
<!DOCTYPE html>
<html>
<head>
<title>Daftar Perjalanan</title>

<style>

body{
    font-family:Arial;
    background:#f4f6f9;
    margin:0;
}

.container{
    max-width:1200px;
    margin:auto;
    padding:20px;
}

.card{
    background:white;
    padding:15px;
    border-radius:12px;
    box-shadow:0 2px 10px rgba(0,0,0,.08);
    margin-bottom:15px;
}

.filter{
    display:flex;
    gap:10px;
    flex-wrap:wrap;
}

input,select{
    padding:8px;
    border:1px solid #ddd;
    border-radius:8px;
}

button{
    padding:8px 12px;
    border:none;
    border-radius:8px;
    background:#0d6efd;
    color:white;
    cursor:pointer;
}

table{
    width:100%;
    border-collapse:collapse;
    background:white;
}

th{
    background:#0d6efd;
    color:white;
    padding:10px;
}

td{
    padding:10px;
    border-bottom:1px solid #eee;
}

.pagination{
    margin-top:20px;
    display:flex;
    gap:10px;
    align-items:center;
}

.pagination a{
    padding:8px 12px;
    background:#0d6efd;
    color:white;
    text-decoration:none;
    border-radius:8px;
}

.info{
    margin-top:10px;
    font-weight:bold;
}

.action-link{
    text-decoration:none;
}

</style>
</head>
<body>

<div class="container">

<h2>🚚 Daftar Perjalanan</h2>

<div class="card">

<form method="GET" action="/trips" class="filter">

<select name="user">

<option value="all">
Semua Driver
</option>

${users.map(u => `
<option
value="${u.id}"
${selectedUser == u.id ? "selected" : ""}>
${u.nama}
</option>
`).join("")}

</select>

<input
type="date"
name="start_date"
value="${startDate || ""}">

<input
type="date"
name="end_date"
value="${endDate || ""}">

<button type="submit">
Filter
</button>

</form>

</div>

<div class="info">
Total Data : ${totalRows}
</div>

<table>

<tr>
    <th>User</th>
    <th>Tanggal</th>
    <th>Plat</th>
    <th>Status</th>
    <th>SO</th>
    <th>Tujuan</th>
    <th>Keterangan</th>
    <th>Resi</th>
    <th>Peta</th>
</tr>
`;

rows.forEach(r => {

    const d = new Date(
        new Date(r.created_at).toLocaleString("en-US", {
            timeZone: "Asia/Jakarta"
        })
    );

    const tanggalLengkap =
        String(d.getDate()).padStart(2, "0") + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        d.getFullYear() + " " +
        String(d.getHours()).padStart(2, "0") + ":" +
        String(d.getMinutes()).padStart(2, "0") + ":" +
        String(d.getSeconds()).padStart(2, "0");

    // ✅ TARUH DI SINI (LUAR TEMPLATE)
    const resiList = r.resi_json ? JSON.parse(r.resi_json) : [];

    let resiHtml = "-";

    if (resiList.length > 0) {
        resiHtml = resiList.map(f => `
            <a class="action-link"
               href="/uploads/${f}"
               target="_blank">
               📄 Lihat Resi
            </a><br>
        `).join("");
    }

    html += `
    <tr>

        <td>${r.nama}</td>
        <td>${tanggalLengkap}</td>
        <td>${r.plat_kendaraan}</td>
        <td>${r.status_perjalanan}</td>
        <td>${r.so_list || "-"}</td>
        <td>${r.tujuan_perjalanan}</td>
        <td>${r.keterangan}</td>
        <td>${renderResi(r.resi_json)}</td>

        <td>
            ${
                req.session.user.role !== "driver" &&
                r.latitude && r.longitude
                ? `<a class="action-link"
                     href="/map/${r.id}">
                     📍 Lihat Peta
                   </a>`
                : "-"
            }
        </td>

    </tr>
    `;
});

html += `
</table>

<div class="pagination">
`;

                            if (page > 1) {

                                html += `
<a href="/trips?user=${selectedUser}&start_date=${startDate || ""}&end_date=${endDate || ""}&page=${page - 1}">
⬅ Previous
</a>
`;
                            }

                            html += `
<span>
Halaman ${page} dari ${totalPages || 1}
</span>
`;

                            if (page < totalPages) {

                                html += `
<a href="/trips?user=${selectedUser}&start_date=${startDate || ""}&end_date=${endDate || ""}&page=${page + 1}">
Next ➡
</a>
`;
                            }

                            html += `
</div>

<br>

<a href="/dashboard">
⬅ Kembali
</a>

</div>

</body>
</html>
`;

                            res.send(html);

                        }
                    );
                }
            );
        }
    );
});

app.get("/my-trips", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (req.session.user.role !== "driver") {
        return res.send("Akses ditolak");
    }

    const userId = req.session.user.id;

    db.all(
        `
        SELECT trips.*, users.nama
        FROM trips
        LEFT JOIN users ON users.id = trips.user_id
        WHERE trips.user_id = ?
        ORDER BY trips.id DESC
        `,
        [userId],
        (err, rows) => {

            if (err) {
                return res.send(err.message);
            }

            let html = `
            <html>
            <head>
                <title>Perjalanan Saya</title>
                <style>
                    body { font-family: Arial; background:#f4f6f9; padding:20px; }
                    table { width:100%; background:white; border-collapse:collapse; }
                    th { background:#0d6efd; color:white; padding:10px; }
                    td { padding:10px; border-bottom:1px solid #eee; }
                    a { text-decoration:none; }
                </style>
            </head>
            <body>

            <h2>🚚 Perjalanan Saya</h2>

            <table>
                <tr>
                    <th>Tanggal</th>
                    <th>Plat</th>
                    <th>Status</th>
                    <th>Tujuan</th>
                    <th>Keterangan</th>
                    <th>Resi</th>
                </tr>
            `;

            rows.forEach(r => {

    const d = new Date(
    new Date(r.created_at).toLocaleString("en-US", {
        timeZone: "Asia/Jakarta"
    })
    );

    const tanggalLengkap =
    String(d.getDate()).padStart(2, "0") + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    d.getFullYear() + " " +
    String(d.getHours()).padStart(2, "0") + ":" +
    String(d.getMinutes()).padStart(2, "0") + ":" +
    String(d.getSeconds()).padStart(2, "0");
    
    html += `
    <tr>

        <td>${tanggalLengkap}</td>
        <td>${r.plat_kendaraan}</td>
        <td>${r.status_perjalanan}</td>
        <td>${r.tujuan_perjalanan}</td>
        <td>${r.keterangan}</td>

        <td>
            ${
                r.resi_json
                ? `<a class="action-link"
                     href="/uploads/${r.resi_json}"
                     target="_blank">
                     📄 Lihat Resi
                   </a>`
                : "-"
            }
        </td>

                </tr>
                `;
            });

            html += `
            </table>

            <br>
            <a href="/dashboard">⬅ Kembali</a>

            </body>
            </html>
            `;

            res.send(html);
        }
    );
});

app.get("/map/:id", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    db.get(
        `
        SELECT
            trips.*,
            kendaraan.jenis
        FROM trips
        LEFT JOIN kendaraan
        ON trips.plat_kendaraan = kendaraan.plat_kendaraan
        WHERE trips.id = ?
        `,
        [req.params.id],
        (err, row) => {

            if (err || !row) {
                return res.send("Data tidak ditemukan");
            }

            const jenis = (row.jenis || "").toLowerCase().trim();
            const status = (row.status_perjalanan || "").toLowerCase().trim();

            res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Peta Perjalanan</title>

<link rel="stylesheet" href="https://unpkg.com/leaflet/dist/leaflet.css"/>

<style>
body{
    font-family:Arial;
    margin:20px;
}
#map{
    height:550px;
    border-radius:10px;
}
.info{
    margin-bottom:15px;
    line-height:1.8;
}
</style>
</head>

<body>

<h2>📍 Peta Perjalanan</h2>

<div class="info">

<b>Plat :</b> ${row.plat_kendaraan}<br>
<b>Jenis :</b> ${row.jenis || "-"}<br>
<b>Tujuan :</b> ${row.tujuan_perjalanan}<br>
<b>Status :</b> ${row.status_perjalanan}<br>
<b>🕒 Waktu Input :</b> ${formatTanggal(row.created_at)}

</div>

<div id="map"></div>

<script src="https://unpkg.com/leaflet/dist/leaflet.js"></script>

<script>

const lat = ${row.latitude};
const lng = ${row.longitude};

const map = L.map("map").setView([lat, lng], 16);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19
}).addTo(map);

const jenis = "${jenis}";
const status = "${status}";

// ======================
// ICON FIX FINAL
// ======================
function getIcon(){

    let color = "red";

    if(
        status === "otw" ||
        status === "berangkat"
    ){
        color = "green";
    }
    else if(
        status === "proses"
    ){
        color = "yellow";
    }
    else if(
        status === "done" ||
        status === "selesai"
    ){
        color = "red";
    }

    if(jenis === "motor"){
        return "/images/motor-" + color + ".png";
    } else {
        return "/images/truck-" + color + ".png";
    }
}

const markerIcon = L.icon({
    iconUrl: getIcon(),
    iconSize: jenis === "motor" ? [34,34] : [42,42],
    iconAnchor: jenis === "motor" ? [17,34] : [21,42],
    popupAnchor: [0,-35]
});

// ======================
// MARKER
// ======================
L.marker([lat, lng], {
    icon: markerIcon
})
.addTo(map)
.bindPopup(
    "<b>${row.plat_kendaraan}</b><br>" +
    "Jenis : ${row.jenis || "-"}<br>" +
    "Status : ${row.status_perjalanan}<br>" +
    "Tujuan : ${row.tujuan_perjalanan}"
)
.openPopup();

</script>

<br><br>

<a href="/trips">⬅ Kembali</a>

</body>
</html>
            `);

        }
    );

});

// ==============================
// FUNCTION FORMAT TANGGAL
// ==============================
function formatTanggal(isoString) {

    const d = new Date(
        new Date(isoString).toLocaleString("en-US", {
            timeZone: "Asia/Jakarta"
        })
    );

    return (
        String(d.getDate()).padStart(2, "0") + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        d.getFullYear() + " " +
        String(d.getHours()).padStart(2, "0") + ":" +
        String(d.getMinutes()).padStart(2, "0") + ":" +
        String(d.getSeconds()).padStart(2, "0")
    );
}

app.get("/driver-monitor", (req, res) => {

    if (!req.session.user) {
        return res.redirect("/login");
    }

    if (
    req.session.user.role !== "admin" &&
    req.session.user.role !== "viewer"
    ) {
    return res.send("Akses ditolak");
    }

    res.send(`

<!DOCTYPE html>
<html>

<head>

<meta charset="UTF-8">

<title>Monitor Driver</title>

<link
rel="stylesheet"
href="https://unpkg.com/leaflet/dist/leaflet.css"/>

<style>

body{
    margin:0;
    font-family:Arial;
}

#map{
    width:100%;
    height:100vh;
}

</style>

</head>

<body>

<div id="map"></div>

<script src="https://unpkg.com/leaflet/dist/leaflet.js"></script>

<script src="/socket.io/socket.io.js"></script>

<script>

const map = L.map("map").setView([-2.5,118],5);

L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom:19
    }
).addTo(map);

const markers = {};

const socket = io();
socket.onAny((event, data) => {
    console.log("EVENT:", event, data);
});

socket.on("connect", () => {
    console.log("Connected to Socket.IO");
});

socket.on("disconnect", () => {
    console.log("Disconnected from Socket.IO");
});

socket.on("driver-offline", (data) => {

    if (markers[data.user_id]) {

        map.removeLayer(markers[data.user_id]);

        delete markers[data.user_id];

    }

});

// ==============================
// ICON TRUCK
// ==============================

const truckGreenIcon = L.icon({

    iconUrl:"/images/truck-green.png",

    iconSize:[40,40],

    iconAnchor:[20,20],

    popupAnchor:[0,-20]

});

const truckRedIcon = L.icon({

    iconUrl:"/images/truck-red.png",

    iconSize:[40,40],

    iconAnchor:[20,20],

    popupAnchor:[0,-20]

});

// ==============================
// ICON MOTOR
// ==============================

const motorGreenIcon = L.icon({

    iconUrl:"/images/motor-green.png",

    iconSize:[34,34],

    iconAnchor:[17,17],

    popupAnchor:[0,-17]

});

const motorRedIcon = L.icon({

    iconUrl:"/images/motor-red.png",

    iconSize:[34,34],

    iconAnchor:[17,17],

    popupAnchor:[0,-17]

});

// ==============================
// UPDATE / CREATE MARKER
// ==============================

function updateMarker(driver){

    console.log("updateMarker dipanggil:", driver.user_id);

    if(!driver.latitude || !driver.longitude){
        return;
    }

    const lat = parseFloat(driver.latitude);
    const lng = parseFloat(driver.longitude);

    const d = new Date(
        new Date(driver.updated_at).toLocaleString("en-US", {
            timeZone: "Asia/Jakarta"
        })
    );

    const updateText =
        String(d.getDate()).padStart(2,"0") + "-" +
        String(d.getMonth()+1).padStart(2,"0") + "-" +
        d.getFullYear() + " " +
        String(d.getHours()).padStart(2,"0") + ":" +
        String(d.getMinutes()).padStart(2,"0") + ":" +
        String(d.getSeconds()).padStart(2,"0");

    const status = (driver.status_perjalanan || "").toUpperCase();

    let icon;

    if(driver.jenis === "motor"){

        icon = status === "OTW"
            ? motorGreenIcon
            : motorRedIcon;

    }else{

        icon = status === "OTW"
            ? truckGreenIcon
            : truckRedIcon;

    }

    const popup =
    "<b>" + driver.nama + "</b><br>" +
    "Plat      : " + (driver.plat_kendaraan || "-") + "<br>" +
    "Jenis     : " + (driver.jenis || "-") + "<br>" +
    "📋 Status : " + (driver.status_perjalanan || "-") + "<br>" +
    "🕒 Input  : " + updateText + "<br>" +
    "🚚 Tujuan : " + (driver.tujuan_perjalanan || "-");

    if(markers[driver.user_id]){

        markers[driver.user_id]
            .setLatLng([lat,lng])
            .setIcon(icon)
            .bindPopup(popup);

    }else{

        markers[driver.user_id] =
            L.marker([lat,lng],{
                icon:icon
            })
            .addTo(map)
            .bindPopup(popup);

        if(Object.keys(markers).length===1){

            map.setView([lat,lng],15);

        }

    }

}

function loadDrivers(){

    fetch("/api/driver-locations")

    .then(response => response.json())

    .then(drivers => {

        drivers.forEach(updateMarker);

    })

    .catch(err => {

        console.log(err);

    });

}

loadDrivers();

</script>

</body>

</html>

`);

});

app.get("/api/driver-locations", (req, res) => {

    if (!req.session.user) {
        return res.status(401).json({
            error: "Belum login"
        });
    }

    if (
        req.session.user.role !== "admin" &&
        req.session.user.role !== "viewer"
    ) {
        return res.status(403).json({
            error: "Akses ditolak"
        });
    }

    db.all(`
        SELECT
            dl.user_id,
            dl.latitude,
            dl.longitude,
            dl.updated_at,
            u.nama,
            u.role,

            (
                SELECT t.plat_kendaraan
                FROM trips t
                WHERE t.user_id = dl.user_id
                ORDER BY t.id DESC
                LIMIT 1
            ) AS plat_kendaraan,

            (
                SELECT t.status_perjalanan
                FROM trips t
                WHERE t.user_id = dl.user_id
                ORDER BY t.id DESC
                LIMIT 1
            ) AS status_perjalanan,

            (
            SELECT t.tujuan_perjalanan
            FROM trips t
            WHERE t.user_id = dl.user_id
            ORDER BY t.id DESC
            LIMIT 1
            ) AS tujuan_perjalanan,

            (
                SELECT k.jenis
                FROM trips t
                LEFT JOIN kendaraan k
                    ON k.plat_kendaraan = t.plat_kendaraan
                WHERE t.user_id = dl.user_id
                ORDER BY t.id DESC
                LIMIT 1
            ) AS jenis

        FROM driver_location dl
        JOIN users u
        ON u.id = dl.user_id
        AND u.role = 'driver'

        ORDER BY u.nama ASC

    `, [], (err, rows) => {

        if (err) {
            return res.status(500).send(err.message);
        }

        res.json(rows);

    });

});

setInterval(() => {

    const now = Date.now();

    db.all(`
        SELECT user_id, updated_at
        FROM driver_location
    `, [], (err, rows) => {

        if (err) return;

        rows.forEach(row => {

            const last = new Date(row.updated_at).getTime();

            const diff = now - last;

            if (diff > 14400000) {

                db.run(
                    "DELETE FROM driver_location WHERE user_id = ?",
                    [row.user_id]
                );

                io.emit("driver-offline", {
                    user_id: row.user_id
                });

            }

        });

    });

}, 10000);


server.listen(3000, "0.0.0.0", () => {
    console.log("Server running on port 3000");
});

