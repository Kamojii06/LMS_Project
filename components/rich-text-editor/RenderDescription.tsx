"use client";

import { TextAlign } from "@tiptap/extension-text-align";
import { generateHTML } from "@tiptap/html";
import { type JSONContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import parse from "html-react-parser";
import { useMemo } from "react";
import { Furigana, transformFuriganaInDoc } from "./furigana-extension";
import { RichTextImage } from "./image-extension";

function normalizeContent(
  input: JSONContent | string | null | undefined
): JSONContent | null {
  if (!input) return null;
  if (typeof input === "object") return input;

  try {
    const parsed = JSON.parse(input);
    if (parsed && typeof parsed === "object" && parsed.type) {
      return parsed as JSONContent;
    }
  } catch {
    // Plain text fallback below
  }

  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: String(input) }],
      },
    ],
  };
}

export function RenderDescription({
  json,
}: {
  json: JSONContent | string | null | undefined;
}) {
  const output = useMemo(() => {
    const rawDoc = normalizeContent(json);
    if (!rawDoc) return "";
    const { doc } = transformFuriganaInDoc(rawDoc);
    try {
      return generateHTML(doc, [
        StarterKit,
        RichTextImage,
        Furigana,
        TextAlign.configure({
          types: ["heading", "paragraph"],
        }),
      ]);
    } catch {
      return "";
    }
  }, [json]);

  if (!output) {
    return null;
  }

  return (
    <div className="prose dark:prose-invert max-w-none prose-li:marker:text-primary prose-img:rounded-lg">
      {parse(output)}
    </div>
  );
}
