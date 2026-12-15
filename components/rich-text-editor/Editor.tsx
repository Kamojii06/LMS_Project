"use client";

import TextAlign from "@tiptap/extension-text-align";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { toast } from "sonner";
import { Furigana } from "./furigana-extension";
import { RichTextImage, uploadRichTextImage } from "./image-extension";
import { Menubar } from "./Menubar";

interface RichTextEditorField {
  value?: string;
  onChange: (value: string) => void;
}

export function RichTextEditor({ field }: { field: RichTextEditorField }) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      RichTextImage,
      Furigana,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
    ],
    editorProps: {
      attributes: {
        class:
          "tiptap min-h-[300px] p-4 focus:outline-none !w-full !max-w-none text-foreground",
      },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []);
        const imageFile = files.find((f) => f.type.startsWith("image/"));
        if (!imageFile) return false;

        event.preventDefault();
        toast.promise(
          uploadRichTextImage(imageFile).then((src) => {
            const node = view.state.schema.nodes.image?.create({
              src,
              alt: imageFile.name,
            });
            if (node) {
              const tr = view.state.tr.replaceSelectionWith(node);
              view.dispatch(tr);
            }
          }),
          {
            loading: "Uploading image...",
            success: "Image added",
            error: (err) =>
              err instanceof Error ? err.message : "Failed to upload image",
          }
        );
        return true;
      },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []);
        const imageFile = files.find((f) => f.type.startsWith("image/"));
        if (!imageFile) return false;

        event.preventDefault();
        toast.promise(
          uploadRichTextImage(imageFile).then((src) => {
            const node = view.state.schema.nodes.image?.create({
              src,
              alt: imageFile.name,
            });
            if (node) {
              const coords = view.posAtCoords({
                left: event.clientX,
                top: event.clientY,
              });
              const tr = coords
                ? view.state.tr.insert(coords.pos, node)
                : view.state.tr.replaceSelectionWith(node);
              view.dispatch(tr);
            }
          }),
          {
            loading: "Uploading image...",
            success: "Image added",
            error: (err) =>
              err instanceof Error ? err.message : "Failed to upload image",
          }
        );
        return true;
      },
    },
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => {
      const jsonStr = JSON.stringify(editor.getJSON());
      const hasText = editor.getText().trim().length > 0;
      const hasImage = jsonStr.includes('"type":"image"');
      const hasFurigana = jsonStr.includes('"type":"furigana"');
      field.onChange(!hasText && !hasImage && !hasFurigana ? "" : jsonStr);
    },
    content: (() => {
      if (!field.value) return "";
      try {
        return JSON.parse(field.value);
      } catch {
        return field.value;
      }
    })(),
  });

  return (
    <div className="w-full border border-input rounded-lg overflow-hidden dark:bg-input/30">
      <Menubar editor={editor} />
      <EditorContent editor={editor} />

      <style
        dangerouslySetInnerHTML={{
          __html: `
            .tiptap h1 { font-size: 2.25rem !important; font-weight: bold !important; margin: 1rem 0 !important; }
            .tiptap h2 { font-size: 1.875rem !important; font-weight: bold !important; margin: 1rem 0 !important; }
            .tiptap h3 { font-size: 1.5rem !important; font-weight: bold !important; margin: 1rem 0 !important; }
            .tiptap ul { list-style-type: disc !important; padding-left: 1.5rem !important; margin: 1rem 0 !important; }
            .tiptap ol { list-style-type: decimal !important; padding-left: 1.5rem !important; margin: 1rem 0 !important; }
            .tiptap p { margin: 0.5rem 0 !important; }
            .tiptap img { max-width: 100%; height: auto; border-radius: 0.5rem; margin: 0.75rem 0; }
          `,
        }}
      />
    </div>
  );
}
