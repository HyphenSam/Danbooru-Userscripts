// ==UserScript==
// @name         Mass Tag Edit (Post Versions)
// @namespace    masstagedit
// @version      1.0
// @description  Add or remove a single tag on selected posts from the post versions page
// @author       HyphenSam
// @match        *://*.donmai.us/post_versions
// @match        *://*.donmai.us/post_versions?*
// @match        *://aibooru.online/post_versions*
// @match        *://*.aibooru.online/post_versions*
// @match        *://booru.allthefallen.moe/post_versions*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=donmai.us
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/mass-tag-edit.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/mass-tag-edit.user.js
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const table = document.querySelector("#post-versions-table");
    if (!table) return;

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const csrfToken = document.querySelector("meta[name=csrf-token]")?.content;

    // Prefill the tag from the current search
    const params = new URLSearchParams(location.search);
    const searchedTag = ["added_tags_include_all", "removed_tags_include_all", "changed_tags"]
        .map(key => (params.get(`search[${key}]`) || "").trim().split(/\s+/)[0])
        .find(tag => tag) || "";

    // Checkbox column. Danbooru's own checkboxes are builder-only and disabled on version 1 rows, so add our own.
    const headerCell = document.createElement("th");
    headerCell.width = "1%";
    const selectAll = document.createElement("input");
    selectAll.type = "checkbox";
    selectAll.title = "Select all";
    headerCell.append(selectAll);
    table.querySelector("thead tr").prepend(headerCell);

    const rows = Array.from(table.querySelectorAll("tbody tr"));
    for (const row of rows) {
        const cell = document.createElement("td");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "mte-checkbox";
        cell.append(checkbox);
        row.prepend(cell);
    }

    // Controls above the table
    const controls = document.createElement("div");
    controls.style.cssText = "display: flex; flex-wrap: wrap; gap: 0.5em; align-items: center; margin: 1em 0;";
    controls.innerHTML = `
        <b style="white-space: nowrap;">Mass tag edit:</b>
        <input type="text" id="mte-tag" placeholder="tag" style="width: 20em;">
        <button type="button" class="button-primary button-sm" id="mte-remove">Remove from selected</button>
        <button type="button" class="button-primary button-sm" id="mte-add">Add to selected</button>
        <span id="mte-status"></span>
    `;
    table.before(controls);

    const tagInput = controls.querySelector("#mte-tag");
    const removeButton = controls.querySelector("#mte-remove");
    const addButton = controls.querySelector("#mte-add");
    const status = controls.querySelector("#mte-status");
    tagInput.value = searchedTag;

    const selectedRows = () => rows.filter(row => row.querySelector(".mte-checkbox").checked);
    const updateCount = () => {
        const count = new Set(selectedRows().map(row => row.dataset.postId)).size;
        status.textContent = `${count} post(s) selected`;
    };

    selectAll.addEventListener("change", () => {
        for (const row of rows) row.querySelector(".mte-checkbox").checked = selectAll.checked;
        updateCount();
    });
    table.addEventListener("change", (event) => {
        if (event.target.classList.contains("mte-checkbox")) updateCount();
    });
    updateCount();

    async function updatePost(postId, tagString) {
        const body = new URLSearchParams();
        // An empty old_tag_string makes Danbooru apply only this change on top of the post's current tags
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

    async function run(mode) {
        const tag = tagInput.value.trim().toLowerCase().replace(/\s+/g, "_");
        if (!tag || tag.startsWith("-")) return alert("Enter a single tag.");

        // Several versions can belong to the same post, so group rows by post
        const posts = new Map();
        for (const row of selectedRows()) {
            const id = row.dataset.postId;
            posts.set(id, [...(posts.get(id) || []), row]);
        }
        if (posts.size === 0) return alert("No posts selected.");

        const verb = mode === "remove" ? "Remove" : "Add";
        if (!confirm(`${verb} "${tag}" ${mode === "remove" ? "from" : "to"} ${posts.size} post(s)?`)) return;

        removeButton.disabled = addButton.disabled = true;
        const tagString = mode === "remove" ? `-${tag}` : tag;
        let done = 0, failed = 0;

        for (const [postId, postRows] of posts) {
            let ok = false;
            try {
                const resp = await updatePost(postId, tagString);
                ok = resp.ok;
                if (!ok) console.error(`Mass Tag Edit: post #${postId} failed`, resp.status, await resp.text());
            } catch (e) {
                console.error(`Mass Tag Edit: post #${postId} failed`, e);
            }

            ok ? done++ : failed++;
            for (const row of postRows) {
                row.style.opacity = ok ? "0.4" : "";
                row.style.outline = ok ? "" : "2px solid red";
                row.querySelector(".mte-checkbox").checked = !ok;
            }
            status.textContent = `${verb}: ${done + failed}/${posts.size} (${failed} failed)`;
            await sleep(250);
        }

        removeButton.disabled = addButton.disabled = false;
        selectAll.checked = false;
        status.textContent = `${verb} finished: ${done} succeeded, ${failed} failed`;
    }

    removeButton.addEventListener("click", () => run("remove"));
    addButton.addEventListener("click", () => run("add"));
})();
