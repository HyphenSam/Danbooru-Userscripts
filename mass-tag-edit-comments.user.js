// ==UserScript==
// @name         Mass Tag Edit (Comments)
// @namespace    masstageditcomments
// @version      1.0
// @description  Add or remove tags on selected posts from the comments page
// @author       HyphenSam
// @match        *://*.donmai.us/comments
// @match        *://*.donmai.us/comments?*
// @match        *://aibooru.online/comments
// @match        *://aibooru.online/comments?*
// @match        *://*.aibooru.online/comments
// @match        *://*.aibooru.online/comments?*
// @match        *://booru.allthefallen.moe/comments
// @match        *://booru.allthefallen.moe/comments?*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=donmai.us
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/mass-tag-edit-comments.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/mass-tag-edit-comments.user.js
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // Both the "group by comment" and "group by post" layouts wrap each post in a div.post
    const container = document.querySelector("#p-index-by-comment, #p-index-by-post");
    if (!container) return;
    const entries = Array.from(container.querySelectorAll("div.post[data-id]"));
    if (entries.length === 0) return;

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const csrfToken = document.querySelector("meta[name=csrf-token]")?.content;

    // Prefill with the first tag the current search excludes, e.g. "-real_world_location"
    const params = new URLSearchParams(location.search);
    const searchedTag = [params.get("search[post_tags_match]"), params.get("tags")]
        .flatMap(value => (value || "").trim().split(/\s+/))
        .find(tag => /^-[^-]/.test(tag) && !tag.includes(":"))
        ?.slice(1) || "";

    // Checkbox over each thumbnail
    for (const entry of entries) {
        const preview = entry.querySelector(".post-preview-container");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "mtec-checkbox";
        checkbox.style.cssText = "position: absolute; top: 4px; left: 4px; z-index: 1; width: 1.25em; height: 1.25em; margin: 0; cursor: pointer;";
        preview.style.position = "relative";
        preview.prepend(checkbox);
    }

    // Controls above the list
    const controls = document.createElement("div");
    controls.style.cssText = "display: flex; flex-wrap: wrap; gap: 0.5em; align-items: center; margin: 1em 0;";
    controls.innerHTML = `
        <b style="white-space: nowrap;">Mass tag edit:</b>
        <label style="white-space: nowrap;"><input type="checkbox" id="mtec-select-all"> Select all</label>
        <input type="text" id="mtec-tags" placeholder="tag -removed_tag" style="width: 20em;">
        <button type="button" class="button-primary button-sm" id="mtec-apply">Apply to selected</button>
        <span id="mtec-status"></span>
    `;
    container.before(controls);

    const selectAll = controls.querySelector("#mtec-select-all");
    const tagInput = controls.querySelector("#mtec-tags");
    const applyButton = controls.querySelector("#mtec-apply");
    const status = controls.querySelector("#mtec-status");
    tagInput.value = searchedTag;

    const selectedEntries = () => entries.filter(entry => entry.querySelector(".mtec-checkbox").checked);
    const updateCount = () => {
        const count = new Set(selectedEntries().map(entry => entry.dataset.id)).size;
        status.textContent = `${count} post(s) selected`;
    };

    selectAll.addEventListener("change", () => {
        for (const entry of entries) entry.querySelector(".mtec-checkbox").checked = selectAll.checked;
        updateCount();
    });
    container.addEventListener("change", (event) => {
        if (event.target.classList.contains("mtec-checkbox")) updateCount();
    });
    updateCount();

    async function updatePost(postId, tagString) {
        const body = new URLSearchParams();
        // An empty old_tag_string makes Danbooru apply only these changes on top of the post's current tags
        body.set("post[old_tag_string]", "");
        body.set("post[tag_string]", tagString);

        for (let attempt = 0; attempt < 5; attempt++) {
            const resp = await fetch(`/posts/${postId}.json`, {
                method: "PUT",
                headers: { "X-CSRF-Token": csrfToken },
                body,
            });
            if (resp.status !== 429) return resp;
            await sleep(5000);
        }
        throw new Error("Rate limited");
    }

    async function apply() {
        const tagString = tagInput.value.trim().toLowerCase().split(/\s+/).join(" ");
        if (!tagString) return alert("Enter at least one tag.");

        // The same post can show up once per comment, so group entries by post
        const posts = new Map();
        for (const entry of selectedEntries()) {
            const id = entry.dataset.id;
            posts.set(id, [...(posts.get(id) || []), entry]);
        }
        if (posts.size === 0) return alert("No posts selected.");

        if (!confirm(`Apply "${tagString}" to ${posts.size} post(s)?`)) return;

        applyButton.disabled = true;
        let done = 0, failed = 0;

        for (const [postId, postEntries] of posts) {
            let ok = false;
            try {
                const resp = await updatePost(postId, tagString);
                ok = resp.ok;
                if (!ok) console.error(`Mass Tag Edit: post #${postId} failed`, resp.status, await resp.text());
            } catch (e) {
                console.error(`Mass Tag Edit: post #${postId} failed`, e);
            }

            ok ? done++ : failed++;
            for (const entry of postEntries) {
                entry.style.opacity = ok ? "0.4" : "";
                entry.style.outline = ok ? "" : "2px solid red";
                entry.querySelector(".mtec-checkbox").checked = !ok;
            }
            status.textContent = `Applying: ${done + failed}/${posts.size} (${failed} failed)`;
            await sleep(250);
        }

        applyButton.disabled = false;
        selectAll.checked = false;
        status.textContent = `Finished: ${done} succeeded, ${failed} failed`;
    }

    applyButton.addEventListener("click", apply);
})();
