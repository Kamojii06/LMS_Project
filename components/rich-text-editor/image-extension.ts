import { mergeAttributes, Node } from "@tiptap/react";

export const RichTextImage = Node.create({
  name: "image",
  group: "block",
  draggable: true,

  addAttributes() {
    return {
      src: {
        default: null,
      },
      alt: {
        default: null,
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "img[src]",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "img",
      mergeAttributes(
        {
          class: "rounded-lg max-w-full h-auto my-3 border border-border",
        },
        HTMLAttributes
      ),
    ];
  },
});

export async function uploadRichTextImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files are allowed");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image size must be under 5MB");
  }

  const presignRes = await fetch("/api/s3/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      isImage: true,
      isRichText: true,
    }),
  });

  if (!presignRes.ok) {
    const err = await presignRes.json().catch(() => ({}));
    throw new Error(err.error || "Failed to initiate image upload");
  }

  const { presignedUrl, key } = (await presignRes.json()) as {
    presignedUrl: string;
    key: string;
  };

  const uploadRes = await fetch(presignedUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });

  if (!uploadRes.ok) {
    throw new Error("Failed to upload image");
  }

  return `/api/s3/view?key=${encodeURIComponent(key)}`;
}
