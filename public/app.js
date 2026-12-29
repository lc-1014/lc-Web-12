const {createApp,nextTick}=Vue;
let uid=localStorage.getItem('uid');if(!uid){uid=Date.now().toString(36)+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(36)).join('');localStorage.setItem('uid',uid)}
const api=async(url,method='GET',data)=>{const r=await fetch(url,{method,headers:{'x-user':uid},body:data&&JSON.stringify(data)});if(!r.ok)throw 0;return r.json()};
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),dist=(a,b)=>Math.hypot(...rgb(a).map((v,i)=>v-rgb(b)[i]));
function hsl(h,s,l){const f=n=>{const k=(n+h/30)%12;return Math.round(255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')};return '#'+f(0)+f(8)+f(4)}
function extract(img){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.drawImage(img,0,0,64,64);const d=x.getImageData(0,0,64,64).data,m={};
 for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;const k=(d[i]>>4)+','+(d[i+1]>>4)+','+(d[i+2]>>4);const b=m[k]||(m[k]=[0,0,0,0]);b[0]++;for(let j=0;j<3;j++)b[j+1]+=d[i+j]}
 const all=Object.values(m).sort((a,b)=>b[0]-a[0]).map(b=>'#'+[1,2,3].map(j=>Math.round(b[j]/b[0]).toString(16).padStart(2,'0')).join(''));
 const out=[];for(const min of[60,30,0])for(const h of all)if(out.length<5&&!out.includes(h)&&out.every(o=>dist(o,h)>min))out.push(h);return out}
const newAdj=()=>({e:['曝光',0],c:['對比',0],s:['飽和',0],h:['色相',0]});
const app=createApp({
 data:()=>({pages:{home:'首頁',explore:'探索',today:'今日色盤',game:'調色遊戲',edit:'發布／修圖',me:'我的'},page:'home',works:[],me:{name:'我',tag:'',bio:'',favs:[]},open:null,cats:['景色','食物','動物','人物','日常'],f:{cat:'',month:'',author:'',fav:false},
  moods:{開心:30,平靜:150,憂鬱:220,浪漫:330},skies:{晴:[.7,.62],雨:[.35,.45],陰:[.2,.6],夜:[.45,.32]},mood:'平靜',sky:'晴',pick:null,today:new Date().toLocaleDateString('zh-TW',{dateStyle:'full'}),
  src:'',img:null,split:50,adj:newAdj(),draft:{title:'',cat:'景色',story:''},busy:false,sel:[]}),
 computed:{
  list(){const f=this.f;return this.works.filter(w=>(!f.cat||w.cat===f.cat)&&(!f.month||w.date.startsWith(f.month))&&w.author.includes(f.author)&&(!f.fav||this.me.favs.includes(w.id)))},
  palettes(){const d=Math.floor((Date.now()+288e5)/864e5),[s,l]=this.skies[this.sky];return[0,1,2].map(i=>[0,1,2,3,4].map(j=>hsl((this.moods[this.mood]+d*7%30-15+i*18+j*9)%360,s,Math.min(.9,l-.16+j*.09))))},
  similar(){const p=this.palettes[this.pick];return this.works.map(w=>[w.colors.reduce((t,c)=>t+Math.min(...p.map(x=>dist(c,x))),0)/w.colors.length,w]).filter(a=>a[0]<90).sort((a,b)=>a[0]-b[0]).slice(0,8).map(a=>a[1])},
  filter(){const a=this.adj;return`brightness(${100+a.e[1]}%) contrast(${100+a.c[1]}%) saturate(${100+a.s[1]*2}%) hue-rotate(${a.h[1]}deg)`},
  myColors(){return[...new Set(this.works.filter(w=>w.mine||this.me.favs.includes(w.id)).flatMap(w=>w.colors))].slice(0,40)}},
 methods:{
  async refresh(){try{this.works=await api('/api/works')}catch{}},
  route(){const p=location.hash.slice(1)||'home';if(p!==this.page){this.reset();this.sel=[];this.open=null}this.page=this.pages[p]?p:'home';scrollTo(0,0);nextTick(this.motion)},
  motion(){this.ctx?.revert();if(this.page!=='home'||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
   this.ctx=gsap.context(()=>{gsap.from('.cover .p',{opacity:0,scale:1.15,stagger:.12,duration:.7});
    gsap.utils.toArray('.cover .p').forEach((el,i)=>gsap.to(el,{y:-30-i%3*35,ease:'none',scrollTrigger:{trigger:'.cover',start:'top 70px',end:'bottom top',scrub:true}}));
    gsap.to('.cover .title',{opacity:.2,scrollTrigger:{trigger:'.cover',start:'center 30%',end:'bottom top',scrub:true}})},this.$refs.home)},
  load(e){const file=e.target.files[0];if(!file)return;if(file.size>8*1048576){alert('照片超過 8MB，請壓縮後再上傳。');e.target.value='';return}
   this.reset(false);const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{this.src=url;this.img=Vue.markRaw(img)};img.src=url},
  reset(clear=true){if(this.src)URL.revokeObjectURL(this.src);this.src='';this.img=null;this.adj=newAdj();this.split=50;this.draft={title:'',cat:'景色',story:''};if(clear!==false&&this.$refs.file)this.$refs.file.value=''},
  render(){const c=document.createElement('canvas');c.width=this.img.naturalWidth;c.height=this.img.naturalHeight;const x=c.getContext('2d');x.filter=this.filter;x.drawImage(this.img,0,0);return c},
  download(){const a=document.createElement('a');a.href=this.render().toDataURL('image/jpeg',.95);a.download=(this.draft.title||'huefolio')+'.jpg';a.click()},
  async publish(){this.busy=true;try{const c=this.render();await api('/api/works','POST',{...this.draft,author:this.me.name,image:c.toDataURL('image/jpeg',.92),colors:extract(c)});await this.refresh();this.reset();location.hash='home'}catch{alert('發布失敗，請縮小照片或稍後再試。')}this.busy=false},
  async saveMe(){try{this.me=await api('/api/me','PUT',this.me)}catch{alert('儲存失敗，請稍後再試。')}},
  fav(id){const f=this.me.favs,i=f.indexOf(id);i<0?f.push(id):f.splice(i,1);this.saveMe()},
  async remove(){if(!confirm('確定刪除所選照片？'))return;for(const id of this.sel)await api('/api/works/'+id,'DELETE');this.sel=[];this.refresh()}},
 async mounted(){addEventListener('hashchange',this.route);this.route();this.refresh();setInterval(this.refresh,30000);try{this.me=await api('/api/me')}catch{}}
});
app.component('card',{props:['w'],template:`<button class="card"><img :src="w.image" :alt="w.title" draggable="false"><span class="strip"><i v-for="c in w.colors" :style="{background:c}"></i></span><b>{{w.title}}</b><small>{{w.author}}，{{w.date}}</small></button>`});
app.mount('#app');
