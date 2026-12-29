"use client";

import { createReactInlineContentSpec } from "@blocknote/react";

export const MentionInlineContent = createReactInlineContentSpec(
  {
    type: "mention",
    propSchema: {
      empNo: { default: "" },
      label: { default: "" },
    },
    content: "none",
  } as const,
  {
    render: (props) => (
      <span className="mention-chip">
        @{props.inlineContent.props.label || props.inlineContent.props.empNo}
      </span>
    ),
  },
);
