// ==UserScript==
// @name         Danbooru - Blacklist 2
// @namespace    blacklist2
// @version      1.2
// @description  Extends Danbooru's blacklist with search syntax: and/or, parentheses, wildcards and metatags
// @author       hdk5 & HyphenSam
// @match        *://*.donmai.us/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=donmai.us
// @updateURL    https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/blacklist-2.user.js
// @downloadURL  https://raw.githubusercontent.com/HyphenSam/Danbooru-Userscripts/master/blacklist-2.user.js
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    if (!window.Danbooru?.Blacklist) return;

    const splitWords = (string) => (string ?? "").split(" ").filter(Boolean);

    // Numeric ranges used by metatag values, e.g. score:<5, tagcount:10..20, uploaderid:1,2,3

    class Range {
        static parse(string) {
            for (const type of RANGE_TYPES) {
                const range = type.parse(string);
                if (range !== null) return range;
            }
            return null;
        }

        static parseValue(string) {
            return Number.parseInt(string);
        }
    }

    // "1,2,3" or "1 2 3"
    class RangeList extends Range {
        constructor(ranges) {
            super();
            this.ranges = ranges;
        }

        static parse(string) {
            if (!/[, ]/.test(string)) return null;

            const ranges = [];
            for (const part of string.split(/[, ]+/)) {
                const range = Range.parse(part);
                if (range === null) return null;
                ranges.push(range);
            }
            return new this(ranges);
        }

        includes(value) {
            return this.ranges.some(range => range.includes(value));
        }
    }

    // "1...5" (5 excluded)
    class ExclusiveRange extends Range {
        static REGEX = /^(.+?)\.\.\.(.+)/;

        constructor(start, end) {
            super();
            this.start = start;
            this.end = end;
        }

        static parse(string) {
            const match = this.REGEX.exec(string);
            return match === null ? null : new this(this.parseValue(match[1]), this.parseValue(match[2]));
        }

        includes(value) {
            return this.start <= value && value < this.end;
        }
    }

    // "1..5" (5 included)
    class InclusiveRange extends ExclusiveRange {
        static REGEX = /^(.+?)\.\.(.+)/;

        includes(value) {
            return this.start <= value && value <= this.end;
        }
    }

    // ">5"
    class GreaterThan extends Range {
        static REGEX = /^>(.+)/;

        constructor(value) {
            super();
            this.value = value;
        }

        static parse(string) {
            const match = this.REGEX.exec(string);
            // Some regexes have two alternative capture groups, take whichever one matched.
            return match === null ? null : new this(this.parseValue(match.filter(Boolean)[1]));
        }

        includes(value) {
            return value > this.value;
        }
    }

    // "<5"
    class LessThan extends GreaterThan {
        static REGEX = /^<(.+)/;

        includes(value) {
            return value < this.value;
        }
    }

    // ">=5" or "5.."
    class GreaterOrEqual extends GreaterThan {
        static REGEX = /^(?:>=(.+)|(.+)\.\.$)/;

        includes(value) {
            return value >= this.value;
        }
    }

    // "<=5" or "..5"
    class LessOrEqual extends GreaterThan {
        static REGEX = /^(?:<=(.+)|\.\.(.+))/;

        includes(value) {
            return value <= this.value;
        }
    }

    class AnyValue extends Range {
        static parse(string) {
            return string === "any" ? new this() : null;
        }

        includes(value) {
            return !Number.isNaN(value);
        }
    }

    class NoneValue extends Range {
        static parse(string) {
            return string === "none" ? new this() : null;
        }

        includes(value) {
            return Number.isNaN(value);
        }
    }

    // "5"
    class ExactValue extends Range {
        constructor(value) {
            super();
            this.value = value;
        }

        static parse(string) {
            return new this(this.parseValue(string));
        }

        includes(value) {
            return value === this.value;
        }
    }

    // Order matters: "<=" must be tried before "<", "..." before "..", and ExactValue always matches.
    const RANGE_TYPES = [
        RangeList, ExclusiveRange, InclusiveRange, LessOrEqual, LessThan,
        GreaterOrEqual, GreaterThan, AnyValue, NoneValue, ExactValue,
    ];

    const matchRange = (string, number) => Range.parse(string)?.includes(number) ?? false;

    // The post data the rules match against, read from a post's DOM element.

    class PostData {
        constructor(element) {
            const flags = splitWords(element.dataset.flags);

            this.element = element;
            this.tags = splitWords(element.dataset.tags).map(tag => tag.toLowerCase());
            this.score = Number.parseInt(element.dataset.score);
            this.rating = element.dataset.rating;
            this.uploaderId = Number.parseInt(element.dataset.uploaderId);
            this.isPending = flags.includes("pending");
            this.isFlagged = flags.includes("flagged");
            this.isDeleted = flags.includes("deleted");
            this.isBanned = flags.includes("banned");
            this.isActive = !(this.isPending || this.isFlagged || this.isDeleted);
            this.hasParent = element.classList.contains("post-status-has-parent");
            this.hasChildren = element.classList.contains("post-status-has-children");
        }

        // 1 if upvoted, -1 if downvoted, 0 if not voted, null if the vote buttons aren't on the page.
        get vote() {
            const votes = this.element.querySelector(".post-preview-score") ?? document.querySelector("#post-info-score");
            if (votes === null) return null;
            if (votes.querySelector(".post-upvote-link.post-unvote-link")) return 1;
            if (votes.querySelector(".post-downvote-link.post-unvote-link")) return -1;
            return 0;
        }
    }

    // Each metatag takes its value string and the post, and returns whether the post matches.
    const METATAGS = {
        score: (value, post) => matchRange(value, post.score),
        tagcount: (value, post) => matchRange(value, post.tags.length),
        uploaderid: (value, post) => matchRange(value, post.uploaderId),
        rating: (value, post) => value.split(",").map(rating => rating.charAt(0)).includes(post.rating),

        status: (value, post) => {
            switch (value) {
                case "pending": return post.isPending;
                case "flagged": return post.isFlagged;
                case "deleted": return post.isDeleted;
                case "banned": return post.isBanned;
                case "active": return post.isActive;
                default: return false;
            }
        },

        has: (value, post) => {
            switch (value) {
                case "parent": return post.hasParent;
                case "child":
                case "children": return post.hasChildren;
                default: return false;
            }
        },

        is: (value, post) => {
            switch (value) {
                case "parent": return post.hasChildren;
                case "child": return post.hasParent;
                case "general":
                case "sensitive":
                case "questionable":
                case "explicit": return METATAGS.rating(value, post);
                case "safe": return METATAGS.rating("s", post);
                case "nsfw": return METATAGS.rating("q,e", post);
                case "sfw": return METATAGS.rating("g,s", post);
                default: return METATAGS.status(value, post);
            }
        },

        vote: (value, post) => {
            const vote = post.vote;
            return vote !== null && matchRange(value, vote);
        },
    };

    // Syntax tree nodes for a parsed rule.

    class Node {
        simplify() {
            return this;
        }
    }

    class True extends Node {
        match() {
            return true;
        }
    }

    class False extends Node {
        match() {
            return false;
        }
    }

    class And extends Node {
        constructor(left, right) {
            super();
            this.left = left;
            this.right = right;
        }

        match(post) {
            return this.left.match(post) && this.right.match(post);
        }

        simplify() {
            const left = this.left.simplify();
            const right = this.right.simplify();

            if (left instanceof False || right instanceof False) return new False();
            if (left instanceof True) return right;
            if (right instanceof True) return left;
            if (left instanceof And) return new And(left.left, new And(left.right, right).simplify());
            return new And(left, right);
        }
    }

    class Or extends Node {
        constructor(left, right) {
            super();
            this.left = left;
            this.right = right;
        }

        match(post) {
            return this.left.match(post) || this.right.match(post);
        }

        simplify() {
            const left = this.left.simplify();
            const right = this.right.simplify();

            if (left instanceof True || right instanceof True) return new True();
            if (left instanceof False) return right;
            if (right instanceof False) return left;
            if (left instanceof Or) return new Or(left.left, new Or(left.right, right).simplify());
            return new Or(left, right);
        }
    }

    class Not extends Node {
        constructor(node) {
            super();
            this.node = node;
        }

        match(post) {
            return !this.node.match(post);
        }

        simplify() {
            const node = this.node.simplify();

            if (node instanceof True) return new False();
            if (node instanceof False) return new True();
            if (node instanceof Not) return node.node;
            return new Not(node);
        }
    }

    class Tag extends Node {
        constructor(tag) {
            super();
            this.tag = tag.toLowerCase();
        }

        match(post) {
            return post.tags.includes(this.tag);
        }
    }

    class Wildcard extends Node {
        constructor(pattern) {
            super();
            const escaped = pattern.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&").replace(/\\\*/g, ".*");
            this.regex = new RegExp(`^${escaped}$`, "i");
        }

        match(post) {
            return post.tags.some(tag => this.regex.test(tag));
        }
    }

    class Metatag extends Node {
        constructor(name, value) {
            super();
            this.name = name.toLowerCase();
            this.value = value;
        }

        match(post) {
            return METATAGS[this.name]?.(this.value, post) ?? false;
        }
    }

    // Reads a rule string left to right. `depth` counts the currently open parentheses.
    class Scanner {
        constructor(source) {
            this.source = source;
            this.position = 0;
            this.depth = 0;
        }

        eos() {
            return this.position >= this.source.length;
        }

        // Consume and return the text matching `regex` at the current position, or null if it doesn't match there.
        accept(regex) {
            const match = regex.exec(this.source.slice(this.position));
            if (match === null || match.index !== 0) return null;

            this.position += match[0].length;
            return match[0];
        }

        rewind(count = 1) {
            this.position = Math.max(0, this.position - count);
        }

        // Run `parse`, restoring the scanner's state if it fails (returns null).
        backtrack(parse) {
            if (this.eos()) return null;

            const { position, depth } = this;
            const result = parse();
            if (result === null) {
                this.position = position;
                this.depth = depth;
            }
            return result;
        }

        zeroOrMore(parse) {
            const results = [];
            let result;
            // biome-ignore lint/suspicious/noAssignInExpressions: assign-and-test loop
            while ((result = this.backtrack(parse)) !== null) {
                results.push(result);
            }
            return results;
        }

        oneOf(parsers) {
            for (const parse of parsers) {
                const result = this.backtrack(parse);
                if (result !== null) return result;
            }
            return null;
        }
    }

    // Recursive descent parser for Danbooru's search syntax. A rule that fails to parse matches nothing.
    class RuleParser {
        static PERMITTED_UNBALANCED_TAGS = [":)", ":(", ";)", ";(", ">:)", ">:("];

        constructor(source, metatags) {
            this.scanner = new Scanner(source);
            this.metatagRegex = new RegExp(`^(${metatags.join("|")}):`, "i");
        }

        static parse(source, metatags) {
            return new RuleParser(source, metatags).parse();
        }

        parse() {
            const ast = this.root();
            if (!this.scanner.eos() || this.scanner.depth !== 0) return new False();
            return ast.simplify();
        }

        root() {
            const clauses = this.scanner.zeroOrMore(() => this.orClause());
            this.space();
            return clauses.reduce((ast, clause) => new And(ast, clause), new True());
        }

        orClause() {
            const left = this.andClause();
            if (left === null) return null;

            this.space();
            if (this.scanner.accept(/or +/i) !== null) {
                const right = this.orClause();
                return right === null ? null : new Or(left, right);
            }
            return left;
        }

        andClause() {
            const left = this.factorList();
            if (left === null) return null;

            this.space();
            if (this.scanner.accept(/and +/i) !== null) {
                const right = this.andClause();
                return right === null ? null : new And(left, right);
            }
            return left;
        }

        // A run of space-separated terms: plain terms are all required, "-" terms are excluded,
        // and at least one "~" term must match if any are present.
        factorList() {
            const factors = this.scanner.zeroOrMore(() => this.factor());
            if (factors.length === 0) return null;

            let required = new True();
            let optional = new False();
            for (const { type, ast } of factors) {
                if (type === "optional") {
                    optional = new Or(optional, ast);
                } else if (type === "exclude") {
                    required = new And(required, new Not(ast));
                } else {
                    required = new And(required, ast);
                }
            }

            if (optional instanceof Or) {
                required = new And(required, optional);
            }
            return required;
        }

        factor() {
            this.space();

            let type = "include";
            if (this.scanner.accept(/-/) !== null) {
                type = "exclude";
            } else if (this.scanner.accept(/~/) !== null) {
                type = "optional";
            }

            const ast = this.expr();
            return ast === null ? null : { type, ast };
        }

        expr() {
            this.space();

            if (this.scanner.accept(/\(/) !== null) {
                this.scanner.depth++;
                const ast = this.orClause();
                if (ast === null || this.scanner.accept(/\)/) === null) return null;
                this.scanner.depth--;
                return ast;
            }
            return this.term();
        }

        term() {
            return this.scanner.oneOf([() => this.tag(), () => this.metatag(), () => this.wildcard()]);
        }

        metatag() {
            const name = this.scanner.accept(this.metatagRegex);
            if (name === null) return null;

            const value = this.quotedString();
            return value === null ? null : new Metatag(name.slice(0, -1), value);
        }

        quotedString() {
            if (this.scanner.accept(/"/) !== null) {
                const string = this.scanner.accept(/([^"\\]|\\")*/).replaceAll('\\"', '"');
                return this.scanner.accept(/"/) === null ? null : string;
            }

            if (this.scanner.accept(/'/) !== null) {
                const string = this.scanner.accept(/([^'\\]|\\')*/).replaceAll("\\'", "'");
                return this.scanner.accept(/'/) === null ? null : string;
            }

            return this.string(/[^ ]*/);
        }

        wildcard() {
            const string = this.string(/(?=[^ ]*\*)[^ )~-][^ ]*/, true);
            if (string === null || this.metatagRegex.test(string)) return null;

            this.space();
            return new Wildcard(string);
        }

        tag() {
            const string = this.string(/[^ )~-][^ ]*/, true);
            if (string === null) return null;
            if (["and", "or"].includes(string.toLowerCase()) || string.includes("*") || this.metatagRegex.test(string)) return null;

            this.space();
            return new Tag(string);
        }

        // Accept a string, giving back trailing ")" that close open parentheses rather than belong to the tag.
        string(regex, checkBalance = false) {
            let string = this.scanner.accept(regex);
            if (string === null) return null;

            let depth = this.scanner.depth;
            while (depth-- > 0 && string.endsWith(")") &&
                (!checkBalance || (!hasBalancedParens(string) && !RuleParser.PERMITTED_UNBALANCED_TAGS.includes(string)))) {
                string = string.slice(0, -1);
                this.scanner.rewind();
            }
            return string;
        }

        space() {
            return this.scanner.accept(/ */);
        }
    }

    function hasBalancedParens(string) {
        let open = 0;
        for (const char of string) {
            if (char === "(") {
                open++;
            } else if (char === ")" && --open < 0) {
                return false;
            }
        }
        return open === 0;
    }

    // Hook into Danbooru's blacklist.

    class Rule extends Danbooru.Blacklist.Rule {
        constructor(blacklist, string) {
            super(blacklist, string);
            this.ast = RuleParser.parse(string, Object.keys(METATAGS));
        }

        match(post) {
            return this.ast.match(new PostData(post.post));
        }
    }

    class Blacklist extends Danbooru.Blacklist {
        initialize(rules) {
            // Let Danbooru set up its settings and storage, then swap its rules for ours and apply them again.
            // Danbooru creates its rules with its own Rule class inside initialize(), so they can't be swapped beforehand.
            super.initialize(rules);
            this.rules = rules.map(rule => new Rule(this, rule));
            this.apply();
        }
    }

    Danbooru.Blacklist = Blacklist;
})();
