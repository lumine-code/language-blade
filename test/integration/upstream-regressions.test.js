const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Blade upstream parser regressions", () => {
  let editor;

  beforeEach(async (t) => {
    editor = await globalThis.grammarFixtures.open(t, "language-blade", "text.html.php.blade");
  });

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
