const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const HTML_HIGHLIGHTS_PATH = path.join(__dirname, "../..", "grammars", "blade-html-highlights.scm");
const packagePath = (name) => {
  const sibling = path.resolve(__dirname, "../../..", name);
  return fs.existsSync(sibling) ? sibling : name;
};

// Asserts the scopes the grammar actually produces, using the fixture beside
// this file. `runGrammarTests` reads `<- scope` and `^ scope` assertions out of
// the fixture's own comments, so the fixture is the readable spec.
//
// A fixture whose assertions never run still reports green, so break one
// expected scope and confirm this fails before trusting it.
//
// The assertions are written in `<!-- -->` rather than Blade's own `{{-- --}}`
// on purpose. Both parse to a `comment` node, and the two are told apart by a
// `#match?` guard in the highlights queries — so writing the assertions in the
// Blade spelling would make the fixture's ability to run at all depend on the
// very rule under test.

describe("Blade Tree-sitter grammar", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-blade");
    // The fixture asserts PHP scopes inside directives and echoes, and
    // JavaScript inside Livewire and Alpine attributes. Without these the
    // injections resolve to nothing and the failure does not say why.
    await lumine.packages.activatePackage(packagePath("language-php"));
    await lumine.packages.activatePackage(packagePath("language-javascript"));
  });

  it("tokenizes the fixture", async () => {
    await runGrammarTests(
      path.join(__dirname, "../../spec/fixtures", "sample.blade.php"),
      /<!--/,
      /-->/,
    );
  });

  it("preserves HTML tag classes and empty attribute delimiters", async () => {
    const editor = await lumine.workspace.open("tag-scopes.blade.php");
    const text = "<html><div><span><custom first=\"\" second='' /></span></div></html>";
    editor.setText(text);
    await editor.languageMode.ready;

    const scopesAt = (needle, offset = 0, occurrence = 0) => {
      let index = -1;
      for (let count = 0; count <= occurrence; count++) index = text.indexOf(needle, index + 1);
      return editor
        .scopeDescriptorForBufferPosition(
          editor.getBuffer().positionForCharacterIndex(index + offset),
        )
        .getScopesArray();
    };

    for (const occurrence of [0, 1]) {
      assert.ok(scopesAt("html", 0, occurrence).includes("entity.name.tag.structure.html.html"));
      assert.ok(scopesAt("div", 0, occurrence).includes("entity.name.tag.block.div.html"));
      assert.ok(scopesAt("span", 0, occurrence).includes("entity.name.tag.inline.span.html"));
    }
    assert.ok(scopesAt("custom").includes("entity.name.tag.html"));
    assert.ok(scopesAt("<custom").includes("punctuation.definition.tag.begin.html"));
    assert.ok(scopesAt("/>", 1).includes("punctuation.definition.tag.end.html"));

    for (const [quote, opening, closing] of [
      ['"', 0, 1],
      ["'", 0, 1],
    ]) {
      assert.ok(scopesAt(quote, 0, opening).includes("punctuation.definition.string.begin.html"));
      assert.ok(!scopesAt(quote, 0, opening).includes("punctuation.definition.string.end.html"));
      assert.ok(scopesAt(quote, 0, closing).includes("punctuation.definition.string.end.html"));
      assert.ok(!scopesAt(quote, 0, closing).includes("punctuation.definition.string.begin.html"));
    }
  });

  it("keeps a six-row tile local inside a 6000-attribute HTML tag", async () => {
    const editor = await lumine.workspace.open("large-start-tag.blade.php");
    const lines = [
      "<root",
      ...Array.from({ length: 6000 }, (_, index) => `  key_${index}="value_${index}"`),
      ">body</root>",
    ];
    editor.setText(lines.join("\r\n"));
    const languageMode = editor.getBuffer().languageMode;
    await languageMode.ready;
    assert.equal(
      editor.getBuffer().getLanguageMode().rootLanguageLayer.tree.rootNode.hasError,
      false,
    );

    const startRow = 2998;
    const endRow = startRow + 6;
    const query = await editor.getGrammar().getQuery("highlightsQuery");
    const captures = query.captures(languageMode.rootLanguageLayer.tree.rootNode, {
      startPosition: new Point(startRow, 0),
      endPosition: new Point(endRow, 0),
    });

    assert.ok(captures.length <= 60);
    assert.equal(
      captures.every(
        ({ node }) => node.startPosition.row >= startRow && node.startPosition.row < endRow,
      ),
      true,
    );
  });

  it("keeps unbounded HTML tag contexts leaf-rooted", () => {
    const query = fs.readFileSync(HTML_HIGHLIGHTS_PATH, "utf8");
    assert.doesNotMatch(query, /^\((?:start_tag|end_tag|self_closing_tag)\b/m);
    assert.ok(query.includes('(#is? test.childOfType "start_tag end_tag")'));
    assert.ok(query.includes('(#is? test.childOfType "start_tag end_tag self_closing_tag")'));
  });
});
