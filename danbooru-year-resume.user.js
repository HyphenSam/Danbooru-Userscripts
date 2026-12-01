// ==UserScript==
// @name         Danbooru Year Resume
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  Generate a summary of the posts you uploaded to danbooru during the year
// @author       medamayaki & HyphenSam
// @match        *://danbooru.donmai.us/*
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/danbooru-year-resume.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/danbooru-year-resume.user.js
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @require      https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js
// ==/UserScript==

(function() {
    'use strict';

    console.log("Danbooru Year Resume V2.6: LOADED");

    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();

    const $ = window.jQuery || unsafeWindow.jQuery;
    const Danbooru = window.Danbooru || unsafeWindow.Danbooru;

    if (currentMonth !== 11 && currentMonth !== 0) {
       console.log(`Danbooru Year Resume: Dormant (Month ${currentMonth})`);
       return;
    }

    let isPaused = false;

    const css = `
        /* Estilos del botón en el menú */
        #dbr-trigger-btn { cursor: pointer; color: #ff4081 !important; font-weight: bold; }
        #dbr-trigger-btn:hover { text-decoration: underline; background-color: rgba(255, 64, 129, 0.1); border-radius: 4px; }

        /* Estilos del Overlay y Resumen */
        #dbr-overlay { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background-color: #121212; z-index: 99999; color: #fff; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; display: flex; justify-content: center; align-items: center; overflow: hidden; flex-direction: column; }

        .dbr-loading-container { width: 300px; text-align: center; }
        .dbr-loading-text { font-size: 1.2rem; font-weight: bold; margin-bottom: 15px; letter-spacing: 1px; }
        .dbr-loading-track { width: 100%; height: 6px; background: #333; border-radius: 3px; overflow: hidden; }
        .dbr-loading-bar { height: 100%; width: 0%; background: #1db954; border-radius: 3px; transition: width 0.3s ease-out; box-shadow: 0 0 10px #1db954; }

        .dbr-slide {
            width: 100%;
            height: 100%;
            position: absolute;
            top: 0;
            left: 0;
            display: none;
            flex-direction: column;

            /* FIX CRITICO DE ZOOM: */
            justify-content: flex-start; /* Alinea arriba para evitar cortes */
            align-items: center;

            padding: 20px;
            padding-top: 120px; /* Espacio seguro superior grande */
            padding-bottom: 50px; /* Espacio inferior para scroll */

            box-sizing: border-box;
            text-align: center;
            background-size: cover;
            background-position: center;
            background-blend-mode: overlay;

            overflow-y: auto;
        }

        .dbr-slide > * {
            flex-shrink: 0;
        }

        .dbr-slide.active { display: flex; animation: fadeIn 0.5s ease-in-out; }

        .dbr-title { font-size: 3.5rem; font-weight: 900; margin-bottom: 15px; text-transform: uppercase; line-height: 1; text-shadow: 2px 2px 4px rgba(0,0,0,0.5); margin-top: auto; /* Parte del centrado suave */ }

        .dbr-slide > :last-child { margin-bottom: auto; }

        .dbr-stat-number { font-size: 7rem; font-weight: 900; color: #00e676; margin: 0; line-height: 1; text-shadow: 3px 3px 6px rgba(0,0,0,0.3); }
        .dbr-stat-label { font-size: 3rem; font-weight: 900; color: #00e676; margin: 0 0 10px 0; line-height: 1; text-shadow: 2px 2px 4px rgba(0,0,0,0.3); text-transform: uppercase; }

        .dbr-stat-big { font-size: 6rem; font-weight: 900; color: #00e676; margin: 5px 0; line-height: 1; text-shadow: 3px 3px 6px rgba(0,0,0,0.3); }
        .dbr-stat-big-secondary { font-size: 5rem; font-weight: 900; color: #ff3d00; margin: 5px 0; line-height: 1; text-shadow: 3px 3px 6px rgba(0,0,0,0.3); }
        .dbr-text { font-size: 1.5rem; margin-bottom: 10px; max-width: 80%; font-weight: 500; }
        .dbr-subtext { font-size: 1.1rem; opacity: 0.9; max-width: 70%; }

        .dbr-stats-container { display: flex; flex-direction: column; gap: 40px; margin-top: 30px; align-items: center; }
        .dbr-stat-block { display: flex; flex-direction: column; align-items: center; }

        .dbr-comparison-container { width: 80%; max-width: 600px; margin: 30px 0; }
        .dbr-comparison-bar { height: 24px; width: 100%; background: rgba(255,255,255,0.2); border-radius: 12px; overflow: hidden; display: flex; }
        .dbr-comp-fill-girls { height: 100%; background: #ff4081; transition: width 1s ease-in-out; }
        .dbr-comp-fill-boys { height: 100%; background: #2979ff; transition: width 1s ease-in-out; }
        .dbr-comp-fill-others { height: 100%; background: #d500f9; transition: width 1s ease-in-out; }
        .dbr-multi-bar-segment { height: 100%; transition: width 1s ease-in-out; }
        .dbr-comparison-labels { display: flex; justify-content: space-between; margin-top: 15px; font-size: 1.2rem; font-weight: bold; }
        .dbr-girl-label { color: #ff80ab; display: flex; align-items: center; gap: 8px; }
        .dbr-boy-label { color: #82b1ff; display: flex; align-items: center; gap: 8px; }
        .dbr-other-label { color: #ea80fc; display: flex; align-items: center; gap: 8px; }

        .dbr-top-grid { display: flex; flex-direction: column; gap: 15px; width: 100%; max-width: 500px; }
        .dbr-top-item { display: flex; align-items: center; background: rgba(255,255,255,0.15); backdrop-filter: blur(5px); border-radius: 8px; overflow: hidden; animation: slideUp 0.5s ease forwards; opacity: 0; }
        .dbr-top-img { width: 80px; height: 80px; object-fit: cover; margin-right: 15px; background: #000; }
        .dbr-top-info { text-align: left; }
        .dbr-top-name { font-weight: bold; font-size: 1.2rem; }
        .dbr-top-count { font-size: 0.9rem; color: #ddd; }

        .dbr-nav { position: absolute; top: 20px; left: 0; width: 100%; display: flex; gap: 5px; padding: 0 10px; z-index: 20;}
        .dbr-progress-bar { flex: 1; height: 4px; background: rgba(255,255,255,0.3); border-radius: 2px; }
        .dbr-progress-fill { height: 100%; background: #fff; width: 0%; transition: width 0.1s linear; }

        .dbr-close { position: absolute; top: 30px; right: 20px; font-size: 2rem; cursor: pointer; z-index: 30; line-height: 1; }
        .dbr-pause-btn { position: absolute; top: 35px; right: 65px; font-size: 1.5rem; cursor: pointer; z-index: 30; user-select: none; line-height: 1; opacity: 0.8; transition: opacity 0.2s; }
        .dbr-pause-btn:hover { opacity: 1; transform: scale(1.1); }

        .dbr-btn-action { padding: 15px 30px; background: #1db954; color: #fff; border: none; border-radius: 50px; font-size: 1.2rem; font-weight: bold; cursor: pointer; margin-top: 20px; text-transform: uppercase; box-shadow: 0 4px 15px rgba(29, 185, 84, 0.4); z-index: 25; }

        .dbr-export-clone {
            position: fixed; top: 0; left: -9999px; width: 700px !important; padding: 50px !important;
            box-sizing: border-box; background: linear-gradient(135deg, #10051D, #05101E) !important;
            border-radius: 0; color: #fff; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            display: flex; flex-direction: column; gap: 20px;
        }

        #dbr-summary-card {
            background: linear-gradient(135deg, #1a0b2e, #0b1a2e);
            width: 90%; max-width: 500px;
            padding: 40px; border-radius: 20px;
            display: flex; flex-direction: column; gap: 15px;
            box-shadow: 0 20px 50px rgba(0,0,0,0.7); text-align: left;
            border: 2px solid rgba(255,255,255,0.1);
            position: relative; box-sizing: border-box;
            margin-bottom: 20px;
        }
        #dbr-summary-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 150px; background: linear-gradient(to bottom, rgba(29, 185, 84, 0.2), transparent); border-radius: 20px 20px 0 0; pointer-events: none; }

        .dbr-summary-header { text-align:center; margin-bottom:10px; border-bottom: 2px solid rgba(255,255,255,0.1); padding-bottom: 15px; }
        .dbr-summary-row { display: flex; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 8px; align-items: baseline; }
        .dbr-summary-label { font-weight: bold; color: #ffd54f; font-size: 1rem; line-height: 1.5; }
        .dbr-summary-val {
            font-weight: bold; font-size: 1.1rem; text-align: right;
            max-width: 55%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            line-height: 1.6; padding-bottom: 2px; display: block;
        }

        .dbr-mvp-box { display: flex; gap: 15px; align-items: center; margin-top: 15px; background: rgba(255,255,255,0.08); padding: 15px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); }
        .dbr-mvp-img { width: 90px; height: 90px; border-radius: 8px; background-size: cover; background-position: center; border: 1px solid rgba(255,255,255,0.2); flex-shrink: 0; }
        .dbr-mvp-info { display: flex; flex-direction: column; justify-content: center; overflow: visible; }

        @media (max-width: 600px), (max-height: 700px) {
            .dbr-title { font-size: 2.2rem; }
            .dbr-text { font-size: 1.1rem; }
            .dbr-stat-number { font-size: 4rem; }
            .dbr-stat-label { font-size: 2rem; }
            .dbr-stat-big { font-size: 3.5rem; }
            .dbr-stat-big-secondary { font-size: 3rem; }
            #dbr-summary-card { padding: 20px; width: 95%; }
            .dbr-summary-header h2 { font-size: 1.4rem !important; }
            .dbr-mvp-img { width: 60px; height: 60px; }
            .dbr-btn-action { padding: 10px 20px; font-size: 1rem; }

            /* En móvil, padding extra seguro */
            .dbr-slide { padding-top: 140px; }
        }

        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: scale(0.98); } to { opacity: 1; transform: scale(1); } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: translateY(0); } }

        .bg-gradient-1 { background: linear-gradient(45deg, rgba(255,0,153,0.7), rgba(73,50,64,0.7)), url('https://www.transparenttextures.com/patterns/cubes.png'); background-color: #222; }
        .bg-gradient-2 { background: linear-gradient(180deg, rgba(255,75,31,0.7), rgba(31,221,255,0.7)), url('https://www.transparenttextures.com/patterns/diagmonds-light.png'); background-color: #222; }
        .bg-gradient-3 { background: linear-gradient(135deg, rgba(142,45,226,0.8), rgba(74,0,224,0.8)), url('https://www.transparenttextures.com/patterns/hexa.png'); background-color: #222; }
        .bg-gradient-4 { background: linear-gradient(to right, rgba(0,176,155,0.7), rgba(150,201,61,0.7)), url('https://www.transparenttextures.com/patterns/gplay.png'); background-color: #222; }
        .bg-gradient-5 { background: linear-gradient(to top, rgba(194,21,0,0.7), rgba(255,197,0,0.7)), url('https://www.transparenttextures.com/patterns/carbon-fibre-v2.png'); background-color: #222; }
    `;
    GM_addStyle(css);

    const HAIR_COLOR_MAP = {
        'aqua_hair': '#00FFFF', 'black_hair': '#333333', 'blonde_hair': '#FFD700',
        'blue_hair': '#1E90FF', 'brown_hair': '#8B4513', 'green_hair': '#32CD32',
        'grey_hair': '#808080', 'orange_hair': '#FF8C00', 'pink_hair': '#FF69B4',
        'purple_hair': '#9370DB', 'red_hair': '#DC143C', 'white_hair': '#F5F5F5'
    };

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));

    async function fetchAllPosts(username, year) {
        let page = 1;
        let allPosts = [];
        let hasMore = true;
        const limit = 200;
        const query = `user:${username} date:${year}-01-01..${year}-12-31 status:any`;
        const startOfYear = new Date(`${year}-01-01`).getTime();
        const endOfYear = new Date(`${year}-12-31`).getTime();
        const totalTime = endOfYear - startOfYear;

        while (hasMore) {
            try {
                const url = `/posts.json?tags=${encodeURIComponent(query)}&limit=${limit}&page=${page}&only=id,created_at,score,rating,tag_string_copyright,tag_string_character,tag_string_artist,tag_string_general,is_deleted,file_url,large_file_url,preview_file_url`;
                const response = await fetch(url);
                if (response.status === 429) {
                    document.getElementById('dbr-loading-text-label').innerText = "Cooling down...";
                    await sleep(5000); continue;
                }
                if (!response.ok) throw new Error("API Error: " + response.status);
                const data = await response.json();
                if (data.length === 0) {
                    hasMore = false;
                    updateProgressBar(100);
                } else {
                    allPosts = allPosts.concat(data);
                    const lastPostDate = new Date(data[data.length - 1].created_at).getTime();
                    const progress = Math.min(100, Math.max(0, ((endOfYear - lastPostDate) / totalTime) * 100));
                    updateProgressBar(progress);
                    page++;
                    await sleep(110);
                }
            } catch (e) { console.error(e); hasMore = false; }
        }
        return allPosts;
    }

    function getBestImageForTag(posts, tagName, usedImageIds) {
        let bestPost = null;
        let bestRank = -1;
        const ratingPriority = { 'g': 3, 's': 2, 'q': 1, 'e': 0 };
        for (let i = 0; i < posts.length; i++) {
            const p = posts[i];
            if (usedImageIds.has(p.id)) continue;
            const fullTags = (p.tag_string_copyright || "") + " " + (p.tag_string_character || "") + " " + (p.tag_string_artist || "");
            if (fullTags.includes(tagName)) {
                const tagsArr = fullTags.split(' ');
                if (tagsArr.includes(tagName)) {
                    const currentRank = ratingPriority[p.rating] !== undefined ? ratingPriority[p.rating] : 0;
                    if (currentRank > bestRank) { bestRank = currentRank; bestPost = p; }
                    else if (currentRank === bestRank) { if (!bestPost || p.score > bestPost.score) bestPost = p; }
                }
            }
        }
        if (bestPost) {
            usedImageIds.add(bestPost.id);
            const url = bestPost.large_file_url || bestPost.file_url;
            return (!url || isVideo(url)) ? bestPost.preview_file_url : url;
        }
        return '/images/404-preview.png';
    }

    function processData(posts) {
        const stats = {
            total: posts.length, active: 0, deleted: 0,
            ratings: { g: 0, s: 0, q: 0, e: 0 }, genderTags: { boys: 0, girls: 0, others: 0 }, topPost: null,
            cleanCopyrights: {},
            cleanCharacters: {},
            cleanArtists: {},
            hairColors: {}
        };
        Object.keys(HAIR_COLOR_MAP).forEach(k => { stats.hairColors[k] = 0; });

        posts.forEach(p => {
            if (p.is_deleted) stats.deleted++; else stats.active++;
            if (stats.ratings[p.rating] !== undefined) stats.ratings[p.rating]++;

            const genTags = (p.tag_string_general || "").split(' ');
            genTags.forEach(t => {
                if (/^([1-6]|\+)?girls?$/.test(t)) stats.genderTags.girls++;
                if (/^([1-6]|\+)?boys?$/.test(t)) stats.genderTags.boys++;
                if (/^(1other|[2-5]others|6\+others)$/.test(t)) stats.genderTags.others++;
                if (HAIR_COLOR_MAP[t] !== undefined) stats.hairColors[t]++;
            });

            const processTagString = (str, targetDict) => {
                if (!str) return;
                const arr = str.split(' ');
                const uniqueCleanInPost = new Set();

                for (let t of arr) {
                    if (t === 'original') continue;
                    const cleanTag = t.replace(/_\([^\)]+\)$/, '').trim();
                    uniqueCleanInPost.add(cleanTag);
                }

                uniqueCleanInPost.forEach(clean => {
                    if (!targetDict[clean]) {
                        targetDict[clean] = { count: 0, sampleTag: null };
                    }
                    targetDict[clean].count++;

                    if (!targetDict[clean].sampleTag) {
                         const exactMatch = arr.includes(clean);
                         if (exactMatch) targetDict[clean].sampleTag = clean;
                         else {
                             const source = arr.find(t => t.replace(/_\([^\)]+\)$/, '').trim() === clean);
                             targetDict[clean].sampleTag = source;
                         }
                    } else if (targetDict[clean].sampleTag !== clean && arr.includes(clean)) {
                        targetDict[clean].sampleTag = clean;
                    }
                });
            };

            processTagString(p.tag_string_copyright, stats.cleanCopyrights);
            processTagString(p.tag_string_character, stats.cleanCharacters);
            processTagString(p.tag_string_artist, stats.cleanArtists);

            if (!stats.topPost || p.score > stats.topPost.score) stats.topPost = p;
        });

        const getCleanedTop5 = (cleanDict) => {
            const sorted = Object.entries(cleanDict).sort((a, b) => b[1].count - a[1].count);
            const finalItems = [];

            for (const [cleanName, data] of sorted) {
                 finalItems.push({
                     name: data.sampleTag || cleanName,
                     displayName: cleanName,
                     count: data.count
                 });
                 if (finalItems.length >= 5) break;
            }
            return finalItems;
        };

        return {
            raw: stats,
            topCopyrights: getCleanedTop5(stats.cleanCopyrights),
            topCharacters: getCleanedTop5(stats.cleanCharacters),
            topArtists: getCleanedTop5(stats.cleanArtists),
            hairStats: Object.entries(stats.hairColors).sort((a,b) => b[1] - a[1]),
            deletionRate: stats.total > 0 ? ((stats.deleted / stats.total) * 100).toFixed(1) : 0
        };
    }

    const isVideo = (url) => /\.(mp4|webm|gifv|mkv)$/i.test(url);

    function createOverlay() {
        const overlay = document.createElement('div');
        overlay.id = 'dbr-overlay';
        overlay.innerHTML = `
            <div class="dbr-loading-container" id="dbr-loading-ui">
                <div class="dbr-loading-text" id="dbr-loading-text-label">ANALYZING ${currentYear}...</div>
                <div class="dbr-loading-track"><div class="dbr-loading-bar" id="dbr-progress-bar"></div></div>
            </div>
            <div class="dbr-pause-btn" title="Pause/Play">⏸</div>
            <div class="dbr-close">×</div>
            <div class="dbr-nav" style="display:none"></div>
            <div id="dbr-slides-container"></div>
        `;
        document.body.appendChild(overlay);
        overlay.querySelector('.dbr-close').onclick = () => document.body.removeChild(overlay);

        const pauseBtn = overlay.querySelector('.dbr-pause-btn');
        pauseBtn.onclick = (e) => {
            e.stopPropagation();
            isPaused = !isPaused;
            pauseBtn.innerText = isPaused ? '▶' : '⏸';
        };

        return overlay;
    }
    function updateProgressBar(percent) { const bar = document.getElementById('dbr-progress-bar'); if (bar) bar.style.width = `${percent}%`; }

    function buildSlides(data, posts, username) {
        const container = document.getElementById('dbr-slides-container');
        const nav = document.querySelector('.dbr-nav');
        document.getElementById('dbr-loading-ui').style.display = 'none';
        nav.style.display = 'flex';
        const usedImageIds = new Set();

        const topPost = data.raw.topPost;
        const topPostUrl = topPost ? (topPost.large_file_url || topPost.file_url) : '';
        if (topPost) usedImageIds.add(topPost.id);

        const buildTopListHTML = (list) => {
            let html = `<div class="dbr-top-grid">`;
            list.forEach((item, index) => {
                const imgUrl = getBestImageForTag(posts, item.name, usedImageIds);
                const prettyName = item.displayName.replace(/_/g, ' ');
                html += `<div class="dbr-top-item" style="animation-delay: ${index * 0.15}s"><img src="${imgUrl}" class="dbr-top-img"><div class="dbr-top-info"><div class="dbr-top-name">#${index+1} ${prettyName}</div><div class="dbr-top-count">${item.count} uploads</div></div></div>`;
            });
            return html + `</div>`;
        };

        addSlide(`
            <div class="dbr-title">Your ${currentYear}</div>
            <div class="dbr-text">Your activity overview.</div>
            <div class="dbr-stats-container">
                <div class="dbr-stat-block">
                    <div class="dbr-stat-number">${data.raw.total}</div>
                    <div class="dbr-stat-label">Posts</div>
                    <div class="dbr-text" style="font-weight:bold; font-size:1.2rem; opacity:0.8;">Uploaded</div>
                </div>
                <div class="dbr-stat-block">
                    <div class="dbr-stat-big-secondary">${data.raw.deleted}</div>
                    <div class="dbr-text" style="color:#ff8a80;">Deleted (${data.deletionRate}%)</div>
                </div>
            </div>
        `, 'bg-gradient-1');

        addSlide(`<div class="dbr-title">Top Copyrights</div><div class="dbr-text">The series you visited most.</div>${buildTopListHTML(data.topCopyrights)}`, 'bg-gradient-2');
        addSlide(`<div class="dbr-title">Top Characters</div><div class="dbr-text">Your main cast.</div>${buildTopListHTML(data.topCharacters)}`, 'bg-gradient-3');
        addSlide(`<div class="dbr-title">Top Artists</div><div class="dbr-text">The creators you uploaded the most to Danbooru.</div>${buildTopListHTML(data.topArtists)}`, 'bg-gradient-4');

        let mvpHTML = '';
        if (isVideo(topPostUrl)) {
            mvpHTML = `<video src="${topPostUrl}" loop autoplay muted controls style="max-height: 400px; max-width: 90%; border-radius: 12px; box-shadow: 0 15px 30px rgba(0,0,0,0.5); object-fit:contain;"></video>`;
        } else {
            mvpHTML = `<img src="${topPostUrl}" style="max-height: 400px; max-width: 90%; border-radius: 12px; box-shadow: 0 15px 30px rgba(0,0,0,0.5); object-fit:contain;">`;
        }

        addSlide(`<div class="dbr-title">Most upvoted post</div><div class="dbr-text">Your most popular contribution.</div>${mvpHTML}<div class="dbr-stat-big" style="font-size: 4rem; margin-top: 20px;">Score: ${topPost ? topPost.score : 0}</div>`, 'bg-gradient-1');

        let ratingMsg = "";
        let maxRating = Object.keys(data.raw.ratings).reduce((a, b) => data.raw.ratings[a] > data.raw.ratings[b] ? a : b);
        const ratingNames = {g: 'General', s: 'Sensitive', q: 'Questionable', e: 'Explicit'};
        switch(maxRating) { case 'g': ratingMsg = "Pure & Wholesome."; break; case 's': ratingMsg = "Walking the fine line."; break; case 'q': ratingMsg = "Getting spicy in here."; break; case 'e': ratingMsg = "For mature audiences."; break; }
        addSlide(`<div class="dbr-title">The Vibe</div><div class="dbr-text">Your content was mostly <b>${ratingNames[maxRating]}</b>.</div><div class="dbr-subtext" style="margin-bottom:30px;">${ratingMsg}</div><div style="display:flex; flex-wrap:wrap; justify-content:center; gap:15px; font-size:1.3rem; font-weight:bold;"><div style="background:rgba(0,255,0,0.2); padding:10px 20px; border-radius:30px;">🟢 G: ${data.raw.ratings.g}</div><div style="background:rgba(255,255,0,0.2); padding:10px 20px; border-radius:30px;">🟡 S: ${data.raw.ratings.s}</div><div style="background:rgba(255,165,0,0.2); padding:10px 20px; border-radius:30px;">🟠 Q: ${data.raw.ratings.q}</div><div style="background:rgba(255,0,0,0.2); padding:10px 20px; border-radius:30px;">🔴 E: ${data.raw.ratings.e}</div></div>`, 'bg-gradient-5');

        let genderMsg = "Perfectly Balanced.";
        const g = data.raw.genderTags.girls;
        const b = data.raw.genderTags.boys;
        const o = data.raw.genderTags.others;
        const totalGender = g + b + o;
        let pGirls = totalGender > 0 ? (g / totalGender * 100) : 33;
        let pBoys = totalGender > 0 ? (b / totalGender * 100) : 33;
        let pOthers = totalGender > 0 ? (o / totalGender * 100) : 33;
        if (g > b && g > o) genderMsg = "Girls"; else if (b > g && b > o) genderMsg = "Boys"; else if (o > g && o > b) genderMsg = "Others";

        addSlide(`
            <div class="dbr-title" style="margin-bottom:5px;">Preference</div>
            <div class="dbr-title" style="color:#ffd54f; font-size: 4rem; margin-top: 10px;">${genderMsg}</div>
            <div class="dbr-subtext">Based on tag counts in your uploads.</div>
            <div class="dbr-comparison-container">
                <div class="dbr-comparison-bar">
                    <div class="dbr-comp-fill-girls" style="width:${pGirls}%"></div>
                    <div class="dbr-comp-fill-others" style="width:${pOthers}%"></div>
                    <div class="dbr-comp-fill-boys" style="width:${pBoys}%"></div>
                </div>
                <div class="dbr-comparison-labels">
                    <div class="dbr-girl-label">♀️ ${g} Girls</div>
                    <div class="dbr-other-label"> ${o} Others</div>
                    <div class="dbr-boy-label">${b} Boys ♂️</div>
                </div>
            </div>
        `, 'bg-gradient-3');

        const hairStats = data.hairStats;
        const topHair1 = hairStats[0];
        const name1 = topHair1[0].replace('_', ' ').toUpperCase();
        const color1 = HAIR_COLOR_MAP[topHair1[0]] || '#FFF';
        const totalHairCount = hairStats.reduce((sum, h) => sum + h[1], 0);
        let multiBarHTML = '';
        if (totalHairCount > 0) {
            hairStats.forEach(h => {
                if (h[1] > 0) {
                    const percent = (h[1] / totalHairCount) * 100;
                    const colorCode = HAIR_COLOR_MAP[h[0]] || '#333';
                    multiBarHTML += `<div class="dbr-multi-bar-segment" style="width:${percent}%; background:${colorCode};" title="${h[0].replace('_',' ')}: ${h[1]}"></div>`;
                }
            });
        } else { multiBarHTML = `<div class="dbr-multi-bar-segment" style="width:100%; background:#333;"></div>`; }
        addSlide(`
            <div class="dbr-title" style="margin-bottom:5px;">Hair Palette</div>
            <div class="dbr-title" style="color:${color1}; font-size: 4rem; text-shadow: 2px 2px 0px #000; margin-top: 10px;">${name1}</div>
            <div class="dbr-subtext">Your spectrum of preferences.</div>
            <div class="dbr-comparison-container">
                <div class="dbr-comparison-bar" style="background:#000;">${multiBarHTML}</div>
                <div class="dbr-subtext" style="margin-top:10px; font-size: 0.9rem;">Bar represents all tracked hair colors.</div>
            </div>
        `, 'bg-gradient-4');

        const summaryId = 'dbr-summary-card';
        const topC = data.topCopyrights[0]?.displayName.replace(/_/g, ' ') || '-';
        const topCh = data.topCharacters[0]?.displayName.replace(/_/g, ' ') || '-';
        const topA = data.topArtists[0]?.displayName.replace(/_/g, ' ') || '-';

        const summaryImgUrl = (isVideo(topPostUrl) && topPost.preview_file_url) ? topPost.preview_file_url : topPostUrl;

        addSlide(`
            <div class="dbr-title">That's All!</div>
            <div id="${summaryId}">
                <div class="dbr-summary-header">
                    <h2 style="margin:0; color:#1db954; font-size: 1.8rem; font-weight:900; text-transform:uppercase;">DANBOORU ${currentYear}</h2>
                    <span style="font-size:1rem; color:#aaa; font-weight:bold;">User: ${username}</span>
                </div>
                <div class="dbr-summary-row"><span class="dbr-summary-label">Total Uploads</span> <span class="dbr-summary-val">${data.raw.total}</span></div>
                <div class="dbr-summary-row"><span class="dbr-summary-label">Top Copyright</span> <span class="dbr-summary-val">${topC}</span></div>
                <div class="dbr-summary-row"><span class="dbr-summary-label">Top Character</span> <span class="dbr-summary-val">${topCh}</span></div>
                <div class="dbr-summary-row"><span class="dbr-summary-label">Top Artist</span> <span class="dbr-summary-val">${topA}</span></div>
                <div class="dbr-summary-row"><span class="dbr-summary-label">Vibe</span> <span class="dbr-summary-val">${ratingNames[maxRating]}</span></div>

                <div class="dbr-mvp-box">
                    <div class="dbr-mvp-img" style="background-image: url('${summaryImgUrl}')"></div>
                    <div class="dbr-mvp-info">
                        <span style="font-size:0.8rem; color:#888; text-transform:uppercase; font-weight:bold;">Most Popular Upload</span>
                        <span style="font-size:1.3rem; color:#fff; font-weight:bold; line-height: 1.4; display: block; padding-bottom: 3px;">Score: ${topPost ? topPost.score : 0}</span>
                    </div>
                </div>
                <div style="text-align:center; font-size:0.8rem; margin-top:5px; opacity:0.5; font-style:italic;">danbooru.donmai.us</div>
            </div>
            <button id="dbr-download-btn" class="dbr-btn-action">Download Card</button>
        `, 'bg-gradient-1');

        setupNavigation();

        document.getElementById('dbr-download-btn').addEventListener('click', async () => {
             const original = document.getElementById(summaryId);
             const clone = original.cloneNode(true);
             clone.className = 'dbr-export-clone';
             document.body.appendChild(clone);
             await new Promise(r => setTimeout(r, 200));

             html2canvas(clone, {
                 backgroundColor: null,
                 scale: 2,
                 useCORS: true,
                 allowTaint: true,
                 logging: false,
                 windowWidth: 1920,
                 scrollY: -window.scrollY
             }).then(canvas => {
                 const link = document.createElement('a');
                 link.download = `Danbooru_Wrapped_${currentYear}.png`;
                 link.href = canvas.toDataURL('image/png');
                 link.click();
                 document.body.removeChild(clone);
             });
        });
        showSlide(0);
    }

    let slides = []; let currentSlide = 0; let slideInterval;
    function addSlide(html, bgClass) { const c = document.getElementById('dbr-slides-container'); const s = document.createElement('div'); s.className = `dbr-slide ${bgClass}`; s.innerHTML = html; c.appendChild(s); slides.push(s); const n = document.querySelector('.dbr-nav'); const b = document.createElement('div'); b.className = 'dbr-progress-bar'; b.innerHTML = '<div class="dbr-progress-fill"></div>'; n.appendChild(b); }

    function showSlide(index) {
        if (index >= slides.length) return;
        slides.forEach(s => { s.classList.remove('active'); });
        document.querySelectorAll('.dbr-progress-fill').forEach((f, i) => { if (i < index) f.style.width = '100%'; else f.style.width = '0%'; });
        currentSlide = index;
        slides[index].classList.add('active');
        const cb = document.querySelectorAll('.dbr-progress-fill')[index];
        cb.style.width = '0%';
        clearInterval(slideInterval);
        if (index === slides.length - 1) { cb.style.width = '100%'; return; }
        let w = 0;
        slideInterval = setInterval(() => {
            if (!isPaused) {
                w += 1;
                cb.style.width = `${w}%`;
                if (w >= 100) {
                    clearInterval(slideInterval);
                    showSlide(index + 1);
                }
            }
        }, 50);
    }

    function setupNavigation() {
        document.getElementById('dbr-overlay').addEventListener('click', (e) => {
            if (e.target.closest('button') || e.target.closest('#dbr-summary-card') || e.target.closest('.dbr-pause-btn')) return;
            if (e.clientX > window.innerWidth / 2) showSlide(currentSlide + 1);
            else if (currentSlide > 0) showSlide(currentSlide - 1);
        });
    }

    function insertButton() {
        if ($('#dbr-trigger-btn').length) return;

        let currentUserName = null;
        try {
            if (typeof Danbooru !== 'undefined' && Danbooru.CurrentUser) {
                currentUserName = Danbooru.CurrentUser.data('name');
            }
        } catch (e) { console.log("Danbooru obj not found via unsafeWindow, falling back."); }

        if (!currentUserName) {
            currentUserName = document.body.getAttribute("data-current-user-name");
        }
        if (!currentUserName) return;

        const $link = $('<a>')
            .attr('id', 'dbr-trigger-btn')
            .addClass('py-1.5 px-3')
            .css({
                'cursor': 'pointer',
                'color': '#ff4081',
                'font-weight': 'bold'
            })
            .text(`${currentYear} Resume`)
            .click((e) => startApp(e, currentUserName));

        const $mainMenu = $('#main-menu');
        if ($mainMenu.length) {
             const $moreBtn = $('#nav-more');

             if ($moreBtn.length) {
                 $moreBtn.after($link);
             } else {
                 $mainMenu.append($link);
             }
        }
    }
    async function startApp(e, username) { e.preventDefault(); createOverlay(); const posts = await fetchAllPosts(username, currentYear); const processed = processData(posts); buildSlides(processed, posts, username); }

    insertButton();
    window.addEventListener('DOMContentLoaded', insertButton);
    window.addEventListener('load', insertButton);
    document.addEventListener("turbo:load", insertButton);
    setInterval(insertButton, 2000);

})();