import { BlockNoteSchema, createHeadingBlockSpec } from "@blocknote/core";
import { MentionInlineContent } from "@/components/blocknote/MentionInlineContent";
import { AttachmentFileBlock } from "@/components/blocknote/AttachmentFileBlock";

export const schema = BlockNoteSchema.create().extend({
  blockSpecs: {
    heading: createHeadingBlockSpec({ levels: [1, 2, 3, 4] }),
    // BlockNote's default "file" block just embeds a public URL. We replace it with
    // our own implementation whose download always goes through an authenticated
    // endpoint (see components/blocknote/AttachmentFileBlock.tsx).
    file: AttachmentFileBlock(),
  },
  inlineContentSpecs: {
    mention: MentionInlineContent,
  },
});
