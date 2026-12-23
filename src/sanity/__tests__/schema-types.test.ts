/**
 * @jest-environment node
 */
// The schema and the render types agree on what may be missing (gap 40). The
// Studio publishes whatever the schema allows, and getDoc hands it to the code
// as the type in types.ts: a field an editor may leave empty that the type says
// is always there throws at render, naming neither document nor field. Read
// with TypeScript's own checker, so nothing is restated by hand.
import path from "node:path";
import ts from "typescript";
import { schemaTypes } from "../schema";
import type { SchemaField } from "../schema/primitives";

const byName = new Map(schemaTypes.map((t) => [t.name, t] as const));

/** Each document type and the render type getDoc casts it to (content.ts). */
const RENDER_TYPES: Record<string, string> = {
  siteSettings: "SiteSettings",
  contactPage: "ContactPage",
  visitPage: "VisitPage",
  homePage: "HomePage",
  aboutPage: "AboutPage",
  pricingPage: "PricingPage",
  faqPage: "FaqPage",
  comingSoonPage: "ComingSoonPage",
  legalPage: "LegalDocument",
  consentCopy: "ConsentCopy",
  blogPage: "BlogPage",
  post: "Post",
  solutionPage: "SolutionPage",
};

/** Stored shapes localize() turns into one value: copy, rich text, a picture, a slug. */
const ONE_VALUE = new Set([
  "localeString",
  "localeText",
  "localeBlocks",
  "localeArticle",
  "image",
  "figure",
  "articleImage",
  "slug",
]);

/** Whether a field's validation calls required(), read as to-documents.ts reads it. */
function isRequired(field: SchemaField): boolean {
  if (!field.validation) return false;
  let required = false;
  const rule: unknown = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "required") required = true;
        return () => rule;
      },
    },
  );
  field.validation(rule as never);
  return required;
}

function fieldsOf(field: SchemaField): SchemaField[] | null {
  if (ONE_VALUE.has(field.type)) return null;
  if (field.fields) return field.fields;
  const named = byName.get(field.type);
  return named?.type === "object" && named.fields ? named.fields : null;
}

const file = path.resolve(__dirname, "../types.ts");
const program = ts.createProgram([file], { strict: true, noEmit: true });
const checker = program.getTypeChecker();
const renderType = new Map<string, ts.Type>();
ts.forEachChild(program.getSourceFile(file)!, (node) => {
  if (ts.isTypeAliasDeclaration(node))
    renderType.set(node.name.text, checker.getTypeAtLocation(node));
});

/** Every field both describe, with whether each lets it be missing. */
function pairs() {
  const out: { at: string; schemaOptional: boolean; typeOptional: boolean }[] = [];
  const walk = (fields: SchemaField[], type: ts.Type, at: string) => {
    for (const field of fields) {
      const prop = checker.getPropertyOfType(checker.getNonNullableType(type), field.name);
      if (!prop) continue;
      const propType = checker.getTypeOfSymbol(prop);
      // A boolean never set reads as false wherever the code asks it.
      if (field.type !== "boolean") {
        out.push({
          at: `${at}.${field.name}`,
          schemaOptional: !isRequired(field),
          typeOptional:
            (prop.flags & ts.SymbolFlags.Optional) !== 0 ||
            (propType.isUnion() && propType.types.some((t) => t.flags & ts.TypeFlags.Undefined)),
        });
      }
      const inner = fieldsOf(field);
      if (inner) walk(inner, propType, `${at}.${field.name}`);
      const item = checker.getIndexTypeOfType(
        checker.getNonNullableType(propType),
        ts.IndexKind.Number,
      );
      for (const of of field.type === "array" && item ? (field.of ?? []) : []) {
        const ofFields = fieldsOf(of);
        if (ofFields) walk(ofFields, item!, `${at}.${field.name}[]`);
      }
    }
  };
  for (const [doc, typeName] of Object.entries(RENDER_TYPES)) {
    walk(byName.get(doc)!.fields!, renderType.get(typeName)!, doc);
  }
  return out;
}

describe("the schema and the render types", () => {
  it("pair every document type the Studio has with the type the code reads it as", () => {
    const documents = schemaTypes.filter((t) => t.type === "document").map((t) => t.name);
    expect(Object.keys(RENDER_TYPES).sort()).toEqual(documents.sort());
    for (const name of Object.values(RENDER_TYPES)) expect(renderType.has(name)).toBe(true);
  });

  it("walk the fields, so a pass is not an empty check", () => {
    expect(pairs().length).toBeGreaterThan(300);
  });

  it("let no field an editor may leave empty be one the code says is always there", () => {
    const missing = pairs().filter((p) => p.schemaOptional && !p.typeOptional);
    expect(missing.map((p) => p.at)).toEqual([]);
  });
});
