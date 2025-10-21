// server.js
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'data.db');
const PORT = process.env.PORT || 3000;

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Ensure DB file exists and initialize
const db = new sqlite3.Database(DB_FILE, (err) => {
  if (err) {
    console.error('Failed to open DB', err);
    process.exit(1);
  }
});

function runInit() {
  const createTableSql = `
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      data TEXT NOT NULL,
      timestamp TEXT
    );
  `;
  db.run(createTableSql, (err) => {
    if (err) console.error('Failed to ensure table', err);
  });
}
runInit();

// Helper to parse stored JSON
function parseRecordRow(row) {
  try {
    const parsed = JSON.parse(row.data);
    parsed.id = row.id;
    if (!parsed.type && row.type) parsed.type = row.type;
    if (!parsed.timestamp && row.timestamp) parsed.timestamp = row.timestamp;
    return parsed;
  } catch (e) {
    return {
      id: row.id,
      type: row.type,
      timestamp: row.timestamp,
      raw: row.data
    };
  }
}

// GET all records
app.get('/api/data', (req, res) => {
  db.all('SELECT id, type, data, timestamp FROM records ORDER BY timestamp DESC', [], (err, rows) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'DB error' });
    }
    const result = rows.map(parseRecordRow);
    res.json(result);
  });
});

// POST create record
app.post('/api/data', (req, res) => {
  const record = req.body;
  if (!record || !record.id) {
    return res.status(400).json({ error: 'Record must include id' });
  }
  const id = String(record.id);
  const type = String(record.type || '');
  const timestamp = record.timestamp || new Date().toISOString();
  const dataStr = JSON.stringify(record);

  const sql = 'INSERT INTO records (id, type, data, timestamp) VALUES (?, ?, ?, ?)';
  db.run(sql, [id, type, dataStr, timestamp], function (err) {
    if (err) {
      console.error('Insert error', err);
      return res.status(500).json({ error: 'Insert failed' });
    }
    return res.json({ isOk: true });
  });
});

// PUT update record
app.put('/api/data/:id', (req, res) => {
  const id = String(req.params.id);
  const record = req.body;
  if (!record) {
    return res.status(400).json({ error: 'Record body required' });
  }
  const timestamp = record.timestamp || new Date().toISOString();
  const dataStr = JSON.stringify(record);
  const type = String(record.type || '');

  const sql = 'UPDATE records SET data = ?, type = ?, timestamp = ? WHERE id = ?';
  db.run(sql, [dataStr, type, timestamp, id], function (err) {
    if (err) {
      console.error('Update error', err);
      return res.status(500).json({ error: 'Update failed' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Not found' });
    }
    return res.json({ isOk: true });
  });
});

// DELETE record
app.delete('/api/data/:id', (req, res) => {
  const id = String(req.params.id);
  const sql = 'DELETE FROM records WHERE id = ?';
  db.run(sql, [id], function (err) {
    if (err) {
      console.error('Delete error', err);
      return res.status(500).json({ error: 'Delete failed' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Not found' });
    }
    return res.json({ isOk: true });
  });
});

// Serve the /_sdk path statically if you put SDK files in public/_sdk
app.use('/_sdk', express.static(path.join(__dirname, 'public', '_sdk')));

// Serve frontend static files (put index.html and assets into public/)
app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
