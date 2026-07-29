require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.PDP_DB_HOST,
  user: process.env.PDP_DB_USER,
  password: process.env.PDP_DB_PASSWORD,
  database: process.env.PDP_DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

module.exports = pool;
