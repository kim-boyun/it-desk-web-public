import { composePet, itemIcon, type PetLook } from "./pixelPets";

/** 장착 상태대로 조합한 픽셀 펫. happy=true 면 눈웃음 + 볼터치. */
export default function PixelPet({
  look,
  happy = false,
  className,
  title,
}: {
  look: PetLook;
  happy?: boolean;
  className?: string;
  title?: string;
}) {
  const pet = composePet(look);
  return (
    <svg
      viewBox="-2 -5 20 22"
      shapeRendering="crispEdges"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}
    >
      {[...pet.base, ...(happy ? pet.happy : pet.normal), ...pet.top].map((p, i) => (
        <path key={i} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}

/** 도감·캡슐용 아이템 아이콘. */
export function PetItemIcon({ id, locked = false, className }: { id: string; locked?: boolean; className?: string }) {
  const icon = itemIcon(id, locked);
  return (
    <svg
      viewBox={icon.viewBox}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      {icon.paths.map((p, i) => (
        <path key={i} d={p.d} fill={p.fill} />
      ))}
    </svg>
  );
}
