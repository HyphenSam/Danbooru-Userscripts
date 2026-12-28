# Danbooru-Userscripts
Userscripts I've made for Danbooru.

## Installation

- Install [Violentmonkey](https://violentmonkey.github.io) _or_ [Tampermonkey](https://tampermonkey.net/) browser extension.
- Download the script.
- An installation prompt will appear. Accept the installation.

## Scripts

### Quick detailed rejection

Adds button in the modqueue to quickly add a detailed rejection message to a post. Also works on the post page itself.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/quick_detailed_rejection.user.js)

<details>
<summary>Screenshots</summary>

![alt text](asset/quick-detailed-rejection-1.png)

![alt text](asset/quick-detailed-rejection-2.png)

</details>

### Skip All (Modqueue) (Modified)

A modified version of iodoff's userscript that skips all current posts in the modqueue. This version now works properly on pages with a large amount of posts by adding a delay between each skip.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/skip_all_modqueue_modified.user.js)

![Skip all button](asset/skip-all-screenshot.png)

### AI Check (Modified)

A modified version of waterflame's [userscript](https://danbooru.donmai.us/forum_posts/328734) that checks an artist's existing posts on the upload page. Shows red if any post is tagged `ai-generated`, orange or yellow depending on how many posts are deleted, and green otherwise.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/ai-check.user.js)

### Pixiv Blocklist

Hides Pixiv artworks from blocked users or with blocked tags. Adds a "Block" button next to Follow buttons and a "Block tag" button to tag popups. Manage the blocklist or toggle filtering for the current tab from the userscript menu.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/pixiv-blocklist.user.js)

<details>
<summary>Screenshots</summary>

![Profile block](asset/pixiv-blocklist-screenshot-1.png)
![Tag block](asset/pixiv-blocklist-screenshot-2.png)

![Userscript manager](asset/pixiv-blocklist-screenshot-3.png)

![Block settings](asset/pixiv-blocklist-screenshot-4.png)

</details>

### XHS Blocklist

Hides Xiaohongshu (rednote) notes from blocked users in the home feed, search results and profiles. Adds a "Block" button next to Follow buttons. Manage the blocklist or toggle filtering for the current tab from the userscript menu. The blocklist is only stored in the userscript and doesn't use the site's own block feature.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/xhs-blocklist.user.js)

### Booru Tag Parser

A refactor of JetBoom's [boorutagparser](https://github.com/JetBoom/boorutagparser/). Copies the current post's tags and rating to the clipboard on most boorus and nhentai, ready to import into Hydrus or another booru. Copy tags from the userscript menu or with a shortcut (`]` by default). Change the shortcut and other options from the userscript menu.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/booru-tag-parser.user.js)
### Mass Tag Edit (Post Versions)

Adds checkboxes to the post history page (`/post_versions`) to add or remove a single tag on the selected posts, leaving every other tag alone. Useful for undoing one bad tag from a user's edits without undoing the rest of each edit. The tag box is prefilled from the current search.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/mass-tag-edit.user.js)

### Mass Tag Edit (Comments)

Adds checkboxes to the comments page (`/comments`) to add or remove tags on the selected posts, leaving every other tag alone. Enter one or more tags, prefixing a tag with `-` to remove it. The tag box is prefilled with the first tag the current search excludes, so searching for `-real_world_location` prefills `real_world_location`.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/mass-tag-edit-comments.user.js)

### Blacklist 2

An adopted version of hdk5's Blacklist 2. Extends Danbooru's blacklist with most of the search syntax: `and`/`or`, `-` and `~`, parentheses, wildcards and the `rating`, `score`, `tagcount`, `uploaderid`, `status`, `has`, `is` and `vote` metatags. Ranges work like in searches (`score:<5`, `score:5..10`, `score:5,7..9`, `tagcount:>=30`). `vote` only works where vote buttons are shown.

Example rules:

```
(blonde_hair blue_eyes) or (red_hair green_eyes)
*_(cosplay) -is:sfw
tagcount:<5 score:<0
```

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/blacklist-2.user.js)

### Danbooru Year Resume

A modified version of medamayaki's userscript that shows a slideshow summary of the posts you uploaded this year: total and deleted uploads, top copyrights, characters and artists, your most upvoted post, rating and hair colour breakdowns, and a summary card you can download as an image. Adds a "Resume" link to the main menu in December and January.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/danbooru-year-resume.user.js)

### Romanise Artist

Adds buttons to the new artist page (`/artists/new`) that offer each Japanese, Chinese or Korean name in Latin letters. Clicking one puts it in the name box, and keeps the original and the suggested username as other names.

- Kana follows [howto:romanize](https://danbooru.donmai.us/wiki_pages/howto:romanize), Korean the Revised Romanisation, and Chinese is pinyin without accents.
- Kanji next to kana is left for you to fill in, since the reading of a name can't be known from its characters: `三笠える` gives `三笠_eru`, with the kanji selected to type over.
- A name in Chinese characters alone is read as Chinese and its button says so. It may still be a Japanese name.

[Install](https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/romanise-artist.user.js)

## Development

Run `npm install` once after cloning. It installs Biome and sets `core.hooksPath` so the pre-commit hook in `.githooks` runs. The hook lints staged files with Biome, showing errors only, and checks every userscript's metadata: `@updateURL` and `@downloadURL` must point at this repo, and a changed script needs a new `@version`, or userscript managers won't offer the update.

- `npm run lint` lints everything and checks the metadata of staged scripts.
- `npm test` tests the metadata check.
