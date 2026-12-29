const { createApp } = Vue;
const STORAGE_KEY = 'huefolio_local_backup_v1';

// 正確的 RYB 減法混色（藍+黃 -> 綠，紅+黃 -> 橘，紅+藍 -> 紫）
function mixPigmentsRYB(rgbA, rgbB, ratioB = 0.35) {
  // 簡化且穩定的顏料轉色輪邏輯：直接以紅/黃/藍三原色權重做減法插值
  const toRyb = ({ r, g, b }) => {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const w = Math.min(rn, gn, bn);
    let r1 = rn - w, g1 = gn - w, b1 = bn - w;
    const mg = Math.max(r1, g1, b1);
    let y1 = Math.min(r1, g1);
    r1 -= y1; g1 -= y1;
    if (b1 > 0 && g1 > 0) { b1 /= 2; g1 /= 2; }
    y1 += g1; b1 += g1;
    const my = Math.max(r1, y1, b1);
    if (my > 0) { const n = mg / my; r1 *= n; y1 *= n; b1 *= n; }
    return { r: r1, y: y1, b: b1, w };
  };

  const toRgb = ({ r, y, b, w }) => {
    let r1 = r, y1 = y, b1 = b;
    const my = Math.max(r1, y1, b1);
    let g1 = Math.min(y1, b1);
    y1 -= g1; b1 -= g1;
    if (b1 > 0 && g1 > 0) { b1 *= 2; g1 *= 2; }
    r1 += y1; g1 += y1;
    const mg = Math.max(r1, g1, b1);
    if (mg > 0) { const n = my / mg; r1 *= n; g1 *= n; b1 *= n; }
    return {
      r: Math.round(Math.min(1, Math.max(0, r1 + w)) * 255),
      g: Math.round(Math.min(1, Math.max(0, g1 + w)) * 255),
      b: Math.round(Math.min(1, Math.max(0, b1 + w)) * 255)
    };
  };

  const a = toRyb(rgbA);
  const b = toRyb(rgbB);
  const t = 1 - ratioB;
  return toRgb({
    r: a.r * t + b.r * ratioB,
    y: a.y * t + b.y * ratioB,
    b: a.b * t + b.b * ratioB,
    w: a.w * t + b.w * ratioB
  });
}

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
      brushColor: '#E3B448',
      brushColorName: '琥珀黃',
      basePaints: [
        { name: '群青藍', hex: '#3A6B9F' },
        { name: '琥珀黃', hex: '#E5B83B' },
        { name: '茜草紅', hex: '#C84B45' },
        { name: '鼠尾草綠', hex: '#7FA385' },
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
      hasPaintedOnce: false,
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
      const map = {
        '平靜_晴天': { tone: '暖木棕', desc: '溫潤晴朗的日系紙感與木質調', colors: ['#6B5849', '#947D68', '#C2A88D', '#DBCBB8', '#F2EBE1'] },
        '平靜_陰天': { tone: '莫蘭迪灰綠', desc: '安靜柔和的低彩度鼠尾草灰綠', colors: ['#4F5D55', '#74857A', '#8FA395', '#BAC7BD', '#E5EAE6'] },
        '平靜_下雨': { tone: '霧藍青', desc: '聽雨聲般的清透霧藍灰調', colors: ['#435963', '#67828E', '#8EA8B2', '#BDCDD3', '#E4ECEF'] },
        '平靜_微風': { tone: '燕麥暖沙', desc: '微風拂面的輕柔燕麥米色', colors: ['#7A6E61', '#A39585', '#C7BBAE', '#E0D8CE', '#F4F0EA'] },

        '開心_晴天': { tone: '暖陽黃', desc: '帶著陽光溫度的柔霧奶油黃', colors: ['#B8863B', '#D9AE62', '#E9C46A', '#F1DFA8', '#F8F0D8'] },
        '開心_陰天': { tone: '杏桃暖橘', desc: '陰天裡的小確幸柔霧杏桃', colors: ['#9E6B55', '#C28A6D', '#DCA98F', '#EBCBC0', '#F7ECE6'] },
        '開心_下雨': { tone: '海霧青', desc: '雨中漫步的清新薄荷海霧', colors: ['#3E6361', '#5D8785', '#7DA3A1', '#AFC7C5', '#E0ECEB'] },
        '開心_微風': { tone: '蜂蜜奶油', desc: '輕快明亮的奶油杏黃色系', colors: ['#A68049', '#C9A26B', '#E0C090', '#EFE0C4', '#FAF3E6'] },

        '悲傷_晴天': { tone: '褪色丹寧藍', desc: '晴空下淡淡憂鬱的柔霧丹寧', colors: ['#3B4E63', '#58718A', '#7E96AD', '#B4C3D1', '#E1E7ED'] },
        '悲傷_陰天': { tone: '深霧藍灰', desc: '沉靜內斂的灰藍與石板色', colors: ['#2E3B46', '#4C5E6B', '#738594', '#A8B5C0', '#DCE2E7'] },
        '悲傷_下雨': { tone: '靜謐藍', desc: '適合雨天與沉思的深海霧藍', colors: ['#2A4154', '#4B667D', '#7691A8', '#ACC0CF', '#E0E8EE'] },
        '悲傷_微風': { tone: '薰衣草霧灰', desc: '微涼空氣中的低飽和紫灰', colors: ['#4A4656', '#6B667A', '#948EA3', '#C2BECD', '#EAE8EF'] },

        '期待_晴天': { tone: '珊瑚陶土', desc: '充滿朝氣的日落陶土橘紅', colors: ['#8C4D43', '#B56B5E', '#D18E7E', '#E8BCB0', '#F8E7E2'] },
        '期待_陰天': { tone: '橄欖芽綠', desc: '醞釀新生的溫潤橄欖綠調', colors: ['#4D573B', '#707C58', '#98A37E', '#C3CBB2', '#E9ECE2'] },
        '期待_下雨': { tone: '晴空灰紫', desc: '等待放晴的柔和藤紫與灰藍', colors: ['#4B4A63', '#6E6D8A', '#9694B0', '#C3C2D4', '#E8E7F0'] },
        '期待_微風': { tone: '玫瑰石英', desc: '微風裡帶點甜味的煙燻粉', colors: ['#7D555B', '#A3747B', '#C89EA4', '#E3C8CC', '#F5EAEB'] },

        '疲憊_晴天': { tone: '焙茶咖啡', desc: '像一杯熱焙茶般療癒的深褐', colors: ['#4A3A30', '#6E584B', '#967F70', '#C2B1A5', '#EAE3DE'] },
        '疲憊_陰天': { tone: '苔蘚炭灰', desc: '讓雙眼徹底休息的靜謐灰褐', colors: ['#3D3E3B', '#5E615B', '#878A83', '#B8BBB5', '#E6E8E4'] },
        '疲憊_下雨': { tone: '暖灰石色', desc: '低調包裹情緒的溫潤石灰色', colors: ['#454340', '#696661', '#918E88', '#C0BEB9', '#E9E8E5'] },
        '疲憊_微風': { tone: '枯葉褐', desc: '放慢呼吸的柔和枯葉與米灰', colors: ['#5C4B3E', '#826D5D', '#AB9787', '#D1C4B8', '#F0EAE4'] }
      };
      return map[`${mood}_${weather}`] || map['平靜_微風'];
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
      return Math.min(100, Math.round((this.mixCount / 20) * 100));
    },
    mixedResult() {
      const hex = this.rgbToHex(this.mixedRGB.r, this.mixedRGB.g, this.mixedRGB.b);
      const pantones = [
        { code: 'PANTONE 15-6315', name: '鼠尾草霧綠', rgb: [110, 150, 110] },
        { code: 'PANTONE 16-1432', name: '暖陶土橘', rgb: [210, 130, 80] },
        { code: 'PANTONE 16-4120', name: '靜謐霧藍', rgb: [90, 130, 165] },
        { code: 'PANTONE 14-1213', name: '燕麥暖沙', rgb: [216, 203, 184] },
        { code: 'PANTONE 15-1049', name: '琥珀蜂蜜', rgb: [227, 180, 72] },
        { code: 'PANTONE 17-1532', name: '磚紅赤陶', rgb: [184, 95, 78] },
        { code: 'PANTONE 17-3911', name: '藤紫霧灰', rgb: [140, 110, 150] },
        { code: 'PANTONE 18-0521', name: '深松苔綠', rgb: [75, 115, 85] }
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
    this.$nextTick(() => {
      this.initHeroParallax();
    });
  },
  methods: {
    // 圖片副檔名自動 fallback：若 .jpg 找不到會自動嘗試 .png / .jpeg
    handleImgError(e) {
      const img = e.target;
      const step = parseInt(img.dataset.fallbackStep || '0', 10);
      const src = img.getAttribute('src');
      const base = src.replace(/\.(jpg|jpeg|png|webp)$/i, '');
      const exts = ['.png', '.jpg', '.jpeg', '.webp'];
      if (step < exts.length) {
        img.dataset.fallbackStep = String(step + 1);
        img.src = base + exts[step];
      }
    },
    syncLocalBackup() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ profile: this.profile, works: this.works }));
      } catch (e) {}
    },
    async fetchState() {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error('API error');
        const data = await res.json();
        const localRaw = localStorage.getItem(STORAGE_KEY);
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
      if (pageId === 'home') {
        this.$nextTick(() => this.updateParallaxTransform());
      }
    },
    // 改用原生 scroll 監聽計算平順的視差四散（不再使用 pin 導致滑滾輪圖瞬間消失）
    initHeroParallax() {
      this._onScrollParallax = () => this.updateParallaxTransform();
      window.addEventListener('scroll', this._onScrollParallax, { passive: true });
      this.updateParallaxTransform();
    },
    updateParallaxTransform() {
      if (this.currentPage !== 'home') return;
      const hero = this.$refs.heroSection;
      if (!hero) return;
      const h = hero.offsetHeight || 700;
      const progress = Math.min(1, Math.max(0, window.scrollY / (h * 0.9)));

      const configs = [
        { sel: '.item-camera',    x: -280, y: -180, baseRot: -6,  dRot: -18 },
        { sel: '.item-pen',       x: -180, y:  220, baseRot: 16,  dRot:  28 },
        { sel: '.item-stamp',     x: -260, y:  190, baseRot: -8,  dRot: -20 },
        { sel: '.item-notebook',  x:  -40, y: -220, baseRot: -3,  dRot:  12 },
        { sel: '.item-polaroid1', x:  240, y:  210, baseRot:  5,  dRot:  18 },
        { sel: '.item-polaroid2', x:  290, y: -170, baseRot:  8,  dRot:  20 }
      ];

      configs.forEach(c => {
        const el = hero.querySelector(c.sel);
        if (!el) return;
        const tx = c.x * progress;
        const ty = c.y * progress;
        const rot = c.baseRot + c.dRot * progress;
        const op = Math.max(0, 1 - progress * 0.92);
        el.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg)`;
        el.style.opacity = String(op);
      });

      const copy = hero.querySelector('.hero-center-copy');
      if (copy) {
        copy.style.transform = `translate3d(-50%, ${progress * 50}px, 0)`;
        copy.style.opacity = String(Math.max(0, 1 - progress * 1.1));
      }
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

    // 修正 RYB 減法混色：真正將混合後的新顏色直接畫在畫布中心與筆跡上，不再只是覆蓋原本的顏色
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

      const newRgb = this.hexToRgb(this.brushColor);
      if (!this.hasPaintedOnce) {
        this.mixedRGB = { ...newRgb };
        this.hasPaintedOnce = true;
      } else {
        this.mixedRGB = mixPigmentsRYB(this.mixedRGB, newRgb, 0.32);
      }

      const ctx = canvas.getContext('2d');
      const blendedHex = this.rgbToHex(this.mixedRGB.r, this.mixedRGB.g, this.mixedRGB.b);
      ctx.save();
      const grad = ctx.createRadialGradient(x, y, 4, x, y, 44);
      grad.addColorStop(0, blendedHex);
      grad.addColorStop(0.55, blendedHex + 'CC');
      grad.addColorStop(1, blendedHex + '00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      this.mixCount++;
    },
    resetMixCanvas() {
      const canvas = this.$refs.mixCanvas;
      if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      this.mixCount = 0;
      this.hasPaintedOnce = false;
      this.mixedRGB = { r: 250, g: 247, b: 242 };
    },
    async saveMixedColor() {
      this.profile.personalPalette.push({ hex: this.mixedResult.hex, name: this.mixedResult.pantoneName });
      await this.saveProfile(true);
      this.alertMessage = `已將「${this.mixedResult.pantoneName}（${this.mixedResult.hex}）」收進個人色彩盤！`;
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
    downloadBackup() { window.location.href = '/api/backup'; },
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
  },
  beforeUnmount() {
    if (this._onScrollParallax) window.removeEventListener('scroll', this._onScrollParallax);
  }
}).mount('#app');
