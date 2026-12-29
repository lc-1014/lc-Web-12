const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// 支援 Render Persistent Disk（設定環境變數 DATA_DIR 即可掛載永久磁碟）
// 若未設定則使用專案內 ./data 目錄
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_FILE = path.join(DATA_DIR, 'db.backup.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const defaultDB = {
  profile: {
    name: '羽岑',
    title: '色票與光影紀錄者',
    bio: '用拍立得、鋼筆與調色盤收集日常的柔和光線。',
    favorites: [],
    personalPalette: []
  },
  works: []
};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    if (fs.existsSync(BACKUP_FILE)) {
      fs.copyFileSync(BACKUP_FILE, DB_FILE);
    } else {
      fs.writeFileSync(DB_FILE, JSON.stringify(defaultDB, null, 2), 'utf-8');
      return JSON.parse(JSON.stringify(defaultDB));
    }
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  } catch (err) {
    if (fs.existsSync(BACKUP_FILE)) {
      try {
        return JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf-8'));
      } catch (e) {}
    }
    return JSON.parse(JSON.stringify(defaultDB));
  }
}

function writeDB(data) {
  const payload = JSON.stringify(data, null, 2);
  // 原子寫入：先寫入暫存檔再覆蓋，避免寫入途中當機導致檔案損毀
  const tmpFile = DB_FILE + '.tmp';
  fs.writeFileSync(tmpFile, payload, 'utf-8');
  if (fs.existsSync(DB_FILE)) {
    fs.copyFileSync(DB_FILE, BACKUP_FILE);
  }
  fs.renameSync(tmpFile, DB_FILE);
}

app.get('/api/state', (req, res) => {
  res.json(readDB());
});

app.post('/api/works', (req, res) => {
  const db = readDB();
  const newWork = {
    id: 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    title: req.body.title || '未命名手札',
    author: req.body.author || db.profile.name || '創作者',
    date: req.body.date || new Date().toISOString().slice(0, 10),
    category: req.body.category || '景色',
    diary: req.body.diary || '',
    image: req.body.image,
    width: req.body.width || 1,
    height: req.body.height || 1,
    palette: req.body.palette || ['#D8CBB8', '#A5B2A6', '#E9C46A', '#B5838D', '#6D6875'],
    tone: req.body.tone || '暖木棕'
  };
  db.works.unshift(newWork);
  writeDB(db);
  res.status(201).json(newWork);
});

app.put('/api/works/:id', (req, res) => {
  const db = readDB();
  const idx = db.works.findIndex(w => w.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: '找不到該作品' });
  db.works[idx] = { ...db.works[idx], ...req.body, id: req.params.id };
  writeDB(db);
  res.json(db.works[idx]);
});

app.post('/api/works/batch-delete', (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids)) return res.status(400).json({ error: 'ids 必須為陣列' });
  const db = readDB();
  db.works = db.works.filter(w => !ids.includes(w.id));
  db.profile.favorites = db.profile.favorites.filter(id => !ids.includes(id));
  writeDB(db);
  res.json({ deleted: ids.length, works: db.works });
});

app.put('/api/profile', (req, res) => {
  const db = readDB();
  db.profile = { ...db.profile, ...req.body };
  writeDB(db);
  res.json(db.profile);
});

// 匯出完整備份 JSON（防止免費方案重啟前手動備份）
app.get('/api/backup', (req, res) => {
  const db = readDB();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="huefolio-backup.json"');
  res.send(JSON.stringify(db, null, 2));
});

// 匯入備份 JSON 還原
app.post('/api/restore', (req, res) => {
  const body = req.body;
  if (!body || !Array.isArray(body.works) || !body.profile) {
    return res.status(400).json({ error: '備份檔格式不正確' });
  }
  writeDB(body);
  res.json({ ok: true, worksCount: body.works.length });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Huefolio server running on http://localhost:${PORT}`);
});
