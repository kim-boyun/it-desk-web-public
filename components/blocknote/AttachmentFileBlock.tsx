"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { downloadAttachment } from "@/lib/download-attachment";

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(value >= 10 || i === 0 ? 0 : 1)} ${sizes[i]}`;
}

async function openAttachment(attachmentId: string) {
  try {
    await downloadAttachment(Number(attachmentId));
  } catch {
    window.alert("파일을 여는 데 실패했습니다.");
  }
}

export const AttachmentFileBlock = createReactBlockSpec(
  {
    type: "file",
    propSchema: {
      attachmentId: { default: "" },
      filename: { default: "" },
      size: { default: 0, type: "number" },
      contentType: { default: "" },
    },
    content: "none",
  } as const,
  {
    render: (props) => {
      const { attachmentId, filename, size } = props.block.props;
      const uploading = !attachmentId;
      return (
        <div
          className="flex items-center gap-2 rounded-lg border px-3 py-2 my-1 w-full max-w-md border-[var(--border-default)] bg-[var(--bg-elevated)]"
          style={{ cursor: uploading ? "default" : "pointer" }}
          onClick={() => {
            if (!uploading) void openAttachment(attachmentId);
          }}
        >
          <span aria-hidden="true">📎</span>
          <span className="text-sm truncate flex-1 text-[var(--text-primary)]">
            {uploading ? "업로드 중..." : filename || "첨부파일"}
          </span>
          {!uploading && (
            <span className="text-xs flex-shrink-0 text-[var(--text-tertiary)]">
              {formatBytes(size)}
            </span>
          )}
        </div>
      );
    },
  }
);
