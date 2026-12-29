import { lightDefaultTheme, darkDefaultTheme } from "@blocknote/mantine";

// BlockNote's own ".bn-editor" background only wraps its content height, not
// any extra minHeight given to the wrapper around it — so if that background
// color doesn't match our own container background, the empty space below
// the last line shows a visible seam. Pointing both at the same CSS vars
// makes them the same color regardless of how tall .bn-editor renders.
export const editorTheme = {
  light: {
    ...lightDefaultTheme,
    colors: {
      ...lightDefaultTheme.colors,
      editor: {
        text: "var(--text-primary)",
        background: "var(--bg-input)",
      },
    },
  },
  dark: {
    ...darkDefaultTheme,
    colors: {
      ...darkDefaultTheme.colors,
      editor: {
        text: "var(--text-primary)",
        background: "var(--bg-input)",
      },
    },
  },
};

// 읽기 전용 뷰어(RichTextViewer)는 입력창처럼 보일 필요가 없다 — 배경을 투명하게 둬서
// 항상 부모(채팅 메시지) 배경과 완전히 같아지게 한다. --bg-input을 그대로 쓰면 다크모드에서
// --card와 페이지 --background가 달라 메시지 주위에 박스처럼 보이는 경계가 생긴다.
export const viewerTheme = {
  light: {
    ...lightDefaultTheme,
    colors: {
      ...lightDefaultTheme.colors,
      editor: {
        text: "var(--text-primary)",
        background: "transparent",
      },
    },
  },
  dark: {
    ...darkDefaultTheme,
    colors: {
      ...darkDefaultTheme.colors,
      editor: {
        text: "var(--text-primary)",
        background: "transparent",
      },
    },
  },
};
