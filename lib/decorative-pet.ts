import { DEFAULT_LOOK, PET_CHAR_IDS, type PetLook } from "@/components/pet/pixelPets";

/** 관리자가 다른 사용자의 요청 성향을 볼 때 쓰는 장식용 펫.
 * 그 사람이 실제로 꾸민 펫이 아니라 emp_no 해시로 캐릭터만 고정 배정한다. */
export function pickDecorativePet(seed: string): PetLook {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return { ...DEFAULT_LOOK, char: PET_CHAR_IDS[hash % PET_CHAR_IDS.length] };
}
