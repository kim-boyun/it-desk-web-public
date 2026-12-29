"use client";

import { useEffect, useMemo, useRef } from "react";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/mantine/style.css";
import { schema } from "@/components/blocknote/schema";
import { editorTheme } from "@/components/blocknote/theme";
import MentionMenu from "@/components/blocknote/MentionMenu";
import { apiForm } from "@/lib/api";
import { RichTextDoc } from "@/lib/richtext";
import { useTheme } from "@/lib/theme-context";

type Props = {
  value: RichTextDoc;
  onChange: (doc: RichTextDoc) => void;
  placeholder?: string;
  readOnly?: boolean;
  onError?: (message: string) => void;
  minHeight?: string;
  maxHeight?: string;
  enableMention?: boolean;
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

// Table/image/etc. blocks have no inline text content, so Enter inside them (or
// clicking just past them) has nowhere to land. Keep a real empty paragraph after
// them so there's always somewhere to click/type below.
const BLOCK_TYPES_NEEDING_TRAILING_PARAGRAPH = new Set(["table", "image", "video", "audio", "file", "divider"]);

function ensureTrailingParagraph(editor: { document: any[]; insertBlocks: (blocks: any[], ref: string, placement: "after") => void }) {
  const doc = editor.document;
  const last = doc[doc.length - 1];
  if (last && BLOCK_TYPES_NEEDING_TRAILING_PARAGRAPH.has(last.type)) {
    editor.insertBlocks([{ type: "paragraph" }], last.id, "after");
  }
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder,
  readOnly = false,
  onError,
  minHeight,
  maxHeight,
  enableMention = false,
}: Props) {
  const { theme } = useTheme();
  const apiBase = useMemo(() => process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000", []);

  const editor = useCreateBlockNote({
    schema,
    initialContent: value.length ? (value as any) : undefined,
    placeholders: placeholder ? { default: placeholder } : undefined,
    uploadFile: async (file: File) => {
      if (file.type.startsWith("image/")) {
        if (file.size > MAX_IMAGE_BYTES) {
          onError?.("이미지는 5MB 이하로 업로드할 수 있습니다.");
          throw new Error("file too large");
        }
        try {
          const fd = new FormData();
          fd.append("file", file);
          const res = await apiForm<{ url: string }>("/uploads/images", fd);
          return res.url.startsWith("http") ? res.url : `${apiBase}${res.url}`;
        } catch (e: any) {
          onError?.(e?.message ?? "이미지 업로드에 실패했습니다.");
          throw e;
        }
      }

      if (file.size > MAX_ATTACHMENT_BYTES) {
        onError?.("첨부파일은 25MB 이하로만 가능합니다.");
        throw new Error("file too large");
      }
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await apiForm<{
          id: number;
          filename: string;
          size: number;
          content_type: string;
        }>("/uploads/files", fd);
        // BlockNote는 uploadFile이 문자열이 아닌 값을 반환하면 그 값을 그대로
        // updateBlock(blockId, value)에 넘긴다 — props로 감싸지 않으면 블록의
        // propSchema(attachmentId 등)에 반영되지 않아 "업로드 중..." 상태로 멈춘다.
        return {
          props: {
            attachmentId: String(res.id),
            filename: res.filename,
            size: res.size,
            contentType: res.content_type,
          },
        };
      } catch (e: any) {
        onError?.(e?.message ?? "첨부파일 업로드에 실패했습니다.");
        throw e;
      }
    },
  });

  // Tracks the JSON we last emitted via onChange, so the value prop echoing back
  // through the parent's state doesn't get treated as an external change and
  // fight the editor mid-typing (e.g. right after inserting a mention).
  const lastEmittedRef = useRef<string | null>(null);

  useEffect(() => {
    ensureTrailingParagraph(editor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => {
    const serializedValue = JSON.stringify(value);
    if (serializedValue === lastEmittedRef.current) return;
    const current = editor.document;
    if (serializedValue !== JSON.stringify(current)) {
      editor.replaceBlocks(current, value.length ? (value as any) : [{ type: "paragraph" }]);
      ensureTrailingParagraph(editor);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    // BlockNoteView가 전달받은 className을 메인 에디터 root뿐 아니라 내부적으로 만드는
    // 보조(툴바/메뉴용) bn-root 래퍼에도 그대로 적용해서, 테두리/그림자를 BlockNoteView의
    // className에 직접 주면 그 빈 보조 래퍼까지 테두리만 있는 상자로 노출된다. 시각적 테두리는
    // 바깥 div에서만 그려서 에디터 자체의 테두리만 보이게 한다.
    // bg도 editorTheme의 colors.editor.background(=--bg-input)와 동일하게 맞춘다 — .bn-editor는
    // 실제 콘텐츠 높이만큼만 배경이 칠해지고 남는 minHeight 여백은 이 바깥 div의 배경이 그대로
    // 비치는데, --bg-input(=--card)과 페이지 --background가 다른 다크모드에서 그 여백만 다른
    // 색으로 보여 경계선처럼 보였다.
    // minHeight는 이 바깥 div가 아니라 CSS 변수로 실제 contenteditable인 .bn-editor 자체에
    // 적용한다(globals.css) — 바깥 div에만 주면 내용이 짧을 때 남는 여백이 진짜 편집 영역이
    // 아니라서 그 부분을 클릭해도 포커스가 안 잡히는 문제가 있었다.
    <div
      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-input)] shadow-sm overflow-hidden"
      style={
        {
          ...(minHeight ? { "--bn-editor-min-height": minHeight } : {}),
          ...(maxHeight ? { "--bn-editor-max-height": maxHeight } : {}),
        } as React.CSSProperties
      }
    >
      <BlockNoteView
        editor={editor}
        editable={!readOnly}
        theme={theme === "dark" ? editorTheme.dark : editorTheme.light}
        onChange={() => {
          ensureTrailingParagraph(editor);
          const doc = editor.document as RichTextDoc;
          lastEmittedRef.current = JSON.stringify(doc);
          onChange(doc);
        }}
      >
        {enableMention && !readOnly && <MentionMenu editor={editor} />}
      </BlockNoteView>
    </div>
  );
}
