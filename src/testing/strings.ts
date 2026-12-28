// The words that a file of code holds: its strings, the parts of its templates and the text of its elements, and none of its
// comments. For a test of how the player is spoken to.
import { readFileSync } from 'node:fs';
import ts from 'typescript';

export interface Words { text: string; line: number }

export function stringsIn(file: string): Words[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const found: Words[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteralLike(node) || ts.isTemplateMiddleOrTemplateTail(node) || ts.isTemplateHead(node) || ts.isJsxText(node)) {
      found.push({ text: node.text, line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
