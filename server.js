// server.js
import { serve } from "https://deno.land/std@0.194.0/http/server.ts";
import ytdl from "npm:ytdl-core@4.11.5";

// ---------- HELPER: fetch from public Vevioz API (supports many platforms) ----------
async function veviozDownload(platform, videoUrl) {
  const apiUrl = `https://api.vevioz.com/@api/button/${platform}?url=${encodeURIComponent(videoUrl)}`;
  const res = await fetch(apiUrl, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  });
  if (!res.ok) throw new Error(`Vevioz returned ${res.status}`);
  const data = await res.json();
  // Vevioz response formats vary – extract the best downloadable URL
  const downloadUrl =
    data?.videoUrl ||
    data?.links?.[0]?.url ||
    data?.url ||
    data?.download ||
    "";
  return {
    success: true,
    platform,
    title: data?.title || data?.alt || "",
    thumbnail: data?.thumb || data?.thumbnail || "",
    download_url: downloadUrl,
    raw: data,
  };
}

// ---------- YOUTUBE HANDLER (direct ytdl‑core) ----------
async function handleYouTube(url) {
  if (!ytdl.validateURL(url)) throw new Error("Invalid YouTube URL");
  const info = await ytdl.getInfo(url);
  const format = ytdl.chooseFormat(info.formats, { quality: "highestvideo" });
  return {
    success: true,
    platform: "youtube",
    title: info.videoDetails.title,
    thumbnail: info.videoDetails.thumbnails[0]?.url,
    download_url: format?.url || info.videoDetails.video_url,
  };
}

// ---------- TIKTOK HANDLER (try direct tiktokdl, then fallback to Vevioz) ----------
async function handleTikTok(url) {
  try {
    const { tiktokdl } = await import("npm:tiktokdl@1.0.4");
    const result = await tiktokdl(url);
    return {
      success: true,
      platform: "tiktok",
      title: result.title,
      thumbnail: result.thumbnail,
      download_url: result.video?.[0] || result.music?.[0] || "",
    };
  } catch {
    return await veviozDownload("tiktok", url);
  }
}

// ---------- PLATFORM HANDLER MAP ----------
const handlers = {
  youtube:      handleYouTube,
  tiktok:       handleTikTok,
  meta:         (url) => veviozDownload("instagram", url), // Instagram / Facebook
  twitter:      (url) => veviozDownload("twitter", url),
  pinterest:    (url) => veviozDownload("pinterest", url),
  reddit:       (url) => veviozDownload("reddit", url),
  soundcloud:   (url) => veviozDownload("soundcloud", url),
  dailymotion:  (url) => veviozDownload("dailymotion", url),
  douyin:       (url) => veviozDownload("douyin", url),
  kuaishou:     (url) => veviozDownload("kuaishou", url),
  // These are not yet supported by any free API – return polite message
  snapchat:     () => ({ success: false, error: "Snapchat downloads are not available (private stories)." }),
  linkedin:     () => ({ success: false, error: "LinkedIn video downloads require authentication." }),
  tumblr:       () => ({ success: false, error: "Tumblr downloads coming soon." }),
  threads:      () => ({ success: false, error: "Threads does not expose direct media URLs." }),
  bluesky:      () => ({ success: false, error: "Bluesky AT Protocol does not provide download links yet." }),
  capcut:       () => ({ success: false, error: "CapCut requires login cookies – not supported." }),
  terabox:      () => ({ success: false, error: "TeraBox requires decryption – not supported." }),
};

// ---------- ENTIRE FRONTEND (the polished website) ----------
const FRONTEND_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DownShah – Universal Media Downloader</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <style>
    :root {
      --bg: #0a0a10; --bg-card: #16161f; --border: #252535;
      --text: #e8e8f0; --text-secondary: #a0a0b8; --accent: #6c5ce7;
      --success: #10b981; --error: #ef4444;
    }
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: 'Inter', sans-serif; background: var(--bg); color: var(--text); min-height:100vh; }
    .main-container { max-width:1200px; margin:0 auto; padding:0 20px; }
    .navbar { display:flex; justify-content:space-between; align-items:center; padding:20px 0; }
    .nav-logo { font-size:1.5rem; font-weight:700; text-decoration:none; color:var(--text); }
    .logo-icon { width:42px; height:42px; border-radius:10px; background:linear-gradient(135deg,#6c5ce7,#a855f7); display:inline-flex; align-items:center; justify-content:center; margin-right:10px; }
    .hero { text-align:center; padding:60px 20px 30px; }
    .hero h1 { font-size:clamp(2rem,5vw,3.5rem); background:linear-gradient(135deg,#fff,#c4b5fd); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .hero p { color:var(--text-secondary); max-width:600px; margin:15px auto 30px; }
    .downloader-card { background:var(--bg-card); border:1px solid var(--border); border-radius:20px; padding:30px; max-width:700px; margin:0 auto; }
    .input-group { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px; }
    .input-wrapper { flex:1; min-width:250px; position:relative; }
    .input-wrapper input { width:100%; padding:15px 90px 15px 15px; background:#111118; border:2px solid var(--border); border-radius:12px; color:var(--text); font-size:0.95rem; }
    .paste-btn, .clear-btn { position:absolute; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--text-secondary); cursor:pointer; }
    .paste-btn { right:40px; } .clear-btn { right:10px; }
    .platform-select { padding:15px; background:#111118; border:2px solid var(--border); border-radius:12px; color:var(--text); min-width:160px; cursor:pointer; }
    .download-btn { width:100%; padding:16px; background:linear-gradient(135deg,#6c5ce7,#a855f7); color:#fff; border:none; border-radius:12px; font-size:1rem; font-weight:600; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:8px; }
    .download-btn:disabled { opacity:0.6; }
    .spinner { display:none; width:20px; height:20px; border:2px solid rgba(255,255,255,0.3); border-top-color:#fff; border-radius:50%; animation:spin 0.7s linear infinite; }
    .download-btn.loading .spinner { display:block; } .download-btn.loading .btn-text, .download-btn.loading .btn-icon { display:none; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .result-container { margin-top:20px; display:none; }
    .result-container.visible { display:block; }
    .result-card { background:#111118; border:1px solid var(--border); border-radius:12px; padding:20px; display:flex; gap:15px; flex-wrap:wrap; }
    .result-thumbnail { width:160px; height:100px; object-fit:cover; border-radius:10px; }
    .error-message { background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.3); border-radius:12px; padding:15px 20px; color:#fca5a5; }
    .platforms-grid { display:grid; grid-template-columns:repeat(6,1fr); gap:12px; margin:40px 0; }
    .platform-card { background:var(--bg-card); border:1px solid var(--border); border-radius:12px; padding:18px 10px; text-align:center; cursor:pointer; transition:0.2s; }
    .platform-card:hover { border-color:var(--accent); transform:translateY(-3px); }
    .platform-card i { font-size:1.5rem; margin-bottom:6px; }
    .footer { text-align:center; padding:30px 0; border-top:1px solid var(--border); margin-top:50px; color:var(--text-secondary); }
    .toast-container { position:fixed; bottom:20px; right:20px; z-index:9999; }
    .toast { padding:14px 20px; border-radius:10px; color:#fff; margin-top:8px; animation:slideIn 0.3s; }
    .toast.success { background:#059669; } .toast.error { background:#dc2626; } .toast.info { background:#4f46e5; }
    @keyframes slideIn { from{opacity:0; transform:translateX(60px);} to{opacity:1; transform:translateX(0);} }
    @media (max-width:768px) { .platforms-grid { grid-template-columns:repeat(3,1fr); } .input-group { flex-direction:column; } }
  </style>
</head>
<body>
  <div class="main-container">
    <nav class="navbar">
      <a href="/" class="nav-logo"><span class="logo-icon"><i class="fa-solid fa-cloud-arrow-down"></i></span>DownShah</a>
    </nav>
    <section class="hero" id="downloader">
      <h1>Universal Media Downloader</h1>
      <p>Download videos from YouTube, TikTok, Instagram, Twitter &amp; 15+ platforms. Free, no signup.</p>
      <div class="downloader-card">
        <div class="input-group">
          <div class="input-wrapper">
            <input type="url" id="urlInput" placeholder="Paste video URL here..." autocomplete="off">
            <button class="paste-btn" id="pasteBtn" title="Paste"><i class="fa-regular fa-clipboard"></i> Paste</button>
            <button class="clear-btn" id="clearBtn" title="Clear"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <select class="platform-select" id="platformSelect">
            <option value="auto">🤖 Auto Detect</option>
            <option value="youtube">▶️ YouTube</option>
            <option value="tiktok">🎵 TikTok</option>
            <option value="meta">📸 Instagram/Facebook</option>
            <option value="twitter">🐦 Twitter/X</option>
            <option value="pinterest">📌 Pinterest</option>
            <option value="reddit">🔴 Reddit</option>
            <option value="spotify">🟢 Spotify</option>
            <option value="soundcloud">🟠 SoundCloud</option>
            <option value="snapchat">👻 Snapchat</option>
            <option value="linkedin">💼 LinkedIn</option>
            <option value="tumblr">📝 Tumblr</option>
            <option value="dailymotion">🎬 Dailymotion</option>
            <option value="threads">🧵 Threads</option>
            <option value="bluesky">🦋 Bluesky</option>
            <option value="capcut">✂️ CapCut</option>
            <option value="terabox">📦 TeraBox</option>
            <option value="douyin">🎶 Douyin</option>
            <option value="kuaishou">⚡ Kuaishou</option>
          </select>
        </div>
        <button class="download-btn" id="downloadBtn" onclick="startDownload()">
          <span class="btn-icon"><i class="fa-solid fa-bolt"></i></span>
          <span class="btn-text">Download Now</span>
          <span class="spinner"></span>
        </button>
        <div class="result-container" id="resultContainer"></div>
      </div>
    </section>
    <h2 style="text-align:center;margin-top:50px;">All Supported Platforms</h2>
    <div class="platforms-grid" id="platformsGrid"></div>
    <footer class="footer">
      <p>Powered by <a href="https://github.com/your-repo" style="color:var(--accent);">DownShah API</a> | Made with ❤️</p>
    </footer>
  </div>
  <div class="toast-container" id="toastContainer"></div>
  <script>
    const API_BASE = window.location.origin; // Same domain as the server
    const platforms = [
      {id:'youtube',name:'YouTube',icon:'fa-youtube',domain:'youtube.com',altDomain:'youtu.be'},
      {id:'tiktok',name:'TikTok',icon:'fa-tiktok',domain:'tiktok.com'},
      {id:'meta',name:'Instagram/FB',icon:'fa-instagram',domain:'instagram.com',altDomain:'facebook.com'},
      {id:'twitter',name:'Twitter/X',icon:'fa-x-twitter',domain:'twitter.com',altDomain:'x.com'},
      {id:'pinterest',name:'Pinterest',icon:'fa-pinterest',domain:'pinterest.com'},
      {id:'reddit',name:'Reddit',icon:'fa-reddit-alien',domain:'reddit.com'},
      {id:'spotify',name:'Spotify',icon:'fa-spotify',domain:'spotify.com'},
      {id:'soundcloud',name:'SoundCloud',icon:'fa-soundcloud',domain:'soundcloud.com'},
      {id:'snapchat',name:'Snapchat',icon:'fa-snapchat',domain:'snapchat.com'},
      {id:'linkedin',name:'LinkedIn',icon:'fa-linkedin',domain:'linkedin.com'},
      {id:'tumblr',name:'Tumblr',icon:'fa-tumblr',domain:'tumblr.com'},
      {id:'dailymotion',name:'Dailymotion',icon:'fa-dailymotion',domain:'dailymotion.com'},
      {id:'threads',name:'Threads',icon:'fa-threads',domain:'threads.net'},
      {id:'bluesky',name:'Bluesky',icon:'fa-bluesky',domain:'bsky.app'},
      {id:'capcut',name:'CapCut',icon:'fa-scissors',domain:'capcut.com'},
      {id:'terabox',name:'TeraBox',icon:'fa-box-archive',domain:'terabox.com'},
      {id:'douyin',name:'Douyin',icon:'fa-music',domain:'douyin.com'},
      {id:'kuaishou',name:'Kuaishou',icon:'fa-bolt',domain:'kuaishou.com'}
    ];
    const urlInput = document.getElementById('urlInput');
    const platformSelect = document.getElementById('platformSelect');
    const downloadBtn = document.getElementById('downloadBtn');
    const resultContainer = document.getElementById('resultContainer');
    const clearBtn = document.getElementById('clearBtn');
    const pasteBtn = document.getElementById('pasteBtn');
    const toastContainer = document.getElementById('toastContainer');
    function renderGrid(){
      document.getElementById('platformsGrid').innerHTML = platforms.map(p=>`
        <div class="platform-card" onclick="selectPlatform('${p.id}')">
          <i class="fa-brands ${p.icon}"></i><br><small>${p.name}</small>
        </div>
      `).join('');
    }
    renderGrid();
    function detectPlatform(url){
      const l=url.toLowerCase();
      for(const p of platforms) if(l.includes(p.domain)||(p.altDomain&&l.includes(p.altDomain))) return p.id;
      return null;
    }
    urlInput.addEventListener('input',()=>{ clearBtn.style.display=urlInput.value?'block':'none'; });
    clearBtn.addEventListener('click',()=>{ urlInput.value=''; clearBtn.style.display='none'; resultContainer.classList.remove('visible'); });
    pasteBtn.addEventListener('click',async()=>{
      try{ urlInput.value=(await navigator.clipboard.readText()).trim(); showToast('Pasted!','info'); }catch{ showToast('Clipboard access denied','error'); }
    });
    window.selectPlatform=function(id){ platformSelect.value=id; document.getElementById('downloader').scrollIntoView({behavior:'smooth'}); urlInput.focus(); };
    window.startDownload=async function(){
      const url=urlInput.value.trim();
      if(!url) return showToast('Paste a URL first','error');
      let platform=platformSelect.value==='auto'?detectPlatform(url):platformSelect.value;
      if(!platform) return showToast('Could not detect platform. Please select manually.','error');
      const apiUrl=API_BASE+'/api/'+platform+'?url='+encodeURIComponent(url);
      downloadBtn.classList.add('loading'); downloadBtn.disabled=true; resultContainer.classList.remove('visible');
      try{
        const res=await fetch(apiUrl);
        if(!res.ok) throw new Error(res.status===404?'404':'Server error');
        const data=await res.json();
        if(!data.success) throw new Error(data.error||'Unknown error');
        const title=data.title||'Media';
        const thumb=data.thumbnail||'';
        const dl=data.download_url||'';
        resultContainer.classList.add('visible');
        resultContainer.innerHTML='<div class="result-card">'+
          (thumb?'<img src="'+thumb+'" class="result-thumbnail" onerror="this.style.display=\'none\'">':'')+
          '<div><h4>'+title+'</h4>'+
          (dl?'<a href="'+dl+'" target="_blank" class="download-btn" style="width:auto;display:inline-flex;margin-top:10px;">⬇️ Download</a>':'<p style="color:var(--error)">No download link found.</p>')+
          '</div></div>';
        showToast('Download ready!','success');
      }catch(e){
        let msg=e.message;
        if(msg==='404') msg='❌ Media not found. The link may be broken or private.';
        resultContainer.classList.add('visible');
        resultContainer.innerHTML='<div class="error-message"><i class="fa-solid fa-circle-exclamation"></i> '+msg+'</div>';
        showToast('Download failed','error');
      }finally{ downloadBtn.classList.remove('loading'); downloadBtn.disabled=false; }
    };
    function showToast(msg,type='info'){
      const t=document.createElement('div'); t.className='toast '+type; t.textContent=msg; toastContainer.appendChild(t);
      setTimeout(()=>t.remove(),3500);
    }
  </script>
</body>
</html>`;

// ---------- MAIN SERVER ----------
serve(async (req) => {
  const url = new URL(req.url);
  const path = url.pathname;

  // CORS & JSON headers
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };

  // API status
  if (path === "/") {
    return new Response(JSON.stringify({
      success: true,
      author: "Milan Bhandari",
      message: "Universal Downloader API is running",
      endpoints: Object.keys(handlers).map(p => `/api/${p}`),
      frontend: "Loaded at the same URL",
    }), { headers });
  }

  // API endpoint: /api/:platform?url=...
  const match = path.match(/^\/api\/([a-zA-Z]+)$/);
  if (match) {
    const platform = match[1].toLowerCase();
    const handler = handlers[platform];
    if (!handler) {
      return new Response(JSON.stringify({ success: false, error: "Unsupported platform" }), { status: 404, headers });
    }
    const videoUrl = url.searchParams.get("url");
    if (!videoUrl) {
      return new Response(JSON.stringify({ success: false, error: "Missing ?url parameter" }), { status: 400, headers });
    }
    try {
      const result = await handler(videoUrl);
      return new Response(JSON.stringify(result), { headers });
    } catch (err) {
      return new Response(JSON.stringify({ success: false, error: err.message }), { status: 500, headers });
    }
  }

  // All other paths → serve the frontend HTML
  return new Response(FRONTEND_HTML, {
    headers: { "Content-Type": "text/html" },
  });
});
