"use client";

import { SuggestionMenuController } from "@blocknote/react";
import type { DefaultReactSuggestionItem } from "@blocknote/react";
import { api } from "@/lib/api";
import type { BlockNoteEditor } from "@blocknote/core";
import type { schema } from "@/components/blocknote/schema";

type MentionUser = {
  emp_no: string;
  kor_name?: string | null;
  title?: string | null;
  department?: string | null;
};

async function fetchMentionUsers(query: string): Promise<MentionUser[]> {
  try {
    const params = new URLSearchParams({ role: "admin", limit: "20" });
    const q = query.trim();
    if (q) params.set("query", q);
    return await api<MentionUser[]>(`/users/search?${params}`);
  } catch {
    return [];
  }
}

export default function MentionMenu({
  editor,
}: {
  editor: BlockNoteEditor<typeof schema.blockSchema, typeof schema.inlineContentSchema, typeof schema.styleSchema>;
}) {
  return (
    <SuggestionMenuController
      triggerCharacter="@"
      getItems={async (query): Promise<DefaultReactSuggestionItem[]> => {
        const users = await fetchMentionUsers(query);
        return users.map((u) => {
          const label = u.kor_name || u.emp_no;
          return {
            title: label,
            subtext: [u.title, u.department].filter(Boolean).join(" / "),
            onItemClick: () => {
              editor.insertInlineContent([
                { type: "mention", props: { empNo: u.emp_no, label } },
                " ",
              ]);
            },
          };
        });
      }}
    />
  );
}
