import { redirect } from "next/navigation";

// 설정은 /admin/settings 한 화면의 탭으로 합쳐졌다. 예전 주소(즐겨찾기 등)는 해당 탭으로 보낸다.
export default function Page() {
  redirect("/admin/settings?tab=categories");
}
