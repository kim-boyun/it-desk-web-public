"use client";

/** BlockNote document: an array of Block objects (not a ProseMirror `{type:"doc",...}` tree). */
export type RichTextDoc = Record<string, any>[];

export const EMPTY_DOC: RichTextDoc = [];

function walkInlineContent(content: any, parts: string[]) {
  if (!content) return;
  if (Array.isArray(content)) {
    for (const item of content) {
      if (!item) continue;
      if (item.type === "text" && typeof item.text === "string") {
        parts.push(item.text);
      } else if (item.type === "link" && Array.isArray(item.content)) {
        walkInlineContent(item.content, parts);
      }
      // other custom inline content (e.g. mention) has no plain-text body
    }
    return;
  }
  // table block content: { type: "tableContent", rows: [{ cells: InlineContent[][] }] }
  if (content.type === "tableContent" && Array.isArray(content.rows)) {
    for (const row of content.rows) {
      for (const cell of row.cells ?? []) {
        walkInlineContent(cell, parts);
      }
    }
  }
}

function walkBlocks(blocks: any[], parts: string[]) {
  for (const block of blocks) {
    if (!block) continue;
    walkInlineContent(block.content, parts);
    if (Array.isArray(block.children) && block.children.length) {
      walkBlocks(block.children, parts);
    }
  }
}

export function extractText(doc: RichTextDoc | null | undefined): string {
  if (!Array.isArray(doc)) return "";
  const parts: string[] = [];
  walkBlocks(doc, parts);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function isEmptyDoc(doc: RichTextDoc | null | undefined): boolean {
  if (extractText(doc).length > 0) return false;
  const { images, files } = extractMedia(doc);
  return images.length === 0 && files.length === 0;
}

export type ExtractedImage = { url: string; name?: string };
export type ExtractedFile = {
  attachmentId: string;
  filename: string;
  size: number;
  contentType: string;
};

// Inline images (uploaded via the editor's image tool) are never linked to a
// ticket_id/comment_id on the backend — they're just a blob URL embedded directly
// in the block content. So collecting "all images used in this request" means
// walking the actual rich-text trees rather than querying an attachments API.
function walkBlocksForMedia(blocks: any[], images: ExtractedImage[], files: ExtractedFile[]) {
  for (const block of blocks) {
    if (!block) continue;
    if (block.type === "image" && block.props?.url) {
      images.push({ url: block.props.url, name: block.props.name || undefined });
    } else if (block.type === "file" && block.props?.attachmentId) {
      files.push({
        attachmentId: block.props.attachmentId,
        filename: block.props.filename || "첨부파일",
        size: block.props.size ?? 0,
        contentType: block.props.contentType ?? "",
      });
    }
    if (Array.isArray(block.children) && block.children.length) {
      walkBlocksForMedia(block.children, images, files);
    }
  }
}

export function extractMedia(doc: RichTextDoc | null | undefined): {
  images: ExtractedImage[];
  files: ExtractedFile[];
} {
  const images: ExtractedImage[] = [];
  const files: ExtractedFile[] = [];
  if (Array.isArray(doc)) walkBlocksForMedia(doc, images, files);
  return { images, files };
}
