// ==UserScript==
// @name         XHS Blocklist
// @namespace    xhs-local-filter
// @version      1.0.0
// @description  Hide Xiaohongshu (rednote) notes from blocked users.
// @author       HyphenSam
// @match        https://www.xiaohongshu.com/*
// @match        https://www.rednote.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/xhs-blocklist.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/xhs-blocklist.user.js
// ==/UserScript==

(() => {
    'use strict';

    const KEYS = {
        users: 'xhsFilter_blockedUsers_v1',
        showButtons: 'xhsFilter_showButtons_v1',
    };

    let blockedUsers; // userId -> name or note
    let showButtons;
    let enabled = true;

    // ------------------------------------------------------------
    // Filtering
    //
    // Done in CSS only. XHS signs its requests inside its own fetch/XHR
    // wrappers, so this script leaves those alone.
    // ------------------------------------------------------------

    const style = document.createElement('style');
    style.textContent = `
        [data-xhb-no-buttons] .xhb-btn { display: none !important; }

        .xhb-btn {
            border: 0; cursor: pointer; font: 600 14px/18px sans-serif; vertical-align: middle;
            color: #fff; background: #d94b4b; white-space: nowrap;
            margin-left: 8px; padding: 7px 16px; border-radius: 999px;
        }
        :has(> .xhb-btn) { white-space: nowrap; }
        .xhb-btn:hover { filter: brightness(1.1); }
        .xhb-btn.xhb-on { background: #666; }

        .xhb-dialog {
            color-scheme: light dark; background: Canvas; color: CanvasText; margin: auto;
            border: 1px solid #888; border-radius: 8px; padding: 16px;
            width: min(520px, calc(100vw - 32px)); font: 13px sans-serif;
        }
        .xhb-dialog label { display: block; font-weight: 600; margin: 8px 0 4px; }
        .xhb-dialog textarea {
            width: 100%; box-sizing: border-box; height: 240px; font: 13px monospace;
            background: Field; color: FieldText; border: 1px solid #888;
        }
        .xhb-dialog p { margin: 0 0 4px; opacity: 0.7; }
        .xhb-dialog .xhb-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
        .xhb-dialog .xhb-actions button {
            border: 1px solid #888; border-radius: 999px; padding: 6px 18px;
            font: 600 13px sans-serif; cursor: pointer; background: transparent; color: inherit;
        }
        .xhb-dialog .xhb-actions .xhb-save { background: #ff2442; border-color: #ff2442; color: #fff; }
    `;
    const filterStyle = document.createElement('style');
    document.documentElement.append(style, filterStyle);

    // XHS positions each card from the measured height of the ones before it,
    // and falls back to the old height if a card measures 0, so collapse
    // blocked cards to 1px instead of using display: none.
    function applyFilter() {
        const links = Object.keys(blockedUsers).map(id => `[href*="/user/profile/${id}"]`);
        filterStyle.textContent = enabled && links.length > 0
            ? `.note-item:has(a:is(${links.join(',')})) {
                height: 1px !important; min-height: 0 !important; padding: 0 !important;
                overflow: hidden !important; visibility: hidden !important;
            }`
            : '';

        // XHS only moves cards it has already placed when the column width
        // changes. If this stops working, blocked cards leave gaps until the
        // page is reloaded.
        const columnWidth = unsafeWindow.__INITIAL_STATE__?.layout?.columnWidth;
        if (columnWidth?.value) columnWidth.value += 0.01;
    }

    function load() {
        blockedUsers = GM_getValue(KEYS.users, {});
        showButtons = GM_getValue(KEYS.showButtons, true);
        document.documentElement.toggleAttribute('data-xhb-no-buttons', !showButtons);
        applyFilter();
        scheduleScan();
    }

    function save() {
        GM_setValue(KEYS.users, blockedUsers);
        applyFilter();
        scheduleScan();
    }

    // ------------------------------------------------------------
    // "Block" button next to every Follow button
    // (profiles, notes, user search results)
    // ------------------------------------------------------------

    const getUserIdFromHref = href => href?.match(/\/user\/profile\/([0-9a-f]{24})/)?.[1];

    function getUser(follow) {
        for (let el = follow.parentElement, i = 0; el && i < 5; el = el.parentElement, i++) {
            // User search results are one big link with the button inside it.
            const root = el.closest('a') ?? el;
            // Profile headers don't link to the profile, but the page URL does.
            const href = root.matches('.user-info')
                ? location.pathname
                : (root.closest('a') ?? root.querySelector('a[href*="/user/profile/"]'))?.getAttribute('href');
            const id = getUserIdFromHref(href);
            if (id) return { id, name: root.querySelector('.user-name, .username, .name')?.textContent.trim() ?? '' };
        }
        return null;
    }

    function addButtons() {
        for (const follow of document.querySelectorAll('.follow-button')) {
            let button = follow.parentElement.querySelector(':scope > .xhb-btn');
            const user = getUser(follow);
            if (!user) {
                button?.remove();
                continue;
            }

            if (!button) {
                button = document.createElement('button');
                button.type = 'button';
                button.className = 'xhb-btn';
                button.addEventListener('click', event => {
                    event.preventDefault();
                    event.stopPropagation();
                    const { userId, userName } = event.currentTarget.dataset;
                    // Other tabs may have changed the list since this one loaded it.
                    blockedUsers = GM_getValue(KEYS.users, {});
                    if (userId in blockedUsers) {
                        delete blockedUsers[userId];
                    } else {
                        blockedUsers[userId] = userName;
                    }
                    save();
                });
                follow.after(button);
            }

            // XHS reuses the Follow button when moving between users.
            button.dataset.userId = user.id;
            button.dataset.userName = user.name;
            const on = user.id in blockedUsers;
            const label = on ? 'Unblock' : 'Block';
            if (button.textContent !== label) button.textContent = label;
            button.classList.toggle('xhb-on', on);
        }
    }

    let scanQueued = false;

    function scheduleScan() {
        if (scanQueued || !document.body) return;
        scanQueued = true;
        requestAnimationFrame(() => {
            scanQueued = false;
            addButtons();
        });
    }

    function start() {
        new MutationObserver(scheduleScan).observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['href'],
        });
        scheduleScan();
    }

    load();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
        start();
    }

    if (typeof GM_addValueChangeListener === 'function') {
        for (const key of Object.values(KEYS)) {
            GM_addValueChangeListener(key, (_key, _old, _new, remote) => {
                if (remote) load();
            });
        }
    }

    // ------------------------------------------------------------
    // Menu: manage blocklist
    // ------------------------------------------------------------

    function openManager() {
        const dialog = document.createElement('dialog');
        dialog.className = 'xhb-dialog';
        dialog.innerHTML = `
            <label>Blocked users</label>
            <p>One per line: a user ID or profile URL. Anything after it is a note.</p>
            <textarea spellcheck="false"></textarea>
            <div class="xhb-actions">
                <button type="button" class="xhb-cancel">Cancel</button>
                <button type="button" class="xhb-save">Save</button>
            </div>
        `;

        const usersBox = dialog.querySelector('textarea');
        usersBox.value = Object.entries(blockedUsers)
            .map(([id, name]) => `${id}  ${name}`.trim())
            .join('\n');

        dialog.querySelector('.xhb-cancel').onclick = () => dialog.close();
        dialog.querySelector('.xhb-save').onclick = () => {
            blockedUsers = Object.fromEntries(
                usersBox.value
                    .split('\n')
                    .map(line => line.match(/^\s*(?:\S*\/user\/profile\/)?([0-9a-f]{24})(?![0-9a-z])\S*\s*(.*)$/))
                    .filter(Boolean)
                    .map(([, id, note]) => [id, note.trim() || blockedUsers[id] || ''])
            );
            save();
            dialog.close();
        };
        dialog.addEventListener('close', () => dialog.remove());

        document.body.append(dialog);
        dialog.showModal();
    }

    GM_registerMenuCommand('Manage blocklist', openManager);

    GM_registerMenuCommand('Toggle block buttons', () => {
        GM_setValue(KEYS.showButtons, !showButtons);
        load();
    });

    GM_registerMenuCommand('Toggle filtering for this tab', () => {
        enabled = !enabled;
        applyFilter();
    });
})();
