import sqlite3 from 'sqlite3';
import path from 'path';
import { app } from 'electron';

// Enable verbose mode for easier debugging
const sqlite = sqlite3.verbose();

// Save the database file in the user's hidden AppData folder
const dbPath = path.join(app.getPath('userData'), 'noteroihan.db');

const db = new sqlite.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log(`Successfully connected to the Noteroihan database at ${dbPath}`);
  }
});

// Initialize the Discord-like tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS servers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id INTEGER,
    name TEXT NOT NULL,
    type TEXT DEFAULT 'text',
    FOREIGN KEY(server_id) REFERENCES servers(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id INTEGER,
    content TEXT,
    media_path TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_edited BOOLEAN DEFAULT 0,
    FOREIGN KEY(channel_id) REFERENCES channels(id)
  )`);
});

export default db;