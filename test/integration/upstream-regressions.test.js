const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Blade upstream parser regressions", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-blade");
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("text.html.php.blade"));
  });

  afterEach(() => editor?.destroy());

  it("keeps nested conditional branches with their own directives", async () => {
    editor.setText(
      "@if($visible)\n  @if($nested)\n    <div>Hello</div>\n  @else\n    <span>Other</span>\n  @endif\n@endif\n",
    );
    assert.equal(await editor.whenGrammarSettled(), true);
    const root = editor.getSyntaxNodeAtBufferPosition([0, 0], (node) => !node.parent);
    assert.equal(root.hasError, false);
    assert.equal(root.descendantsOfType("conditional").length, 2);
  });
});
