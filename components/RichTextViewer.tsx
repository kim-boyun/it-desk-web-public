"use client";

import { useEffect, useState } from "react";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import "@blocknote/mantine/style.css";
import { schema } from "@/components/blocknote/schema";
import { viewerTheme } from "@/components/blocknote/theme";
import { RichTextDoc } from "@/lib/richtext";
import { useTheme } from "@/lib/theme-context";
import { Dialog, DialogContent } from "@/components/ui/dialog";

type Props = {
  value: RichTextDoc;
};

export default function RichTextViewer({ value }: Props) {
  const { theme } = useTheme();
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const editor = useCreateBlockNote({
    schema,
    initialContent: value.length ? (value as any) : undefined,
  });

  useEffect(() => {
    const current = editor.document;
    if (JSON.stringify(value) !== JSON.stringify(current)) {
      editor.replaceBlocks(current, value.length ? (value as any) : [{ type: "paragraph" }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div
      className="[&_.bn-visual-media]:cursor-zoom-in"
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.tagName === "IMG" && target.classList.contains("bn-visual-media")) {
          setLightboxSrc((target as HTMLImageElement).src);
        }
      }}
    >
      <BlockNoteView
        editor={editor}
        editable={false}
        theme={theme === "dark" ? viewerTheme.dark : viewerTheme.light}
      />
      <Dialog open={!!lightboxSrc} onOpenChange={(open) => !open && setLightboxSrc(null)}>
        <DialogContent
          showCloseButton={false}
          className="max-w-[95vw] sm:max-w-[95vw] bg-transparent p-0 shadow-none ring-0"
        >
          {lightboxSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lightboxSrc} alt="" className="mx-auto max-h-[90vh] max-w-full rounded-lg object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
