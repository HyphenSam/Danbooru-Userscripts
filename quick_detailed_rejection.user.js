// ==UserScript==
// @name         Danbooru - Quick Detailed Rejection
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  Adds a detailed rejection button to modqueue
// @author       HyphenSam
// @match        *://*.donmai.us/modqueue*
// @match        *://*.donmai.us/posts*
// @grant        none
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/quick_detailed_rejection.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/quick_detailed_rejection.user.js
// ==/UserScript==

(function() {
    'use strict';

    const BUTTON_TEXT = "Message";
    const BUTTON_CLASS = "button-outline-danger button-xs";

    function addDisinterestButtons() {
        // Newer layouts drop the class, so also match the link by URL. After a
        // rejection the links point at the disapproval's edit page instead.
        const hiddenLinks = document.querySelectorAll(
            'a.detailed-rejection-link:not([data-disinterest-btn-added]), ' +
            'a[href*="/post_disapprovals/new"]:not([data-disinterest-btn-added]), ' +
            'a[href*="/post_disapprovals/"][href*="/edit"]:not([data-disinterest-btn-added])'
        );

        hiddenLinks.forEach(link => {
            link.setAttribute('data-disinterest-btn-added', 'true');

            const container = link.closest('.flex.flex-wrap.gap-1');

            // Several edit links can share a row, so add only one button per row
            if (container && !container.querySelector('[data-disinterest-btn]')) {
                const newBtn = document.createElement('a');
                newBtn.setAttribute('data-disinterest-btn', 'true');
                newBtn.className = BUTTON_CLASS;
                newBtn.textContent = BUTTON_TEXT;
                newBtn.href = "javascript:void(0)";
                //newBtn.style.marginLeft = "2px";
                newBtn.title = "Open Detailed Rejection";

                newBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    link.click();
                    waitForDialogAndFocus();
                });

                container.appendChild(newBtn);
            }
        });
    }

    function waitForDialogAndFocus() {
        let attempts = 0;
        const maxAttempts = 40; // Stop after 2 seconds

        const intervalId = setInterval(() => {
            attempts++;
            const messageBox = document.getElementById('post_disapproval_message');

            if (messageBox) {
                clearInterval(intervalId);
                messageBox.focus();
            }

            if (attempts >= maxAttempts) {
                clearInterval(intervalId);
            }
        }, 50);
    }

    addDisinterestButtons();

    const observer = new MutationObserver((mutations) => {
        addDisinterestButtons();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

})();
