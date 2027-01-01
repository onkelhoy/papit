import { describe, it } from "node:test";
import assert from "node:assert";
import { Document } from "@papit/html";

function tree(html) {
    const root = new Document().createElement("div");
    root.innerHTML = html;
    return root;
}

const all = (root, selector) => root.querySelectorAll(selector).map(element => element.id);

describe("selectors with a combinator", () => {
    const root = tree(`
        <ul id="list" class="a">
            <li id="one"><i id="i1">x</i></li>
            <li id="two"><p id="p"><i id="i2">x</i></p></li>
            <li id="three">x</li>
        </ul>
        <b id="bold">x</b>
    `);

    it("finds every descendant, in document order", () => {
        assert.deepStrictEqual(all(root, "ul li"), ["one", "two", "three"]);
        assert.deepStrictEqual(all(root, "ul i"), ["i1", "i2"]);
        assert.deepStrictEqual(all(root, ".a li i"), ["i1", "i2"]);
    });

    it("finds nothing when the last part doesn't match", () => {
        assert.deepStrictEqual(all(root, "ul b"), []);
        assert.strictEqual(root.querySelector("ul b"), null);
    });

    it("only looks at direct children with >", () => {
        assert.deepStrictEqual(all(root, "ul > li"), ["one", "two", "three"]);
        assert.deepStrictEqual(all(root, "li > i"), ["i1"]);
        assert.deepStrictEqual(all(root, "ul > i"), []);
    });

    it("matches the element after the sibling with +", () => {
        assert.deepStrictEqual(all(root, "li + li"), ["two", "three"]);
        assert.deepStrictEqual(all(root, "#one + li"), ["two"]);
        assert.deepStrictEqual(all(root, "ul + b"), ["bold"]);
        assert.deepStrictEqual(all(root, "b + ul"), []);
    });

    it("tries further ancestors when the nearest one leads nowhere", () => {
        const nested = tree(`<div class="a"><p><span><p><i id="i">x</i></p></span></p></div>`);
        assert.deepStrictEqual(all(nested, ".a > p i"), ["i"]);
    });

    it("uses the whole selector in matches and closest", () => {
        const i = root.querySelector("#i2");
        assert.strictEqual(i.matches("ul i"), true);
        assert.strictEqual(i.matches("b i"), false);
        assert.strictEqual(i.closest("ul > li").id, "two");
        assert.strictEqual(i.closest("b li"), null);
    });

    it("finds attribute values with special characters", () => {
        const links = tree(`<a id="1" href="a.js">x</a><a id="2" href="./b c.js#d">x</a><p title="a > b"><a id="3" href="?a=1">x</a></p>`);
        assert.deepStrictEqual(all(links, `[href="a.js"]`), ["1"]);
        assert.deepStrictEqual(all(links, `a[href="./b c.js#d"]`), ["2"]);
        assert.deepStrictEqual(all(links, `[title="a > b"] > [href="?a=1"]`), ["3"]);
    });

    it("checks every attribute", () => {
        const items = tree(`<i id="1" data-a="2" data-b="2">x</i><i id="2" data-a="1" data-b="2">x</i><i id="3" data-a="1">x</i>`);
        assert.deepStrictEqual(all(items, "[data-a=1][data-b=2]"), ["2"]);
        assert.deepStrictEqual(all(items, "[data-b=2][data-a=1]"), ["2"]);
        assert.deepStrictEqual(all(items, "[data-a][data-b]"), ["1", "2"]);
        assert.deepStrictEqual(all(items, "[data-b=2][data-a=3]"), []);
    });

    it("throws on an empty selector", () => {
        assert.throws(() => root.querySelector(" "), SyntaxError);
        assert.throws(() => root.matches(""), SyntaxError);
    });
});

describe("changing the tree", () => {
    it("replaces the content with innerHTML", () => {
        const root = tree("<i>1</i>");
        root.innerHTML = "<b>2</b>";
        assert.strictEqual(root.outerHTML, "<div><b>2</b></div>");
        root.innerHTML = "";
        assert.strictEqual(root.outerHTML, "<div></div>");
    });

    it("replaces a whole document, doctype included", () => {
        const doc = new Document();
        doc.innerHTML = "<!doctype html><html><body>1</body></html>";
        doc.innerHTML = "<!doctype html><html><body>2</body></html>";
        assert.strictEqual(doc.body.textContent, "2");
        assert.strictEqual(doc.childNodes.length, 2);
        assert.ok(doc.doctype);
    });

    it("keeps innerHTML and textContent right after each other and after a change", () => {
        const root = tree("<b>x</b>");
        assert.strictEqual(root.textContent, "x");
        assert.strictEqual(root.innerHTML, "<b>x</b>");

        root.appendChild(root.ownerDocument.createTextNode("y"));
        assert.strictEqual(root.textContent, "xy");
        assert.strictEqual(root.innerHTML, "<b>x</b>y");

        root.lastChild.textContent = "z";
        assert.strictEqual(root.innerHTML, "<b>x</b>z");
    });

    it("replaces every child with textContent", () => {
        const root = tree("<i>1</i><i>2</i><i>3</i>");
        root.textContent = "x";
        assert.strictEqual(root.childNodes.length, 1);
        assert.strictEqual(root.innerHTML, "x");
    });

    it("moves a node with insertBefore and replaceChild", () => {
        const root = tree(`<p id="a"><i id="i">x</i></p><p id="b"><b id="bold">x</b></p>`);
        const [a, b] = root.children;
        const i = a.children[0];

        assert.strictEqual(b.innerHTML, `<b id="bold">x</b>`);
        b.insertBefore(i, b.firstElementChild);
        assert.strictEqual(i.parentElement, b);
        assert.strictEqual(a.children.length, 0);
        assert.strictEqual(b.innerHTML, `<i id="i">x</i><b id="bold">x</b>`);
        assert.deepStrictEqual(all(root, "#b i"), ["i"]);

        // within the same parent
        b.insertBefore(b.children[1], i);
        assert.deepStrictEqual(b.children.map(child => child.id), ["bold", "i"]);

        root.replaceChild(i, a);
        assert.deepStrictEqual(root.children.map(child => child.id), ["i", "b"]);
        assert.strictEqual(a.parentNode, null);
    });

    it("reads element siblings and children without changing them", () => {
        const root = tree(`text<i id="1">x</i>text<i id="2">x</i><i id="3">x</i>`);
        assert.strictEqual(root.firstElementChild.id, "1");
        assert.strictEqual(root.lastElementChild.id, "3");
        assert.strictEqual(root.children.length, 3);

        const middle = root.children[1];
        assert.strictEqual(middle.previousElementSibling.id, "1");
        assert.strictEqual(middle.nextElementSibling.id, "3");
        assert.strictEqual(root.firstElementChild.previousElementSibling, null);
        assert.strictEqual(root.lastElementChild.nextElementSibling, null);
    });
});
