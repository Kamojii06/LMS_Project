import { parseFuriganaParts } from "@/lib/adaptive-quiz";
import { InputRule, JSONContent, mergeAttributes, Node } from "@tiptap/react";

const FURIGANA_INPUT_REGEX =
  /([\u4E00-\u9FFF\u3400-\u4DBF々ヶ]+)(?:[ \u3000]?[（(]([\u3040-\u309F\u30A0-\u30FFー・]+)[）)]|\{([^\{\}\r\n]{1,30})\})$/;

export const Furigana = Node.create({
  name: "furigana",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      kanji: {
        default: "",
      },
      reading: {
        default: "",
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "ruby",
        getAttrs: (element) => {
          if (typeof element === "string") return false;
          const rt = element.querySelector("rt");
          const reading = rt?.textContent?.trim() ?? "";
          const clone = element.cloneNode(true) as HTMLElement;
          clone.querySelectorAll("rt, rp").forEach((el) => el.remove());
          const kanji = clone.textContent?.trim() ?? "";
          if (!kanji || !reading) return false;
          return { kanji, reading };
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const kanji = String(node.attrs.kanji ?? "");
    const reading = String(node.attrs.reading ?? "");
    return [
      "ruby",
      mergeAttributes({ class: "furigana-ruby" }, HTMLAttributes),
      kanji,
      ["rp", {}, "("],
      ["rt", {}, reading],
      ["rp", {}, ")"],
    ];
  },

  renderText({ node }) {
    return String(node.attrs.kanji ?? "");
  },

  addInputRules() {
    return [
      new InputRule({
        find: FURIGANA_INPUT_REGEX,
        handler: ({ state, range, match }) => {
          const kanji = match[1]?.trim() ?? "";
          const reading = (match[2] ?? match[3] ?? "").trim();
          if (!kanji || !reading) return null;

          const nodeType = this.type;
          const marks = state.doc.resolve(range.from).marks();
          const furiganaNode = nodeType.create({ kanji, reading }, null, marks);
          state.tr.replaceWith(range.from, range.to, furiganaNode);
        },
      }),
    ];
  },
});

export function transformFuriganaInDoc(doc: JSONContent): {
  doc: JSONContent;
  convertedCount: number;
} {
  let convertedCount = 0;

  function walkNode(node: JSONContent): JSONContent[] {
    if (node.type === "codeBlock") {
      return [node];
    }

    if (node.type === "text" && typeof node.text === "string") {
      const hasCodeMark = node.marks?.some((m) => m.type === "code");
      if (hasCodeMark) {
        return [node];
      }

      const parts = parseFuriganaParts(node.text);
      const hasAnyFurigana = parts.some((p) => Boolean(p.reading));
      if (!hasAnyFurigana) {
        return [node];
      }

      const out: JSONContent[] = [];
      for (const part of parts) {
        if (part.reading) {
          convertedCount++;
          out.push({
            type: "furigana",
            attrs: {
              kanji: part.text,
              reading: part.reading,
            },
            ...(node.marks ? { marks: node.marks } : {}),
          });
        } else if (part.text) {
          out.push({
            type: "text",
            text: part.text,
            ...(node.marks ? { marks: node.marks } : {}),
          });
        }
      }
      return out;
    }

    if (!Array.isArray(node.content)) {
      return [node];
    }

    const nextContent: JSONContent[] = [];
    for (const child of node.content) {
      nextContent.push(...walkNode(child));
    }

    return [
      {
        ...node,
        content: nextContent,
      },
    ];
  }

  const transformed = walkNode(doc)[0] ?? doc;
  return { doc: transformed, convertedCount };
}
