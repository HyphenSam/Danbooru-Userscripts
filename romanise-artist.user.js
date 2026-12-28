// ==UserScript==
// @name         Danbooru - Romanise Artist
// @namespace    romaniseartist
// @version      1.0
// @description  Offers romanised versions of Japanese, Chinese and Korean names when creating an artist
// @author       HyphenSam
// @match        *://*.donmai.us/artists
// @match        *://*.donmai.us/artists/new*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=donmai.us
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/romanise-artist.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/romanise-artist.user.js
// @require      https://cdn.jsdelivr.net/npm/wanakana@5.3.1/wanakana.min.js
// @require      https://cdn.jsdelivr.net/npm/pinyin-pro@3.29.5/dist/index.js
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // Danbooru shows the form again at /artists when it refuses a new artist, so that page is matched too
    const nameInput = document.querySelector("#artist_name");
    const otherNamesInput = document.querySelector("#artist_other_names_string");
    if (!nameInput || !otherNamesInput) return;

    // Danbooru's limit for a tag's name
    const MAX_LENGTH = 170;

    // ヵ and ヶ are left out: between kanji they're read as part of the name
    const KANA = /[ぁ-ゔゝゞァ-ヴー-ヾ]+/g;
    const HANGUL = /[가-힣]+/g;
    const HAN = /\p{Script=Han}+/gu;
    const KANJI = /[\p{Script=Han}ヵヶ]+/u;

    // --- Japanese, by Danbooru's howto:romanize ---

    // Sounds written with a small vowel, which wanakana spells out ("dei")
    const SMALL_VOWEL_SOUNDS = {
        いぇ: "ye", うぃ: "wi", うぇ: "we", うぉ: "wo",
        しぇ: "she", じぇ: "je", ちぇ: "che",
        つぁ: "tsa", つぃ: "tsi", つぇ: "tse", つぉ: "tso",
        てぃ: "ti", てゅ: "tyu", でぃ: "di", でゅ: "dyu", とぅ: "tu", どぅ: "du",
        ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo",
        ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo",
    };

    function kanaToRomaji(kana) {
        return wanakana.toHiragana(kana, { convertLongVowelMark: false })
            .replace(/(.)[ゝヽ]/g, "$1$1")
            .replace(/(.)[ゞヾ]/g, (_, repeated) => repeated + `${repeated}\u3099`.normalize("NFC"))
            .replace(/.[ぁぃぅぇぉゅ]/g, sound => SMALL_VOWEL_SOUNDS[sound] ?? sound)
            // Any other small vowel is read as a full one, which comes right after it in Unicode
            .replace(/[ぁぃぅぇぉゎ]/g, small => String.fromCharCode(small.charCodeAt(0) + 1))
            // っ doubles the next consonant. wanakana writes っち as "tchi", but Danbooru wants "cchi".
            .split("っ")
            .map(part => wanakana.toRomaji(part))
            .map((part, i) => i > 0 && /^[b-df-hj-np-tv-z]/.test(part) ? part[0] + part : part)
            .join("")
            // Long marks, which wanakana left as "-", double the vowel
            .replace(/([aeiou])(-+)/g, (_, vowel, marks) => vowel.repeat(marks.length + 1))
            .replaceAll("-", "");
    }

    // --- Korean, by the Revised Romanisation ---

    const ONSETS = "g,kk,n,d,tt,r,m,b,pp,s,ss,,j,jj,ch,k,t,p,h".split(",");
    const VOWELS = "a,ae,ya,yae,eo,e,yeo,ye,o,wa,wae,oe,yo,u,wo,we,wi,yu,eu,ui,i".split(",");
    // Final consonants at the end or before a consonant, and before a vowel, which they run on to
    const CODAS = ",k,k,k,n,n,n,t,l,k,m,l,l,l,p,l,m,p,p,t,t,ng,t,t,k,t,p,t".split(",");
    const LINKED_CODAS = ",g,kk,ks,n,nj,n,d,r,lg,lm,lb,ls,lt,lp,r,m,b,ps,s,ss,ng,j,ch,k,t,p,".split(",");
    // Consonants that change when they meet, e.g. 신라 → silla
    const CHANGES = {
        "k n": "ngn", "k r": "ngn", "k m": "ngm",
        "t n": "nn", "t r": "nn", "t m": "nm",
        "p n": "mn", "p r": "mn", "p m": "mm",
        "n r": "ll", "l n": "ll", "l r": "ll",
        "m r": "mn", "ng r": "ngn",
    };
    // What's left of the finals with ㅎ (ㄶ, ㅀ, ㅎ), and how the ㅎ changes the next consonant
    const H_CODAS = { 6: "n", 15: "l", 27: "" };
    const AFTER_H = { g: "k", d: "t", j: "ch", s: "ss" };

    function joinSyllables(coda, next) {
        if (!next) return CODAS[coda];
        if (next.onset === "") {
            const linked = LINKED_CODAS[coda];
            return next.vowel === "i" ? linked.replace(/d$/, "j").replace(/t$/, "ch") : linked;
        }
        if (coda in H_CODAS && next.onset in AFTER_H) return H_CODAS[coda] + AFTER_H[next.onset];
        return CHANGES[`${CODAS[coda]} ${next.onset}`] ?? CODAS[coda] + next.onset;
    }

    function hangulToRomaji(hangul) {
        const syllables = Array.from(hangul, syllable => {
            const code = syllable.charCodeAt(0) - 0xac00;
            return { onset: ONSETS[Math.floor(code / 588)], vowel: VOWELS[Math.floor(code % 588 / 28)], coda: code % 28 };
        });
        return syllables[0].onset + syllables.map(({ vowel, coda }, i) => vowel + joinSyllables(coda, syllables[i + 1])).join("");
    }

    // --- Chinese, as pinyin with _ between words, as most Chinese artists' tags have it ---

    const chineseWords = new Intl.Segmenter("zh", { granularity: "word" });

    function hanToPinyin(han) {
        const syllables = pinyinPro.pinyin(han, { toneType: "none", type: "array" });
        return Array.from(chineseWords.segment(han), ({ segment }) => syllables.splice(0, [...segment].length).join("")).join("_");
    }

    // Returns null when there's nothing to romanise. Kanji next to kana or Hangul stays for the user to fill in,
    // since the right reading of a name can't be known from the characters.
    function romanise(original) {
        if (original.length > MAX_LENGTH) return null;
        const text = original.normalize("NFKC");
        const chinese = !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text);
        if (chinese && !/\p{Script=Han}/u.test(text)) return null;

        const name = (chinese ? text.replace(HAN, han => `_${hanToPinyin(han)}_`) : text)
            .replace(KANA, kanaToRomaji)
            .replace(HANGUL, hangulToRomaji)
            // Drop accents, including the ü of pinyin
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .toLowerCase()
            .replace(/(?<=[\p{Script=Han}ヵヶ])(?=[a-z0-9])|(?<=[a-z0-9])(?=[\p{Script=Han}ヵヶ])/gu, "_")
            .replace(/[^a-z0-9'\p{Script=Han}ヵヶ]+/gu, "_")
            .replace(/_{2,}/g, "_")
            .replace(/^[_']+|[_']+$/g, "");
        return /[a-z0-9]/.test(name) ? { name, chinese, original } : null;
    }

    // --- Buttons under the name ---

    const suggestedName = nameInput.value.trim();
    const words = (text) => text.split(/\s+/).filter(word => word);

    const row = document.createElement("div");
    row.style.cssText = "display: flex; flex-wrap: wrap; gap: 0.5em; align-items: center; margin-top: 0.5em;";
    nameInput.after(row);

    function useName({ name, original }) {
        // Keep the original, and the username Danbooru suggested, as other names
        const others = words(otherNamesInput.value);
        for (const kept of [original, suggestedName]) {
            const known = others.some(other => other.toLowerCase() === kept.toLowerCase());
            if (kept && kept !== name && !known) others.push(kept);
        }
        otherNamesInput.value = others.join(" ");
        nameInput.value = name;
        showButtons();

        // Select the kanji that's left, to be typed over
        nameInput.focus();
        const kanji = KANJI.exec(name);
        if (kanji) nameInput.setSelectionRange(kanji.index, kanji.index + kanji[0].length);
    }

    function showButtons() {
        // The name comes last, so typing in it doesn't move the other buttons
        const typedName = words(nameInput.value).join("_");
        const romanised = [...words(otherNamesInput.value), typedName]
            .map(romanise)
            .filter(made => made)
            .filter((made, i, all) => all.findIndex(other => other.name === made.name) === i)
            // A name used from a button, with kanji left in it, isn't a new name
            .filter((made, _, all) => made.original !== typedName || !all.some(other => other.name === typedName));

        row.replaceChildren(...romanised.map(made => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "button-primary button-sm";
            button.textContent = made.chinese ? `${made.name} (Chinese)` : made.name;
            button.title = `From ${made.original}`;
            button.addEventListener("click", () => useName(made));
            return button;
        }));
        row.style.display = romanised.length === 0 ? "none" : "flex";
    }

    nameInput.addEventListener("input", showButtons);
    otherNamesInput.addEventListener("input", showButtons);
    showButtons();
})();
