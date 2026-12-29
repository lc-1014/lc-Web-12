const { createApp } = Vue;
const STORAGE_KEY = 'huefolio_local_backup_v1';

createApp({
  data() {
    return {
      currentPage: 'home',
      navTabs: [
        { id: 'home', label: '首頁' },
        { id: 'explore', label: '探索' },
        { id: 'today', label: '今日色盤' },
        { id: 'game', label: '調色遊戲' },
        { id: 'editor', label: '發布／修圖' },
        { id: 'profile', label: '我的' }
      ],
      works: [],
      profile: {
        name: '羽岑',
        title: '色票與光影紀錄者',
        bio: '用拍立得、鋼筆與調色盤收集日常的柔和光線。',
        favorites: [],
        personalPalette: []
      },
      activeWork: null,
      alertMessage: '',

      exploreFilter: { category: '全部', author: '', date: '', onlyFav: false },

      todayState: {
        date: new Date().toISOString().slice(0, 10),
        mood: '平靜',
        weather: '微風'
      },

      paintBoxOpen: false,
      brushColor: '#C8A986',
      brushColorName: '暖沙褐',
      basePaints: [
        { name: '群青藍', hex: '#4F6D8A' },
        { name: '琥珀黃', hex: '#E3B448' },
        { name: '茜草紅', hex: '#C05A50' },
        { name: '鼠尾草綠', hex: '#8FA395' },
        { name: '暖白', hex: '#F3ECE2' }
      ],
      extraPaints12: [
        { name: '霧灰藍', hex: '#8FA6B5' }, { name: '陶土橘', hex: '#C28A6D' },
        { name: '煙燻粉', hex: '#C8A2A6' }, { name: '燕麥米', hex: '#D8CBB8' },
        { name: '深松綠', hex: '#586F62' }, { name: '薰衣草灰', hex: '#9E96A8' },
        { name: '奶油黃', hex: '#E9D9B4' }, { name: '胡桃棕', hex: '#7A5E4B' },
        { name: '海霧青', hex: '#7DA3A1' }, { name: '磚紅', hex: '#A35D52' },
        { name: '藤紫', hex: '#8C7A94' }, { name: '炭灰', hex: '#4A4643' }
      ],
      isPainting: false,
      mixCount: 0,
      mixedRGB: { r: 250, g: 247, b: 242 },

      editorImageSrc: '',
      editingWorkId: null,
      editor: { compare: 100, exposure: 100, contrast: 100, saturation: 100, hue: 0, ratio: 'free' },
      cropRatios: [
        { label: '原圖比例', val: 'free' },
        { label: '1:1', val: '1:1' },
        { label: '4:3', val: '4:3' },
        { label: '3:4', val: '3:4' },
        { label: '16:9', val: '16:9' }
      ],
      editorMeta: { title: '', category: '景色', diary: '' },

      selectedWorkIds: []
    };
  },
  computed: {
    recentEightWorks() { return this.works.slice(0, 8); },
    filteredWorks() {
      return this.works.filter(w => {
        if (this.exploreFilter.category !== '全部' && w.category !== this.exploreFilter.category) return false;
        if (this.exploreFilter.author && !w.author.toLowerCase().includes(this.exploreFilter.author.toLowerCase())) return false;
        if (this.exploreFilter.date && w.date !== this.exploreFilter.date) return false;
        if (this.exploreFilter.onlyFav && !this.isFav(w.id)) return false;
        return true;
      });
    },
    todayPalette() {
      const { mood, weather } = this.todayState;
      if (weather === '下雨' || mood === '悲傷') {
        return { tone: '靜謐藍', desc: '適合雨天與沉思的霧藍灰調', colors: ['#3B5266', '#617C91', '#8FA6B5', '#B9C8D1', '#E3E9EC'] };
      }
      if (weather === '晴天' && mood === '開心') {
        return { tone: '暖陽黃', desc: '帶著陽光溫度的柔霧奶油黃', colors: ['#B8863B', '#D9AE62', '#E9C46A', '#F1DFA8', '#F8F0D8'] };
      }
      if (mood === '疲憊' || weather === '陰天') {
        return { tone: '莫蘭迪灰綠', desc: '讓視覺放鬆下來的低彩度灰綠', colors: ['#4F5D55', '#74857A', '#8FA395', '#BAC7BD', '#E5EAE6'] };
      }
      return { tone: '暖木棕', desc: '溫潤舒適的日系無印紙感色調', colors: ['#6B5849', '#947D68', '#C2A88D', '#DBCBB8', '#F2EBE1'] };
    },
    todayRecommendedWorks() {
      const target = this.todayPalette.tone;
      return this.works.filter(w => w.tone === target);
    },
    brushCursor() {
      const c = encodeURIComponent(this.brushColor);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M22 2l8 8-14 14-8-8L22 2z" fill="#8C6D4F"/><circle cx="7" cy="25" r="5.5" fill="${c}" stroke="#fff" stroke-width="1.5"/></svg>`;
      return `url("data:image/svg+xml,${svg}") 6 26, crosshair`;
    },
    mixProgress() {
      return Math.min(100, Math.round((this.mixCount / 28) * 100));
    },
    mixedResult() {
      const hex = this.rgbToHex(this.mixedRGB.r, this.mixedRGB.g, this.mixedRGB.b);
      const pantones = [
        { code: 'PANTONE 16-1432', name: '暖陶土', rgb: [194, 138, 109] },
        { code: 'PANTONE 15-6315', name: '鼠尾草霧綠', rgb: [143, 163, 149] },
        { code: 'PANTONE 16-4120', name: '靜謐霧藍', rgb: [143, 166, 181] },
        { code: 'PANTONE 14-1213', name: '燕麥暖沙', rgb: [216, 203, 184] },
        { code: 'PANTONE 15-1049', name: '琥珀蜂蜜', rgb: [227, 180, 72] }
      ];
      let best = pantones[0], minD = Infinity;
      for (const p of pantones) {
        const d = Math.hypot(this.mixedRGB.r - p.rgb[0], this.mixedRGB.g - p.rgb[1], this.mixedRGB.b - p.rgb[2]);
        if (d < minD) { minD = d; best = p; }
      }
      return { hex, pantoneCode: best.code, pantoneName: best.name };
    },
    editorFilterCSS() {
      return `brightness(${this.editor.exposure}%) contrast(${this.editor.contrast}%) saturate(${this.editor.saturation}%) hue-rotate(${this.editor.hue}deg)`;
    }
  },
  async mounted() {
    await this.fetchState();
    this.initHeroGSAP();
  },
  methods: {
    // 雙重備份：同步存入瀏覽器 localStorage，避免 Render 免費方案重啟後遺失資料
    syncLocalBackup() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          profile: this.profile,
          works: this.works
        }));
      } catch (e) {
        console.warn('瀏覽器暫存空間已滿，無法寫入 localStorage 備份');
      }
    },
    async fetchState() {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error('API error');
        const data = await res.json();
        const localRaw = localStorage.getItem(STORAGE_KEY);

        // 若 Render 重啟導致後端變成空資料，但瀏覽器有備份，自動同步回後端
        if ((!data.works || data.works.length === 0) && localRaw) {
          const localData = JSON.parse(localRaw);
          if (localData.works && localData.works.length > 0) {
            this.works = localData.works;
            this.profile = localData.profile || this.profile;
            await fetch('/api/restore', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(localData)
            });
            return;
          }
        }

        this.works = data.works || [];
        if (data.profile) this.profile = data.profile;
        this.syncLocalBackup();
      } catch (e) {
        const localRaw = localStorage.getItem(STORAGE_KEY);
        if (localRaw) {
          const localData = JSON.parse(localRaw);
          this.works = localData.works || [];
          if (localData.profile) this.profile = localData.profile;
        }
      }
    },
    switchPage(pageId) {
      if (this.currentPage === 'editor' && pageId !== 'editor') {
        this.resetEditor();
      }
      this.currentPage = pageId;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    initHeroGSAP() {
      if (!window.gsap || !window.ScrollTrigger) return;
      gsap.registerPlugin(ScrollTrigger);
      gsap.from('.scrap-item', { y: 40, opacity: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out' });
      gsap.utils.toArray('.scrap-item').forEach(el => {
        const speed = parseFloat(el.dataset.speed || 0.1);
        gsap.to(el, {
          y: () => speed * 260,
          ease: 'none',
          scrollTrigger: { trigger: this.$refs.heroSection, start: 'top top', end: 'bottom top', scrub: true }
        });
      });
    },
    handleGlobalContextMenu(e) {
      if (e.target.classList.contains('protected-img')) {
        this.alertMessage = '為保護創作者影像作品，已停用右鍵另存與拖曳功能。';
      }
    },
    openLightbox(work) { this.activeWork = work; },
    isFav(id) { return this.profile.favorites.includes(id); },
    async toggleFavorite(id) {
      const idx = this.profile.favorites.indexOf(id);
      if (idx === -1) this.profile.favorites.push(id);
      else this.profile.favorites.splice(idx, 1);
      await this.saveProfile(true);
    },
    resetExploreFilter() {
      this.exploreFilter = { category: '全部', author: '', date: '', onlyFav: false };
    },
    copyHex(hex) {
      navigator.clipboard?.writeText(hex);
      this.alertMessage = `已複製色碼：${hex}`;
    },
    async saveTodayPaletteToProfile() {
      this.todayPalette.colors.forEach(hex => {
        if (!this.profile.personalPalette.some(p => p.hex === hex)) {
          this.profile.personalPalette.push({ hex, name: this.todayPalette.tone });
        }
      });
      await this.saveProfile(true);
      this.alertMessage = '已將今日色盤收進個人色彩盤。';
    },

    pickPaint(hex, name) { this.brushColor = hex; this.brushColorName = name; },
    startPaint(e) { this.isPainting = true; this.drawDot(e); },
    movePaint(e) { if (this.isPainting) this.drawDot(e); },
    endPaint() { this.isPainting = false; },
    drawDot(e) {
      const canvas = this.$refs.mixCanvas;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = this.brushColor + '66';
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.fill();

      const rgb = this.hexToRgb(this.brushColor);
      this.mixedRGB = {
        r: Math.round(this.mixedRGB.r * 0.85 + rgb.r * 0.15),
        g: Math.round(this.mixedRGB.g * 0.85 + rgb.g * 0.15),
        b: Math.round(this.mixedRGB.b * 0.85 + rgb.b * 0.15)
      };
      this.mixCount++;
    },
    resetMixCanvas() {
      const canvas = this.$refs.mixCanvas;
      if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      this.mixCount = 0;
      this.mixedRGB = { r: 250, g: 247, b: 242 };
    },
    async saveMixedColor() {
      this.profile.personalPalette.push({ hex: this.mixedResult.hex, name: this.mixedResult.pantoneName });
      await this.saveProfile(true);
      this.alertMessage = `已將「${this.mixedResult.pantoneName}」收進個人色彩盤！`;
    },

    onFileSelected(e) {
      const file = e.target.files[0];
      if (!file) return;
      const MAX_MB = 5;
      if (file.size > MAX_MB * 1024 * 1024) {
        this.alertMessage = `照片檔案過大（超過 ${MAX_MB}MB），請壓縮或選擇較小的照片以避免網站卡頓。`;
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = ev => { this.editorImageSrc = ev.target.result; };
      reader.readAsDataURL(file);
    },
    renderFullResCanvas() {
      return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
          if (this.editor.ratio !== 'free') {
            const [rw, rh] = this.editor.ratio.split(':').map(Number);
            const targetR = rw / rh;
            const imgR = sw / sh;
            if (imgR > targetR) { sw = sh * targetR; sx = (img.naturalWidth - sw) / 2; }
            else { sh = sw / targetR; sy = (img.naturalHeight - sh) / 2; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(sw);
          canvas.height = Math.round(sh);
          const ctx = canvas.getContext('2d');
          ctx.filter = this.editorFilterCSS;
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          resolve({ canvas, dataUrl: canvas.toDataURL('image/jpeg', 0.92), palette: this.extractFiveColors(canvas) });
        };
        img.src = this.editorImageSrc;
      });
    },
    extractFiveColors(canvas) {
      const tmp = document.createElement('canvas');
      tmp.width = 25; tmp.height = 25;
      const ctx = tmp.getContext('2d');
      ctx.drawImage(canvas, 0, 0, 25, 25);
      const data = ctx.getImageData(0, 0, 25, 25).data;
      const colors = [];
      const step = Math.floor((25 * 25) / 5);
      for (let i = 0; i < 5; i++) {
        const idx = (i * step + 10) * 4;
        colors.push(this.rgbToHex(data[idx], data[idx + 1], data[idx + 2]));
      }
      return colors;
    },
    async exportEditedImage() {
      const { dataUrl } = await this.renderFullResCanvas();
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `huefolio-${Date.now()}.jpg`;
      a.click();
    },
    async publishWork(mode) {
      const { canvas, dataUrl, palette } = await this.renderFullResCanvas();
      const payload = {
        title: this.editorMeta.title || '未命名留色手札',
        author: this.profile.name || '羽岑',
        date: new Date().toISOString().slice(0, 10),
        category: this.editorMeta.category,
        diary: this.editorMeta.diary,
        image: dataUrl,
        width: canvas.width,
        height: canvas.height,
        palette,
        tone: '暖木棕'
      };
      if (mode === 'overwrite' && this.editingWorkId) {
        await fetch(`/api/works/${this.editingWorkId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        await fetch('/api/works', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
      await this.fetchState();
      this.syncLocalBackup();
      this.resetEditor();
      this.alertMessage = mode === 'overwrite' ? '已覆蓋更新原作品！' : '作品發布成功！已排在首頁第一幅。';
      this.currentPage = 'home';
    },
    resetEditor() {
      this.editorImageSrc = '';
      this.editingWorkId = null;
      this.editor = { compare: 100, exposure: 100, contrast: 100, saturation: 100, hue: 0, ratio: 'free' };
      this.editorMeta = { title: '', category: '景色', diary: '' };
    },
    editSelectedWork() {
      const w = this.works.find(x => x.id === this.selectedWorkIds[0]);
      if (!w) return;
      this.editingWorkId = w.id;
      this.editorImageSrc = w.image;
      this.editorMeta = { title: w.title, category: w.category, diary: w.diary };
      this.selectedWorkIds = [];
      this.currentPage = 'editor';
    },
    async batchDeleteWorks() {
      await fetch('/api/works/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: this.selectedWorkIds })
      });
      this.selectedWorkIds = [];
      await this.fetchState();
      this.syncLocalBackup();
      this.alertMessage = '已批次刪除選取的作品。';
    },
    async saveProfile(silent = false) {
      await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.profile)
      });
      this.syncLocalBackup();
      if (!silent) this.alertMessage = '個人檔案已儲存。';
    },
    downloadBackup() {
      window.location.href = '/api/backup';
    },
    onRestoreFile(e) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async ev => {
        try {
          const parsed = JSON.parse(ev.target.result);
          const res = await fetch('/api/restore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(parsed)
          });
          if (!res.ok) throw new Error();
          await this.fetchState();
          this.alertMessage = '備份還原成功！';
        } catch {
          this.alertMessage = '備份檔格式不正確，無法還原。';
        }
      };
      reader.readAsText(file);
    },

    hexToRgb(hex) {
      const n = parseInt(hex.replace('#', ''), 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    },
    rgbToHex(r, g, b) {
      return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
  }
}).mount('#app');
